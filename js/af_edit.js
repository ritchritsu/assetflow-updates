/* AssetFlow — editing commands and beats.
   Ctrl+Space: trim start / end to the playhead, move clip start / end to the playhead, remove transitions, paste on the same
   track, export selected clips, beat markers, snap cuts to the beat, fit clips to the beat, fix audio levels.
   Markers page: a Beats card (beat markers from the selected music, cut to the beat).
   Beats are found here, not by an AI: ffmpeg decodes the music to 8 kHz mono, a spectral-flux onset curve gives the tempo
   (autocorrelation) and the beats (dynamic programming, as in Ellis 2007), and the strongest bass of every 4th beat marks the bar. */
(function(){
"use strict";
let fs, path, cp, os; try { fs = require("fs"); path = require("path"); cp = require("child_process"); os = require("os"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const blog = m => { try { window._afBootLog && _afBootLog("Edit: " + m); } catch (e) {} };
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const jsx = code => new Promise(r => { let done = false; const t = setTimeout(() => { if (!done) { done = true; r("EvalScript error. Premiere didn't answer for 10 minutes (is a dialog open in Premiere?)"); } }, 600000); try { cs ? cs.evalScript(code, v => { if (!done) { done = true; clearTimeout(t); r(v); } }) : (done = true, clearTimeout(t), r("")); } catch (e) { done = true; clearTimeout(t); r(""); } });
function extDir(){
  try { const raw = (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath("extension")) || (cs && cs.getSystemPath("extension")) || "";
    if (raw) { const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } } catch (e) {}
  try { return path.dirname(decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, "$1")); } catch (e) { return ""; } }
const ffmpeg = () => { for (const p of [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")]) { try { if (fs.existsSync(p)) return p; } catch (e) {} } return "ffmpeg"; };
let ready = null;
function host(){ if (!ready) ready = jsx("$.evalFile(" + JSON.stringify(path.join(extDir(), "js", "af_edit.jsx").replace(/\\/g, "/")) + ")").then(r => { if (!/afd ok/.test(r || "")) ready = null; return r; }); return ready; }
async function callJ(fn, arg){ const h = await host(); if (!/afd ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper (" + String(h || "no answer").slice(0, 100) + ")");
  const r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(typeof arg === "string" ? arg : JSON.stringify(arg))) + ")"); let o; try { o = JSON.parse(r); } catch (e) { throw new Error("Premiere answered: " + String(r).slice(0, 120)); } if (o && o.error) throw new Error(o.error); return o; }
async function layout(L){ const Q = window._afxQC; if (!Q || !Q.call) throw new Error("Part of AssetFlow didn't load (reload the panel).");
  const r = JSON.parse(await Q.call("afx_layout", L)); if (r.error) throw new Error(r.error); return r; }

/* ---------------- beats ---------------- */
const SR = 8000, WIN = 256, HOP = 64, FPS = SR / HOP;   // 8 ms frames
function decode(file, a, dur, st){ return new Promise((ok, bad) => {
  const args = ["-hide_banner", "-nostdin", "-loglevel", "error", "-ss", String(Math.max(0, a)), "-t", String(dur), "-i", file, "-map", "0:a:" + (st || 0), "-vn", "-ac", "1", "-ar", String(SR), "-f", "f32le", "pipe:1"];
  let p; try { p = cp.spawn(ffmpeg(), args, { windowsHide: true }); } catch (e) { return bad(e); }
  const B = []; let n = 0, err = ""; p.stdout.on("data", d => { B.push(d); n += d.length; }); p.stderr.on("data", d => { err = (err + d).slice(-600); });
  p.on("error", bad); p.on("close", c => { if (!n) { if (st) return decode(file, a, dur, 0).then(ok, bad); return bad(new Error(err.trim().split(/\r?\n/).pop() || "couldn't read the audio (ffmpeg " + c + ")")); }
    const buf = Buffer.concat(B, n), f = new Float32Array(Math.floor(n / 4)); for (let i = 0; i < f.length; i++) f[i] = buf.readFloatLE(i * 4); ok(f); }); }); }
function fftMag(re, im){ const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = i + k, v = u + len / 2, tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr;
        re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } }
/* onset strength (log spectral flux, all bands) and bass flux (under ~150 Hz) per frame */
async function onsets(x){
  const nF = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1), env = new Float32Array(nF), bass = new Float32Array(nF), half = WIN / 2;
  const w = new Float32Array(WIN); for (let i = 0; i < WIN; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN);
  let prev = new Float32Array(half), cur = new Float32Array(half); const re = new Float32Array(WIN), im = new Float32Array(WIN), LB = Math.max(2, Math.round(150 / (SR / WIN)));
  for (let f = 0; f < nF; f++) { const o = f * HOP; for (let i = 0; i < WIN; i++) { re[i] = x[o + i] * w[i]; im[i] = 0; } fftMag(re, im);
    let s = 0, b = 0; for (let k = 1; k < half; k++) { const m = Math.log(1 + 100 * Math.sqrt(re[k] * re[k] + im[k] * im[k])); cur[k] = m; const d = m - prev[k]; if (d > 0) { s += d; if (k <= LB) b += d; } }
    env[f] = s; bass[f] = b; const t = prev; prev = cur; cur = t; if ((f & 4095) === 4095) await new Promise(r => setTimeout(r, 0)); }
  /* take away the slow loudness changes (0.4 s moving average) and keep what sticks out */
  const R = Math.round(0.2 * FPS), out = new Float32Array(nF); let acc = 0; const P = new Float32Array(nF + 1); for (let i = 0; i < nF; i++) { acc += env[i]; P[i + 1] = acc; }
  let sd = 0; for (let i = 0; i < nF; i++) { const a = Math.max(0, i - R), b = Math.min(nF, i + R + 1); out[i] = Math.max(0, env[i] - (P[b] - P[a]) / (b - a)); sd += out[i] * out[i]; }
  sd = Math.sqrt(sd / Math.max(1, nF)) || 1; for (let i = 0; i < nF; i++) out[i] /= sd; return { env: out, bass }; }
/* the beat period in frames: autocorrelation of the onset curve, weighted towards ~120 BPM (one octave either side) */
function tempo(env, lo, hi){ lo = lo || 60; hi = hi || 200; const n = env.length, L0 = Math.floor(FPS * 60 / hi), L1 = Math.ceil(FPS * 60 / lo); let best = 0, bl = 0; const ac = new Float32Array(L1 + 2);
  for (let L = L0; L <= L1 + 1; L++) { let s = 0; for (let i = L; i < n; i++) s += env[i] * env[i - L]; ac[L] = s / (n - L); }
  for (let L = L0; L <= L1; L++) { const bpm = FPS * 60 / L, wgt = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2)), v = ac[L] * wgt; if (v > best) { best = v; bl = L; } }
  if (!bl) return 0; const a = ac[bl - 1] || 0, b = ac[bl], c = ac[bl + 1] || 0, d = a - 2 * b + c; return bl + (d ? 0.5 * (a - c) / d : 0); }
/* beats: dynamic programming over the onset curve with a penalty for beats that drift from the period */
function track(env, period, tight){ tight = tight || 100; const n = env.length; if (!n || !(period > 1)) return [];
  const sm = new Float32Array(n), gw = Math.max(1, Math.round(period / 32)); for (let i = 0; i < n; i++) { let s = 0, ws = 0; for (let k = -2 * gw; k <= 2 * gw; k++) { const j = i + k; if (j < 0 || j >= n) continue; const g = Math.exp(-0.5 * (k / gw) * (k / gw)); s += env[j] * g; ws += g; } sm[i] = s / ws; }
  const cum = new Float32Array(n), back = new Int32Array(n).fill(-1), lo = Math.round(period / 2), hi = Math.round(period * 2);
  for (let i = 0; i < n; i++) { let best = -1e9, bi = -1; for (let p = i - hi; p <= i - lo; p++) { if (p < 0) continue; const v = cum[p] - tight * Math.pow(Math.log((i - p) / period), 2); if (v > best) { best = v; bi = p; } }
    cum[i] = sm[i] + (bi >= 0 ? best : 0); back[i] = bi; }
  let s = n - 1, best = -1e9; for (let i = Math.max(0, n - Math.round(period)); i < n; i++) if (cum[i] > best) { best = cum[i]; s = i; }
  const B = []; while (s >= 0) { B.push(s); s = back[s]; } return B.reverse(); }
/* x: samples -> {bpm, beats (seconds from the start of x), bar: which beat (0-3) starts the bars} */
async function analyze(x){
  const { env, bass } = await onsets(x); const per = tempo(env); if (!per) return { bpm: 0, beats: [], bar: 0 };
  const F = track(env, per), off = (WIN / 2) / SR, beats = F.map(f => f / FPS + off);
  const sc = [0, 0, 0, 0]; F.forEach((f, i) => { let m = 0; for (let k = -2; k <= 2; k++) { const j = f + k; if (j >= 0 && j < bass.length && bass[j] > m) m = bass[j]; } sc[i % 4] += m; });
  const bar = sc.indexOf(Math.max(...sc)); return { bpm: Math.round(FPS * 60 / per * 10) / 10, beats, bar }; }

/* ---------------- state ---------------- */
const TAG = "AssetFlow beat", beatKey = id => "afd_beats_" + id;
const beatsOf = id => { try { return JSON.parse(LS.get(beatKey(id), "null")); } catch (e) { return null; } };
async function state(){ return callJ("afd_state"); }
const r6 = v => Math.round(v * 1e6) / 1e6;
let UNDO = null;   // the last move / trim, as a layout that puts it back
const lay = (c, S, E, In, Out) => [c.k, c.t, c.s, r6(S), r6(E), r6(In), r6(Out)];
const back = c => [c.k, c.t, null, c.s, c.e, c["in"], c.out];
async function apply(L, U, what){ if (!L.length) throw new Error("Nothing to change.");
  const r = await layout(L); UNDO = U.map((u, i) => { const x = u.slice(); x[2] = L[i][3]; return x; });
  return "\u2713 " + what + (r.off || r.missing ? " (" + (r.off + r.missing) + " clip" + (r.off + r.missing > 1 ? "s" : "") + " didn't land exactly: not enough media?)" : ""); }
const spd = c => Math.abs((c.out - c["in"]) - (c.e - c.s)) < 0.02;   // only clips at 100% speed are trimmed by the frame

/* is anything else (not in these clips) in the way of [a, b) on this track */
function blocked(S, kind, t, a, b, skip){ const sp = (S.spans[kind] || [])[t] || []; return sp.some(([s, e]) => e > a + 0.002 && s < b - 0.002 && !skip.some(c => c.k === kind && c.t === t && Math.abs(c.s - s) < 0.002)); }

/* ---------------- commands ---------------- */
async function trim(edge){ const S = await state(), fr = 1 / S.fps, ph = S.ph;
  const C = (S.sel.length ? S.sel : S.under).filter(c => c.s < ph - fr / 2 && c.e > ph + fr / 2);
  if (!C.length) throw new Error(S.sel.length ? "The playhead isn't over any selected clip." : "Select clips (or target tracks) with the playhead over them.");
  const L = [], U = []; C.forEach(c => { const sp = spd(c) ? 1 : (c.out - c["in"]) / (c.e - c.s);
    if (edge === "start") L.push(lay(c, ph, c.e, c["in"] + (ph - c.s) * sp, c.out)); else L.push(lay(c, c.s, ph, c["in"], c.out - (c.e - ph) * sp)); U.push(back(c)); });
  return apply(L, U, "Trimmed " + (edge === "start" ? "the start" : "the end") + " of " + C.length + " clip" + (C.length > 1 ? "s" : "") + " to the playhead"); }
async function moveTo(edge){ const S = await state(), C = S.sel; if (!C.length) throw new Error("Select the clips to move first.");
  const a = Math.min(...C.map(c => c.s)), b = Math.max(...C.map(c => c.e)), d = edge === "start" ? S.ph - a : S.ph - b;
  if (Math.abs(d) < 0.5 / S.fps) return "Already there.";
  if (a + d < 0) throw new Error("That would move the clips before the start of the sequence.");
  const bad = C.find(c => blocked(S, c.k, c.t, c.s + d, c.e + d, C)); if (bad) throw new Error("Another clip is in the way on " + bad.k + (bad.t + 1) + ". Move it first, or put the playhead somewhere free.");
  return apply(C.map(c => lay(c, c.s + d, c.e + d, c["in"], c.out)), C.map(back), "Moved " + C.length + " clip" + (C.length > 1 ? "s" : "") + " so " + (edge === "start" ? "they start" : "they end") + " at the playhead"); }
async function untrans(){ const S = await state(); let J = { range: null, tracks: null };
  if (S.sel.length) { const T = { V: [], A: [] }; S.sel.forEach(c => { if (T[c.k].indexOf(c.t) < 0) T[c.k].push(c.t); }); J = { range: [Math.min(...S.sel.map(c => c.s)), Math.max(...S.sel.map(c => c.e))], tracks: T }; }
  const r = await callJ("afd_untrans", J); blog("untrans " + JSON.stringify(r));
  if (!r.total && !r.removed) return S.sel.length ? "No transitions on the selected clips." : "There are no transitions in this sequence.";
  if (!r.removed) throw new Error("Premiere wouldn't let a panel remove them (" + r.total + " found).");
  return "\u2713 Removed " + r.removed + " transition" + (r.removed > 1 ? "s" : "") + (S.sel.length ? " from the selected clips" : "") + (r.removed < r.total ? " (" + (r.total - r.removed) + " couldn't be removed)" : ""); }
/* paste where the clips came from: target exactly the selected clips' tracks, then paste (the helper presses Ctrl+V in Premiere) */
let restoreT = null;
async function pasteSame(){ const S = await state(); if (!S.sel.length) throw new Error("Select the clips you copied (they show which tracks to paste on), then run this again.");
  const T = { V: [], A: [] }; S.sel.forEach(c => { if (T[c.k].indexOf(c.t) < 0) T[c.k].push(c.t); });
  const r = await callJ("afd_target", T); const H = window._afHelper;
  if (H && H.ready()) { H.send("pastekey"); clearTimeout(restoreT); restoreT = setTimeout(() => { callJ("afd_target", r.old).catch(() => {}); }, 2500);
    return "\u2713 Pasted on " + T.V.map(i => "V" + (i + 1)).concat(T.A.map(i => "A" + (i + 1))).join(", "); }
  return "Tracks " + T.V.map(i => "V" + (i + 1)).concat(T.A.map(i => "A" + (i + 1))).join(", ") + " are targeted: press Ctrl+V now."; }
/* each selected clip as its own file, through Media Encoder, with your first ticked export preset (Tools › Export several versions) */
function pickPreset(){ let P = []; try { P = JSON.parse(LS.get("aft_presets", "[]")); } catch (e) {} for (const p of P) { try { if (fs.existsSync(p)) return p; } catch (e) {} }
  const pf = process.env.ProgramFiles || "C:\\Program Files"; let apps = []; try { apps = fs.readdirSync(path.join(pf, "Adobe")).filter(n => /Premiere Pro|Media Encoder/i.test(n)).sort().reverse(); } catch (e) {}
  const want = /match source.*high|youtube 1080|h\.264.*match/i; let found = null;
  const walk = (d, depth) => { if (found || depth < 0) return; let E; try { E = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const e of E) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, depth - 1); else if (/\.epr$/i.test(e.name) && want.test(e.name)) { found = p; return; } } };
  for (const a of apps) { walk(path.join(pf, "Adobe", a, "MediaIO", "systempresets"), 3); if (found) break; } return found; }
