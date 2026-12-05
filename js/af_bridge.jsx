/* AssetFlow Claude bridge: Premiere side (read-only helpers). Loaded with $.evalFile by js/af_bridge.js. ES3 only. */
function afxb_json(v){ return afx_json(v); }
/* every sequence in the project */
function afxb_seqs(){ var o = [], act = ""; try { act = String(app.project.activeSequence.sequenceID); } catch (e) {}
  for (var i = 0; i < app.project.sequences.numSequences; i++) { var s = app.project.sequences[i], end = 0; try { end = parseFloat(s.end) / AFX_TPS; } catch (e) {}
    o.push({ id: String(s.sequenceID), name: s.name, end: end, active: String(s.sequenceID) === act }); }
  var pp = ""; try { pp = app.project.path; } catch (e) {}
  return afx_json({ project: pp, active: act, sequences: o }); }
/* every effect and value on some clips of the open sequence: {kind:"a"|"v", t:track index, k:[clip indexes]} */
function afxb_fx(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afx_json({ error: "no sequence" });
  var trs = J.kind === "v" ? seq.videoTracks : seq.audioTracks, tr = trs[J.t]; if (!tr) return afx_json({ error: "no track " + J.t });
  var out = [];
  for (var q = 0; q < J.k.length; q++) { var c = tr.clips[J.k[q]]; if (!c) continue; var C = [], comps = c.components;
    for (var i = 0; i < comps.numItems; i++) { var cp = comps[i], P = [];
      for (var j = 0; j < cp.properties.numItems; j++) { var p = cp.properties[j], v = null, tv = false;
        try { tv = !!p.isTimeVarying(); } catch (e) {}
        try { var g = p.getValue(); v = (typeof g === "number" || typeof g === "boolean" || typeof g === "string") ? g : String(g); } catch (e) {}
        P.push({ name: p.displayName, value: v, keyframed: tv }); }
      C.push({ name: cp.displayName, props: P }); }
    var mp = ""; try { mp = c.projectItem.getMediaPath(); } catch (e) {}
    out.push({ k: J.k[q], name: c.name, s: c.start.seconds, e: c.end.seconds, path: mp, effects: C }); }
  return afx_json({ track: J.t, kind: J.kind || "a", clips: out }); }
/* ---------- editing in place (bridge-2) ---------- */
/* copy of the open sequence into a "Claude backups" bin; the ORIGINAL stays open and is what gets edited */
function afxb_bin(){ var r = app.project.rootItem; for (var i = 0; i < r.children.numItems; i++) { var c = r.children[i]; if (c.type === 2 && c.name === "Claude backups") return c; }
  r.createBin("Claude backups"); for (i = 0; i < r.children.numItems; i++) { var d = r.children[i]; if (d.type === 2 && d.name === "Claude backups") return d; } return r; }
function afxb_backup(label){ var seq = app.project.activeSequence; if (!seq) return afx_json({ error: "no sequence" });
  var id = String(seq.sequenceID), before = {}, i; for (i = 0; i < app.project.sequences.numSequences; i++) before[app.project.sequences[i].sequenceID] = 1;
  try { seq.clone(); } catch (e) { return afx_json({ error: "copy failed: " + e }); }
  var copy = null; for (i = 0; i < app.project.sequences.numSequences; i++) { var s = app.project.sequences[i]; if (!before[s.sequenceID]) copy = s; }
  if (!copy) return afx_json({ error: "copy not found" });
  var d = new Date(), hh = ("0" + d.getHours()).slice(-2) + ("0" + d.getMinutes()).slice(-2);
  try { copy.name = seq.name + " - backup before " + label + " " + hh; } catch (e) {}
  try { copy.projectItem.moveBin(afxb_bin()); } catch (e) {}
  for (i = 0; i < app.project.sequences.numSequences; i++) { var o = app.project.sequences[i]; if (String(o.sequenceID) === id) { try { app.project.openSequence(o.sequenceID); } catch (e) {} try { app.project.activeSequence = o; } catch (e) {} } }
  var ok = app.project.activeSequence && String(app.project.activeSequence.sequenceID) === id;
  return afx_json({ name: copy.name, editing: app.project.activeSequence ? app.project.activeSequence.name : "", ok: ok }); }
