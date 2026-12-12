"""AssetFlow vocal remover (UVR-style) for ONE file: a video or audio file on disk, e.g. a fresh download.

Uses the private Python that the Isolate voice page sets up (%LOCALAPPDATA%\\AssetFlow\\voice) and open-source models:
  roformer  BS-RoFormer (viperx 1297) via audio-separator      -> voice / no voice           (best quality)
  mdx       MDX-Net Kim Vocal 2 (ONNX) via audio-separator      -> voice / no voice           (faster, lighter)
  demucs4   Demucs v4 htdemucs_ft via audio-separator           -> vocals, drums, bass, other
  demucs6   Demucs v4 htdemucs_6s via audio-separator           -> vocals, drums, bass, guitar, piano, other
  dnr       BandIt Plus (speech / music / effects), af_voice.py -> no music (voice + sounds) / music only
Job (JSON file, argv[1]):
  ffmpeg, models, work, msst, dnr_config, dnr_weights   paths (same as af_voice.py)
  file        the input file          out_dir   where results go       base   output name start
  model       see above               want      list of stems to save: voice, novoice, nomusic, music, drums, bass, other, guitar, piano
  fmt         wav | flac | mp3        gpu       false = processor only  clean  true = remove noise from the voice
  sample      true = only 30 s from the middle (quick test)
  video_stem  stem to put back into a copy of the video ("" = none); written as "<base> (<label>).mp4"
Progress: JSON lines on stdout {"ev": "stage"|"prog"|"done"|"error", ...}; "done" carries files=[{stem, path}] and video.
"""
import json, os, sys, re, time, shutil, subprocess, traceback

def say(**k):
    sys.stdout.write(json.dumps(k) + "\n"); sys.stdout.flush()

SR = 44100
NOWIN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
MODELS = {"roformer": "model_bs_roformer_ep_317_sdr_12.9755.ckpt", "mdx": "Kim_Vocal_2.onnx",
          "demucs4": "htdemucs_ft.yaml", "demucs6": "htdemucs_6s.yaml"}
CLEAN_MODELS = ["denoise_mel_band_roformer_aufr33_sdr_27.9959.ckpt", "UVR-DeNoise.pth"]
LABEL = {"voice": "voice track", "novoice": "music track", "nomusic": "no music", "music": "music only",
         "drums": "drums", "bass": "bass", "other": "other", "guitar": "guitar", "piano": "piano"}
AUDIO_EXT = {"wav": ("pcm_s16le", []), "flac": ("flac", []), "mp3": ("libmp3lame", ["-b:a", "320k"])}

def stem_of(fname):
    """'in_ab12_(Vocals)_model.wav' -> 'voice'; Instrumental -> 'novoice'; Demucs names lower-cased"""
    m = re.search(r"_\(([^()]+)\)", os.path.basename(fname))
    s = (m.group(1) if m else "").strip().lower()
    if s in ("vocals", "vocal", "voice"): return "voice"
    if s in ("instrumental", "inst", "no vocals", "no_vocals", "other_vocals"): return "novoice"
    return s

def probe(ff, f):
    r = subprocess.run([ff, "-hide_banner", "-i", f], capture_output=True, creationflags=NOWIN)
    e = r.stderr.decode(errors="ignore")
    d = re.search(r"Duration: (\d+):(\d+):([\d.]+)", e)
    return {"dur": (int(d.group(1)) * 3600 + int(d.group(2)) * 60 + float(d.group(3))) if d else 0.0,
            "video": bool(re.search(r"Stream #\S+.*: Video: (?!mjpeg|png)", e)), "audio": bool(re.search(r"Stream #\S+.*: Audio:", e))}

def free_name(p):
    if not os.path.exists(p): return p
    b, x = os.path.splitext(p); i = 2
    while os.path.exists("%s %d%s" % (b, i, x)): i += 1
    return "%s %d%s" % (b, i, x)

def ffrun(cmd, what):
    r = subprocess.run(cmd, capture_output=True, creationflags=NOWIN)
    if r.returncode != 0: raise RuntimeError(what + ": " + r.stderr.decode(errors="ignore").strip()[-200:])

def mix(files, dst):
    """sum several stems into one file (e.g. Demucs drums + bass + other = everything but the voice)"""
    import numpy as np, soundfile as sf
    acc = None
    for f in files:
        x, sr = sf.read(f, dtype="float32", always_2d=True)
        if acc is None: acc = x.copy()
        else:
            n = min(len(acc), len(x)); acc = acc[:n] + x[:n]
    sf.write(dst, np.clip(acc, -1.0, 1.0), sr, subtype="PCM_16")

