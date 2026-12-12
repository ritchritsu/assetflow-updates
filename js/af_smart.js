/* AssetFlow v95
   1) Downloads: each finished YouTube download goes straight into your Premiere project, in the Video, Music or Sound FX bin
      (audio shorter than your "music is longer than" setting counts as a sound effect). Nothing is put on the timeline.
   2) Search by what's in the file: every sound effect and song gets "sound tags" in the background (YAMNet: explosion, whoosh,
      piano, crowd, laughter…, af_sounds.py in the same WSL Python as the music analysis). Search also looks at those tags and at
      the music's mood / genre / theme tags, word by word, so "sad piano" or "explosion" finds files whose names don't say so.
      New files are tagged automatically after each scan. Tags live in %LOCALAPPDATA%\AssetFlow\af_words.json (never next to your files). */
(function(){
"use strict";
let fs, path, cp, os; try { fs = require("fs"); path = require("path"); cp = require("child_process"); os = require("os"); } catch (e) { return; }
const blog = m => { try { window._afBootLog && _afBootLog("Smart: " + m); } catch (e) {} };
const $ = id => document.getElementById(id);
const AUD = /\.(mp3|m4a|aac|flac|wav|ogg|opus|wma|aif|aiff)$/i, VID = /\.(mp4|mov|mkv|webm|m4v|avi)$/i;
const AF = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "AssetFlow");
function extDir(){ try { const raw = window.__adobe_cep__.getSystemPath("extension"); const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } catch (e) { return typeof __dirname === "string" ? __dirname : ""; } }
function ffmpeg(){ const d = extDir(), f = path.join(d, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"); try { if (fs.existsSync(f)) return f; } catch (e) {} return "ffmpeg"; }

/* ================= 1) finished downloads -> Premiere bin ================= */
const PEND = new Map();   // file name without extension -> { t0, dir, base, mode, last }
let pollT = 0;
const dlLog = (m, cls) => { const el = $("dl-log"); if (!el) return; el.textContent += (cls === "ok" ? "✓ " : cls === "warn" ? "⚠ " : "") + m + "\n"; el.scrollTop = el.scrollHeight; };
function stem(p){ return String(p).trim().replace(/^"+|"+$/g, "").replace(/\.part$/i, "").replace(/\.ytdl$/i, "").replace(/\.temp(\.\w+)$/i, "$1").replace(/\.f\d+(-\d+)?(\.\w+)$/i, "$2").replace(/\.\w{2,5}$/, ""); }
function wantFinal(name, mode){ return mode === "video" ? /\.(mp4|mov|mkv|webm|m4v)$/i.test(name) : mode === "mp3" ? /\.mp3$/i.test(name) : (AUD.test(name) || /\.webm$/i.test(name)); }
function modeNow(file){ const v = $("dl-toggle-mp4"), k = $("dl-keep-orig"); if (file && /\.mp4$/i.test(file) && !/\.f\d+(-\d+)?\.mp4$/i.test(file)) return "video";
  return v && v.checked ? "video" : (k && k.checked ? "keep" : "mp3"); }
function importToBin(file){ if (!file) return; const s = stem(file); if (PEND.has(s)) return;
  PEND.set(s, { t0: Date.now(), dir: path.dirname(s), base: path.basename(s), mode: modeNow(file), last: null }); if (!pollT) pollT = setTimeout(poll, 2500); }
function sizeOf(f){ try { const st = fs.statSync(f); return st.size + ":" + Math.round(st.mtimeMs); } catch (e) { return null; } }
function poll(){ pollT = 0; const now = Date.now();
  for (const [k, p] of [...PEND]) {
    if (now - p.t0 > 3 * 3600e3) { PEND.delete(k); continue; }
    let names = []; try { names = fs.readdirSync(p.dir).filter(n => n.startsWith(p.base + ".")); } catch (e) { continue; }
    const fin = names.filter(n => /^\.\w{2,5}$/.test(n.slice(p.base.length)) && wantFinal(n, p.mode)), busy = names.some(n => { const r = n.slice(p.base.length); return /\.(part|ytdl)$/i.test(r) || /^\.f\d+/i.test(r) || /\.temp\./i.test(r) || (/^\.\w{2,5}$/.test(r) && (AUD.test(n) || VID.test(n)) && !fin.includes(n)); });
    if (!fin.length || busy) { p.last = null; continue; }
    const f = path.join(p.dir, fin[0]), sz = sizeOf(f); let age = 0; try { age = now - fs.statSync(f).mtimeMs; } catch (e) {}
    if (!sz || sz !== p.last || age < 3000) { p.last = sz; continue; }   // still being written
    PEND.delete(k); sortIn(f); }
  if (PEND.size) pollT = setTimeout(poll, 2500); }
function probeDur(file){ return new Promise(res => { let err = ""; let p; try { p = cp.spawn(ffmpeg(), ["-hide_banner", "-i", file], { windowsHide: true }); } catch (e) { return res(0); }
  p.stderr.on("data", d => { err += d; if (err.length > 20000) err = err.slice(-20000); }); p.on("error", () => res(0));
  p.on("close", () => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(err); res(m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0); }); }); }
function hostCall(code){ return new Promise(r => { try { if (typeof evalScript === "function") return evalScript(code, v => r(v)); } catch (e) {} try { new CSInterface().evalScript(code, v => r(v)); } catch (e) { r(""); } }); }
const BIN = { VIDEO: "Video", MUSIC: "Music", SFX: "Sound FX" };
async function categoryOf(file){ if (VID.test(file) && !/\.webm$/i.test(file)) return "VIDEO";
  if (/\.webm$/i.test(file) && modeNow() === "video") return "VIDEO";
  const d = await probeDur(file); if (!(d > 0)) return "MUSIC";
  try { if (typeof classifyAudio === "function") { const c = classifyAudio(file, null, d); if (c === "SFX" || c === "MUSIC") return c; } } catch (e) {}   // the same rule the library uses
  const lim = (typeof settings !== "undefined" && settings && +settings.musicThreshold) || 60; return d < Math.min(50, lim) ? "SFX" : "MUSIC"; }
async function sortIn(file){ try { const cat = await categoryOf(file), name = path.basename(file);
    const r = await hostCall("AssetFlowHost.importAssetToBin(" + JSON.stringify(file.replace(/\\/g, "/")) + "," + JSON.stringify(cat) + ")"); let j = null; try { j = JSON.parse(r); } catch (e) {}
    if (j && j.success) { dlLog("In Premiere: " + BIN[cat] + " bin ← " + name, "ok"); try { typeof showToast === "function" && showToast("✓ " + name + " → " + BIN[cat] + " bin", "success"); } catch (e) {} blog("dl bin " + cat + " " + name); }
    else { const why = (j && (j.error || j.message)) || String(r || "Premiere didn't answer").slice(0, 120); dlLog("Couldn't add " + name + " to Premiere: " + why + " (open a project first)", "warn"); blog("dl bin failed " + name + ": " + why); } }
  catch (e) { dlLog("Couldn't add " + path.basename(file) + " to Premiere: " + e.message, "warn"); } }
importToBin._afSmart = 1; window._afImportFileToBin = importToBin;
window._afSmartDl = { stem, wantFinal, PEND, poll: () => poll(), categoryOf };
/* on by default (it's what people expect); af_dlfix remembers it after that */
(function binOn(n){ const b = $("dl-toggle-bin"); if (!b) { if (n < 60) setTimeout(() => binOn(n + 1), 500); return; }
  let v = null; try { v = localStorage.getItem("af_dl_bin"); } catch (e) {}
  if (v == null) { try { localStorage.setItem("af_dl_bin", "1"); } catch (e) {} if (!b.checked) { b.checked = true; try { b.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) {} } }
  const lab = b.closest("label"), t = lab && lab.querySelectorAll("div>div"); if (t && t.length >= 2) t[t.length - 1].textContent = "Goes in the Video, Music or Sound FX bin"; })(0);

/* ================= 2) search by what's in the file ================= */
const STORE = path.join(AF, "af_words.json");
let S = { v: 1, s: {}, f: {}, m: {} };   // s: sound tags [[label,score]], f: tagging failed (time), m: music mood/genre words
let loaded = false, dirty = false, saveT = 0;
const M = new Map(); window._afCWm = M; window._afCWv = window._afCWv || 0;
function words(p){ const a = S.s[p], m = S.m[p]; let w = ""; if (a && a.length) w += a.map(x => x[0]).filter(x => x && x !== "-").join("|"); if (m) w += (w ? "|" : "") + m; return w.toLowerCase(); }
function setWords(p){ const w = words(p); if (w) M.set(p, w); else M.delete(p); }
let bumpT = 0; function bump(){ if (bumpT) return; bumpT = setTimeout(() => { bumpT = 0; window._afCWv = (window._afCWv || 0) + 1; }, 1500); }
function load(){ if (loaded) return; loaded = true; try { const j = JSON.parse(fs.readFileSync(STORE, "utf8")); if (j && j.s) S = { v: 1, s: j.s || {}, f: j.f || {}, m: j.m || {} }; } catch (e) {}
  for (const p in S.s) setWords(p); for (const p in S.m) if (!S.s[p]) setWords(p); bump(); }
function save(){ dirty = true; if (saveT) return; saveT = setTimeout(() => { saveT = 0; if (!dirty) return; dirty = false;
  try { fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(STORE + ".part", JSON.stringify(S)); fs.renameSync(STORE + ".part", STORE); } catch (e) { blog("words save: " + e.message); } }, 30000); }
function assets(){ try { return typeof allAssets !== "undefined" && Array.isArray(allAssets) ? allAssets : []; } catch (e) { return []; } }
const isAudio = a => a && a.path && (a.category === "SFX" || a.category === "MUSIC") && AUD.test(a.path);

/* music: the mood / genre / theme tags the music analysis already wrote (.af.json next to the song) become search words */
let musBusy = false;
async function musicWords(){ if (musBusy || typeof _getAfTags !== "function" || typeof _afMetaCache === "undefined") return; musBusy = true;
  try { const L = assets().filter(a => a.category === "MUSIC" && AUD.test(a.path) && S.m[a.path] == null); let i = 0, n = 0; const fsp = fs.promises;
    const one = async a => { let j = null; try { j = JSON.parse(await fsp.readFile(a.path + ".af.json", "utf8")); } catch (e) { return; }
      if (!j || (j.version || 0) < 5) return; const had = _afMetaCache.has(a.path), old = _afMetaCache.get(a.path);
      let w = ""; try { _afMetaCache.set(a.path, j); w = _getAfTags(a.path).map(t => String(t.label || "").toLowerCase()).filter(Boolean).join("|"); } catch (e) {}
      if (had) _afMetaCache.set(a.path, old); else _afMetaCache.delete(a.path);
      S.m[a.path] = w; setWords(a.path); n++; };
    const w = async () => { while (i < L.length) { const a = L[i++]; await one(a); if (i % 400 === 0) await new Promise(r => setTimeout(r, 30)); } };
    await Promise.all(Array.from({ length: 12 }, w)); if (n) { save(); bump(); blog("music words " + n + " of " + L.length); } }
  catch (e) { blog("music words: " + e.message); } finally { musBusy = false; } }

/* sound tags: one quiet WSL worker, newest files first, one file at a time */
let W = null, Q = [], cur = null, curT = 0, seen = null, fatalAt = 0, crashes = 0, doneN = 0, lastErr = "";
const autoOn = () => { try { return typeof settings === "undefined" || settings.autoEssentia !== false; } catch (e) { return true; } };
function analyzer(){ try { return require(path.join(extDir(), "assetflow.js")).analyzer; } catch (e) { return null; } }
function musicBusy(){ try { const k = require.resolve(path.join(extDir(), "assetflow.js")), c = require.cache[k]; return !!(c && c.exports.analyzer.runner.isActive()); } catch (e) { return false; } }
const wsl = p => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (m, d) => "/mnt/" + d.toLowerCase());
const unwsl = p => String(p).replace(/^\/mnt\/([a-z])\//, (m, d) => d.toUpperCase() + ":\\").replace(/\//g, "\\");
function buildQueue(){ const A = assets(); if (!A.length) return; const now = Date.now(), fresh = [], old = [], prev = seen;
  for (const a of A) { if (!isAudio(a) || S.s[a.path]) continue; const f = S.f[a.path]; if (f && now - f < 7 * 864e5) continue;
    ((prev && !prev.has(a.path)) ? fresh : old).push(a); }
  seen = new Set(A.map(a => a.path));
  const key = a => (a.category === "SFX" ? 0 : 1);   // sound effects first: that's what "explosion" needs
  old.sort((x, y) => key(x) - key(y) || (y.mtime || 0) - (x.mtime || 0));
  const inQ = new Set(Q.map(q => q.path)); Q = fresh.concat(old).filter(a => !inQ.has(a.path) && (!cur || cur.path !== a.path)).map(a => ({ path: a.path, k: a.category === "SFX" ? "S" : "M" })).concat(Q);
  status(); if (Q.length) pump(); }
function status(){ const el = $("afsm-tags"); if (!el) return; const n = Object.keys(S.s).length, todo = Q.length + (cur ? 1 : 0);
  el.textContent = "Sound tags (for search): " + n.toLocaleString() + " files tagged" + (todo ? " · " + todo.toLocaleString() + " to go" + (W ? "" : musicBusy() ? " (after the music analysis)" : "") : "") + (lastErr ? " · ⚠ " + lastErr : ""); }
function stopW(){ if (W) { try { W.kill(); } catch (e) {} } W = null; }
function start(){ if (W || process.platform !== "win32" || !autoOn()) return false; if (fatalAt && Date.now() - fatalAt < 864e5) return false;
  const A = analyzer(); if (!A || !A.setup.isReady()) return false; const py = path.join(extDir(), "af_sounds.py"); if (!fs.existsSync(py)) return false;
  A.setup._wslDistroAsync().then(distro => { if (!distro || W) return;
    let p; try { p = cp.spawn("wsl.exe", ["-d", distro, "-u", "root", "--", "nice", "-n", "19", "/root/af_venv/bin/python", wsl(py), "--models", "/root/af_models"], { windowsHide: true }); } catch (e) { lastErr = e.message; return; }
    W = p; p.ready = false; let buf = "";
    p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l[0] === "{") { let j = null; try { j = JSON.parse(l); } catch (e) {} if (j) got(p, j); } } });
    p.stderr.on("data", d => { const t = String(d); if (!/tensorflow|oneDNN|cuda|TF-TRT|^\s*$/i.test(t)) blog("sounds: " + t.trim().slice(0, 160)); });
    p.on("exit", c => { if (W === p) W = null; if (cur) { const f = cur; cur = null; clearTimeout(curT); if (++crashes > 3) { S.f[f.path] = Date.now(); save(); crashes = 0; } else Q.unshift(f); }
      if (!fatalAt && Q.length) setTimeout(pump, 15000); status(); });
    p.on("error", e => { lastErr = e.message; if (W === p) W = null; }); });
  return true; }
