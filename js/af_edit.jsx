/* AssetFlow — editing commands for Ctrl+Space (trim / move to the playhead, transitions, paste on the same track, export
   selected clips) and beat markers. Moving and trimming itself goes through afx_layout (af_finish.jsx), which parks clips
   out of the way first so nothing collides. */
var AFD_TPS = 254016000000;
function afd_json(v){
  if (v === null || v === undefined) return "null";
  var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null";
  if (t === "boolean") return v ? "true" : "false";
  if (t === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/[\u0000-\u001f]/g, " ") + '"';
  if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(afd_json(v[i])); return "[" + a.join(",") + "]"; }
  var o = []; for (var k in v) if (v.hasOwnProperty(k)) o.push(afd_json(String(k)) + ":" + afd_json(v[k])); return "{" + o.join(",") + "}";
}
function afd_fps(seq){ var f = 30; try { f = 1 / seq.getSettings().videoFrameRate.seconds; } catch (e) { try { f = AFD_TPS / Number(seq.timebase); } catch (e2) {} } return f; }
function afd_info(c, kind, t){ var p = "", id = "", nm = ""; try { p = c.projectItem.getMediaPath() || ""; } catch (e) {} try { id = c.projectItem.nodeId; } catch (e) {} try { nm = c.name; } catch (e) {}
  return { k: kind, t: t, s: c.start.seconds, e: c.end.seconds, "in": c.inPoint.seconds, out: c.outPoint.seconds, p: p, id: id, n: nm }; }
/* everything a command needs: playhead, fps, selected clips, clips under the playhead on targeted tracks, targeted tracks,
   and every clip's span per track (for "is there room") */
function afd_state(){ var seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  var ph = 0; try { ph = seq.getPlayerPosition().seconds; } catch (e) {}
  var R = { id: "", name: "", ph: ph, fps: afd_fps(seq), sel: [], under: [], targ: { V: [], A: [] }, spans: { V: [], A: [] }, end: 0 };
  try { R.id = seq.sequenceID; R.name = seq.name; } catch (e) {} try { R.end = parseFloat(seq.end) / AFD_TPS; } catch (e) {}
  for (var g = 0; g < 2; g++) { var kind = g === 0 ? "V" : "A", T = g === 0 ? seq.videoTracks : seq.audioTracks;
    for (var i = 0; i < T.numTracks; i++) { var tr = T[i], on = false; try { on = tr.isTargeted(); } catch (e) {} if (on) R.targ[kind].push(i);
      var cl = tr.clips, n = cl.numItems, sp = [];
      for (var k = 0; k < n; k++) { var c = cl[k], s = c.start.seconds, e = c.end.seconds, sel = false; sp.push([s, e]);
        try { sel = c.isSelected(); } catch (er) {}
        if (sel) R.sel.push(afd_info(c, kind, i)); else if (on && s < ph - 0.0001 && e > ph + 0.0001) R.under.push(afd_info(c, kind, i)); }
      R.spans[kind].push(sp); } }
  return afd_json(R); }
/* js: {V:[...], A:[...]} -> target exactly these tracks; returns what was targeted before */
function afd_target(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  var old = { V: [], A: [] }, n = 0;
  for (var g = 0; g < 2; g++) { var kind = g === 0 ? "V" : "A", T = g === 0 ? seq.videoTracks : seq.audioTracks, want = J[kind] || [];
    for (var i = 0; i < T.numTracks; i++) { var on = false; try { on = T[i].isTargeted(); } catch (e) {} if (on) old[kind].push(i);
      var w = false; for (var q = 0; q < want.length; q++) if (want[q] === i) w = true;
      if (w !== on) { try { T[i].setTargeted(w, true); n++; } catch (e) { return afd_json({ error: "This Premiere version can't change track targeting from a panel." }); } } } }
  return afd_json({ old: old, changed: n }); }
