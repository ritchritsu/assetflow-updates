"""AssetFlow upscale + slow-mo AI (local, no accounts). Runs inside the Track engine (af_track.py), on the graphics card
when PyTorch has one, else on the processor.

Upscale: Real-ESRGAN family (the models Upscayl uses)
  pictures: RealESRGAN_x4plus (real photos), RealESRGAN_x4plus_anime_6B (cartoons, drawings, memes with flat colour)
  video:    realesr-general-x4v3 (real footage, cleans blocky low-res clips), realesr-animevideov3 (cartoons, steady from frame to frame)
Slow-mo:  RIFE 4.25 frame interpolation (Practical-RIFE by hzwer, MIT; network code as in vs-rife by HolyWu, MIT).
"""
import os, math
import numpy as np

REL = "https://github.com/xinntao/Real-ESRGAN/releases/download/"
SR_URL = {
    "photo":      (REL + "v0.1.0/RealESRGAN_x4plus.pth", "RealESRGAN_x4plus.pth"),
    "cartoon":    (REL + "v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth", "RealESRGAN_x4plus_anime_6B.pth"),
    "vphoto":     (REL + "v0.2.5.0/realesr-general-x4v3.pth", "realesr-general-x4v3.pth"),
    "vcartoon":   (REL + "v0.2.5.0/realesr-animevideov3.pth", "realesr-animevideov3.pth"),
}
RIFE_URL = ("https://github.com/HolyWu/vs-rife/releases/download/model/flownet_v4.25.pkl", "rife_flownet_v4.25.pkl")

_T = {}
def torch_mod():
    if "t" not in _T:
        import torch
        _T["t"] = torch
        _T["dev"] = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        _T["half"] = _T["dev"].type == "cuda"
        if _T["dev"].type == "cpu":
            try: torch.set_num_threads(max(1, (os.cpu_count() or 4) - 1))
            except Exception: pass
    return _T["t"], _T["dev"], _T["half"]

def load_sd(path):
    torch, _, _ = torch_mod()
    d = torch.load(path, map_location="cpu", weights_only=True)
    for k in ("params_ema", "params", "state_dict"):
        if isinstance(d, dict) and k in d and isinstance(d[k], dict): d = d[k]; break
    return {k.replace("module.", ""): v for k, v in d.items()}

