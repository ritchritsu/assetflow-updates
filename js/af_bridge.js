/* AssetFlow: Claude bridge (2026-12-01).
   Lets Claude look at Premiere while AssetFlow is open, through files in %APPDATA%\AssetFlow\claude_bridge:
   Claude writes <id>.cmd.json, the panel runs it and writes <id>.result.json. Only the commands below exist; nothing else can run.
     ping                         is the panel alive, which project and sequence are open
     sequences                    every sequence in the project
     info      {levels}           every track and clip of the OPEN sequence (times, file, offline, disabled, muted tracks, clip volume)
     fx        {kind,t,k:[..]}    every effect and value on some clips (to find a muted lane, a stray level, a gain)
     exportXml                    Premiere's own XML of the open sequence, saved in the bridge folder
     importXml {path,name}        import an .xml as a NEW sequence and open it (nothing existing is changed)
     open      {id}               open a sequence
     copyOpen  {name}             copy the open sequence and open the copy (to try edits on)
   Editing the OPEN sequence in place (each first saves a copy of it in WordCut's history bin, and Ctrl+Z works):
     cut       {ranges:[[s,e]..]} ripple-delete timeline ranges on every track (WordCut's own Apply cuts, so all lanes stay in sync)
     volume    {t,db,from,to}     set the clip volume (dB) on one audio track, whole track or a stretch
     insert    {path,a,b,at,lanes}  insert a piece of a recording at a timeline point (and the same piece of each lane file)
     mixdown   {from,to}          Premiere renders that stretch of the mix to a WAV in the bridge folder (for loudness checks)
   It never deletes sequences or files and never saves the project. Every command is logged in log.txt. */
(function(){
"use strict";
let fs, path; try { fs = require("fs"); path = require("path"); } catch (e) { return; }
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })(); if (!cs) return;
const DIR = path.join(process.env.APPDATA || "", "AssetFlow", "claude_bridge"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { return; }
const jsx = code => new Promise(r => { let done = false; const t = setTimeout(() => { if (!done) { done = true; r("TIMEOUT"); } }, 300000);
  cs.evalScript(code, v => { if (!done) { done = true; clearTimeout(t); r(v); } }); });
function extDir(){ try { const raw = cs.getSystemPath("extension") || ""; const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return path.normalize(t); } catch (e) { return ""; } }
let ready = null, jsxStamp = "";
/* reload the Premiere-side helpers whenever af_bridge.jsx changes, so fixes there need no panel restart */
const stamp = () => { try { return String(fs.statSync(path.join(extDir(), "js", "af_bridge.jsx")).mtimeMs); } catch (e) { return ""; } };
function host(){ const s0 = stamp(); if (s0 !== jsxStamp) { ready = null; jsxStamp = s0; } if (!ready) { const f = n => JSON.stringify(path.join(extDir(), "js", n).replace(/\\/g, "/"));
    const wc = JSON.stringify(path.join(extDir(), "wordcut", "js", "host.jsx").replace(/\\/g, "/"));
    ready = jsx("$.evalFile(" + f("af_finish.jsx") + ");$.evalFile(" + wc + ");$.evalFile(" + f("af_bridge.jsx") + ")").then(r => { if (!/afxb ok/.test(r || "")) ready = null; return r; }); } return ready; }
async function call(fn, arg){ const h = await host(); if (!/afxb ok/.test(h || "")) throw new Error("helper did not load: " + String(h).slice(0, 120));
  return jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(typeof arg === "string" ? arg : JSON.stringify(arg))) + ")"); }
