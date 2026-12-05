/* AssetFlow Easing: Premiere side. Reads the keyframes of the selected clip and re-times the motion between them with a
   custom curve. Premiere's scripting can't set Bezier handle speeds, so the curve is "baked": in-between keyframes every
   couple of frames (linear between them), which looks the same. The original keyframes are kept and can be put back. ES3. */
function afe_json(v){
  if (v === null || v === undefined) return "null"; var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null"; if (t === "boolean") return v ? "true" : "false";
  if (t === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\u0000-\u001f]/g, " ") + '"';
  if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(afe_json(v[i])); return "[" + a.join(",") + "]"; }
  var o = []; for (var k in v) if (v.hasOwnProperty(k)) o.push(afe_json(String(k)) + ":" + afe_json(v[k])); return "{" + o.join(",") + "}"; }
function afe_t(s){ var x = new Time(); x.seconds = s; return x; }
function afe_clip(){ var seq = app.project.activeSequence; if (!seq) return null; var S = null; try { S = seq.getSelection(); } catch (e) {}
  if (S && S.length) { for (var i = 0; i < S.length; i++) { try { if (S[i].mediaType && S[i].mediaType !== "Video") continue; } catch (e) {} return S[i]; } }
  for (var t = 0; t < seq.videoTracks.numTracks; t++) { var cl = seq.videoTracks[t].clips; for (var k = 0; k < cl.numItems; k++) { try { if (cl[k].isSelected()) return cl[k]; } catch (e) {} } }
  return null; }
function afe_num(v){ if (typeof v === "number") return true; if (v instanceof Array && v.length >= 1 && v.length <= 3) { for (var i = 0; i < v.length; i++) if (typeof v[i] !== "number") return false; return true; } return false; }
/* the selected clip and every setting on it that has 2+ keyframes */
function afe_read(){
  var seq = app.project.activeSequence; if (!seq) return afe_json({ error: "Open a sequence in Premiere first." });
  var C = afe_clip(); if (!C) return afe_json({ error: "Select a clip that has keyframes." });
  var fps = 30; try { fps = 1 / (Number(seq.timebase) / 254016000000); } catch (e) {}
  var W = 1920, H = 1080; try { W = seq.frameSizeHorizontal; H = seq.frameSizeVertical; } catch (e) {}
  var out = [], media = ""; try { media = C.projectItem.getMediaPath(); } catch (e) {}
  for (var c = 0; c < C.components.numItems; c++) { var cp = C.components[c];
    for (var p = 0; p < cp.properties.numItems; p++) { var P = cp.properties[p], tv = false; try { tv = P.isTimeVarying(); } catch (e) {} if (!tv) continue;
      var ks = null; try { ks = P.getKeys(); } catch (e) {} if (!ks || ks.length < 2) continue;
      var K = [], ok = true;
      for (var i = 0; i < ks.length; i++) { var v = null, it = null; try { v = P.getValueAtKey(ks[i]); } catch (e) {} try { it = P.getInterpolationTypeAtKey ? P.getInterpolationTypeAtKey(ks[i]) : null; } catch (e) {}
        if (!afe_num(v)) { ok = false; break; } K.push([ks[i].seconds, v, it]); }
      if (ok) out.push({ c: c, p: p, comp: cp.displayName, name: P.displayName, keys: K }); } }
  var ti = afe_track(seq, C), pth = ""; try { pth = app.project.path; } catch (e) {}
  return afe_json({ ti: ti, st: String(C.start.ticks), seq: String(seq.sequenceID), proj: pth, clip: C.name, id: String(C.nodeId), start: C.start.seconds, end: C.end.seconds, inPt: C.inPoint.seconds, fps: fps, W: W, H: H, media: media, props: out }); }
/* js: {id, step (seconds between baked keys), props:[{c, p, keys:[[t, v, interp]]}], curve:[[u, e]...] (sampled, u 0..1 -> eased 0..1), restore: bool}
   For each property: removes every key between its first and last original key, then puts the originals back and (unless restore)
   fills each gap with keys that follow the curve. */
