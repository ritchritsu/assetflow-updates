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
# CAM++ (29 MB, 16x lighter, nearly as accurate) when there is no GPU or the big one can't be downloaded. Same input for both.
SPK_MODELS = [("Wespeaker/wespeaker-voxceleb-resnet293-LM", "voxceleb_resnet293_LM.onnx", "~114 MB"),
              ("Wespeaker/wespeaker-voxceleb-campplus-LM", "voxceleb_CAM++_LM.onnx", "~29 MB")]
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

def _spk_embed(sess, n, get, bs=None):
    """get(i) -> [T, 80] features of window i (all the same T). Batched; the batch shrinks if memory runs out."""
    import numpy as np
    iname = sess.get_inputs()[0].name; out = []; i = 0; last = 0.0
    if n == 0: return np.zeros((0, 1))
    T = len(get(0)); bs = bs or max(4, 4800 // max(1, T))
    while i < n:
        j = min(n, i + bs)
        try:
            out.append(sess.run(None, {iname: np.stack([get(t) for t in range(i, j)]).astype(np.float32)})[0])
        except Exception:
            if bs == 1: raise
            bs = max(1, bs // 2); continue
        i = j
        if time.time() - last > 1.5:
            last = time.time(); say(ev="stage", msg="Recognising voices… %d%%" % (100 * i // n))
    E = np.concatenate(out, 0).reshape(n, -1)
    return E / (np.linalg.norm(E, axis=1, keepdims=True) + 1e-9)

def _spk_decide2(E, dur, near):
    import numpy as np
    """E: unit embeddings per speech piece, dur: seconds of speech in it, near: (prev index or -1, next index or -1) within 1 s.
    Returns (other bool[], voices, med)."""
    n = len(E); rel = dur >= 1.0; weak = (dur >= 0.5) & ~rel
    base = rel if rel.sum() >= 5 else dur >= 0.5
    if base.sum() < 3: return np.zeros(n, bool), 0, 0.0
    Eb, wb = E[base], dur[base]
    c = (Eb * wb[:, None]).sum(0)
    for _ in range(8):
        c /= np.linalg.norm(c) + 1e-9; s = Eb @ c; k = s >= np.quantile(s, 0.4); c = (Eb[k] * wb[k, None]).sum(0)
    c /= np.linalg.norm(c) + 1e-9; sm = E @ c
    core = (sm >= np.quantile(sm[base], 0.4)) & base; med = float(np.median(sm[core]))
    # other voices: clusters among the clearly-different reliable pieces
    cand = np.where(base & (sm < 0.45 * med))[0]; C = np.zeros((0, E.shape[1])); voices = 0
    if len(cand) >= 2:
        X = E[cand]; K = int(min(4, max(1, len(cand) // 4)))
        rng = np.random.default_rng(0); Cs = [X[int(np.argmin(X @ c))]]
        for _ in range(K - 1):
            d = np.maximum(0, 1 - np.max(X @ np.stack(Cs).T, axis=1)); Cs.append(X[int(np.argmax(d))])
        Cc = np.stack(Cs)
        for _ in range(20):
            lab = np.argmax(X @ Cc.T, axis=1)
            Cc = np.stack([X[lab == j].mean(0) if np.any(lab == j) else Cc[j] for j in range(K)]); Cc /= np.linalg.norm(Cc, axis=1, keepdims=True) + 1e-9
        keep = [j for j in range(K) if np.sum(lab == j) >= 1 and float(Cc[j] @ c) < 0.3 * med + 0.1]
        C = Cc[keep]
        grp = []
        for j in range(len(C)):
            for gr in grp:
                if float(C[j] @ C[gr[0]]) > 0.6: gr.append(j); break
            else: grp.append([j])
        voices = len(grp)
    so = np.max(E @ C.T, axis=1) if len(C) else np.full(n, -1.0)
    other = np.zeros(n, bool)
    other |= rel & (sm < max(0.12, 0.2 * med))                              # clearly not him
    other |= rel & (sm < 0.35 * med) & (so > sm + 0.15)                       # sounds like one of the other voices
    other |= weak & (sm < 0.15 * med) & (so > np.maximum(0.35, sm + 0.25))           # short: only a voice already heard elsewhere
    other |= weak & (sm < 0.03)                                              # short but clearly not him
    for i in np.where(dur < 0.5)[0]:                                           # tiny bits follow their neighbours
        p, q = near[i]
        sides = [other[j] for j in (p, q) if j >= 0]
        other[i] = bool(sides) and all(sides)
    return other, voices, med

def _spk_vad(m16):
    """Speech pieces in the (already separated) voice track: 10 ms frames louder than the floor, joined across
    tiny gaps; a pause of 0.2 s or more ends a piece (that's where one speaker hands over to the next)."""
    import numpy as np
    nf = len(m16) // 160
    if nf < 20: return np.zeros(0, bool), []
    e = np.sqrt(np.mean(m16[:nf * 160].reshape(nf, 160) ** 2, axis=1))
    pk = float(np.percentile(e, 99)) + 1e-9; lo = float(np.percentile(e[e > pk * 1e-4], 10)) if np.any(e > pk * 1e-4) else 0.0
    thr = max(pk * 0.03, lo * 3.0); sp = e > thr
    d = np.diff(np.concatenate(([0], sp.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
    runs = []
    for a, b in zip(st, en):
        if runs and a - runs[-1][1] < 20: runs[-1][1] = b          # gap under 0.2 s: same piece
        else: runs.append([a, b])
    pieces = []
    for a, b in runs:
        if b - a < 8: continue                                     # clicks
        k = max(1, int(round((b - a) / 250.0)))                    # long talk: pieces of ~2.5 s, so a quick game line inside is seen
        for j in range(k): pieces.append((a + (b - a) * j // k, a + (b - a) * (j + 1) // k))
    return sp, pieces

def _keep_main_rules(items, models):
    """The voice track holds every voice: the streamer AND in-game characters (advisors, lords, a goblin shouting). Recognise who
    talks the most (the main speaker), then move each stretch that is clearly someone else from the voice file into the rest file,
    so the game voices follow the game volume. Decisions are made per spoken phrase (split at pauses AND where the voice changes
    without a pause), never mid-word. Very short bits (a single 'okay') can't be recognised reliably, so they follow the phrases
    around them; when unsure, it stays his."""
    import numpy as np, soundfile as sf, torch, torchaudio
    t0 = time.time(); sess, mname = speaker_model(models)
    dev = "GPU" if "CUDAExecutionProvider" in sess.get_providers() else "CPU"
    say(ev="stage", msg="Recognising whose voice is the main one…")
    data, FB, SP, P0, ENV = [], [], [], [], []
    for k, it in enumerate(items):
        v, sr = sf.read(it["out_voice"], dtype="float32", always_2d=True)
        m16 = torchaudio.functional.resample(torch.from_numpy(v.mean(axis=1)), sr, 16000)
        data.append((v, sr)); n = len(m16)
        mm = m16.numpy(); sp, pieces = _spk_vad(mm)
        nf_ = len(mm) // 160; ENV.append(np.sqrt(np.mean(mm[:nf_ * 160].reshape(nf_, 160) ** 2, axis=1)) if nf_ else np.zeros(0))
        fb = None
        if pieces:
            parts, i0, step = [], 0, 12000
            while 160 * i0 + 400 <= n:
                seg = m16[160 * i0: 160 * (i0 + step - 1) + 400]
                parts.append(torchaudio.compliance.kaldi.fbank(seg.unsqueeze(0) * 32768, num_mel_bins=80, frame_length=25, frame_shift=10,
                                                              dither=0.0, snip_edges=True, sample_frequency=16000).numpy())
                i0 += step
            fb = np.concatenate(parts, 0); sp = sp[:len(fb)]
            P0 += [(k, a, min(b, len(fb))) for a, b in pieces if min(b, len(fb)) - a >= 5]
        FB.append(fb); SP.append(sp)
    def feats(k, a, b, T=None):
        fr = np.where(SP[k][a:b])[0] + a
        if len(fr) < 5: fr = np.arange(a, b)
        x = FB[k][fr]; x = x - x.mean(axis=0, keepdims=True)
        T = T or (150 if len(x) <= 150 else 300)
        return np.tile(x, (int(np.ceil(T / len(x))), 1))[:T], len(fr) / 100.0
    def embed(pieces):
        """same-length inputs batch together on the GPU: short pieces are repeated up to 1.5 s, longer ones up to 3 s"""
        B = {150: [], 300: []}; ref, dur = [], []
        for k, a, b in pieces:
            x, d = feats(k, a, b); B[len(x)].append(x); ref.append((len(x), len(B[len(x)]) - 1)); dur.append(d)
        R = {T: _spk_embed(sess, len(L), lambda t, L=L: L[t]) for T, L in B.items() if L}
        return np.stack([R[T][j] for T, j in ref]), np.array(dur)
    if len(P0) < 6: say(ev="stage", msg="Too little speech to tell voices apart: voice kept as it is"); return 0
    E0, d0 = embed(P0)
    # who is the main voice (first look, from the phrases split at pauses)
    rel = d0 >= 1.0; base = rel if rel.sum() >= 5 else d0 >= 0.5
    c = (E0[base] * d0[base, None]).sum(0)
    for _ in range(8):
        c /= np.linalg.norm(c) + 1e-9; s0 = E0[base] @ c; kk = s0 >= np.quantile(s0, 0.4); c = (E0[base][kk] * d0[base][kk, None]).sum(0)
    c /= np.linalg.norm(c) + 1e-9; med0 = float(np.median((E0 @ c)[base]))
    # a game line right after his sentence (no pause between them) lands in the same phrase: look inside each longer phrase
    # with a sliding 1 s window and cut it where the voice stops being his for 0.6 s or more
    say(ev="stage", msg="Looking for voice changes inside phrases…")
    Wn = [(i, f) for i, (k, a, b) in enumerate(P0) if b - a >= 150 for f in range(a, b - 100 + 1, 25)]
    P = []
    if Wn:
        Ew = _spk_embed(sess, len(Wn), lambda t: feats(P0[Wn[t][0]][0], Wn[t][1], Wn[t][1] + 100, 100)[0]); sw = Ew @ c
        byp = {}
        for (i, f), s_ in zip(Wn, sw): byp.setdefault(i, []).append((f, s_))
    else: byp = {}
    for i, (k, a, b) in enumerate(P0):
        if i not in byp: P.append((k, a, b)); continue
        vo = np.zeros(b - a); vw = np.zeros(b - a)
        for f, s_ in byp[i]:
            w = np.hanning(102)[1:-1]; vw[f - a:f - a + 100] += w
            if s_ < 0.45 * med0: vo[f - a:f - a + 100] += w
        low = (vw > 0) & (vo > 0.5 * vw)
        d = np.diff(np.concatenate(([0], low.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        cuts = []
        for s1, e1 in zip(st, en):
            if e1 - s1 >= 60 and not (s1 == 0 and e1 == b - a): cuts += [s1, e1]
        en_ = ENV[k][a:b]
        def snap(x):   # cut in the quietest 10 ms within 0.3 s (between two words), not mid-word
            lo_, hi_ = max(0, x - 30), min(b - a, x + 31)
            return lo_ + int(np.argmin(en_[lo_:hi_])) if hi_ - lo_ > 1 and len(en_) >= hi_ else x
        cuts = [snap(x) for x in cuts]
        edges = [0] + sorted(set(x for x in cuts if 50 <= x <= b - a - 50)) + [b - a]
        while True:   # no slivers under 0.5 s: they can't be recognised, so a cut that makes one is dropped
            gaps = [edges[j + 1] - edges[j] for j in range(len(edges) - 1)]
            j = int(np.argmin(gaps)) if len(gaps) > 1 else -1
            if j < 0 or gaps[j] >= 50: break
            del edges[j + 1 if j + 1 < len(edges) - 1 else j]
        for x0, x1 in zip(edges[:-1], edges[1:]):
            if x1 - x0 >= 5: P.append((k, a + x0, a + x1))
    E, dur = embed(P)
    near = []
    for i, p in enumerate(P):
        q0 = i - 1 if i > 0 and P[i - 1][0] == p[0] and p[1] - P[i - 1][2] < 100 else -1
        q1 = i + 1 if i + 1 < len(P) and P[i + 1][0] == p[0] and P[i + 1][1] - p[2] < 100 else -1
        near.append((q0, q1))
    other, voices, med = _spk_decide2(E, dur, near)
    if med < 0.3:
        say(ev="stage", msg="No single main voice found (similarity %.2f): voice kept as it is" % med); return 0
    say(ev="stage", msg="Main voice found; %d other voice%s, %d of %d phrases are someone else (%s on %s, %.0f s)" % (voices, "" if voices == 1 else "s", int(other.sum()), len(P), mname.split("_")[1], dev, time.time() - t0))
    try:   # what was decided, for checking later
        cm = E[~other].mean(0); cm /= np.linalg.norm(cm) + 1e-9
        with open(os.path.join(os.path.dirname(os.path.abspath(models)), "voices_moved.txt"), "w", encoding="utf-8") as f:
            for (k, a, b), o, sv in zip(P, other, E @ cm):
                f.write("%s\t%.2f\t%.2f\t%.2f\t%s\n" % (os.path.basename(items[k]["out_voice"]), a / 100.0, b / 100.0, sv, "OTHER" if o else "main"))
    except Exception as e: say(ev="stage", msg="(couldn't save the voice log: %s)" % e)
    moved = 0.0
    for k, it in enumerate(items):
        sel = [(a, b) for (kk, a, b), o in zip(P, other) if kk == k and o]
        if not sel: continue
        v, sr = data[k]; n = len(v); r = sr / 100.0
        mask = np.ones(n, dtype=np.float32)
        for a, b in sel: mask[max(0, int((a - 5) * r)):min(n, int((b + 5) * r))] = 0.0   # the phrase plus 50 ms each side
        ramp = max(1, int(0.03 * sr)); mask = np.convolve(mask, np.ones(ramp, dtype=np.float32) / ramp, mode="same")
        x, xs = sf.read(it["out_rest"], dtype="float32", always_2d=True)
        L = min(len(x), n); m = mask[:L, None]
        x[:L] += v[:L] * (1 - m); v = v.copy(); v[:L] *= m
        info = sf.info(it["out_voice"]); sf.write(it["out_voice"] + ".tmp.wav", v, sr, subtype=info.subtype)
        info2 = sf.info(it["out_rest"]); sf.write(it["out_rest"] + ".tmp.wav", x, xs, subtype=info2.subtype if info2.subtype != "PCM_16" else "PCM_24")
        os.replace(it["out_voice"] + ".tmp.wav", it["out_voice"]); os.replace(it["out_rest"] + ".tmp.wav", it["out_rest"])
        moved += float((1 - mask).sum()) / sr
    return moved


# ---------------------------------------------------------------- "who speaks when": pyannote segmentation 3.0
# A model trained to find each speaker's turns frame by frame (17 ms) inside 10 s windows, including two people at once.
# Free download from GitHub (no account), ~6 MB. Speaker identity across windows comes from the recognition model above.
SEG_URL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2"
def seg_model(models):
    import onnxruntime as ort
    d = os.path.join(models, "pyannote-seg-3.0"); f = os.path.join(d, "model.onnx")
    if not os.path.exists(f):
        import urllib.request, tarfile, io
        say(ev="stage", msg="Downloading the who-speaks-when model (once, ~6 MB)…")
        raw = urllib.request.urlopen(urllib.request.Request(SEG_URL, headers={"User-Agent": "AssetFlow"}), timeout=120).read()
        os.makedirs(d, exist_ok=True)
        with tarfile.open(fileobj=io.BytesIO(raw), mode="r:bz2") as t:
            for m in t.getmembers():
                if m.isfile() and os.path.basename(m.name) == "model.onnx":
                    with open(f + ".part", "wb") as o: o.write(t.extractfile(m).read())
        os.replace(f + ".part", f)
    prov = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in ort.get_available_providers()]
    sess = ort.InferenceSession(f, providers=prov)
    meta = {}
    try: meta = sess.get_modelmeta().custom_metadata_map or {}
    except Exception: pass
    return sess, int(meta.get("receptive_field_shift", 270)), int(meta.get("receptive_field_size", 991))

def _seg_frames(sess, x16, win=160000, step=80000):
    """x16: mono 16 kHz. Returns list of (chunk start sample, [F, 3] bool speakers active) using the powerset classes
    {}, {1}, {2}, {3}, {1,2}, {1,3}, {2,3}."""
    import numpy as np
    n = len(x16); starts = list(range(0, max(1, n - win) + 1, step))
    if starts[-1] + win < n: starts.append(n - win if n > win else 0)
    iname = sess.get_inputs()[0].name; P = np.array([[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1]], bool)
    out = []
    for i in range(0, len(starts), 16):
        B = []
        for a in starts[i:i + 16]:
            c = x16[a:a + win]
            if len(c) < win: c = np.pad(c, (0, win - len(c)))
            B.append(c)
        y = sess.run(None, {iname: np.stack(B)[:, None, :].astype(np.float32)})[0]
        for a, yy in zip(starts[i:i + 16], y): out.append((a, P[np.argmax(yy, axis=-1)]))
    return out

def keep_main_speaker(items, models):
    try:
        return _keep_main_seg(items, models)
    except Exception as e:
        say(ev="stage", msg="Who-speaks-when model unavailable (%s): using the simpler voice check" % str(e)[:120])
        return _keep_main_rules(items, models)

def _turn_pitch(mm, fr):
    """median voice pitch (Hz) of the 10 ms frames fr of a 16 kHz track; nan if too little voiced sound"""
    import numpy as np
    idx = fr[(fr * 160 + 640) <= len(mm)]
    if len(idx) < 5: return float("nan")
    X = mm[(idx * 160)[:, None] + np.arange(640)[None, :]]
    r = np.sqrt(np.mean(X ** 2, axis=1)); X = X[r > 0.3 * np.percentile(r, 95)]
    if len(X) < 5: return float("nan")
    X = X - X.mean(axis=1, keepdims=True); S = np.fft.rfft(X, 1280, axis=1); ac = np.fft.irfft(np.abs(S) ** 2, axis=1)[:, :640]
    lo, hi = 40, 228                                                    # 70-400 Hz
    k = lo + np.argmax(ac[:, lo:hi], axis=1); ok = ac[np.arange(len(ac)), k] > 0.4 * ac[:, 0]
    return float(np.median(16000.0 / k[ok])) if ok.sum() >= 5 else float("nan")

def _seg_decide(E, dur, pitch):
    """Main voice = the biggest group (weighted by talk time). On real stream voice tracks his turns match his centre at
    0.45-0.9 and other voices at -0.05-0.33, so: someone else when clearly below his usual match, or a bit below it AND
    the pitch is far from his (a woman's voice under a man's, or the other way round)."""
    import numpy as np
    c = (E * dur[:, None]).sum(0)
    for _ in range(8):
        c /= np.linalg.norm(c) + 1e-9; s0 = E @ c; kk = s0 >= np.quantile(s0, 0.4); c = (E[kk] * dur[kk, None]).sum(0)
    c /= np.linalg.norm(c) + 1e-9; sm = E @ c
    med = float(np.median(sm[sm >= np.quantile(sm, 0.4)]))
    mine = sm >= 0.6 * med; hp = float(np.nanmedian(pitch[mine])) if np.any(mine & ~np.isnan(pitch)) else float("nan")
    r = pitch / hp if hp == hp else np.full(len(sm), 1.0)
    far = np.nan_to_num((r > 1.45) | (r < 0.69), nan=False).astype(bool)
    # a turn under 1 s of solo speech gives a shaky match: there it also needs a pitch that isn't his (or a really poor match)
    core = np.nan_to_num((r > 0.85) & (r < 1.18), nan=False).astype(bool)
    short = dur < 1.0
    other = (~short & ((sm < 0.38 * med) | ((sm < 0.55 * med) & far))) | (short & (((sm < 0.38 * med) & ~core) | (sm < 0.15 * med)))
    groups = []
    for i in np.where(other)[0]:
        for gr in groups:
            if float(E[i] @ E[gr[0]]) > 0.6: gr.append(i); break
        else: groups.append([i])
    global CEN; CEN = c
    return other, len([g for g in groups if len(g) >= 2]) or (1 if other.any() else 0), med, hp

def _cleanup_pass(sess, items, FB, MM, OTH, OVL, c, win=150, hop=50):
    """windows of 1.5 s (60 %+ speech) over what's still in his track; returns seconds added to OTH"""
    import numpy as np
    W, X, P_ = [], [], []
    for k in OTH:
        mm, fb, o10 = MM[k], FB[k], OTH[k]; nf = min(len(fb), len(mm) // 160, len(o10))
        e = np.sqrt(np.mean(mm[:nf * 160].reshape(nf, 160) ** 2, axis=1)); pk = np.percentile(e, 99) + 1e-9
        sp = (e > max(pk * 0.03, 1e-4)) & ~o10[:nf]
        for f0 in range(0, nf - win + 1, hop):
            if sp[f0:f0 + win].mean() < 0.6: continue
            fr = np.arange(f0, f0 + win)[sp[f0:f0 + win]]
            x = fb[fr] - fb[fr].mean(axis=0, keepdims=True); X.append(np.tile(x, (2, 1))[:win])
            W.append((k, f0)); P_.append(_turn_pitch(mm, fr))
    if len(W) < 20: return 0.0
    E = _spk_embed(sess, len(X), lambda t: X[t]); sm = E @ c; pitch = np.array(P_)
    med = float(np.median(sm[sm >= np.quantile(sm, 0.4)]))
    hp = float(np.nanmedian(pitch[sm >= 0.6 * med])) if np.any(sm >= 0.6 * med) else float("nan")
    r = pitch / hp if hp == hp else np.ones(len(sm))
    far = np.nan_to_num((r > 1.45) | (r < 0.69), nan=False).astype(bool)
    bad = (sm < 0.38 * med) | ((sm < 0.55 * med) & far)
    add = 0.0
    for k in OTH:
        idx = [i for i, (kk, f0) in enumerate(W) if kk == k]
        if not idx or not bad[idx].any(): continue
        n10 = len(OTH[k]); vb = np.zeros(n10); vw = np.zeros(n10); w = np.hanning(win + 2)[1:-1]
        for i in idx:
            f0 = W[i][1]; vw[f0:f0 + win] += w[:max(0, min(win, n10 - f0))]
            if bad[i]: vb[f0:f0 + win] += w[:max(0, min(win, n10 - f0))]
        new = (vw > 0) & (vb > 0.5 * vw) & ~OVL[k] & ~OTH[k]
        mm = MM[k]; nf = len(mm) // 160; env = np.sqrt(np.mean(mm[:nf * 160].reshape(nf, 160) ** 2, axis=1)) if nf else np.zeros(0)
        d = np.diff(np.concatenate(([0], new.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        for a_, b_ in zip(st, en):
            if b_ - a_ < 40: continue                                          # under 0.4 s: leave it
            def snap(x, lo, hi):                                               # cut between words, not mid-word
                lo, hi = max(0, lo), min(len(env), hi)
                return lo + int(np.argmin(env[lo:hi])) if hi - lo > 1 else x
            a2 = snap(a_, a_ - 30, a_ + 10); b2 = snap(b_, b_ - 10, b_ + 30)
            seg_ = slice(max(0, a2), min(n10, b2 + 1)); keep = OVL[k][seg_]
            OTH[k][seg_] = OTH[k][seg_] | ~keep; add += float((~keep).sum()) / 100.0
    return add

def _veto_pass(sess, OTH, FB, MM, c, plo, phi):
    """undo a move when the stretch matches him (>= 0.45), or its pitch is in his usual range and it isn't clearly someone
    else (match >= 0.1). Returns seconds kept."""
    import numpy as np
    R, X = [], []
    for k, o10 in OTH.items():
        d = np.diff(np.concatenate(([0], o10.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        mm, fb = MM[k], FB[k]
        for a, b in zip(st, en):
            b2 = min(b, len(fb), len(mm) // 160)
            if b2 - a < 5: continue
            e = np.sqrt(np.mean(mm[a * 160:b2 * 160].reshape(b2 - a, 160) ** 2, axis=1))
            fr = np.arange(a, b2)[e > 0.1 * np.percentile(e, 95)]
            p = _turn_pitch(mm, fr) if len(fr) >= 5 else float("nan")
            x = None
            if len(fr) >= 30:
                x = fb[fr] - fb[fr].mean(axis=0, keepdims=True); x = np.tile(x, (int(np.ceil(150 / len(x))), 1))[:150] if len(x) <= 150 else x[:300] if len(x) >= 300 else np.tile(x, (2, 1))[:300]
            R.append((k, a, b, p, x is not None and len(x) == 150, x is not None and len(x) == 300)); X.append(x)
    i150 = [i for i, x in enumerate(X) if x is not None and len(x) == 150]; i300 = [i for i, x in enumerate(X) if x is not None and len(x) == 300]
    S = np.full(len(X), np.nan)
    for I in (i150, i300):
        if I: S[I] = _spk_embed(sess, len(I), lambda t, I=I: X[I[t]]) @ c
    kept = 0.0
    for (k, a, b, p, _1, _2), sm in zip(R, S):
        his_pitch = p == p and plo <= p <= phi
        if (sm == sm and sm >= 0.45) or (his_pitch and (sm != sm or sm >= 0.1)):
            OTH[k][a:b] = False; kept += (b - a) / 100.0
    return kept

def _keep_main_seg(items, models):
    """1) the segmentation model marks, every 17 ms, which of up to 3 local speakers talk in each 10 s window (windows overlap by half);
    2) each local speaker's solo speech in each window is recognised (who is it?) against the main voice = whoever talks most;
    3) a moment goes to the game track only when the speaking voice is someone else AND he isn't talking at the same time.
    Overlaps (him + a game voice together) stay on his track: his words are never removed."""
    import numpy as np, soundfile as sf, torch, torchaudio
    t0 = time.time()
    seg, shift, rf = seg_model(models)
    sess, mname = speaker_model(models)
    dev = "GPU" if "CUDAExecutionProvider" in sess.get_providers() else "CPU"
    say(ev="stage", msg="Finding who speaks when…")
    data, FB, SP, CH, MM = [], [], [], [], []
    for k, it in enumerate(items):
        v, sr = sf.read(it["out_voice"], dtype="float32", always_2d=True)
        m16 = torchaudio.functional.resample(torch.from_numpy(v.mean(axis=1)), sr, 16000); mm = m16.numpy()
        data.append((v, sr)); n = len(mm); MM.append(mm)
        sp, _p = _spk_vad(mm)
        fb = None
        if n >= 16000:
            parts, i0, step = [], 0, 12000
            while 160 * i0 + 400 <= n:
                sg = m16[160 * i0: 160 * (i0 + step - 1) + 400]
                parts.append(torchaudio.compliance.kaldi.fbank(sg.unsqueeze(0) * 32768, num_mel_bins=80, frame_length=25, frame_shift=10,
                                                              dither=0.0, snip_edges=True, sample_frequency=16000).numpy())
                i0 += step
            fb = np.concatenate(parts, 0)
        FB.append(fb); SP.append(sp)
        CH.append(_seg_frames(seg, mm) if fb is not None else [])
    # local speakers -> 10 ms frames of solo speech (also loud enough to be speech)
    L = []   # (item, chunk index, local speaker, fbank frame indexes)
    for k in range(len(items)):
        fb = FB[k]
        if fb is None: continue
        for ci, (a, act) in enumerate(CH[k]):
            F = len(act); tt = (a + np.arange(F) * shift + rf / 2.0) / 160.0          # seg frame centre in 10 ms frames
            for s_ in range(3):
                solo = act[:, s_] & (act.sum(1) == 1)
                if solo.sum() < 30: continue
                fr = np.unique(np.clip(np.round(tt[solo]).astype(int), 0, len(fb) - 1))
                if len(fr) >= 30: L.append((k, ci, s_, fr))
    if len(L) < 4: say(ev="stage", msg="Too little speech to tell voices apart: voice kept as it is"); return 0
    def feat(fr):
        x = FB_k[fr]; x = x - x.mean(axis=0, keepdims=True); T = 150 if len(x) <= 150 else 300
        return np.tile(x, (int(np.ceil(T / len(x))), 1))[:T]
    B = {150: [], 300: []}; ref = []
    for k, ci, s_, fr in L:
        FB_k = FB[k]; x = feat(fr); B[len(x)].append(x); ref.append((len(x), len(B[len(x)]) - 1))
    say(ev="stage", msg="Recognising whose voice is the main one…")
    R = {T: _spk_embed(sess, len(X), lambda t, X=X: X[t]) for T, X in B.items() if X}
    E = np.stack([R[T][j] for T, j in ref]); dur = np.array([len(l[3]) / 100.0 for l in L])
    pitch = np.array([_turn_pitch(MM[k], fr) for k, ci, s_, fr in L])
    other, voices, med, hp = _seg_decide(E, dur, pitch)
    if med < 0.3:
        say(ev="stage", msg="No single main voice found (similarity %.2f): voice kept as it is" % med); return 0
    lab = {(k, ci, s_): bool(o) for (k, ci, s_, fr), o in zip(L, other)}
    say(ev="stage", msg="Main voice found; %d other voice%s, %d of %d speaker turns are someone else (%s on %s, %.0f s)" % (voices, "" if voices == 1 else "s", int(other.sum()), len(L), mname.split("_")[1], dev, time.time() - t0))
    moved = 0.0; log = []; OTH = {}; OVL = {}
    for k, it in enumerate(items):
        if FB[k] is None: continue
        n10 = len(SP[k]) if len(SP[k]) else len(FB[k])
        vo = np.zeros(n10); vm = np.zeros(n10); ov = np.zeros(n10, bool)
        for ci, (a, act) in enumerate(CH[k]):
            F = len(act); tt = np.clip(np.round((a + np.arange(F) * shift + rf / 2.0) / 160.0).astype(int), 0, n10 - 1)
            for f in range(F):
                on = np.where(act[f])[0]
                if not len(on): continue
                L_ = [lab.get((k, ci, s_)) for s_ in on]
                if any(l_ is False for l_ in L_):
                    vm[tt[f]] += 1                                   # he is talking (maybe with someone else): keep
                    if len(on) > 1: ov[tt[f]] = True                 # two voices at once, one of them his
                elif any(l_ is True for l_ in L_): vo[tt[f]] += 1    # only someone else
                # too little of this voice in this window to judge: no vote (the overlapping window decides)
        for arr in (vo, vm):   # fill the 10 ms grid between 17 ms seg frames
            nz = np.where(arr > 0)[0]
            if len(nz): arr[:] = np.interp(np.arange(n10), nz, arr[nz], left=0, right=0) * (np.convolve(arr > 0, np.ones(3), "same") > 0)
        ov = np.convolve(ov, np.ones(3), "same") > 0
        oth = (vo > vm) & (vo > 0)
        d = np.diff(np.concatenate(([0], oth.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        runs = []
        for a_, b_ in zip(st, en):   # join pieces of the same line across short gaps between words (if he isn't talking there)
            if runs and a_ - runs[-1][1] <= 40 and vm[runs[-1][1]:a_].max(initial=0) == 0: runs[-1][1] = b_
            else: runs.append([a_, b_])
        o10 = np.zeros(n10, bool)
        for a_, b_ in runs:
            if b_ - a_ >= 30: o10[max(0, a_ - 2):b_ + 2] = True                            # under 0.3 s: leave it
        OTH[k] = o10; OVL[k] = ov
    # second look: the who-speaks-when model sometimes files a game voice under his name (it lumps two similar-sounding
    # voices together inside a 10 s window). Check what's left in his track with a sliding 1.5 s window: a stretch that
    # doesn't sound like him at all, or sounds unlike him AND has a very different pitch, goes too (unless he talks over it).
    try:
        add = _cleanup_pass(sess, items, FB, MM, OTH, OVL, CEN)
        say(ev="stage", msg="Second check: %.1f s more of other voices found" % add)
    except Exception as e:
        say(ev="stage", msg="(second check skipped: %s)" % str(e)[:100])
    # last safety net, on every stretch about to move: if it sounds like him (good match), or has his normal pitch and isn't a
    # clearly different voice, it stays. His words matter more than catching every last game line.
    try:
        mine = np.array([not o for o in other]); pp = pitch[mine & ~np.isnan(pitch)]
        plo, phi = (float(np.percentile(pp, 5)), float(np.percentile(pp, 95))) if len(pp) >= 10 else (hp * 0.8, hp * 1.3)
        kept = _veto_pass(sess, OTH, FB, MM, CEN, plo, phi)
        if kept: say(ev="stage", msg="Safety check: %.1f s kept with him (sounded like him)" % kept)
    except Exception as e:
        say(ev="stage", msg="(safety check skipped: %s)" % str(e)[:100])
    for k, it in enumerate(items):
        if k not in OTH or not OTH[k].any(): continue
        v, sr = data[k]; o10 = OTH[k]
        d = np.diff(np.concatenate(([0], o10.astype(np.int8), [0]))); st, en = np.where(d == 1)[0], np.where(d == -1)[0]
        n = len(v); r = sr / 100.0; mask = np.ones(n, dtype=np.float32)
        for a_, b_ in zip(st, en):
            mask[max(0, int(a_ * r)):min(n, int(b_ * r))] = 0.0; log.append((os.path.basename(it["out_voice"]), a_ / 100.0, b_ / 100.0))
        ramp = max(1, int(0.02 * sr)); mask = np.convolve(mask, np.ones(ramp, dtype=np.float32) / ramp, mode="same")
        x, xs = sf.read(it["out_rest"], dtype="float32", always_2d=True)
        Ln = min(len(x), n); m = mask[:Ln, None]
        x[:Ln] += v[:Ln] * (1 - m); v = v.copy(); v[:Ln] *= m
        info = sf.info(it["out_voice"]); sf.write(it["out_voice"] + ".tmp.wav", v, sr, subtype=info.subtype)
        info2 = sf.info(it["out_rest"]); sf.write(it["out_rest"] + ".tmp.wav", x, xs, subtype=info2.subtype if info2.subtype != "PCM_16" else "PCM_24")
        os.replace(it["out_voice"] + ".tmp.wav", it["out_voice"]); os.replace(it["out_rest"] + ".tmp.wav", it["out_rest"])
        moved += float((1 - mask).sum()) / sr
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(models)), "voices_moved.txt"), "w", encoding="utf-8") as f:
            f.write("# who-speaks-when model; turns: %d, other: %d, median match %.2f, his pitch %.0f Hz\n" % (len(L), int(other.sum()), med, hp))
            for (k, ci, s_, fr), o, e, pc_ in zip(L, other, E, np.nan_to_num(pitch)):
                f.write("turn\t%s\t%.2f\t%.2f\t%.1fs\tsim %.2f\tpitch %.0f\t%s\n" % (os.path.basename(items[k]["out_voice"]), fr[0] / 100.0, fr[-1] / 100.0, len(fr) / 100.0, float(e @ CEN), pc_, "OTHER" if o else "main"))
            for nm, a_, b_ in log: f.write("moved\t%s\t%.2f\t%.2f\n" % (nm, a_, b_))
    except Exception as e: say(ev="stage", msg="(couldn't save the voice log: %s)" % e)
    return moved

def run(job):
    ff = job["ffmpeg"]
    os.environ["PATH"] = os.path.dirname(ff) + os.pathsep + os.environ.get("PATH", "")   # audio-separator looks for ffmpeg on PATH
    work = job["work"]; os.makedirs(work, exist_ok=True)
    mode = job.get("mode", "voice"); clean = mode == "voice" and job.get("clean")
    items = job["items"]
    if job.get("timeline"):
        tl = job["timeline"]; src = os.path.join(work, "timeline_%s.wav" % tl["key"])
        outs_there = all((os.path.exists(it["out_rest"]) and (mode == "nomusic" or os.path.exists(it["out_voice"])))
                         or any(os.path.exists(it.get(k_) or "\0") for k_ in ("base_voice", "prev_voice")) for it in items)
        if not outs_there and not os.path.exists(src):
            say(ev="stage", msg="Putting the sequence audio into one file…"); render_timeline(ff, tl, src)
        for it in items: it["file"] = src; it["direct"] = True; it["a"] = 0.0; it["b"] = tl["total"]
    def have(it): return os.path.exists(it["out_rest"]) and (mode == "nomusic" or os.path.exists(it["out_voice"]))
    main_only = mode == "voice" and job.get("main_only")
    reused = []
    if main_only:   # the plain separation was saved before: only the (fast) main-voice step runs again, no AI separation
        for it in items:
            if have(it): continue
            for v_, r_ in ((it.get("base_voice"), it.get("base_rest")), (it.get("prev_voice"), it.get("prev_rest"))):
                if v_ and r_ and os.path.exists(v_) and os.path.exists(r_):
                    shutil.copyfile(v_, it["out_voice"] + ".part"); shutil.copyfile(r_, it["out_rest"] + ".part")
                    os.replace(it["out_voice"] + ".part", it["out_voice"]); os.replace(it["out_rest"] + ".part", it["out_rest"])
                    reused.append(it); break
    todo = [it for it in items if not have(it)]
    for it in items:
        if it not in todo and it not in reused: say(ev="item", key=it["key"], cached=True)
    def main_step(L):
        if not (main_only and L): return
        try:
            sec = keep_main_speaker(L, job["models"])
            say(ev="stage", msg="Other voices moved to the game track: %.1f s" % sec)
        except Exception as e:
            say(ev="stage", msg="Couldn't separate the other voices (%s): voice kept as it is" % str(e)[:150])
    if not todo:
        main_step(reused); say(ev="done"); return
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
    sep = sep_for(job.get("model_file") or VOICE_MODEL); say(ev="stage", msg="Separating the voice…")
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
        if len(oth) > 1:   # Demucs: drums + bass + other (+ guitar, piano) together = everything but the voice
            import numpy as np, soundfile as sf
            acc, sr_ = None, SR
            for f in oth:
                x, sr_ = sf.read(f, dtype="float32", always_2d=True)
                if acc is None: acc = x.copy()
                else: n_ = min(len(acc), len(x)); acc = acc[:n_] + x[:n_]
            mixf = os.path.join(work, "mix_%s.wav" % it["key"]); sf.write(mixf, np.clip(acc, -1.0, 1.0), sr_, subtype="PCM_16")
            for f in oth:
                try: os.remove(f)
                except Exception: pass
            oth = [mixf]; res = voc[:1] + oth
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
    if main_only:   # keep the plain separation, so a later change to the main-voice step needs no AI re-run
        for it in todo:
            if it.get("base_voice") and not os.path.exists(it["base_voice"]):
                try: shutil.copyfile(it["out_voice"], it["base_voice"]); shutil.copyfile(it["out_rest"], it["base_rest"])
                except Exception: pass
    main_step(todo + reused)
    say(ev="done")

if __name__ == "__main__":
    try:
        run(json.load(open(sys.argv[1], encoding="utf-8")))
    except Exception as e:
        say(ev="error", msg=str(e), tb=traceback.format_exc()[-1500:]); sys.exit(1)