def run(job):
    ff = job["ffmpeg"]; t0 = time.time()
    os.environ["PATH"] = os.path.dirname(ff) + os.pathsep + os.environ.get("PATH", "")
    if job.get("gpu") is False: os.environ["CUDA_VISIBLE_DEVICES"] = ""     # must be set before torch loads
    work = job["work"]; os.makedirs(work, exist_ok=True)
    src = job["file"]; model = job.get("model", "roformer"); want = list(job.get("want") or ["voice"]); fmt = (job.get("fmt") or "wav").lower()
    if fmt not in AUDIO_EXT: fmt = "wav"
    if not os.path.exists(src): raise RuntimeError("The file isn't there any more: " + src)
    info = probe(ff, src)
    if not info["audio"]: raise RuntimeError("This file has no sound.")
    key = "%x" % (abs(hash((src, time.time()))) % (1 << 40))
    wav = os.path.join(work, "in_%s.wav" % key)
    say(ev="stage", msg="Reading the sound…")
    cut = []
    if job.get("sample") and info["dur"] > 40: cut = ["-ss", "%.2f" % max(0, info["dur"] / 2 - 15), "-t", "30"]
    ffrun([ff, "-hide_banner", "-loglevel", "error", "-y"] + cut + ["-i", src, "-map", "0:a:0", "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", wav], "Couldn't read the sound")
    dur = (30.0 if cut else info["dur"]) or 1.0
    tmp = []   # work files to delete at the end
    stems = {}  # stem -> wav path in work
    try:
        say(ev="stage", msg="Starting the AI…")
        import torch
        gpu = torch.cuda.is_available()
        if gpu: torch.backends.cudnn.benchmark = True
        where = " on your graphics card" if gpu else (" on the processor (slower)" if job.get("gpu") is False else " (no graphics card found, this will be slow)")
        if model == "dnr":
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import af_voice as V
            say(ev="stage", msg="Loading the music model" + where + "…", gpu=gpu)
            D = V.load_dnr(job)
            out = os.path.join(work, "nm_%s.wav" % key); tmp.append(out)
            say(ev="stage", msg="Removing the music…")
            V.remove_music(ff, D, {"file": wav, "direct": True, "a": 0.0, "b": dur, "out_rest": out}, job, 0.0, dur, job.get("overlap", 2))
            stems["nomusic"] = out
            if "music" in want:
                import numpy as np, soundfile as sf
                a, sr = sf.read(wav, dtype="float32", always_2d=True); b, _ = sf.read(out, dtype="float32", always_2d=True); n = min(len(a), len(b))
                mu = os.path.join(work, "mu_%s.wav" % key); sf.write(mu, np.clip(a[:n] - b[:n], -1, 1), sr, subtype="PCM_16"); stems["music"] = mu; tmp.append(mu)
            del D
        else:
            from audio_separator.separator import Separator
            models = job["models"]; os.makedirs(models, exist_ok=True)
            done_s = [0.0]; cur = {"len": dur}; total = [dur * (2 if job.get("clean") and "voice" in want else 1)]
            class Tee:   # tqdm progress on stderr -> overall progress
                def __init__(s, real): s.real = real; s.buf = ""; s.last = 0
                def write(s, x):
                    s.buf += x; m = None
                    for m in re.finditer(r"(\d{1,3})%\|", s.buf): pass
                    if m and time.time() - s.last > 0.5:
                        s.last = time.time(); f = int(m.group(1)) / 100.0
                        say(ev="prog", f=min(0.999, (done_s[0] + f * cur["len"]) / total[0]))
                    if len(s.buf) > 4000: s.buf = s.buf[-400:]
                    return len(x)
                def flush(s): pass
                def isatty(s): return False
                encoding = "utf-8"
            sys.stderr = Tee(sys.stderr)
            def sep_for(name):
                p = {"segment_size": 256, "override_model_segment_size": False, "batch_size": job.get("batch", 4), "overlap": job.get("overlap", 2), "pitch_shift": 0}
                s = Separator(output_dir=work, output_format="WAV", model_file_dir=models, use_autocast=gpu, mdxc_params=p, log_level=40,
                              demucs_params={"segment_size": "Default", "shifts": 1 if not job.get("hq") else 2, "overlap": 0.25, "segments_enabled": True})
                s.load_model(model_filename=name); return s
            outs = lambda res: [r if os.path.isabs(r) else os.path.join(work, r) for r in (res or [])]
            name = job.get("model_file") or MODELS.get(model) or MODELS["roformer"]
            say(ev="stage", msg="Loading the model" + where + " (first time downloads it)…", gpu=gpu)
            sep = sep_for(name)
            say(ev="stage", msg="Separating…")
            res = outs(sep.separate(wav)); tmp.extend(res)
            for f in res: stems.setdefault(stem_of(f), f)
            del sep
            if "voice" not in stems: raise RuntimeError("The model gave unexpected files: " + ", ".join(os.path.basename(f) for f in res))
            if "novoice" not in stems and "novoice" in want:   # Demucs: everything but the voice = all other stems together
                rest = [f for s, f in stems.items() if s != "voice"]
                if rest:
                    nv = os.path.join(work, "nv_%s.wav" % key); mix(rest, nv); stems["novoice"] = nv; tmp.append(nv)
            done_s[0] += dur
            if job.get("clean") and "voice" in want:
                say(ev="stage", msg="Cleaning up the voice…"); sep2, err = None, None
                for m in CLEAN_MODELS:
                    try: sep2 = sep_for(m); break
                    except Exception as e: err = e
                if sep2 is None: raise RuntimeError("Couldn't load the voice clean-up model: %s" % err)
                r2 = outs(sep2.separate(stems["voice"])); tmp.extend(r2)
                def score(f):
                    b = os.path.basename(f).lower()
                    if "no noise" in b or "(dry)" in b or "no_noise" in b: return 0
                    if "noise" in b or "(other)" in b: return 2
                    return 1
                r2.sort(key=score)
                if r2: stems["voice"] = r2[0]
        # ---- write what was asked for
        say(ev="stage", msg="Saving…"); say(ev="prog", f=0.999)
        out_dir = job.get("out_dir") or os.path.dirname(src); os.makedirs(out_dir, exist_ok=True)
        base = job.get("base") or os.path.splitext(os.path.basename(src))[0]
        if cut: base += " (30 s test)"
        files = []
        codec, extra = AUDIO_EXT[fmt]
        for s in want:
            if s not in stems: continue
            dst = free_name(os.path.join(out_dir, "%s (%s).%s" % (base, LABEL.get(s, s), fmt)))
            ffrun([ff, "-hide_banner", "-loglevel", "error", "-y", "-i", stems[s], "-c:a", codec] + extra + [dst], "Couldn't save " + LABEL.get(s, s))
            files.append({"stem": s, "path": dst})
        vid = ""
        vs = job.get("video_stem") or ""
        if vs and vs in stems and info["video"] and not cut:
            say(ev="stage", msg="Making the video copy…")
            vid = free_name(os.path.join(out_dir, "%s (%s).mp4" % (base, LABEL.get(vs, vs))))
            r = subprocess.run([ff, "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-i", stems[vs], "-map", "0:v:0", "-map", "1:a:0",
                                "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", vid], capture_output=True, creationflags=NOWIN)
            if r.returncode != 0:   # the video codec doesn't fit in MP4: re-encode it
                r = subprocess.run([ff, "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-i", stems[vs], "-map", "0:v:0", "-map", "1:a:0",
                                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", vid], capture_output=True, creationflags=NOWIN)
            if r.returncode != 0:
                try: os.remove(vid)
                except Exception: pass
                say(ev="stage", msg="Couldn't make the video copy: " + r.stderr.decode(errors="ignore").strip()[-150:]); vid = ""
        if not files and not vid: raise RuntimeError("Nothing came out. Try another model in Advanced.")
        say(ev="done", files=files, video=vid, secs=round(time.time() - t0, 1), dur=round(dur, 1))
    finally:
        for f in tmp + [wav]:
            try:
                if f and os.path.exists(f) and os.path.dirname(os.path.abspath(f)) == os.path.abspath(work): os.remove(f)
            except Exception: pass

if __name__ == "__main__":
    try:
        run(json.load(open(sys.argv[1], encoding="utf-8")))
    except Exception as e:
        say(ev="error", msg=str(e), tb=traceback.format_exc()[-1500:]); sys.exit(1)