async function exportSel(){ const S = await state(); let C = S.sel.filter(c => c.k === "V"); if (!C.length) C = S.sel; if (!C.length) throw new Error("Select the clips to export first.");
  const seen = new Set(); C = C.filter(c => { const k = c.s.toFixed(3) + "|" + c.e.toFixed(3); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.s - b.s);
  const preset = pickPreset(); if (!preset) throw new Error("Pick an export preset first: Tools › Export several versions at once › tick one.");
  let out = LS.get("aft_out", ""); if (!out) out = path.join(os.homedir(), "Videos", "AssetFlow exports"); try { fs.mkdirSync(out, { recursive: true }); } catch (e) {}
  const base = String(S.name || "Sequence").replace(/[\\/:*?"<>|]/g, "_"), pad = n => String(n).padStart(2, "0");
  const r = await callJ("afd_export", { clips: C.map((c, i) => ({ s: c.s, e: c.e, name: base + " - " + pad(i + 1) + " " + String(c.n || "clip").replace(/\.[^.]+$/, "").slice(0, 40) })), preset: preset.replace(/\\/g, "/"), out: out.replace(/\\/g, "/"), start: true });
  if (!r.queued.length) throw new Error(r.failed[0] || "Media Encoder didn't take the exports.");
  return "\u2713 Exporting " + r.queued.length + " clip" + (r.queued.length > 1 ? "s" : "") + " in Media Encoder to " + out + (r.failed.length ? " (" + r.failed.length + " failed)" : ""); }
async function undo(){ if (!UNDO) return "Nothing to undo (Premiere's own Ctrl+Z works too)."; const L = UNDO; UNDO = null; await layout(L); return "\u21a9 Put " + L.length + " clip" + (L.length > 1 ? "s" : "") + " back"; }

/* ---- beats ---- */
async function beatMarkers(every){ every = every || +LS.get("afd_every", 1);
  const S = await state(); const M = S.sel.filter(c => c.k === "A" && c.p); if (!M.length) throw new Error("Select the music clip on the timeline first.");
  const c = M.sort((a, b) => (b.e - b.s) - (a.e - a.s))[0], dur = c.out - c["in"]; if (dur < 4) throw new Error("That clip is too short to find a beat.");
  if (dur > 1800) throw new Error("That clip is over 30 minutes: select just the music.");
  say("Listening to " + path.basename(c.p) + "…"); const t0 = Date.now();
  const x = await decode(c.p, c["in"], dur, 0), A = await analyze(x); if (A.beats.length < 4) throw new Error("Couldn't hear a steady beat in that clip.");
  const sp = (c.e - c.s) / dur, B = A.beats.map(b => c.s + b * sp).filter(t => t >= c.s - 0.001 && t <= c.e + 0.001);
  LS.set(beatKey(S.id), JSON.stringify({ t: B, bar: A.bar, bpm: A.bpm, at: Date.now() }));
  const list = []; B.forEach((t, i) => { const k = ((i - A.bar) % 4 + 4) % 4, bar = k === 0; if (every === 1 || (every === 4 && bar) || (every === 8 && bar && Math.floor((i - A.bar) / 4) % 2 === 0))
    list.push([r6(t), bar ? "Bar " + (Math.floor((i - A.bar) / 4) + 1) : "", bar ? 1 : 6]); });
  const r = await callJ("afd_beatmarks", { list: list.slice(0, 3000), tag: TAG });
  blog("beats " + A.bpm + " bpm, " + B.length + " beats, " + r.added + " markers, " + (Date.now() - t0) + " ms");
  return "\u2713 " + A.bpm + " BPM: " + r.added + " beat marker" + (r.added === 1 ? "" : "s") + (every === 1 ? " (bars in red)" : every === 4 ? " (one per bar)" : " (every 2 bars)"); }
async function unBeats(){ const r = await callJ("afd_unmark", TAG); return r.removed ? "\u2713 Removed " + r.removed + " beat markers" : "No beat markers to remove."; }
async function beatsFor(S){ const b = beatsOf(S.id); if (b && b.t && b.t.length > 3) return b.t;
  const m = await callJ("afd_marks", TAG), t = m.tagged.length > 3 ? m.tagged : m.all; if (t.length < 2) throw new Error("Add beat markers first: select the music, then Beat markers."); return t.slice().sort((a, b) => a - b); }
/* move every cut between selected clips to the nearest beat (a rolling edit: one clip gets longer, the next shorter) */
async function snapCuts(){ const S = await state(), B = await beatsFor(S), fr = 1 / S.fps; const C = S.sel.filter(spd); if (C.length < 2) throw new Error("Select the clips whose cuts should land on the beat (at least two that touch).");
  const near = t => B.reduce((m, b) => Math.abs(b - t) < Math.abs(m - t) ? b : m, B[0]);
  const per = B.length > 1 ? (B[B.length - 1] - B[0]) / (B.length - 1) : 1;
  const L = [], U = [], ch = new Map(); let cuts = 0;
  const by = {}; C.forEach(c => { const k = c.k + c.t; (by[k] = by[k] || []).push(c); });
  Object.values(by).forEach(G => { G.sort((a, b) => a.s - b.s); for (let i = 0; i + 1 < G.length; i++) { const a = G[i], b = G[i + 1]; if (Math.abs(a.e - b.s) > fr / 2) continue;
      const nb = Math.round(near(a.e) * S.fps) / S.fps; if (Math.abs(nb - a.e) < fr / 2 || Math.abs(nb - a.e) > per * 0.75) continue;
      const A2 = ch.get(a) || { s: a.s, e: a.e, i: a["in"], o: a.out }, B2 = ch.get(b) || { s: b.s, e: b.e, i: b["in"], o: b.out };
      if (nb <= A2.s + fr || nb >= B2.e - fr || B2.i + (nb - B2.s) < 0) continue;
      A2.o += nb - A2.e; A2.e = nb; B2.i += nb - B2.s; B2.s = nb; ch.set(a, A2); ch.set(b, B2); cuts++; } });
  if (!cuts) return "The cuts are already on the beat (or too far from one to move).";
  ch.forEach((v, c) => { L.push(lay(c, v.s, v.e, v.i, v.o)); U.push(back(c)); });
  return apply(L, U, "Moved " + cuts + " cut" + (cuts > 1 ? "s" : "") + " onto the beat"); }
/* lay the selected clips end to end from the first beat at/after the first one, each lasting n beats */
async function fitBeats(n){ n = n || +LS.get("afd_fitn", 4); const S = await state(), B = await beatsFor(S), fr = 1 / S.fps;
  const V = S.sel.filter(c => c.k === "V"), base = (V.length ? V : S.sel.filter(c => c.k === "A")).slice().sort((a, b) => a.s - b.s);
  const lead = []; base.forEach(c => { if (!lead.some(x => Math.abs(x.s - c.s) < fr / 2)) lead.push(c); }); if (!lead.length) throw new Error("Select the clips to fit to the beat first.");
  let k0 = B.findIndex(b => b >= lead[0].s - fr / 2); if (k0 < 0) throw new Error("There are no beats after the first selected clip.");
  if (k0 + lead.length * n >= B.length) throw new Error("Not enough beats after the first clip for " + lead.length + " clips × " + n + " beats. Fewer beats per clip, or add beat markers over more music.");
  const tgt = new Map(); lead.forEach((c, i) => tgt.set(c, [Math.round(B[k0 + i * n] * S.fps) / S.fps, Math.round(B[k0 + (i + 1) * n] * S.fps) / S.fps]));
  const L = [], U = [], short = [];
  for (const c of S.sel) { const ld = lead.find(x => Math.abs(x.s - c.s) < fr / 2) || null; if (!ld) continue; const [a, b] = tgt.get(ld), sp = spd(c) ? 1 : (c.out - c["in"]) / (c.e - c.s);
    if (blocked(S, c.k, c.t, a, b, S.sel)) throw new Error("Another clip is in the way on " + c.k + (c.t + 1) + " between " + a.toFixed(1) + " s and " + b.toFixed(1) + " s. Make room, or fit fewer clips.");
    L.push(lay(c, a, b, c["in"], c["in"] + (b - a) * sp)); U.push(back(c)); if ((b - a) > (c.e - c.s) + fr) short.push(c); }
  const m = await apply(L, U, "Fitted " + lead.length + " clip" + (lead.length > 1 ? "s" : "") + " to " + n + " beat" + (n > 1 ? "s" : "") + " each");
  return m + (short.length ? " " + short.length + " clip" + (short.length > 1 ? "s were" : " was") + " shorter than " + n + " beats, so Premiere may have stopped at the end of the media." : ""); }

/* ---------------- Ctrl+Space ---------------- */
const CMDS = [
  ["trim-start", "Trim start to playhead", () => trim("start")], ["trim-end", "Trim end to playhead", () => trim("end")],
  ["move-start", "Move clip start to playhead", () => moveTo("start")], ["move-end", "Move clip end to playhead", () => moveTo("end")],
  ["untrans", "Remove all transitions", untrans], ["paste-same", "Paste on same track", pasteSame], ["export-sel", "Export selected clips", exportSel],
  ["beats", "Beat markers (selected music)", () => beatMarkers()], ["unbeats", "Remove beat markers", unBeats],
  ["snap", "Snap cuts to the beat", snapCuts], ["fit", "Fit selected clips to the beat", () => fitBeats()],
  ["levels", "Fix audio levels", async () => { const Lv = window._afLevel; if (!Lv || !Lv.oneClick) throw new Error("Audio levels didn't load."); return Lv.oneClick(); }],
  ["undo", "Undo last AssetFlow edit", undo]];
const GROUP = { beats: "Beats", unbeats: "Beats", snap: "Beats", fit: "Beats", levels: "Audio" };
const items = () => CMDS.map(([id, name]) => ({ id: "ed:" + id, name, group: GROUP[id] || "Edit" }));
async function run(id){ const c = CMDS.find(x => x[0] === id); if (!c) throw new Error("Unknown command " + id); blog("run " + id); return c[2](); }

/* ---------------- Markers page: Beats card ---------------- */
let sayEl = null; const say = m => { if (sayEl) sayEl.textContent = m || ""; };
function card(){ const pnl = document.getElementById("markers-panel"); if (!pnl) return false; if (document.getElementById("afd-beats")) return true;
  const st = el("style", null, "#afd-beats{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:10px;margin:10px 0 2px;display:flex;flex-direction:column;gap:8px}" +
    "#afd-beats .h{font-size:12px;font-weight:600;color:var(--text,#eee)}#afd-beats .r{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:10.5px;color:var(--text3,#999)}" +
    "#afd-beats button.b{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);border-radius:7px;color:var(--text,#ddd);font-size:11px;padding:5px 10px;cursor:pointer}#afd-beats button.b.p{background:var(--accent,#0a84ff);border-color:transparent;color:#fff}" +
    "#afd-beats button.b:disabled{opacity:.5;cursor:default}#afd-beats select{background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.12);border-radius:6px;color:var(--text,#ddd);font-size:11px;padding:3px 4px}" +
    "#afd-beats .s{font-size:10.5px;color:var(--text2,#bbb);min-height:13px}");
  document.head.appendChild(st);
  const C = el("div", null, '<div class="h">\ud83c\udfb5 Beats</div>' +
    '<div class="r"><button class="b p" id="afd-bm">Beat markers</button><select id="afd-every" title="How many markers"><option value="1">every beat</option><option value="4">every bar</option><option value="8">every 2 bars</option></select><button class="b" id="afd-unb">Remove</button></div>' +
    '<div class="r" style="color:var(--text3,#999)">Select the music clip first. Then select clips and:</div>' +
    '<div class="r"><button class="b" id="afd-snap" title="Moves each cut between the selected clips to the nearest beat">Snap cuts to the beat</button><button class="b" id="afd-fit" title="Lays the selected clips end to end, each lasting this many beats">Fit clips</button><select id="afd-fitn"><option value="1">1 beat each</option><option value="2">2 beats each</option><option value="4">4 beats each</option><option value="8">8 beats each</option></select><button class="b" id="afd-undo" title="Puts the clips back">\u21a9</button></div>' +
    '<div class="s" id="afd-say"></div>');
  C.id = "afd-beats"; const list = document.getElementById("mkr-list"), sec = list && list.closest(".cap-section"); if (sec) sec.parentNode.insertBefore(C, sec); else pnl.appendChild(C);
  sayEl = C.querySelector("#afd-say"); const $ = id => C.querySelector("#" + id);
  $("afd-every").value = LS.get("afd_every", "1"); $("afd-every").onchange = e => LS.set("afd_every", e.target.value);
  $("afd-fitn").value = LS.get("afd_fitn", "4"); $("afd-fitn").onchange = e => LS.set("afd_fitn", e.target.value);
  const wire = (id, fn) => { $(id).onclick = async () => { const b = $(id); if (b.disabled) return; C.querySelectorAll("button.b").forEach(x => x.disabled = true); say("Working…");
    try { say(await fn()); const rb = document.getElementById("mkr-refresh-btn"); if (rb && /bm|unb/.test(id)) rb.click(); } catch (e) { say("\u26a0 " + e.message); } finally { C.querySelectorAll("button.b").forEach(x => x.disabled = false); } }; };
  wire("afd-bm", () => beatMarkers(+$("afd-every").value)); wire("afd-unb", unBeats); wire("afd-snap", snapCuts); wire("afd-fit", () => fitBeats(+$("afd-fitn").value)); wire("afd-undo", undo);
  return true; }
if (!card()) { let n = 0; const iv = setInterval(() => { if (card() || ++n > 60) clearInterval(iv); }, 500); }

window._afEdit = { items, run, analyze, tempo, track, onsets, decode, fftMag, SR, FPS, _t: { trim, moveTo, snapCuts, fitBeats, beatsOf, blocked } };
})();