const parse = r => { try { return JSON.parse(r); } catch (e) { return { raw: String(r).slice(0, 2000) }; } };
const log = m => { try { fs.appendFileSync(path.join(DIR, "log.txt"), new Date().toISOString() + " " + m + "\n"); } catch (e) {} };
const CMD = {
  ping: async () => Object.assign({ alive: true, version: "bridge-5" }, parse(await call("afxb_seqs"))),
  sequences: async () => parse(await call("afxb_seqs")),
  info: async a => parse(await call("afx_seqInfo", a && a.levels ? "1" : "0")),
  fx: async a => parse(await call("afxb_fx", { kind: a.kind || "a", t: +a.t || 0, k: (a.k || [0]).slice(0, 40).map(Number) })),
  exportXml: async a => { const f = path.join(DIR, "export_" + Date.now() + ".xml"); const r = String(await call("afx_exportXml", f.replace(/\\/g, "/"))); return { result: r, file: fs.existsSync(f) ? f : null }; },
  importXml: async a => { const p = String(a.path || ""); if (!/\.xml$/i.test(p) || !fs.existsSync(p)) throw new Error("not an existing .xml file: " + p);
    return parse(await call("afx_importVersion", { path: p.replace(/\\/g, "/"), name: String(a.name || path.basename(p, ".xml")) })); },
  open: async a => ({ opened: String(await call("afx_openSeq", String(a.id || ""))) === "1" }),
  /* editing in place (bridge-2). Every edit first saves a copy of the sequence in WordCut's history bin (Ctrl+Z also works). */
  presets: async () => parse(await call("afxb_eprs")),
  copyOpen: async a => parse(await call("wc_cloneOpen", String(a.name || "Claude test copy"))),
  backup: async a => parse(await call("afxb_backup", String(a.label || "Claude"))),
  cut: async a => { const R = (a.ranges || []).map(r => [+r[0], +r[1]]).filter(r => r[1] > r[0]); if (!R.length) throw new Error("no ranges");
    const b = parse(await call("afxb_backup", "Claude cut")); if (b.error || !b.ok) throw new Error("backup failed: " + (b.error || "the original did not stay open"));
    let msg = "WAIT_QE"; for (let k = 0; k < 8 && msg === "WAIT_QE"; k++) { if (k) await new Promise(r => setTimeout(r, 700)); msg = String(await jsx("wc_applyCuts(" + JSON.stringify(JSON.stringify(R)) + ',"remove")')); }
    return { backup: b.name, result: msg }; },
  volume: async a => { const b = parse(await call("afxb_backup", "Claude volume")); if (b.error || !b.ok) throw new Error("backup failed"); return Object.assign({ backup: b.name }, parse(await call("afxb_volume", a))); },
  insert: async a => { const b = parse(await call("afxb_backup", "Claude insert")); if (b.error || !b.ok) throw new Error("backup failed"); return Object.assign({ backup: b.name }, parse(await call("afxb_insert", a))); },
  /* many edits in one go with ONE backup: {ops:[{op:"cut",ranges},{op:"insert",...},{op:"volume",...}]}. Inserts run from the
     latest timeline point back to the earliest, so the times given all refer to the timeline as it was before the batch. Cuts run last,
     all in one pass (their times also refer to the timeline before the batch, shifted here past any earlier inserts). */
  batch: async a => { const ops = a.ops || []; const b = parse(await call("afxb_backup", "Claude batch")); if (b.error || !b.ok) throw new Error("backup failed");
    const out = { backup: b.name, results: [] };
    const ins = ops.filter(o => o.op === "insert").sort((x, y) => y.at - x.at), cuts = ops.filter(o => o.op === "cut"), vols = ops.filter(o => o.op === "volume");
    for (const o of ins) out.results.push(Object.assign({ op: "insert", at: o.at }, parse(await call("afxb_insert", o))));
    const len = o => (Math.round(o.b * 60) - Math.round(o.a * 60)) / 60, shift = t => ins.reduce((s, o) => s + (o.at <= t + 1e-6 ? len(o) : 0), 0);
    const R = [].concat(...cuts.map(o => o.ranges || [])).map(r => [+r[0] + shift(+r[0]), +r[1] + shift(+r[0])]).filter(r => r[1] > r[0]);
    if (R.length) { let msg = "WAIT_QE"; for (let k = 0; k < 8 && msg === "WAIT_QE"; k++) { if (k) await new Promise(r => setTimeout(r, 700)); msg = String(await jsx("wc_applyCuts(" + JSON.stringify(JSON.stringify(R)) + ',"remove")')); } out.results.push({ op: "cut", n: R.length, result: msg }); }
    for (const o of vols) out.results.push(Object.assign({ op: "volume" }, parse(await call("afxb_volume", o))));
    return out; },
  mixdown: async a => { const out = path.join(DIR, "mix_" + Date.now() + ".wav"); return parse(await call("afxb_mixdown", { from: +a.from, to: +a.to, out: out.replace(/\\/g, "/") })); }
};
let busy = false;
async function tick(){ if (busy) return; busy = true;
  try { const files = fs.readdirSync(DIR).filter(n => /\.cmd\.json$/.test(n)).sort();
    for (const n of files) { const id = n.replace(/\.cmd\.json$/, ""), f = path.join(DIR, n); let C, out;
      try { fs.renameSync(f, f + ".running"); C = JSON.parse(fs.readFileSync(f + ".running", "utf8")); } catch (e) { continue; }
      const t0 = Date.now();
      try { if (!CMD.hasOwnProperty(C.cmd)) throw new Error("unknown command " + C.cmd); out = { ok: true, data: await CMD[C.cmd](C.args || {}) }; }
      catch (e) { out = { ok: false, error: String(e && e.message || e) }; }
      out.cmd = C.cmd; out.ms = Date.now() - t0;
      try { fs.writeFileSync(path.join(DIR, id + ".result.json"), JSON.stringify(out)); fs.renameSync(f + ".running", f.replace(/\.cmd\.json$/, ".done.json")); } catch (e) {}
      log(C.cmd + " " + (out.ok ? "ok" : "ERR " + out.error) + " " + out.ms + "ms"); } } catch (e) {}
  busy = false; }
setInterval(tick, 1500);
const beat = () => { try { fs.writeFileSync(path.join(DIR, "alive.json"), JSON.stringify({ time: new Date().toISOString(), version: "bridge-5" })); } catch (e) {} };
beat(); setInterval(beat, 15000); log("panel started");
})();
