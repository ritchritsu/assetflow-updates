/* Premiere-ready downloads.
   YouTube's H.264 comes with long, irregular keyframe gaps and B-frames. Premiere's decoder (especially with hardware decoding on)
   smears and blocks on some of those files while it plays or scrubs, even though the file itself is fine (ffmpeg decodes it cleanly).
   So every downloaded video is re-encoded once, right after the download: H.264, a keyframe every second, no B-frames,
   48 kHz audio. On an NVIDIA card this takes seconds (NVENC); otherwise the CPU does it. The file keeps its name.
   Files that are already Premiere-ready (tagged "AssetFlow-edit") are left alone. */
(function(){
"use strict";
let fs, path, cp; try { fs = require("fs"); path = require("path"); cp = require("child_process"); } catch (e) { return; }
const LSK = "af_dl_edit", on = () => { try { return localStorage.getItem(LSK) !== "0"; } catch (e) { return true; } };
const VID = /\.(mp4|mkv|webm|mov)$/i, PART = /\.f\d+\.[a-z0-9]+$/i;
function extDir(){ try { const raw = (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath("extension")) || "";
    if (raw) { const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } } catch (e) {}
  try { return path.dirname(decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, "$1")); } catch (e) { return ""; } }
const ffmpeg = () => { for (const p of [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")]) { try { if (fs.existsSync(p)) return p; } catch (e) {} } return "ffmpeg"; };
function say(t){ const pre = document.getElementById("dl-log"); if (!pre) return; pre.textContent += "🎞 " + t + "\n"; pre.scrollTop = pre.scrollHeight; }
function status(t){ const c = document.getElementById("afdl-card"), r = document.getElementById("afdl-rate"), n = document.getElementById("afdl-name");
  if (!c || !r) return; c.style.display = t ? "" : "none"; if (t) { r.textContent = t; if (n) n.textContent = "Making it Premiere-ready…"; } }

/* ---------- the toggle (under the MP4 toggle) ---------- */
function addToggle(){ try { if (document.getElementById("dl-toggle-edit")) return true; const mp4 = document.getElementById("dl-toggle-mp4"); if (!mp4) return false;
  let row = mp4; for (let i = 0; i < 4 && row.parentNode && row.parentNode.parentNode; i++) { row = row.parentNode; if (row.tagName === "LABEL" || /row|toggle/i.test(row.className || "")) break; }
  if (!row.parentNode) return true;
  const d = document.createElement("label"); d.style.cssText = "display:flex;align-items:center;gap:8px;margin:6px 0 2px;font-size:11px;color:var(--text2,#bbb);cursor:pointer";
  d.innerHTML = '<input type="checkbox" id="dl-toggle-edit" style="accent-color:var(--accent,#4d9eff)"><span>Premiere-ready video <span style="color:var(--text3,#888)">(fixes glitchy, blocky playback — re-encodes once after download)</span></span>';
  row.parentNode.insertBefore(d, row.nextSibling); const cb = d.querySelector("input"); cb.checked = on();
  cb.onchange = () => { try { localStorage.setItem(LSK, cb.checked ? "1" : "0"); } catch (e) {} }; return true; } catch (e) { return true; } }

/* ---------- which finished files to fix: read them off the download log ---------- */
const finals = new Set(); let wantBin = false, seen = 0;
function scan(t){ if (t.length < seen) seen = 0; const nw = t.slice(seen); seen = t.length; if (!nw || !on()) return;
  nw.split("\n").forEach(l => { let m;
    if (/^🎞/.test(l)) return;
    if ((m = /\[Merger\] Merging formats into "(.+)"/.exec(l))) finals.add(m[1].trim());
    else if ((m = /\[MoveFiles\] Moving file "(.+)" to "(.+)"/.exec(l))) { finals.delete(m[1].trim()); if (VID.test(m[2])) finals.add(m[2].trim()); }
    else if ((m = /\[download\] Destination: (.+)$/.exec(l))) { const f = m[1].trim(); if (VID.test(f) && !PART.test(f)) finals.add(f); }
    else if ((m = /\[download\] (.+) has already been downloaded/.exec(l))) { const f = m[1].trim(); if (VID.test(f) && !PART.test(f)) finals.add(f); }
    if (/^Done! \d+ playlist|Download complete|Playlist \d+ (done|failed)/i.test(l.trim()) && finals.size) setTimeout(run, 1500); }); }
function watch(){ const pre = document.getElementById("dl-log"); if (!pre || pre._afEdit) return !!pre; pre._afEdit = 1;
  new MutationObserver(() => scan(pre.textContent)).observe(pre, { childList: true, characterData: true, subtree: true }); return true; }

/* ---------- the bin import waits for the fixed file ---------- */
function wrapImport(){ const orig = window._afImportFileToBin; if (typeof orig !== "function" || orig._afEdit) return !!orig;
  const w = function(p){ if (on() && VID.test(String(p).replace(/\.part$/i, ""))) { wantBin = true; return; } return orig.apply(this, arguments); };
  w._afEdit = 1; w._orig = orig; window._afImportFileToBin = w; return true; }

/* ---------- the re-encode ---------- */
let gpu = null;   // NVENC works on this PC? (tested once)
function probe(file){ return new Promise(res => { let err = ""; const p = cp.spawn(ffmpeg(), ["-hide_banner", "-i", file], { windowsHide: true });
  p.stderr.on("data", d => err += d); p.on("error", () => res(null)); p.on("close", () => {
    const du = /Duration: (\d+):(\d+):([\d.]+)/.exec(err), fps = /, ([\d.]+) fps/.exec(err), v = /Stream #\S+: Video: (\w+)/.exec(err);
    res({ dur: du ? +du[1] * 3600 + +du[2] * 60 + +du[3] : 0, fps: fps ? +fps[1] : 30, vcodec: v ? v[1] : "", audio: /Stream #\S+: Audio:/.test(err), done: /comment\s*:\s*AssetFlow-edit/i.test(err) }); }); }); }
function encode(file, tmp, info, useGpu, onProg){ return new Promise(res => {
  const g = String(Math.max(1, Math.round(info.fps || 30)));
  const v = useGpu ? ["-c:v", "h264_nvenc", "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", "18", "-b:v", "0", "-g", g, "-bf", "0", "-forced-idr", "1"]
                   : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-g", g, "-keyint_min", g, "-sc_threshold", "0", "-bf", "0"];
  const a = info.audio ? ["-map", "0:a:0", "-c:a", "aac", "-b:a", "256k", "-ar", "48000"] : [];
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-map", "0:v:0"].concat(a, v, ["-pix_fmt", "yuv420p", "-movflags", "+faststart", "-metadata", "comment=AssetFlow-edit", "-progress", "pipe:1", "-nostats", tmp]);
  let err = "", buf = ""; const p = cp.spawn(ffmpeg(), args, { windowsHide: true });
  p.stdout.on("data", d => { buf += d; let m, last = null; const re = /out_time_us=(\d+)/g; while ((m = re.exec(buf))) last = m[1]; if (last && info.dur) onProg(Math.min(1, +last / 1e6 / info.dur)); if (buf.length > 4000) buf = buf.slice(-400); });
  p.stderr.on("data", d => { err += d; if (err.length > 4000) err = err.slice(-4000); });
  p.on("error", e => res({ ok: false, err: e.message })); p.on("close", c => res({ ok: c === 0, err: err.trim().split(/\r?\n/).pop() || "" })); }); }
let busy = false;
async function run(){ if (busy) return; busy = true;
  try { while (finals.size) { const file = finals.values().next().value; finals.delete(file);
      if (!fs.existsSync(file)) continue;
      const info = await probe(file); if (!info || !info.dur) { say("Couldn't read " + path.basename(file) + " — left as downloaded"); continue; }
      if (info.done) continue;
      const out = file.replace(/\.(mkv|webm|mov)$/i, ".mp4"), tmp = out.replace(/\.mp4$/i, ".premiere-tmp.mp4"), t0 = Date.now();
      say("Making " + path.basename(out) + " Premiere-ready…");
      const prog = f => status(Math.round(f * 100) + "%  ·  " + path.basename(out));
      let r = null;
      if (gpu !== false) { r = await encode(file, tmp, info, true, prog); if (gpu === null) gpu = r.ok; }
      if (!r || !r.ok) r = await encode(file, tmp, info, false, prog);
      const after = r.ok ? await probe(tmp) : null;
      if (!r.ok || !after || Math.abs(after.dur - info.dur) > 1.0) { try { fs.unlinkSync(tmp); } catch (e) {} say("✗ Couldn't re-encode " + path.basename(file) + (r.err ? " (" + r.err + ")" : "") + " — the original is kept"); continue; }
      try { fs.unlinkSync(file); } catch (e) {}
      try { if (fs.existsSync(out)) fs.unlinkSync(out); fs.renameSync(tmp, out); } catch (e) { say("✗ Re-encoded but couldn't rename: " + e.message + " (kept as " + path.basename(tmp) + ")"); continue; }
      say("✓ Premiere-ready (" + (gpu ? "graphics card" : "CPU") + ", " + Math.round((Date.now() - t0) / 1000) + " s): " + path.basename(out));
      const bin = document.getElementById("dl-toggle-bin"), imp = window._afImportFileToBin && (window._afImportFileToBin._orig || window._afImportFileToBin);
      if ((wantBin || (bin && bin.checked)) && typeof imp === "function") { try { imp(out); } catch (e) {} } } }
  finally { busy = false; status(""); } }
window._afMakePremiereReady = f => { finals.add(f); run(); };   // for a file that was downloaded before this existed
let n = 0; (function boot(){ const a = addToggle(), b = watch(), c = wrapImport(); if (!(a && b && c) && n++ < 40) setTimeout(boot, 500); })();
})();
