/* AssetFlow Easing: Premiere side (ExtendScript, ES3).
   Reads the keyframes of the selected clips and re-times the motion between them with a curve:
   - baked: in-between keyframes every couple of frames that follow the curve (fast, used while you adjust)
   - real handles: afe_mark adds a marker key and saves, the panel writes Bezier speed/influence into the project file,
     then afe_close / afe_open / afe_find reload it and afe_verify checks what Premiere plays.
   Clips are found by where they sit (track + start), not by selection, so clicking around in Premiere never breaks a change.
   Hold keyframes stay holds. */
function afe_json(v){
  if (v === null || v === undefined) return "null"; var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null"; if (t === "boolean") return v ? "true" : "false";
  if (t === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\u0000-\u001f]/g, " ") + '"';
  if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(afe_json(v[i])); return "[" + a.join(",") + "]"; }
  var o = []; for (var k in v) if (v.hasOwnProperty(k)) o.push(afe_json(String(k)) + ":" + afe_json(v[k])); return "{" + o.join(",") + "}"; }
var AFE_TPS = 254016000000, AFE_HOLD = 4;
function afe_t(s){ var x = new Time(); x.seconds = s; return x; }
function afe_num(v){ if (typeof v === "number") return true; if (v instanceof Array && v.length >= 1 && v.length <= 3) { for (var i = 0; i < v.length; i++) if (typeof v[i] !== "number") return false; return true; } return false; }
function afe_mix(a, b, e){ if (typeof a === "number") return a + (b - a) * e; var r = []; for (var i = 0; i < a.length; i++) r.push(a[i] + (b[i] - a[i]) * e); return r; }
function afe_same(a, b){ if (typeof a === "number") return Math.abs(a - b) < 1e-9; for (var i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) >= 1e-9) return false; return true; }
function afe_ease(u, T){ var n = T.length; if (u <= 0) return T[0][1]; if (u >= 1) return T[n - 1][1];
  var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (T[m][0] <= u) lo = m; else hi = m; }
  var a = T[lo], b = T[hi], f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0; return a[1] + (b[1] - a[1]) * f; }
function afe_fps(seq){ var f = 30; try { f = 1 / (Number(seq.timebase) / AFE_TPS); } catch (e) {} return isFinite(f) && f > 0 ? f : 30; }
function afe_seqById(id){ try { for (var i = 0; i < app.project.sequences.numSequences; i++) if (String(app.project.sequences[i].sequenceID) === String(id)) return app.project.sequences[i]; } catch (e) {} return null; }
/* which video track a clip is on: Premiere tells newer versions directly; otherwise a binary search by start time per track */
function afe_trackOf(seq, c){ try { var pt = c.parentTrackIndex; if (typeof pt === "number" && pt >= 0 && pt < seq.videoTracks.numTracks) { var cl0 = seq.videoTracks[pt].clips; if (afe_find1(cl0, c.start.seconds, c.nodeId)) return pt; } } catch (e) {}
  for (var t = 0; t < seq.videoTracks.numTracks; t++) if (afe_find1(seq.videoTracks[t].clips, c.start.seconds, c.nodeId)) return t; return -1; }
/* the clip in a track's (time-ordered) clip list that starts at sec (and has nodeId, if given) */
function afe_find1(cl, sec, nodeId){ var lo = 0, hi = cl.numItems - 1;
  while (lo <= hi) { var m = (lo + hi) >> 1, x = cl[m], xs = x.start.seconds;
    if (Math.abs(xs - sec) < 0.0005) { for (var k = Math.max(0, m - 2); k <= Math.min(cl.numItems - 1, m + 2); k++) { var y = cl[k]; if (Math.abs(y.start.seconds - sec) < 0.0005 && (!nodeId || y.nodeId === nodeId)) return y; } return null; }
    if (xs < sec) lo = m + 1; else hi = m - 1; }
  return null; }
/* the selected video clips with where they sit (sorted by time, then track). Uses the selection list only: no walk over every clip */
function afe_selected(seq){ var R = [], S = null, i; try { S = seq.getSelection(); } catch (e) {}
  if (S && S.length !== undefined) { for (i = 0; i < S.length; i++) { var c = S[i]; try { if (c.mediaType && c.mediaType !== "Video") continue; } catch (e) {} var ti = afe_trackOf(seq, c); if (ti >= 0) R.push([c, ti]); } }
  else { for (var t = 0; t < seq.videoTracks.numTracks; t++) { var cl = seq.videoTracks[t].clips; for (var k = 0; k < cl.numItems; k++) { var on = false; try { on = cl[k].isSelected(); } catch (e) {} if (on) R.push([cl[k], t]); } } }
  R.sort(function(a, b){ return a[0].start.seconds - b[0].start.seconds || a[1] - b[1]; });
  return R; }