function afxb_T(sec){ var t = new Time(); t.seconds = sec; return t; }
/* Volume "Level" value for a dB figure (0 dB = 0.1778, the scale afx_valToDb reads) */
function afxb_lvl(db){ return Math.pow(10, (db - 15) / 20); }
/* set the clip volume on one track: {kind:"a", t:track, db:+5, from:sec, to:sec} (from/to optional = whole track) */
function afxb_volume(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afx_json({ error: "no sequence" });
  var tr = seq.audioTracks[J.t]; if (!tr) return afx_json({ error: "no audio track " + J.t });
  var a = J.from == null ? -1 : J.from, b = J.to == null ? 1e12 : J.to, n = 0, miss = 0, v = afxb_lvl(J.db);
  for (var k = 0; k < tr.clips.numItems; k++) { var c = tr.clips[k]; if (c.end.seconds <= a || c.start.seconds >= b) continue;
    var p = afx_level(c); if (!p) { miss++; continue; } try { p.setValue(v, true); n++; } catch (e) { miss++; } }
  return afx_json({ set: n, missed: miss, db: J.db }); }
/* find a project item by its file */
function afxb_item(p, bin){ bin = bin || app.project.rootItem; var want = String(p).replace(/\//g, "\\").toLowerCase();
  for (var i = 0; i < bin.children.numItems; i++) { var c = bin.children[i];
    if (c.type === 2) { var r = afxb_item(p, c); if (r) return r; continue; }
    var mp = ""; try { mp = String(c.getMediaPath()).replace(/\//g, "\\").toLowerCase(); } catch (e) {}
    if (mp === want) return c; }
  return null; }
/* insert a piece of a source recording at a timeline point, ripple, on V1+A1 (the take), and the same piece of each lane file
   (game / beeps copies) overwritten into the gap on its own track: {path, a, b, at, lanes:[{path, t}]} */
function afxb_insert(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afx_json({ error: "no sequence" });
  var fps = 30; try { fps = 1 / seq.getSettings().videoFrameRate.seconds; } catch (e) {}
  var fr = function (x) { return Math.round(x * fps) / fps; }; J.a = fr(J.a); J.b = fr(J.b); J.at = fr(J.at); var d = J.b - J.a;
  var it = afxb_item(J.path); if (!it) return afx_json({ error: "not in the project: " + J.path });
  try { it.clearInPoint(); it.clearOutPoint(); } catch (e) {}
  it.setInPoint(J.a, 4); it.setOutPoint(J.b, 4);
  var res = { inserted: false, lanes: [], removedExtra: 0 };
  try { seq.insertClip(it, afxb_T(J.at).ticks, 0, 0); res.inserted = true; } catch (e) { res.error = "insert: " + e; }
  try { it.clearInPoint(); it.clearOutPoint(); } catch (e) {}
  if (!res.inserted) return afx_json(res);
  /* a multi-stream recording drops ALL its audio streams onto A1, A2, A3...: keep only A1 (the voice), take the rest off */
  var want = String(J.path).replace(/\//g, "\\").toLowerCase();
  for (var t = 1; t < seq.audioTracks.numTracks; t++) { var tr = seq.audioTracks[t];
    /* only the few clips at the insert point (binary search), not every clip on the track: this loop was most of the 3 minutes */
    var k0 = wc_idxAt(tr, J.at - 0.05), hits = [];
    for (var k = k0; k < tr.clips.numItems && tr.clips[k].start.seconds < J.at + d + 0.05; k++) { var c = tr.clips[k];
      if (c.start.seconds < J.at - 0.05 || c.end.seconds > J.at + d + 0.05) continue; var mp = ""; try { mp = String(c.projectItem.getMediaPath()).replace(/\//g, "\\").toLowerCase(); } catch (e) {}
      if (mp === want) hits.push(c); }
    for (var h = hits.length - 1; h >= 0; h--) { try { hits[h].remove(false, false); res.removedExtra++; } catch (e) {} } }
  if (J.lanes) for (var q = 0; q < J.lanes.length; q++) { var L = J.lanes[q], li = afxb_item(L.path);
    if (!li) { res.lanes.push({ path: L.path, error: "not in project" }); continue; }
    try { li.clearInPoint(); li.clearOutPoint(); } catch (e) {}
    li.setInPoint(J.a, 4); li.setOutPoint(J.b, 4);
    try { seq.overwriteClip(li, afxb_T(J.at).ticks, 0, L.t); res.lanes.push({ path: L.path, ok: true }); } catch (e) { res.lanes.push({ path: L.path, error: String(e) }); }
    try { li.clearInPoint(); li.clearOutPoint(); } catch (e) {} }
  return afx_json(res); }
/* render the mix of a stretch of the open sequence to a WAV (Premiere's own render, so it is exactly what plays) */
var AFXB_EPR = "";
function afxb_findEpr(){ if (AFXB_EPR && new File(AFXB_EPR).exists) return AFXB_EPR;
  /* the WAV presets sit in MediaIO/systempresets/3F3F3F3F_57415645 ("????WAVE") */
  var roots = [app.path, Folder.appPackage.fsName, "C:/Program Files/Adobe/Adobe Premiere Pro 2026", "C:/Program Files/Adobe/Adobe Media Encoder 2026"], cand = [];
  for (var r = 0; r < roots.length; r++) { var sp = new Folder(roots[r] + "/MediaIO/systempresets"); if (!sp.exists) continue;
    var D = sp.getFiles(); for (var i = 0; i < D.length; i++) { if (!(D[i] instanceof Folder) || !/57415645$/i.test(D[i].name)) continue;
      var F = D[i].getFiles("*.epr"); for (var j = 0; j < F.length; j++) cand.push(F[j]); }
    if (cand.length) break; }
  var best = null; for (var k = 0; k < cand.length; k++) { var n = decodeURI(cand[k].name); if (!best) best = cand[k]; if (/48/.test(n) && /16/.test(n)) { best = cand[k]; break; } if (/48/.test(n)) best = cand[k]; }
  AFXB_EPR = best ? best.fsName : ""; return AFXB_EPR; }
function afxb_eprs(){ var out = [], roots = [app.path, Folder.appPackage.fsName];
  for (var r = 0; r < roots.length; r++) { var sp = new Folder(roots[r] + "/MediaIO/systempresets"); out.push(sp.fsName + (sp.exists ? "" : " (missing)"));
    if (!sp.exists) continue; var D = sp.getFiles(); for (var i = 0; i < D.length; i++) if (D[i] instanceof Folder && /57415645$/i.test(D[i].name)) { var F = D[i].getFiles("*.epr"); for (var j = 0; j < F.length; j++) out.push(decodeURI(F[j].name)); } }
  return afx_json({ found: out, chosen: afxb_findEpr() }); }
function afxb_mixdown(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afx_json({ error: "no sequence" });
  var epr = afxb_findEpr(); if (!epr) return afx_json({ error: "no WAV export preset found in Premiere's folder" });
  var oi = null, oo = null; try { oi = seq.getInPointAsTime(); oo = seq.getOutPointAsTime(); } catch (e) {}
  var ok = null, err = "";
  var outp = new File(J.out).fsName;
  try { seq.setInPoint(afxb_T(J.from).ticks); seq.setOutPoint(afxb_T(J.to).ticks); ok = seq.exportAsMediaDirect(outp, epr, 1); } catch (e) { err = String(e); }
  /* some Premiere versions refuse a system preset or the in/out work area: try the whole-sequence-free route via encoder as a fallback */
  if (!new File(outp).exists && !err) { try { ok = seq.exportAsMediaDirect(outp, new File(epr).fsName, 1); } catch (e) { err = String(e); } }
  try { if (oi) seq.setInPoint(oi.ticks); if (oo) seq.setOutPoint(oo.ticks); } catch (e) {}
  return afx_json({ ok: new File(outp).exists, file: outp, result: String(ok), error: err, preset: epr, inT: afxb_T(J.from).ticks }); }
/* the full project item lookup is a tree walk: remember results for this run */
/* same as af_finish's afx_exportXml, but with the native Windows path (the forward-slash path made Premiere write nothing) */
function afx_exportXml(p){ var seq = app.project.activeSequence; if (!seq) return "no sequence";
  try { var f = new File(p), np = f.fsName; if (f.exists) f.remove(); seq.exportAsFinalCutProXML(np, 1); var fps = 0; try { fps = 1 / seq.getSettings().videoFrameRate.seconds; } catch (e) {}
    return new File(np).exists ? "1|" + String(seq.sequenceID) + "|" + fps + "|" + seq.name : "0 " + np; } catch (e) { return "0 " + e; } }
"afxb ok";