function afe_ease(u, T){ var n = T.length; if (u <= 0) return T[0][1]; if (u >= 1) return T[n - 1][1];
  var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (T[m][0] <= u) lo = m; else hi = m; }
  var a = T[lo], b = T[hi], f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0; return a[1] + (b[1] - a[1]) * f; }
function afe_mix(a, b, e){ if (typeof a === "number") return a + (b - a) * e; var r = []; for (var i = 0; i < a.length; i++) r.push(a[i] + (b[i] - a[i]) * e); return r; }
function afe_apply(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afe_json({ error: "Open a sequence in Premiere first." });
  var C = afe_clip(); if (!C || String(C.nodeId) !== J.id) return afe_json({ error: "Select the same clip again (the selection changed)." });
  var keys = 0, err = "";
  for (var q = 0; q < J.props.length; q++) { var X = J.props[q], cp = C.components[X.c], P = cp ? cp.properties[X.p] : null;
    if (!P) { err = "a setting moved: press ↻"; continue; }
    var K = X.keys, t0 = K[0][0], t1 = K[K.length - 1][0];
    try { var ks = P.getKeys(); if (ks) for (var r = ks.length - 1; r >= 0; r--) { var s = ks[r].seconds; if (s >= t0 - 0.0005 && s <= t1 + 0.0005) P.removeKey(ks[r]); } } catch (e) { err = String(e); }
    var pts = [];
    for (var i = 0; i < K.length; i++) { pts.push([K[i][0], K[i][1], J.restore ? K[i][2] : 0]);
      if (J.restore || i === K.length - 1) continue;
      var a = K[i], b = K[i + 1], d = b[0] - a[0], n = Math.floor(d / J.step + 1e-6);
      for (var j = 1; j < n; j++) { var tt = a[0] + j * J.step; if (b[0] - tt < J.step * 0.5) break; pts.push([tt, afe_mix(a[1], b[1], afe_ease((tt - a[0]) / d, J.curve)), 0]); } }
    for (var m = 0; m < pts.length; m++) { var T = afe_t(pts[m][0]);
      try { P.addKey(T); P.setValueAtKey(T, pts[m][1], m === pts.length - 1); keys++; } catch (e1) { try { P.addKey(pts[m][0]); P.setValueAtKey(pts[m][0], pts[m][1], m === pts.length - 1); keys++; } catch (e2) { err = String(e2); } }
      if (pts[m][2] !== null && pts[m][2] !== undefined) { try { P.setInterpolationTypeAtKey(T, pts[m][2], false); } catch (e3) {} } } }
  return afe_json({ ok: 1, keys: keys, err: err }); }
function afe_track(seq, C){ try { if (typeof C.parentTrackIndex === "number" && C.parentTrackIndex >= 0) return C.parentTrackIndex; } catch (e) {}
  for (var t = 0; t < seq.videoTracks.numTracks; t++) { var cl = seq.videoTracks[t].clips; for (var k = 0; k < cl.numItems; k++) if (cl[k].nodeId === C.nodeId) return t; } return -1; }
/* ---------- real Bezier handles (via the project file) ----------
   1) afe_mark: put the original keys back, add one marker key in the first gap of each setting, save the project
   2) the panel writes the handles into the saved file   3) afe_close + afe_open reload it   4) afe_find + afe_verify check */