/* js: {range: [a, b] | null, tracks: {V:[..], A:[..]} | null} -> remove transitions (all, or the ones touching the range on those tracks) */
function afd_untrans(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  var total = 0, removed = 0, qeTried = false;
  function wanted(kind, i, s, e){ if (!J.range) return true; var L = J.tracks ? J.tracks[kind] || [] : null; if (L) { var hit = false; for (var q = 0; q < L.length; q++) if (L[q] === i) hit = true; if (!hit) return false; }
    return e > J.range[0] - 0.05 && s < J.range[1] + 0.05; }
  for (var g = 0; g < 2; g++) { var kind = g === 0 ? "V" : "A", T = g === 0 ? seq.videoTracks : seq.audioTracks;
    for (var i = 0; i < T.numTracks; i++) { var tl = null; try { tl = T[i].transitions; } catch (e) {} if (!tl) continue;
      for (var k = tl.numItems - 1; k >= 0; k--) { var x = tl[k], s = 0, e = 0; try { s = x.start.seconds; e = x.end.seconds; } catch (er) {} if (!wanted(kind, i, s, e)) continue; total++;
        var ok = false; try { x.remove(false, false); ok = true; } catch (er) { try { x.remove(); ok = true; } catch (er2) {} }
        if (ok) removed++; } } }
  /* older Premiere: the transitions collection can't remove, the QE timeline can */
  if (removed < total) { try { app.enableQE(); var qs = qe.project.getActiveSequence(); qeTried = true;
      for (g = 0; g < 2; g++) { kind = g === 0 ? "V" : "A"; var nT = g === 0 ? qs.numVideoTracks : qs.numAudioTracks;
        for (i = 0; i < nT; i++) { var qt = g === 0 ? qs.getVideoTrackAt(i) : qs.getAudioTrackAt(i), m = qt.numTransitions || 0;
          for (k = m - 1; k >= 0; k--) { var it = null; try { it = qt.getTransitionAt(k); } catch (er) {} if (!it) continue;
            var a = parseFloat(it.start.secs), b = parseFloat(it.end.secs); if (!wanted(kind, i, a, b)) continue;
            try { it.remove(); removed++; } catch (er) {} } } } } catch (e) {} }
  return afd_json({ total: total, removed: Math.min(removed, Math.max(total, removed)), qe: qeTried }); }
/* beat markers. js: {list: [[t, name, color], ...], tag} -> sequence markers with comment tag (old ones with that tag removed first) */
function afd_beatmarks(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  var M = seq.markers, rm = afd_unmarkIn(seq, J.tag), n = 0;
  for (var i = 0; i < J.list.length; i++) { var x = J.list[i]; try { var k = M.createMarker(x[0]); k.name = x[1] || ""; k.comments = J.tag; try { k.setColorByIndex(x[2]); } catch (e) {} n++; } catch (e) {} }
  return afd_json({ added: n, removed: rm }); }
function afd_unmarkIn(seq, tag){ var M = seq.markers, L = [], m = null, n = 0; try { m = M.getFirstMarker(); } catch (e) {}
  while (m) { var c = ""; try { c = m.comments; } catch (e) {} if (c === tag) L.push(m); m = M.getNextMarker(m); }
  for (var i = L.length - 1; i >= 0; i--) { try { M.deleteMarker(L[i]); n++; } catch (e) {} } return n; }
function afd_unmark(tag){ var seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." }); return afd_json({ removed: afd_unmarkIn(seq, tag) }); }
/* times of markers with this tag (all markers if none have it) */
function afd_marks(tag){ var seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  var M = seq.markers, A = [], B = [], m = null; try { m = M.getFirstMarker(); } catch (e) {}
  while (m) { var c = ""; try { c = m.comments; } catch (e) {} var t = m.start.seconds; B.push(t); if (c === tag) A.push(t); m = M.getNextMarker(m); }
  return afd_json({ tagged: A, all: B }); }
/* one export per clip range. js: {clips: [{s, e, name}], preset, out, start} */
function afd_export(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afd_json({ error: "Open a sequence in Premiere first." });
  try { app.encoder.launchEncoder(); } catch (e) { return afd_json({ error: "Couldn't start Media Encoder: " + e }); }
  var i0 = null, o0 = null; try { i0 = seq.getInPointAsTime().seconds; o0 = seq.getOutPointAsTime().seconds; } catch (e) { try { i0 = Number(seq.getInPoint()); o0 = Number(seq.getOutPoint()); } catch (e2) {} }
  function setIO(a, b){ try { seq.setInPoint(a); seq.setOutPoint(b); } catch (e) { seq.setInPoint(String(Math.round(a * AFD_TPS))); seq.setOutPoint(String(Math.round(b * AFD_TPS))); } }
  var ext = "mp4"; try { ext = String(seq.getExportFileExtension(J.preset) || ext).replace(/^\./, ""); } catch (e) {}
  var Q = [], bad = [];
  for (var i = 0; i < J.clips.length; i++) { var c = J.clips[i], f = J.out.replace(/[\\\/]+$/, "") + "/" + String(c.name).replace(/[\\\/:*?"<>|]/g, "_") + "." + ext;
    try { setIO(c.s, c.e); app.encoder.encodeSequence(seq, f, J.preset, 1, 1); Q.push(f); } catch (e) { bad.push(c.name + ": " + e); } }
  try { if (i0 !== null && o0 !== null && o0 > i0) setIO(i0, o0); } catch (e) {}
  if (J.start && Q.length) { try { app.encoder.startBatch(); } catch (e) {} }
  return afd_json({ queued: Q, failed: bad }); }

"afd ok";