function afe_at(seq, ti, st){ try { return afe_find1(seq.videoTracks[ti].clips, Number(st) / AFE_TPS, null); } catch (e) {} return null; }
/* cheap: what's selected right now (the panel polls this to follow your selection) */
function afe_sel(){ var seq = app.project ? app.project.activeSequence : null; if (!seq) return afe_json({ sig: "" }); var S = null; try { S = seq.getSelection(); } catch (e) {}
  if (!S || S.length === undefined) return afe_json({ sig: "?" }); var s = [String(seq.sequenceID)], n = 0;
  for (var i = 0; i < S.length && n < 60; i++) { try { if (S[i].mediaType && S[i].mediaType !== "Video") continue; } catch (e) {} s.push(S[i].nodeId); n++; }
  return afe_json({ sig: n ? s.join("|") : "" }); }
function afe_clipInfo(C, ti){
  var out = [], media = "", spd = 1;
  try { media = C.projectItem.getMediaPath(); } catch (e) {}
  try { var sv = C.getSpeed(); if (typeof sv === "number" && sv > 0 && !C.isSpeedReversed()) spd = sv; } catch (e) {}
  for (var c = 0; c < C.components.numItems; c++) { var cp = C.components[c];
    for (var p = 0; p < cp.properties.numItems; p++) { var P = cp.properties[p], tv = false; try { tv = P.isTimeVarying(); } catch (e) {} if (!tv) continue;
      var ks = null; try { ks = P.getKeys(); } catch (e) {} if (!ks || ks.length < 2) continue;
      var K = [], ok = true;
      for (var i = 0; i < ks.length; i++) { var v = null, it = null; try { v = P.getValueAtKey(ks[i]); } catch (e) {} try { it = P.getInterpolationTypeAtKey(ks[i]); } catch (e) {}
        if (!afe_num(v)) { ok = false; break; } K.push([ks[i].seconds, v, it]); }
      if (ok) out.push({ c: c, p: p, comp: cp.displayName, name: P.displayName, keys: K }); } }
  return { ti: ti, st: String(C.start.ticks), name: C.name, id: String(C.nodeId), start: C.start.seconds, end: C.end.seconds, inPt: C.inPoint.seconds, speed: spd, media: media, props: out }; }
function afe_read(){
  var seq = app.project ? app.project.activeSequence : null; if (!seq) return afe_json({ error: "Open a sequence in Premiere first." });
  var L = afe_selected(seq); if (!L.length) return afe_json({ error: "Select a clip that has keyframes." });
  var W = 1920, H = 1080; try { W = seq.frameSizeHorizontal; H = seq.frameSizeVertical; } catch (e) {}
  var pth = ""; try { pth = app.project.path; } catch (e) {}
  var clips = [], ns = [String(seq.sequenceID)]; for (var i = 0; i < L.length && i < 60; i++) { clips.push(afe_clipInfo(L[i][0], L[i][1])); }
  var S2 = null; try { S2 = seq.getSelection(); } catch (e) {} if (S2 && S2.length !== undefined) { for (var j = 0, n = 0; j < S2.length && n < 60; j++) { try { if (S2[j].mediaType && S2[j].mediaType !== "Video") continue; } catch (e) {} ns.push(S2[j].nodeId); n++; } }
  return afe_json({ seq: String(seq.sequenceID), nsig: ns.length > 1 ? ns.join("|") : "", proj: pth, fps: afe_fps(seq), W: W, H: H, more: L.length > 60 ? L.length - 60 : 0, clips: clips }); }
/* the whole sequence, a piece at a time (so Premiere never freezes for long): every clip with 2+ keyframes on something.
   js: {ti, k, n} = start at track ti, clip k, look at n clips -> {clips, ti, k, done, looked} */
function afe_readAll(js){ var J = eval("(" + js + ")"), seq = app.project ? app.project.activeSequence : null; if (!seq) return afe_json({ error: "Open a sequence in Premiere first." });
  var out = [], ti = J.ti || 0, k = J.k || 0, looked = 0, W = 1920, H = 1080; try { W = seq.frameSizeHorizontal; H = seq.frameSizeVertical; } catch (e) {}
  while (ti < seq.videoTracks.numTracks && looked < J.n) { var cl = seq.videoTracks[ti].clips;
    if (k >= cl.numItems) { ti++; k = 0; continue; }
    var c = cl[k]; k++; looked++; var info = null; try { info = afe_clipInfo(c, ti); } catch (e) {} if (info && info.props.length) out.push(info); }
  var tot = 0; try { for (var t = 0; t < seq.videoTracks.numTracks; t++) tot += seq.videoTracks[t].clips.numItems; } catch (e) {}
  var pth = ""; try { pth = app.project.path; } catch (e) {}
  return afe_json({ seq: String(seq.sequenceID), proj: pth, fps: afe_fps(seq), W: W, H: H, clips: out, ti: ti, k: k, done: ti >= seq.videoTracks.numTracks, looked: looked, total: tot }); }