# ---------------- networks ----------------
def build_nets():
    if "nets" in _T: return _T["nets"]
    torch, _, _ = torch_mod(); nn = torch.nn; F = torch.nn.functional

    class RDB(nn.Module):
        def __init__(s, nf=64, gc=32):
            super().__init__()
            s.conv1 = nn.Conv2d(nf, gc, 3, 1, 1); s.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1); s.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
            s.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1); s.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1); s.lr = nn.LeakyReLU(0.2, True)
        def forward(s, x):
            x1 = s.lr(s.conv1(x)); x2 = s.lr(s.conv2(torch.cat((x, x1), 1))); x3 = s.lr(s.conv3(torch.cat((x, x1, x2), 1)))
            x4 = s.lr(s.conv4(torch.cat((x, x1, x2, x3), 1))); x5 = s.conv5(torch.cat((x, x1, x2, x3, x4), 1)); return x5 * 0.2 + x
    class RRDB(nn.Module):
        def __init__(s, nf=64):
            super().__init__(); s.rdb1 = RDB(nf); s.rdb2 = RDB(nf); s.rdb3 = RDB(nf)
        def forward(s, x): return s.rdb3(s.rdb2(s.rdb1(x))) * 0.2 + x
    class RRDBNet(nn.Module):   # Real-ESRGAN x4plus (23 blocks) / x4plus_anime_6B (6 blocks)
        def __init__(s, nb=23, nf=64):
            super().__init__()
            s.conv_first = nn.Conv2d(3, nf, 3, 1, 1); s.body = nn.Sequential(*[RRDB(nf) for _ in range(nb)]); s.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
            s.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1); s.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
            s.lr = nn.LeakyReLU(0.2, True)
        def forward(s, x):
            f = s.conv_first(x); f = f + s.conv_body(s.body(f))
            f = s.lr(s.conv_up1(F.interpolate(f, scale_factor=2, mode="nearest"))); f = s.lr(s.conv_up2(F.interpolate(f, scale_factor=2, mode="nearest")))
            return s.conv_last(s.lr(s.conv_hr(f)))
    class Compact(nn.Module):   # SRVGGNetCompact: realesr-general-x4v3 (32 convs), realesr-animevideov3 (16 convs)
        def __init__(s, nconv=32, nf=64):
            super().__init__(); L = [nn.Conv2d(3, nf, 3, 1, 1), nn.PReLU(nf)]
            for _ in range(nconv): L += [nn.Conv2d(nf, nf, 3, 1, 1), nn.PReLU(nf)]
            L.append(nn.Conv2d(nf, 3 * 16, 3, 1, 1)); s.body = nn.ModuleList(L); s.ps = nn.PixelShuffle(4)
        def forward(s, x):
            o = x
            for m in s.body: o = m(o)
            return s.ps(o) + F.interpolate(x, scale_factor=4, mode="nearest")

    # ----- RIFE 4.25 (IFNet_HDv3) -----
    def conv(i, o, k=3, st=1, p=1, d=1): return nn.Sequential(nn.Conv2d(i, o, k, st, p, dilation=d, bias=True), nn.LeakyReLU(0.2, True))
    class Head(nn.Module):
        def __init__(s):
            super().__init__(); s.cnn0 = nn.Conv2d(3, 16, 3, 2, 1); s.cnn1 = nn.Conv2d(16, 16, 3, 1, 1); s.cnn2 = nn.Conv2d(16, 16, 3, 1, 1)
            s.cnn3 = nn.ConvTranspose2d(16, 4, 4, 2, 1); s.relu = nn.LeakyReLU(0.2, True)
        def forward(s, x):
            x = s.relu(s.cnn0(x.clamp(0.0, 1.0))); x = s.relu(s.cnn1(x)); x = s.relu(s.cnn2(x)); return s.cnn3(x)
    class ResConv(nn.Module):
        def __init__(s, c):
            super().__init__(); s.conv = nn.Conv2d(c, c, 3, 1, 1); s.beta = nn.Parameter(torch.ones((1, c, 1, 1))); s.relu = nn.LeakyReLU(0.2, True)
        def forward(s, x): return s.relu(s.conv(x) * s.beta + x)
    class IFBlock(nn.Module):
        def __init__(s, inp, c=64):
            super().__init__(); s.conv0 = nn.Sequential(conv(inp, c // 2, 3, 2, 1), conv(c // 2, c, 3, 2, 1))
            s.convblock = nn.Sequential(*[ResConv(c) for _ in range(8)]); s.lastconv = nn.Sequential(nn.ConvTranspose2d(c, 4 * 13, 4, 2, 1), nn.PixelShuffle(2))
        def forward(s, x, flow=None, scale=1):
            x = F.interpolate(x, scale_factor=1.0 / scale, mode="bilinear")
            if flow is not None: x = torch.cat((x, F.interpolate(flow, scale_factor=1.0 / scale, mode="bilinear") / scale), 1)
            t = F.interpolate(s.lastconv(s.convblock(s.conv0(x))), scale_factor=scale, mode="bilinear")
            return t[:, :4] * scale, t[:, 4:5], t[:, 5:]
    def warp(x, flow, div, grid):
        dt = x.dtype; flow = flow.float(); flow = torch.cat([flow[:, 0:1] / div[0], flow[:, 1:2] / div[1]], 1)
        g = (grid + flow).permute(0, 2, 3, 1)
        return F.grid_sample(x.float(), g, mode="bilinear", padding_mode="border", align_corners=True).to(dt)
    class IFNet(nn.Module):
        def __init__(s):
            super().__init__()
            s.block0 = IFBlock(7 + 8, c=192); s.block1 = IFBlock(8 + 4 + 8 + 8, c=128); s.block2 = IFBlock(8 + 4 + 8 + 8, c=96)
            s.block3 = IFBlock(8 + 4 + 8 + 8, c=64); s.block4 = IFBlock(8 + 4 + 8 + 8, c=32); s.encode = Head()
        def forward(s, img0, img1, ts, div, grid, f0, f1, scale=1.0):
            sl = [16 / scale, 8 / scale, 4 / scale, 2 / scale, 1 / scale]; B = [s.block0, s.block1, s.block2, s.block3, s.block4]
            w0, w1, flow, mask, feat = img0, img1, None, None, None
            for i in range(5):
                if flow is None: flow, mask, feat = B[i](torch.cat((img0, img1, f0, f1, ts), 1), None, scale=sl[i])
                else:
                    fd, mask, feat = B[i](torch.cat((w0, w1, warp(f0, flow[:, :2], div, grid), warp(f1, flow[:, 2:4], div, grid), ts, mask, feat), 1), flow, scale=sl[i])
                    flow = flow + fd
                w0 = warp(img0, flow[:, :2], div, grid); w1 = warp(img1, flow[:, 2:4], div, grid)
            m = torch.sigmoid(mask); return w0 * m + w1 * (1 - m)
    _T["nets"] = dict(RRDBNet=RRDBNet, Compact=Compact, IFNet=IFNet)
    return _T["nets"]

def make_sr(path):
    torch, dev, half = torch_mod(); N = build_nets(); sd = load_sd(path)
    if "conv_first.weight" in sd:
        nb = 1 + max(int(k.split(".")[1]) for k in sd if k.startswith("body.")); net = N["RRDBNet"](nb)
    else:
        nconv = sum(1 for k, v in sd.items() if k.startswith("body.") and k.endswith(".weight") and v.dim() == 4) - 2; net = N["Compact"](nconv)
    net.load_state_dict(sd, strict=True); net.eval().to(dev)
    if half: net.half()
    return net

def make_rife(path):
    torch, dev, half = torch_mod(); N = build_nets(); sd = load_sd(path)
    net = N["IFNet"](); net.load_state_dict({k: v for k, v in sd.items() if k.split(".")[0] in ("block0", "block1", "block2", "block3", "block4", "encode")}, strict=True)
    net.eval().to(dev)
    if half: net.half()
    return net

# ---------------- helpers ----------------
def looks_cartoon(rgb):
    """flat colour + hard edges (cartoons, drawings, emoji, many meme templates) vs. real footage (grain, soft gradients)"""
    import cv2
    h, w = rgb.shape[:2]; s = 512.0 / max(h, w)
    im = cv2.resize(rgb, (max(8, int(w * s)), max(8, int(h * s))), interpolation=cv2.INTER_AREA) if s < 1 else rgb
    g = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(np.float32)
    lap = np.abs(cv2.Laplacian(g, cv2.CV_32F))
    flat = float((lap < 1.5).mean())                           # truly flat pixels (no grain at all)
    q = (im[..., 0] >> 3).astype(np.int32) * 1024 + (im[..., 1] >> 3).astype(np.int32) * 32 + (im[..., 2] >> 3).astype(np.int32)
    top = np.sort(np.bincount(q.ravel(), minlength=32768))[::-1]
    top16 = float(top[:16].sum()) / q.size                       # most of the picture in a few colours
    return flat > 0.45 and top16 > 0.45

def _to_t(rgb):
    torch, dev, half = torch_mod()
    t = torch.from_numpy(np.array(rgb, np.uint8, copy=True)).to(dev).permute(2, 0, 1)[None].float() / 255.0
    return t.half() if half else t

def sr_run(net, rgb, tile=None, pad=32, prog=None):
    """rgb uint8 HxWx3 -> uint8 (4H)x(4W)x3, in overlapping tiles so any size fits in memory"""
    torch, dev, half = torch_mod()
    h, w = rgb.shape[:2]
    if tile is None: tile = 512 if dev.type == "cuda" else 256
    out = np.zeros((h * 4, w * 4, 3), np.uint8); ty, tx = math.ceil(h / tile), math.ceil(w / tile); n = 0
    x = _to_t(rgb)
    with torch.inference_mode():
        for i in range(ty):
            for j in range(tx):
                y0, x0 = i * tile, j * tile; y1, x1 = min(h, y0 + tile), min(w, x0 + tile)
                Y0, X0, Y1, X1 = max(0, y0 - pad), max(0, x0 - pad), min(h, y1 + pad), min(w, x1 + pad)
                r = net(x[:, :, Y0:Y1, X0:X1]).clamp_(0, 1)
                r = r[0, :, (y0 - Y0) * 4:(y0 - Y0 + y1 - y0) * 4, (x0 - X0) * 4:(x0 - X0 + x1 - x0) * 4]
                out[y0 * 4:y1 * 4, x0 * 4:x1 * 4] = (r.float().mul_(255).add_(0.5).clamp_(0, 255).byte().permute(1, 2, 0).cpu().numpy())
                n += 1
                if prog: prog(n / (ty * tx))
    return out

def fit_size(w, h, scale, W=None, H=None, cap=(3840, 2160)):
    """the output size: scale 2 or 4, or 0 = auto (big enough to fill the sequence frame, at most 4x); never past 4K"""
    if scale in (2, 4): f = float(scale)
    else:
        f = 4.0
        if W and H: f = min(4.0, max(1.0, max(W / float(w), H / float(h))))
    cw, ch = cap; big, small = max(cw, ch), min(cw, ch)
    lim = min(big / float(max(w, h) * f), small / float(min(w, h) * f), 1.0)
    f *= lim
    return max(2, int(round(w * f / 2)) * 2), max(2, int(round(h * f / 2)) * 2), f

class Rife:
    def __init__(s, net, w, h, scale=1.0):
        torch, dev, half = torch_mod(); s.net, s.w, s.h, s.scale = net, w, h, scale
        m = max(64, int(64 / scale)); s.pw, s.ph = math.ceil(w / m) * m, math.ceil(h / m) * m
        dt = torch.float16 if half else torch.float32
        s.div = torch.tensor([(s.pw - 1.0) / 2.0, (s.ph - 1.0) / 2.0], dtype=torch.float, device=dev)
        gx = torch.linspace(-1.0, 1.0, s.pw, device=dev).view(1, 1, 1, s.pw).expand(-1, -1, s.ph, -1)
        gy = torch.linspace(-1.0, 1.0, s.ph, device=dev).view(1, 1, s.ph, 1).expand(-1, -1, -1, s.pw)
        s.grid = torch.cat([gx, gy], 1); s.dt = dt
    def prep(s, rgb):
        torch, _, _ = torch_mod(); F = torch.nn.functional
        with torch.inference_mode():
            x = _to_t(rgb)
            if s.pw != s.w or s.ph != s.h: x = F.pad(x, (0, s.pw - s.w, 0, s.ph - s.h), mode="replicate")
            return x, s.net.encode(x)
    def mid(s, A, B, t):
        torch, dev, _ = torch_mod()
        with torch.inference_mode():
            ts = torch.full((1, 1, s.ph, s.pw), float(t), dtype=s.dt, device=dev)
            o = s.net(A[0], B[0], ts, s.div, s.grid, A[1], B[1], scale=s.scale)[0, :, :s.h, :s.w].clamp_(0, 1)
            return o.float().mul_(255).add_(0.5).clamp_(0, 255).byte().permute(1, 2, 0).cpu().numpy()

def cut_between(a, b, thr=0.22):
    """a hard cut between two frames: don't morph across it"""
    import cv2
    ga = cv2.resize(cv2.cvtColor(a, cv2.COLOR_RGB2GRAY), (64, 36), interpolation=cv2.INTER_AREA).astype(np.float32)
    gb = cv2.resize(cv2.cvtColor(b, cv2.COLOR_RGB2GRAY), (64, 36), interpolation=cv2.INTER_AREA).astype(np.float32)
    ha = np.histogram(ga, 16, (0, 255))[0] / ga.size; hb = np.histogram(gb, 16, (0, 255))[0] / gb.size
    return float(np.abs(ga - gb).mean()) / 255.0 > thr or float(np.abs(ha - hb).sum()) > 0.9

def slowmo_frames(src, n_out, step, rife, keep_cuts=True, prog=None):
    """src: iterator of source frames (evenly spaced); output frame k sits at source position k*step (in source frames).
       Yields n_out frames: real frames where they land on one, RIFE in-betweens everywhere else."""
    it = iter(src); buf = []; enc = {}; base = 0      # buf[i] = source frame base+i
    def get(i):
        nonlocal base
        while i - base >= len(buf):
            f = next(it, None)
            if f is None: return None
            buf.append(f)
        return buf[i - base]
    last = None
    for k in range(n_out):
        p = k * step; i = int(math.floor(p + 1e-6)); t = p - i
        while i - base > 1:                            # drop frames we are past
            buf.pop(0); enc.pop(base, None); base += 1
        A = get(i)
        if A is None: A = last
        if A is None: return
        B = get(i + 1) if t > 0.02 else None
        if B is None or t <= 0.02: out = A
        elif t >= 0.98: out = B
        elif keep_cuts and cut_between(A, B): out = A if t < 0.5 else B
        else:
            if i not in enc: enc[i] = rife.prep(A)
            if i + 1 not in enc: enc[i + 1] = rife.prep(B)
            out = rife.mid(enc[i], enc[i + 1], t)
        last = A; yield out
        if prog: prog(k + 1)

# ---------------- engine commands (called from af_track.py; E = the af_track module: say, frames, probe, native_fps, _fetch, NOWIN) ----------------
def _model(E, J, key):
    url, name = SR_URL[key] if key in SR_URL else RIFE_URL
    return E._fetch(url, os.path.join(E.IMG_MODELS, name), "upscale" if key in SR_URL else "slow-mo", J)

def _net(E, J, key):
    if key not in E.M:
        p = _model(E, J, key)
        E.say(ev="stage", id=J.get("id"), msg="Loading the AI…")
        E.M[key] = make_rife(p) if key == "rife" else make_sr(p)
    return E.M[key]

def _dev_note():
    _, dev, _ = torch_mod(); return "graphics card" if dev.type == "cuda" else "processor (no NVIDIA card found, so it's slower)"

def picture_up(E, J, rgb, prog=None):
    """J.kind auto|photo|cartoon, J.scale 0|2|4 -> (upscaled rgb, kind used, factor)"""
    kind = J.get("kind") or "auto"
    if kind == "auto": kind = "cartoon" if looks_cartoon(rgb) else "photo"
    h, w = rgb.shape[:2]; W2, H2, f = fit_size(w, h, int(J.get("scale") or 4), cap=(8000, 8000))
    if f <= 1.01: raise RuntimeError("That picture is already very sharp (%dx%d), so it doesn't need upscaling." % (w, h))
    net = _net(E, J, kind)
    E.say(ev="stage", id=J.get("id"), msg="Upscaling (%s) on the %s…" % ("cartoon model" if kind == "cartoon" else "photo model", _dev_note()))
    o = sr_run(net, rgb, prog=prog)
    if o.shape[1] != W2 or o.shape[0] != H2:
        import cv2; o = cv2.resize(o, (W2, H2), interpolation=cv2.INTER_AREA)
    return o, kind, W2 / float(w)

def _encoder(ff, E, out, W, H, fps):
    import subprocess
    tmp = out + ".part.mp4"
    p = subprocess.Popen([ff, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", "%.6f" % fps, "-i", "-",
                          "-c:v", "libx264", "-preset", "fast", "-crf", "14", "-pix_fmt", "yuv420p", "-g", str(max(1, int(round(fps)))), "-bf", "0",
                          "-movflags", "+faststart", tmp], stdin=subprocess.PIPE, stderr=subprocess.PIPE, creationflags=E.NOWIN)
    return p, tmp

def _finish(enc, tmp, out, what):
    enc.stdin.close(); enc.wait()
    if enc.returncode != 0 or not os.path.exists(tmp): raise RuntimeError("Couldn't write the %s: " % what + enc.stderr.read().decode(errors="ignore")[-200:])
    os.replace(tmp, out)

def cmd_vidup(E, J):
    """whole video clip upscaled. J: file, a (seconds in the file), dur (seconds of the file to use), rate (file frames per second to take, default its own),
       speed (the clip's speed: frames are written at rate / speed so the new clip lasts as long as the old one), W, H (sequence), kind auto|photo|cartoon, scale 0|2|4, out (.mp4, no sound: the original's sound stays)"""
    import time
    t0 = time.time(); Wv, Hv = E.probe(J["ffmpeg"], J["file"])
    W2, H2, f = fit_size(Wv, Hv, int(J.get("scale") or 0), int(J.get("W") or 0), int(J.get("H") or 0))
    if f <= 1.05: raise RuntimeError("This clip is already %dx%d, as big as your sequence, so upscaling won't make it sharper. Pick 2x or 4x under More options to force it." % (Wv, Hv))
    a, dur = float(J["a"]), float(J["dur"]); rate = float(J.get("rate") or E.native_fps(J["ffmpeg"], J["file"]) or 30.0); fps = float(J.get("fps") or rate / max(0.05, float(J.get("speed") or 1.0)))
    n = max(1, int(round(dur * rate)))
    src = E.frames(J["ffmpeg"], J["file"], a, a + dur + 0.5 / rate, rate, Wv, Hv)
    first = next(src, None)
    if first is None: raise RuntimeError("Couldn't read that clip.")
    kind = J.get("kind") or "auto"
    if kind == "auto": kind = "cartoon" if looks_cartoon(first) else "photo"
    net = _net(E, J, "v" + kind); out = J["out"]; enc, tmp = _encoder(J["ffmpeg"], E, out, W2, H2, fps)
    E.say(ev="stage", id=J.get("id"), msg="Upscaling %d frames on the %s…" % (n, _dev_note()))
    import cv2, itertools; k = 0
    for fr in itertools.chain([first], src):
        if k >= n: break
        o = sr_run(net, fr)
        if o.shape[1] != W2 or o.shape[0] != H2: o = cv2.resize(o, (W2, H2), interpolation=cv2.INTER_AREA)
        try: enc.stdin.write(o.tobytes())
        except Exception: break
        k += 1
        if k % 3 == 0 or k == n: E.say(ev="prog", id=J.get("id"), f=min(0.999, k / float(n)), fps=round(k / max(0.01, time.time() - t0), 2))
    _finish(enc, tmp, out, "upscaled clip")
    E.say(ev="vidup", id=J.get("id"), out=out, w=W2, h=H2, W0=Wv, H0=Hv, factor=W2 / float(Wv), kind=kind, frames=k, secs=round(time.time() - t0, 1))

def cmd_slowmo(E, J):
    """smooth slow motion with RIFE. J: file, a (seconds in the file), dur (seconds of the file the clip uses), slow (2|4|8, how many times slower
       than the clip plays now), speed (the clip's speed now, 1 = normal), fps (sequence), quality fast|best, cuts (true = don't morph across cuts), out"""
    import time
    t0 = time.time(); ff = J["ffmpeg"]; Wv, Hv = E.probe(ff, J["file"])
    src_fps = E.native_fps(ff, J["file"]) or 30.0; fps = float(J.get("fps") or 30.0); slow = float(J.get("slow") or 4); sp = float(J.get("speed") or 1.0)
    a, dur = float(J["a"]), float(J["dur"])
    n_out = max(2, int(round(dur / sp * slow * fps)))                 # timeline frames of the new clip
    step = src_fps * sp / (slow * fps)                                # source frames per new frame
    scale = 1.0 if (J.get("quality") != "fast" and Wv * Hv <= 2200000) else 0.5
    net = _net(E, J, "rife"); R = Rife(net, Wv, Hv, scale); out = J["out"]; enc, tmp = _encoder(J["ffmpeg"], E, out, Wv, Hv, fps)
    E.say(ev="stage", id=J.get("id"), msg="Making %d smooth frames on the %s…" % (n_out, _dev_note()))
    src = E.frames(ff, J["file"], a, a + dur + 2.0 / src_fps, src_fps, Wv, Hv); k = 0
    def pr(i):
        if i % 4 == 0 or i == n_out: E.say(ev="prog", id=J.get("id"), f=min(0.999, i / float(n_out)), fps=round(i / max(0.01, time.time() - t0), 2))
    for fr in slowmo_frames(src, n_out, step, R, keep_cuts=J.get("cuts", True) is not False, prog=pr):
        try: enc.stdin.write(np.ascontiguousarray(fr).tobytes())
        except Exception: break
        k += 1
    if k == 0: raise RuntimeError("Couldn't read that clip.")
    _finish(enc, tmp, out, "slow-mo clip")
    E.say(ev="slowmo", id=J.get("id"), out=out, frames=k, dur=k / fps, slow=slow, w=Wv, h=Hv, secs=round(time.time() - t0, 1))