function afe_mark(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afe_json({ error: "Open a sequence in Premiere first." });
  var C = afe_clip(); if (!C || String(C.nodeId) !== J.id) return afe_json({ error: "Select the same clip again (the selection changed)." });
  var err = "";
  for (var q = 0; q < J.props.length; q++) { var X = J.props[q], P = C.components[X.c] ? C.components[X.c].properties[X.p] : null; if (!P) return afe_json({ error: "A setting moved: press ↻" });
    var K = X.keys, t0 = K[0][0], t1 = K[K.length - 1][0];
    try { var ks = P.getKeys(); if (ks) for (var r = ks.length - 1; r >= 0; r--) { var s = ks[r].seconds; if (s >= t0 - 0.0005 && s <= t1 + 0.0005) P.removeKey(ks[r]); } } catch (e) { err = String(e); }
    for (var i = 0; i < K.length; i++) { var T = afe_t(K[i][0]); try { P.addKey(T); P.setValueAtKey(T, K[i][1], false); } catch (e1) { err = String(e1); } }
    var tm = afe_t(K[0][0] + (K[1][0] - K[0][0]) * 0.37); try { P.addKey(tm); P.setValueAtKey(tm, afe_mix(K[0][1], K[1][1], 0.37), true); } catch (e2) { return afe_json({ error: "Couldn't mark " + P.displayName + ": " + e2 }); } }
  var ph = ""; try { ph = String(seq.getPlayerPosition().ticks); } catch (e) {}
  var saved = false; try { saved = app.project.save(); } catch (e) { return afe_json({ error: "Couldn't save the project: " + e }); }
  return afe_json({ ok: 1, path: app.project.path, seq: String(seq.sequenceID), ph: ph, err: err }); }
function afe_close(){ try { var ok = app.project.closeDocument(false, false); return afe_json({ ok: ok ? 1 : 0 }); } catch (e) { return afe_json({ error: String(e) }); } }
function afe_open(js){ var J = eval("(" + js + ")"), ok = false;
  try { ok = app.openDocument(J.path, true, true, true, true); } catch (e) { return afe_json({ error: String(e) }); }
  return afe_json({ ok: ok ? 1 : 0, path: app.project ? app.project.path : "" }); }
/* after the reload: open the sequence again, put the playhead back, select the clip */
function afe_find(js){ var J = eval("(" + js + ")"), seq = null;
  try { if (!app.project || String(app.project.path).replace(/\\/g, "/").toLowerCase() !== String(J.path).replace(/\\/g, "/").toLowerCase()) return afe_json({ wait: 1 }); } catch (e) { return afe_json({ wait: 1 }); }
  try { for (var i = 0; i < app.project.sequences.numSequences; i++) if (String(app.project.sequences[i].sequenceID) === J.seq) { seq = app.project.sequences[i]; break; } } catch (e) {}
  if (!seq) return afe_json({ wait: 1 });
  try { app.project.openSequence(J.seq); } catch (e) {} try { app.project.activeSequence = seq; } catch (e) {}
  try { if (J.ph) seq.setPlayerPosition(J.ph); } catch (e) {}
  var C = null; try { var cl = seq.videoTracks[J.ti].clips; for (var k = 0; k < cl.numItems; k++) if (String(cl[k].start.ticks) === J.st) { C = cl[k]; break; } } catch (e) {}
  if (!C) return afe_json({ error: "Reloaded, but couldn't find the clip again" });
  try { var S = seq.getSelection(); for (var j = 0; j < S.length; j++) S[j].setSelected(false, false); } catch (e) {}
  try { C.setSelected(true, true); } catch (e) {}
  return afe_json({ ok: 1, id: String(C.nodeId) }); }
/* what Premiere now actually plays at a few points, to compare with the curve. js: {props:[{c, p, t:[sec...]}]} */
function afe_verify(js){ var J = eval("(" + js + ")"), C = afe_clip(); if (!C) return afe_json({ error: "no clip" }); var out = [];
  for (var q = 0; q < J.props.length; q++) { var X = J.props[q], P = C.components[X.c] ? C.components[X.c].properties[X.p] : null, V = [];
    for (var i = 0; i < X.t.length; i++) { var v = null; try { v = P.getValueAtTime(afe_t(X.t[i])); } catch (e) { try { v = P.getValueAtTime(X.t[i]); } catch (e2) {} } V.push(afe_num(v) ? v : null); }
    var nk = -1, it = null; try { var ks = P.getKeys(); nk = ks ? ks.length : 0; it = P.getInterpolationTypeAtKey(ks[0]); } catch (e) {}
    out.push({ v: V, nk: nk, it: it }); }
  return afe_json({ ok: 1, props: out }); }
"afe ok";