/* remove every key of P between t0 and t1 (inclusive) */
function afe_clear(P, t0, t1){ try { var ks = P.getKeys(); if (ks) for (var r = ks.length - 1; r >= 0; r--) { var s = ks[r].seconds; if (s >= t0 - 0.0005 && s <= t1 + 0.0005) P.removeKey(ks[r]); } } catch (e) { return String(e); } return ""; }
function afe_put(P, t, v, last){ var T = afe_t(t); try { P.addKey(T); P.setValueAtKey(T, v, last); return T; }
  catch (e1) { try { P.addKey(t); P.setValueAtKey(t, v, last); return t; } catch (e2) { AFE_ERR = String(e2); return null; } } }
var AFE_ERR = "";
/* js: {seq, step, curve:[[u,e]...], clips:[{ti, st, props:[{c, p, keys:[[t, v, interp]], restore}]}]} */
function afe_apply(js){
  var J = eval("(" + js + ")"), seq = afe_seqById(J.seq); if (!seq) return afe_json({ error: "That sequence isn't open any more." });
  var keys = 0, miss = 0; AFE_ERR = "";
  for (var ci = 0; ci < J.clips.length; ci++) { var X = J.clips[ci], C = afe_at(seq, X.ti, X.st); if (!C) { miss++; continue; }
    for (var q = 0; q < X.props.length; q++) { var Q = X.props[q], cp = C.components[Q.c], P = cp ? cp.properties[Q.p] : null;
      if (!P) { AFE_ERR = "a setting moved: re-select the clip"; continue; }
      var K = Q.keys, t0 = K[0][0], t1 = K[K.length - 1][0], e = afe_clear(P, t0, t1); if (e) AFE_ERR = e;
      var pts = [];
      for (var i = 0; i < K.length; i++) { var hold = K[i][2] === AFE_HOLD;
        pts.push([K[i][0], K[i][1], Q.restore || hold ? K[i][2] : 0]);
        if (Q.restore || hold || i === K.length - 1) continue;
        var a = K[i], b = K[i + 1], d = b[0] - a[0]; if (!(d > 0) || afe_same(a[1], b[1])) continue;
        var n = Math.floor(d / J.step + 1e-6);
        for (var j = 1; j < n; j++) { var tt = a[0] + j * J.step; if (b[0] - tt < J.step * 0.5) break; pts.push([tt, afe_mix(a[1], b[1], afe_ease((tt - a[0]) / d, J.curve)), 0]); } }
      for (var m = 0; m < pts.length; m++) { var T = afe_put(P, pts[m][0], pts[m][1], m === pts.length - 1); if (!T) continue; keys++;
        if (pts[m][2] !== null && pts[m][2] !== undefined) { try { P.setInterpolationTypeAtKey(T, pts[m][2], false); } catch (e3) {} } } } }
  return afe_json({ ok: 1, keys: keys, miss: miss, err: AFE_ERR }); }
/* ---------- real Bezier handles ---------- */
/* put the original keys back, add one marker key inside the first moving gap of each setting, save */
function afe_mark(js){
  var J = eval("(" + js + ")"), seq = afe_seqById(J.seq); if (!seq) return afe_json({ error: "That sequence isn't open any more." });
  AFE_ERR = "";
  for (var ci = 0; ci < J.clips.length; ci++) { var X = J.clips[ci], C = afe_at(seq, X.ti, X.st); if (!C) return afe_json({ error: "A clip moved: re-select it" });
    for (var q = 0; q < X.props.length; q++) { var Q = X.props[q], cp = C.components[Q.c], P = cp ? cp.properties[Q.p] : null; if (!P) return afe_json({ error: "A setting moved: re-select the clip" });
      var K = Q.keys; afe_clear(P, K[0][0], K[K.length - 1][0]);
      for (var i = 0; i < K.length; i++) { var T = afe_put(P, K[i][0], K[i][1], false); if (T && K[i][2] !== null && K[i][2] !== undefined) { try { P.setInterpolationTypeAtKey(T, K[i][2], false); } catch (e) {} } }
      if (!afe_put(P, K[0][0] + (K[1][0] - K[0][0]) * 0.37, afe_mix(K[0][1], K[1][1], 0.37), true)) return afe_json({ error: "Couldn't mark " + P.displayName + ": " + AFE_ERR }); } }
  var ph = ""; try { ph = String(seq.getPlayerPosition().ticks); } catch (e) {}
  try { app.project.save(); } catch (e) { return afe_json({ error: "Couldn't save the project: " + e }); }
  return afe_json({ ok: 1, path: app.project.path, seq: String(seq.sequenceID), ph: ph }); }