function got(p, j){
  if (j.ev === "ready") { p.ready = true; lastErr = ""; blog("sounds ready"); pump(); return; }
  if (j.ev === "fatal") { fatalAt = Date.now(); lastErr = String(j.error || "").slice(0, 140); blog("sounds fatal: " + j.error); stopW(); status(); return; }
  if (!cur || !j.path) return; const f = cur; cur = null; clearTimeout(curT); crashes = 0;
  if (j.error) { S.f[f.path] = Date.now(); if (doneN < 3) blog("sounds err " + path.basename(f.path) + ": " + j.error); }
  else { S.s[f.path] = (j.sounds || []).length ? j.sounds : [["-", 0]]; delete S.f[f.path]; setWords(f.path); bump(); }
  doneN++; save(); if (doneN % 25 === 0) status(); setTimeout(pump, 30); }
function pump(){ if (cur || !Q.length) return status();
  if (musicBusy()) { if (W) stopW(); setTimeout(pump, 60000); return status(); }   // the music analysis first; both at once would slow the PC
  if (!W) { if (start()) return; return; } if (!W.ready) return;
  const f = Q.shift(); try { if (!fs.existsSync(f.path)) return setTimeout(pump, 0); } catch (e) {}
  cur = f; clearTimeout(curT); curT = setTimeout(() => { if (cur === f) { S.f[f.path] = Date.now(); cur = null; save(); stopW(); setTimeout(pump, 3000); } }, 120000);
  try { W.stdin.write(f.k + "\t" + wsl(f.path) + "\n"); } catch (e) { cur = null; stopW(); } }
