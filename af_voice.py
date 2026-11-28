"""AssetFlow voice / music worker.

Modes (job["mode"]):
  "nomusic"  removes the MUSIC and keeps voice + game sounds, using a speech / music / effects model (BandIt Plus, DnR).
             The result is the original audio minus the music the model finds, so voice and sound effects stay untouched.
  "voice"    splits VOICE and EVERYTHING ELSE with a BS-RoFormer model (audio-separator), optional voice clean-up.
Inputs:
  job["items"]     stretches of source files: [{key, file, stream, a, b, out_voice?, out_rest, raw_voice?}]
  job["timeline"]  optional: {key, total, clips:[{file, stream, in, out, s}]} -> first renders those clips into ONE file
                   as long as the sequence (silence between clips), then processes that single file.
Progress goes to stdout as JSON lines: {"ev": "stage"|"prog"|"done"|"error"|"item", ...}
Usage: python af_voice.py job.json
"""
import json, os, sys, time, shutil, subprocess, traceback, re, types

def say(**k):
    sys.stdout.write(json.dumps(k) + "\n"); sys.stdout.flush()

VOICE_MODEL = "model_bs_roformer_ep_317_sdr_12.9755.ckpt"
CLEAN_MODELS = ["denoise_mel_band_roformer_aufr33_sdr_27.9959.ckpt", "UVR-DeNoise.pth"]
SR = 44100
NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)