function afe_state(){ var o = false, p = ""; try { o = !!app.project; p = o ? String(app.project.path) : ""; } catch (e) {} return afe_json({ open: o && !!p, path: p }); }
/* close + reopen in ONE Premiere-side step, so it doesn't depend on the panel getting an answer in between.
   The flag file tells AssetFlow's outside safety opener "I'm reopening it myself". */
function afe_reload(js){ var J = eval("(" + js + ")"), ok = false;
  try { ok = app.project.closeDocument(false, false); } catch (e) { return afe_json({ error: "close: " + e }); }
  if (!ok) return afe_json({ ok: 1, closed: 0 });
  try { var F = new File(J.flag); F.open("w"); F.write("1"); F.close(); } catch (e) {}
  var op = false; try { op = app.openDocument(J.path, true, true, true, true); } catch (e) {}
  return afe_json({ ok: 1, closed: 1, opened: op ? 1 : 0 }); }
function afe_close(){ try { var ok = app.project.closeDocument(false, false); return afe_json({ ok: ok ? 1 : 0 }); } catch (e) { return afe_json({ error: String(e) }); } }
function afe_open(js){ var J = eval("(" + js + ")"), ok = false;
  try { ok = app.openDocument(J.path, true, true, true, true); } catch (e) { return afe_json({ error: String(e) }); }
  return afe_json({ ok: ok ? 1 : 0 }); }
/* after the reload: open the sequence again, put the playhead back, select the clips again. js: {path, seq, ph, clips:[{ti, st}]} */
function afe_find(js){ var J = eval("(" + js + ")"), seq;
  try { if (!app.project || String(app.project.path).replace(/\\/g, "/").toLowerCase() !== String(J.path).replace(/\\/g, "/").toLowerCase()) return afe_json({ wait: 1 }); } catch (e) { return afe_json({ wait: 1 }); }
  seq = afe_seqById(J.seq); if (!seq) return afe_json({ wait: 1 });
  try { app.project.openSequence(J.seq); } catch (e) {} try { app.project.activeSequence = seq; } catch (e) {}
  try { if (J.ph) seq.setPlayerPosition(J.ph); } catch (e) {}
  try { var S = seq.getSelection(); for (var j = 0; j < S.length; j++) S[j].setSelected(false, false); } catch (e) {}
  var found = 0; for (var i = 0; i < J.clips.length; i++) { var C = afe_at(seq, J.clips[i].ti, J.clips[i].st); if (C) { found++; try { C.setSelected(true, i === J.clips.length - 1); } catch (e) {} } }
  if (!found) return afe_json({ error: "Reloaded, but couldn't find the clip again" });
  return afe_json({ ok: 1, found: found }); }
/* what Premiere plays at given times. js: {seq, clips:[{ti, st, props:[{c, p, t:[sec...]}]}]} */
function afe_verify(js){ var J = eval("(" + js + ")"), seq = afe_seqById(J.seq), out = []; if (!seq) return afe_json({ error: "no sequence" });
  for (var ci = 0; ci < J.clips.length; ci++) { var X = J.clips[ci], C = afe_at(seq, X.ti, X.st), PO = [];
    for (var q = 0; q < X.props.length; q++) { var Q = X.props[q], P = C && C.components[Q.c] ? C.components[Q.c].properties[Q.p] : null, V = [];
      for (var i = 0; i < Q.t.length; i++) { var v = null; if (P) { try { v = P.getValueAtTime(afe_t(Q.t[i])); } catch (e) { try { v = P.getValueAtTime(Q.t[i]); } catch (e2) {} } } V.push(afe_num(v) ? v : null); }
      PO.push(V); }
    out.push(PO); }
  return afe_json({ ok: 1, clips: out }); }
/* move the playhead (the loop). expect = where AssetFlow last put it: anywhere else means you moved it, so the loop stops */
function afe_seek(js){ var J = eval("(" + js + ")"), seq = app.project ? app.project.activeSequence : null; if (!seq) return afe_json({ error: "no sequence open" });
  var pos = -1; try { pos = seq.getPlayerPosition().seconds; } catch (e) {}
  if (J.expect >= 0 && pos >= 0 && Math.abs(pos - J.expect) > (J.tol || 0.07)) return afe_json({ moved: 1, pos: pos });
  if (J.t >= 0) { try { seq.setPlayerPosition(String(Math.round(J.t * AFE_TPS))); } catch (e) { return afe_json({ error: String(e) }); } }
  return afe_json({ ok: 1, pos: pos }); }
"afe ok";