window.addEventListener("beforeunload", () => { stopW(); if (dirty) { try { fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(STORE, JSON.stringify(S)); } catch (e) {} } });

/* a line in Settings › Sound tags that says how far the tagging is */
function addStatus(){ const sec = $("ml-analysis-section"); if (!sec || $("afsm-tags")) return !!sec;
  const d = document.createElement("div"); d.id = "afsm-tags"; d.className = "setting-hint"; d.style.cssText = "display:block;margin-top:6px"; sec.appendChild(d);
  const h = $("ml-setup-status-hint"); if (h && !/sound/i.test(h.textContent)) h.textContent = "Adds BPM, mood, genre and theme tags to music, and sound tags (explosion, whoosh, piano…) to music and sound effects, so search finds them by what they sound like. Automatic, nothing to set up.";
  status(); return true; }

/* after each scan: new files get tagged first */
let lastRef = null, lastN = -1;
function tick(){ const A = assets(); if (A.length && (A !== lastRef || A.length !== lastN)) { lastRef = A; lastN = A.length; musicWords().then(buildQueue); } else if (Q.length && !cur) pump(); }
window._afSmart = { words: p => M.get(p) || "", store: () => S, queue: () => Q.slice(0, 50), status, buildQueue, musicWords, load, _set: (p, w) => { S.m[p] = w; setWords(p); bump(); } };
let n0 = 0; (function boot(){ addStatus() || n0++ < 40 && setTimeout(boot, 500); })();
setTimeout(() => { load(); tick(); setInterval(tick, 60000); setInterval(() => musicWords(), 10 * 60000); }, 9000);   // after the panel has drawn
})();