# ---------------------------------------------------------------- reading audio with ffmpeg
def read_audio(ff, file, a, b, stream=0):
    """float32 array (2, n) at 44.1 kHz of file[a:b] (seconds)."""
    import numpy as np
    def go(st):
        cmd = [ff, "-hide_banner", "-loglevel", "error", "-ss", "%.4f" % max(0, a), "-t", "%.4f" % max(0.01, b - a), "-i", file,
               "-map", "0:a:%d" % st, "-vn", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"]
        return subprocess.run(cmd, capture_output=True, creationflags=NOWIN)
    r = go(stream)
    if (r.returncode != 0 or not r.stdout) and stream: r = go(0)
    if r.returncode != 0: raise RuntimeError("Couldn't read the audio of " + os.path.basename(file) + ": " + r.stderr.decode(errors="ignore").strip()[-200:])
    x = np.frombuffer(r.stdout, dtype=np.float32)
    return x[: len(x) // 2 * 2].reshape(-1, 2).T.copy()

def render_timeline(ff, tl, dst):
    """put every clip at its place in one long file (silence in the gaps); returns the length in seconds"""
    import numpy as np, soundfile as sf
    clips = sorted(tl["clips"], key=lambda c: c["s"])
    total = int(round(tl["total"] * SR)); cur = 0; n = len(clips)
    tmp = dst + ".part"
    with sf.SoundFile(tmp, "w", samplerate=SR, channels=2, subtype="PCM_16", format="RF64" if total > 3_000_000_000 // 4 else "WAV") as f:
        def silence(k):
            nonlocal cur
            z = np.zeros((min(k, SR * 30), 2), dtype=np.float32)
            while k > 0:
                m = min(k, len(z)); f.write(z[:m]); k -= m; cur += m
        for i, c in enumerate(clips):
            s0 = int(round(c["s"] * SR)); a, b = c["in"], c["out"]
            if s0 > cur: silence(s0 - cur)
            elif s0 < cur: a += (cur - s0) / SR          # overlaps the previous clip: keep the earlier one
            if b - a > 0.0005:
                x = read_audio(ff, c["file"], a, b, c.get("stream", 0))
                want = int(round((b - a) * SR)); x = x[:, :want]
                if x.shape[1] < want: x = np.pad(x, ((0, 0), (0, want - x.shape[1])))
                f.write(x.T); cur += x.shape[1]
            if i % 5 == 0: say(ev="prog", f=0.10 * (i + 1) / n, what="render")
        if total > cur: silence(total - cur)
    os.replace(tmp, dst)
    return cur / SR

# ---------------------------------------------------------------- music removal (BandIt Plus, speech / music / effects)
def load_dnr(job):
    import torch, yaml
    root = job["msst"]
    if root not in sys.path: sys.path.insert(0, root)
    # skip the training-only package __init__ files (they pull in heavy libraries we don't need for listening)
    for name in ["models", "models.bandit", "models.bandit.core"]:
        if name not in sys.modules:
            m = types.ModuleType(name); m.__path__ = [os.path.join(root, *name.split("."))]; sys.modules[name] = m
    from models.bandit.core.model import MultiMaskMultiSourceBandSplitRNNSimple
    with open(job["dnr_config"], encoding="utf-8") as f: txt = f.read()
    try: cfg = yaml.load(txt, Loader=yaml.FullLoader)
    except Exception: cfg = yaml.unsafe_load(txt)
    mcfg = dict(cfg["model"])
    model = MultiMaskMultiSourceBandSplitRNNSimple(**mcfg)
    sd = torch.load(job["dnr_weights"], map_location="cpu", weights_only=False)
    if isinstance(sd, dict) and "state_dict" in sd: sd = sd["state_dict"]
    try: model.load_state_dict(sd)
    except Exception:
        sd = {re.sub(r"^(model\.|module\.)", "", k): v for k, v in sd.items()}; model.load_state_dict(sd)
    stems = list(mcfg.get("stems") or (cfg.get("training") or {}).get("instruments") or ["speech", "music", "effects"])
    chunk = int((cfg.get("audio") or {}).get("chunk_size") or SR * 6)
    gpu = torch.cuda.is_available(); dev = torch.device("cuda" if gpu else "cpu")
    model.to(dev).eval()
    return dict(model=model, stems=stems, mi=stems.index("music") if "music" in stems else 1, chunk=chunk, dev=dev, gpu=gpu, torch=torch)

def music_of(D, x, overlap, batch, on_prog):
    """music estimate (2, n) for audio x (2, n), overlap-add of windowed chunks"""
    import numpy as np
    torch = D["torch"]; C = D["chunk"]; step = max(1, C // overlap); n = x.shape[1]
    pad = C - step
    xp = np.pad(x, ((0, 0), (pad, pad + C)))
    win = np.hanning(C).astype(np.float32) + 1e-3
    out = np.zeros((2, xp.shape[1]), dtype=np.float32); ws = np.zeros(xp.shape[1], dtype=np.float32)
    pos = list(range(0, n + pad, step)); done = 0
    for i in range(0, len(pos), batch):
        P = pos[i:i + batch]
        xb = torch.from_numpy(np.stack([xp[:, p:p + C] for p in P])).to(D["dev"])
        with torch.inference_mode():
            if D["gpu"]:
                with torch.autocast("cuda", dtype=torch.float16): y = D["model"](xb)
            else: y = D["model"](xb)
        y = y[:, D["mi"]].float().cpu().numpy()          # (b, 2, C)
        for j, p in enumerate(P):
            out[:, p:p + C] += y[j] * win; ws[p:p + C] += win
        done += len(P); on_prog(done / len(pos))
    return out[:, pad:pad + n] / ws[pad:pad + n]

def remove_music(ff, D, it, job, base_done, total, ov):
    """writes it["out_rest"] = original minus music, processing in 10-minute blocks so long streams fit in memory"""
    import numpy as np, soundfile as sf
    dur = it["b"] - it["a"]; BLOCK = float(job.get("block", 600.0)); ctx = D["chunk"] / SR
    os.makedirs(os.path.dirname(it["out_rest"]), exist_ok=True); tmp = it["out_rest"] + ".part"
    with sf.SoundFile(tmp, "w", samplerate=SR, channels=2, subtype="PCM_16", format="RF64" if dur > 6 * 3600 else "WAV") as f:
        t = 0.0
        while t < dur - 1e-6:
            e = min(dur, t + BLOCK); ra = max(0.0, t - ctx); rb = min(dur, e + ctx)
            if it.get("direct"):
                with sf.SoundFile(it["file"]) as g:
                    g.seek(int(round((it["a"] + ra) * SR))); x = g.read(int(round((rb - ra) * SR)), dtype="float32", always_2d=True).T
            else: x = read_audio(ff, it["file"], it["a"] + ra, it["a"] + rb, it.get("stream", 0))
            if x.shape[1] == 0: break
            def tick(fr, t0=t, e=e):
                if time.time() - prog_t[0] > 0.5:
                    prog_t[0] = time.time(); say(ev="prog", f=min(0.999, (base_done + t0 + fr * (e - t0)) / total))
            m = music_of(D, x, ov, job.get("batch", 4), tick)
            k0 = int(round((t - ra) * SR)); k1 = k0 + int(round((e - t) * SR))
            y = np.clip(x[:, k0:k1] - m[:, k0:k1], -1.0, 1.0)
            f.write(y.T); t = e
    os.replace(tmp, it["out_rest"])
prog_t = [0.0]

# ---------------------------------------------------------------- main

# ---------------------------------------------------------------- keep only the main speaker
# Speaker recognition: WeSpeaker ResNet293-LM (most accurate open English model: VoxCeleb1-O EER 0.53 %, 114 MB) on the GPU;
# ResNet34-LM (26 MB, 4x lighter) when there is no GPU or the big one can't be downloaded. Same input for both.
SPK_MODELS = [("Wespeaker/wespeaker-voxceleb-resnet293-LM", "voxceleb_resnet293_LM.onnx", "~114 MB"),
              ("Wespeaker/wespeaker-voxceleb-resnet34-LM", "voxceleb_resnet34_LM.onnx", "~26 MB")]
def speaker_model(models):
    import onnxruntime as ort
    avail = ort.get_available_providers()
    prov = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in avail]
    order = SPK_MODELS if "CUDAExecutionProvider" in avail else SPK_MODELS[1:] + SPK_MODELS[:1]
    err = None
    for repo, fn, size in order:
        local = os.path.join(models, fn)
        try:
            if not os.path.exists(local):
                from huggingface_hub import hf_hub_download
                say(ev="stage", msg="Downloading the voice-recognition model (once, %s)…" % size)
                got = hf_hub_download(repo, fn, cache_dir=os.path.join(models, "hf"))
                shutil.copyfile(got, local + ".part"); os.replace(local + ".part", local)
            so = ort.SessionOptions(); so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            sess = ort.InferenceSession(local, so, providers=prov)
            if "CUDAExecutionProvider" in avail and "CUDAExecutionProvider" not in sess.get_providers() and fn == SPK_MODELS[0][1]:
                continue   # the GPU didn't start: the big model on the CPU is too slow, use the light one
            return sess, fn
        except Exception as e:
            err = e
    raise err or RuntimeError("no speaker model")

def _spk_embed(sess, n, get, bs=64):
    """get(i) -> [T, 80] features of window i (all the same T). Batched (GPU); one at a time if the model only takes batch 1."""
    import numpy as np
    iname = sess.get_inputs()[0].name; out = []; i = 0; last = 0.0
    while i < n:
        j = min(n, i + bs)
        try:
            out.append(sess.run(None, {iname: np.stack([get(t) for t in range(i, j)]).astype(np.float32)})[0])
        except Exception:
            if bs == 1: raise
            bs = 1; continue
        i = j
        if time.time() - last > 1.5:
            last = time.time(); say(ev="stage", msg="Recognising voices… %d%%" % (100 * i // n))
    E = np.concatenate(out, 0).reshape(n, -1)
    return E / (np.linalg.norm(E, axis=1, keepdims=True) + 1e-9)

def _spk_decide(E):
    """E: unit embeddings, one per speech window. Returns (is_other bool[], number of other voices, main median similarity).
    Main speaker = the biggest group. A window is someone else only when it matches one of the OTHER voices better than the
    main one (relative test, so a hoarse/yelling streamer stays his), or when it's very far from the main voice."""
    import numpy as np
    n = len(E); c = E.mean(0)
    for _ in range(6):
        c = c / (np.linalg.norm(c) + 1e-9); sim = E @ c
        keep = sim >= np.quantile(sim, 0.4); c = E[keep].mean(0)
    c = c / (np.linalg.norm(c) + 1e-9); sm = E @ c
    core = sm[sm >= np.quantile(sm, 0.4)]
    med = float(np.median(core)); spread = float(np.median(np.abs(core - med))) + 1e-3
    # possibly someone else: far below the streamer's usual match, so he isn't really in that window either
    # (when he talks over a game voice his part keeps the window close to him, and the window stays with him)
    loose = sm < min(0.45 * med, med - 4 * spread)
    hard = sm < min(0.15 * med, med - 6 * spread)             # certainly someone else
    other = hard.copy(); voices = 0
    cand = np.where(loose)[0]
    if len(cand) >= 3:
        X = E[cand]; K = int(min(4, max(1, len(cand) // 6)))
        # spherical k-means++ on the candidates: the other voices (goblin, narrator, teammate…)
        rng = np.random.default_rng(0); C = [X[rng.integers(len(X))]]
        for _ in range(K - 1):
            d = 1 - np.max(X @ np.stack(C).T, axis=1); d = np.maximum(d, 0)
            C.append(X[rng.choice(len(X), p=d / d.sum())] if d.sum() > 0 else X[rng.integers(len(X))])
        C = np.stack(C)
        for _ in range(20):
            lab = np.argmax(X @ C.T, axis=1)
            C = np.stack([X[lab == j].mean(0) if np.any(lab == j) else C[j] for j in range(K)])
            C = C / (np.linalg.norm(C, axis=1, keepdims=True) + 1e-9)
        good = []
        for j in range(K):
            mem = X[lab == j]
            if len(mem) < 2: continue
            tight = float(np.median(mem @ C[j])); cm = float(C[j] @ c)
            # a real other voice: its windows agree with each other, and it sits far from the streamer
            # (the streamer yelling or whispering still lands close to his own centre, so he is never split off)
            if tight > cm + 0.10 and cm < 0.45: good.append(j)
        if good:   # count distinct voices: clusters that are really one person get merged
            G = C[good]; groups = []
            for j in range(len(good)):
                for gr in groups:
                    if float(G[j] @ G[gr[0]]) > 0.6: gr.append(j); break
                else: groups.append([j])
            voices = len(groups)
        if good:
            so = np.max(E @ C[good].T, axis=1)
            other |= loose & (so > sm + 0.05)
    return other, voices, med

def _spk_mask(n, sr, wins, other, mono=None, min_other=0.35, fade=0.04):
    """wins: (start, end) in samples at sr for this file; other: bool per window. Per-sample Hann-weighted vote of the windows
    that cover it; someone else where most of the weight says so. Stretches shorter than min_other stay (no chopping)."""
    import numpy as np
    vo = np.zeros(n, dtype=np.float32); vw = np.zeros(n, dtype=np.float32)
    for (a, b), o in zip(wins, other):
        b = min(b, n)
        if b <= a: continue
        w = np.hanning(b - a + 2)[1:-1].astype(np.float32)
        vw[a:b] += w
        if o: vo[a:b] += w
    oth = (vw > 0) & (vo > 0.5 * vw)
    # drop short blips
    d = np.diff(np.concatenate(([0], oth.astype(np.int8), [0])))
    st, en = np.where(d == 1)[0], np.where(d == -1)[0]
    mn = int(min_other * sr)
    hop = max(1, sr // 100); reach = int(0.75 * sr)
    if mono is not None:
        nf = len(mono) // hop
        env = np.sqrt(np.mean(mono[:nf * hop].reshape(nf, hop) ** 2, axis=1)) if nf else np.zeros(0)
    for s, e in zip(st, en):
        if e - s < mn: oth[s:e] = False; continue
        if mono is None or not len(env): continue
        # the windows are 1.5 s long, so the edges of a game line are blurry: move each edge to the quietest
        # moment nearby (the gap between the two speakers), never into the middle of a word
        for side in (0, 1):
            f = (s if side == 0 else e) // hop
            lo, hi = (max(0, f - reach // hop), f + 1) if side == 0 else (max(0, f - 1), min(nf, f + reach // hop + 1))
            if hi - lo < 2: continue
            z = env[lo:hi]; dist = np.abs(np.arange(lo, hi) - f) / float(reach // hop)
            j = lo + int(np.argmin(z * (1 + 0.3 * dist)))
            if side == 0: oth[j * hop:s] = True
            else: oth[e:min(n, j * hop)] = True
    mask = np.where(oth, 0.0, 1.0).astype(np.float32)
    ramp = max(1, int(fade * sr)); ker = np.ones(ramp, dtype=np.float32) / ramp
    return np.convolve(mask, ker, mode="same")

def keep_main_speaker(items, models, win=1.5, hop=0.5):
    """The voice stem holds every voice: the streamer AND in-game characters (a goblin shouting). Recognise who talks the most
    (the main speaker), then move every stretch that is clearly someone else from the voice file into the rest file,
    so the game voices follow the game volume. When unsure (two people at once, very short sounds) the voice is kept."""
    import numpy as np, soundfile as sf, torch, torchaudio
    sess, mname = speaker_model(models)
    say(ev="stage", msg="Recognising whose voice is the main one…")
    W, FB, data = [], [], []
    w16, h16 = int(win * 16000), int(hop * 16000); T = (w16 - 400) // 160 + 1; hf = h16 // 160
    for k, it in enumerate(items):
        v, sr = sf.read(it["out_voice"], dtype="float32", always_2d=True)
        m16 = torchaudio.functional.resample(torch.from_numpy(v.mean(axis=1)), sr, 16000)
        data.append((v, sr)); n = len(m16)
        if n < w16: FB.append(None); continue
        # filterbank of the whole file once (in 2-minute pieces), windows are slices of it
        parts, i0, step = [], 0, 12000
        while 160 * i0 + 400 <= n:
            seg = m16[160 * i0: 160 * (i0 + step - 1) + 400]
            parts.append(torchaudio.compliance.kaldi.fbank(seg.unsqueeze(0) * 32768, num_mel_bins=80, frame_length=25, frame_shift=10,
                                                          dither=0.0, snip_edges=True, sample_frequency=16000).numpy())
            i0 += step
        fb = np.concatenate(parts, 0); FB.append(fb)
        e2 = (m16 * m16).numpy(); cs = np.concatenate(([0.0], np.cumsum(e2, dtype=np.float64)))
        peak = float(np.percentile(np.abs(m16.numpy()[:: max(1, n // 2000000)]), 99.5)) + 1e-9
        for f0 in range(0, len(fb) - T + 1, hf):
            a = f0 * 160; b = a + w16
            if np.sqrt((cs[min(b, n)] - cs[a]) / w16) < peak * 0.03: continue   # silence / breaths: nobody to recognise
            W.append((k, a, b, f0))
    if len(W) < 8: say(ev="stage", msg="Too little speech to tell voices apart: voice kept as it is"); return 0
    def get(t):
        k, a, b, f0 = W[t]; x = FB[k][f0:f0 + T]; return x - x.mean(axis=0, keepdims=True)
    E = _spk_embed(sess, len(W), get)
    other, voices, med = _spk_decide(E)
    if med < 0.3:
        say(ev="stage", msg="No single main voice found (similarity %.2f): voice kept as it is" % med); return 0
    say(ev="stage", msg="Main voice found; %d other voice%s found (%s)" % (voices, "" if voices == 1 else "s", mname.split("_")[1]))
    moved = 0.0
    for k, it in enumerate(items):
        v, sr = data[k]; n = len(v); r = sr / 16000.0
        sel = [(int(a * r), int(b * r)) for (kk, a, b, _f) in W if kk == k]
        osel = [o for (kk, a, b, _f), o in zip(W, other) if kk == k]
        if not any(osel): continue
        mask = _spk_mask(n, sr, sel, osel, v.mean(axis=1))
        if mask.min() > 0.999: continue
        x, xs = sf.read(it["out_rest"], dtype="float32", always_2d=True)
        L = min(len(x), n); m = mask[:L, None]
        x[:L] += v[:L] * (1 - m); v = v.copy(); v[:L] *= m
        info = sf.info(it["out_voice"]); sf.write(it["out_voice"] + ".tmp.wav", v, sr, subtype=info.subtype)
        info2 = sf.info(it["out_rest"]); sf.write(it["out_rest"] + ".tmp.wav", x, xs, subtype=info2.subtype if info2.subtype != "PCM_16" else "PCM_24")
        os.replace(it["out_voice"] + ".tmp.wav", it["out_voice"]); os.replace(it["out_rest"] + ".tmp.wav", it["out_rest"])
        moved += float((1 - mask).sum()) / sr
    return moved

def run(job):
    ff = job["ffmpeg"]
    os.environ["PATH"] = os.path.dirname(ff) + os.pathsep + os.environ.get("PATH", "")   # audio-separator looks for ffmpeg on PATH
    work = job["work"]; os.makedirs(work, exist_ok=True)
    mode = job.get("mode", "voice"); clean = mode == "voice" and job.get("clean")
    items = job["items"]
    if job.get("timeline"):
        tl = job["timeline"]; src = os.path.join(work, "timeline_%s.wav" % tl["key"])
        outs_there = all(os.path.exists(it["out_rest"]) and (mode == "nomusic" or os.path.exists(it["out_voice"])) for it in items)
        if not outs_there and not os.path.exists(src):
            say(ev="stage", msg="Putting the sequence audio into one file…"); render_timeline(ff, tl, src)
        for it in items: it["file"] = src; it["direct"] = True; it["a"] = 0.0; it["b"] = tl["total"]
    def have(it): return os.path.exists(it["out_rest"]) and (mode == "nomusic" or os.path.exists(it["out_voice"]))
    todo = [it for it in items if not have(it)]
    for it in items:
        if it not in todo: say(ev="item", key=it["key"], cached=True)
    if not todo: say(ev="done"); return
    say(ev="stage", msg="Starting the AI…")
    import torch
    gpu = torch.cuda.is_available()
    if gpu: torch.backends.cudnn.benchmark = True
    total = sum(max(0.1, it["b"] - it["a"]) for it in todo) * (2 if clean else 1)

    if mode == "nomusic":
        say(ev="stage", msg="Loading the music model" + (" on your graphics card" if gpu else " (no graphics card found, this will be slow)") + "…", gpu=gpu)
        D = load_dnr(job); say(ev="stage", msg="Removing the music…")
        done = 0.0
        for it in todo:
            remove_music(ff, D, it, job, done, total, job.get("overlap", 2))
            done += max(0.1, it["b"] - it["a"]); say(ev="item", key=it["key"])
        if job.get("timeline"):
            try: os.remove(todo[0]["file"])
            except Exception: pass
        say(ev="done"); return

    # ---- voice / everything else (audio-separator)
    say(ev="stage", msg="Loading the voice model" + (" on your graphics card" if gpu else " (no graphics card found, this will be slow)") + "…", gpu=gpu)
    from audio_separator.separator import Separator
    models = job["models"]; os.makedirs(models, exist_ok=True)
    done_s = [0.0]; cur = {"len": 0.0}
    class Tee:   # tqdm writes "  37%|###..." to stderr while a model runs; turn it into overall progress
        def __init__(s, real): s.real = real; s.buf = ""; s.last = 0
        def write(s, x):
            s.buf += x; m = None
            for m in re.finditer(r"(\d{1,3})%\|", s.buf): pass
            if m and time.time() - s.last > 0.5:
                s.last = time.time(); f = int(m.group(1)) / 100.0
                say(ev="prog", f=min(0.999, (done_s[0] + f * cur["len"]) / total))
            if len(s.buf) > 4000: s.buf = s.buf[-400:]
            return len(x)
        def flush(s): pass
        def isatty(s): return False
        encoding = 'utf-8'
    sys.stderr = Tee(sys.stderr)
    def sep_for(model):
        p = {"segment_size": 256, "override_model_segment_size": False, "batch_size": job.get("batch", 4), "overlap": job.get("overlap", 2), "pitch_shift": 0}
        s = Separator(output_dir=work, output_format="WAV", model_file_dir=models, use_autocast=gpu, mdxc_params=p, log_level=40)
        s.load_model(model_filename=model); return s
    def outputs(res): return [r if os.path.isabs(r) else os.path.join(work, r) for r in (res or [])]
    sep = sep_for(VOICE_MODEL); say(ev="stage", msg="Separating the voice…")
    for it in todo:
        cur["len"] = max(0.1, it["b"] - it["a"])
        if it.get("direct"): src = it["file"]
        else:
            src = os.path.join(work, "in_%s.wav" % it["key"])
            cmd = [ff, "-hide_banner", "-loglevel", "error", "-y", "-ss", "%.3f" % it["a"], "-t", "%.3f" % (it["b"] - it["a"]), "-i", it["file"],
                   "-map", "0:a:%d" % it.get("stream", 0), "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", src]
            r = subprocess.run(cmd, capture_output=True, creationflags=NOWIN)
            if r.returncode != 0 and it.get("stream", 0):
                cmd[cmd.index("0:a:%d" % it["stream"])] = "0:a:0"; r = subprocess.run(cmd, capture_output=True, creationflags=NOWIN)
            if r.returncode != 0: raise RuntimeError("Couldn't read the audio of " + os.path.basename(it["file"]) + ": " + r.stderr.decode(errors="ignore").strip()[-200:])
        res = outputs(sep.separate(src))
        voc = [f for f in res if "(vocals)" in os.path.basename(f).lower()]; oth = [f for f in res if f not in voc]
        if not voc or not oth: raise RuntimeError("The voice model gave unexpected files: " + ", ".join(os.path.basename(f) for f in res))
        os.makedirs(os.path.dirname(it["out_voice"]), exist_ok=True)
        shutil.move(voc[0], it["raw_voice"] if clean else it["out_voice"]); shutil.move(oth[0], it["out_rest"])
        for f in res[2:]:
            try: os.remove(f)
            except Exception: pass
        try: os.remove(src)
        except Exception: pass
        done_s[0] += cur["len"]
        if not clean: say(ev="item", key=it["key"])
    del sep
    if clean:
        say(ev="stage", msg="Cleaning up the voice…"); sep2, err = None, None
        for m in CLEAN_MODELS:
            try: sep2 = sep_for(m); break
            except Exception as e: err = e
        if sep2 is None: raise RuntimeError("Couldn't load the voice clean-up model: %s" % err)
        for it in todo:
            cur["len"] = max(0.1, it["b"] - it["a"])
            res = outputs(sep2.separate(it["raw_voice"]))
            def score(f):
                b = os.path.basename(f).lower()
                if "no noise" in b or "(dry)" in b or "no_noise" in b: return 0
                if "noise" in b or "(other)" in b: return 2
                return 1
            res.sort(key=score)
            if not res: raise RuntimeError("The clean-up model gave no files")
            shutil.move(res[0], it["out_voice"])
            for f in res[1:]:
                try: os.remove(f)
                except Exception: pass
            try: os.remove(it["raw_voice"])
            except Exception: pass
            done_s[0] += cur["len"]; say(ev="item", key=it["key"])
    if mode == "voice" and job.get("main_only"):
        try:
            sec = keep_main_speaker(items, job["models"])
            say(ev="stage", msg="Other voices moved to the game track: %.1f s" % sec)
        except Exception as e:
            say(ev="stage", msg="Couldn't separate the other voices (%s): voice kept as it is" % str(e)[:150])
    say(ev="done")

if __name__ == "__main__":
    try:
        run(json.load(open(sys.argv[1], encoding="utf-8")))
    except Exception as e:
        say(ev="error", msg=str(e), tb=traceback.format_exc()[-1500:]); sys.exit(1)
