/* AssetFlow 3D (Stick it in the game + 3D photo): Premiere side. ES3 only. Loaded after af_track.jsx (uses afk_json, afk_find, afk_time, afk_motion, afk_prop). */
/* put a rendered clip on the first free video track above track t, from `at` for `dur` seconds. js: {path, t, at, dur, bin} -> {track, s} */
function afs_place(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afk_json({ error: "Open a sequence in Premiere first." });
  var root = app.project.rootItem, bin = null, i, name = J.bin || "AssetFlow 3D";
  for (i = 0; i < root.children.numItems; i++) { var c = root.children[i]; if (c.type === ProjectItemType.BIN && c.name === name) bin = c; }
  if (!bin) bin = root.createBin(name);
  try { app.project.importFiles([J.path], true, bin, false); } catch (e) { return afk_json({ error: "Premiere couldn't import the new clip: " + e }); }
  var pi = null, want = String(J.path).replace(/\\/g, "/").toLowerCase();
  for (i = 0; i < bin.children.numItems; i++) { var b = bin.children[i], mp = ""; try { mp = String(b.getMediaPath()).replace(/\\/g, "/").toLowerCase(); } catch (e) {} if (mp === want) pi = b; }
  if (!pi) return afk_json({ error: "The new clip didn't import." });
  function free(tr){ var cl = tr.clips; for (var k = 0; k < cl.numItems; k++) { var x = cl[k]; if (x.end.seconds > J.at + 0.001 && x.start.seconds < J.at + J.dur - 0.001) return false; } return true; }
  var ti = -1; for (i = J.t + 1; i < seq.videoTracks.numTracks; i++) if (free(seq.videoTracks[i])) { ti = i; break; }
  if (ti < 0) { try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, seq.videoTracks.numTracks, 0); } catch (e) {} ti = seq.videoTracks.numTracks - 1; if (ti <= J.t || !free(seq.videoTracks[ti])) return afk_json({ error: "Please add an empty video track above the clip, then try again." }); }
  try { seq.videoTracks[ti].overwriteClip(pi, afk_time(J.at).ticks); } catch (e) { try { seq.videoTracks[ti].overwriteClip(pi, J.at); } catch (e2) { return afk_json({ error: "Couldn't place the clip: " + e2 }); } }
  var lay = afk_find(seq.videoTracks[ti], J.at); if (!lay) return afk_json({ error: "The clip didn't land on the timeline." });
  try { if (Math.abs(lay.end.seconds - (J.at + J.dur)) > 0.02) { var e0 = lay.end; e0.seconds = J.at + J.dur; lay.end = e0; } } catch (e) {}
  return afk_json({ track: ti, s: lay.start.seconds });
}
/* take a placed clip off the timeline again (Undo). js: {t, s} */
function afs_remove(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afk_json({ error: "no sequence" });
  var c = afk_find(seq.videoTracks[J.t], J.s); if (!c) return afk_json({ ok: true, gone: true });
  try { c.remove(false, false); } catch (e) { try { c.disabled = true; return afk_json({ ok: true, hidden: true }); } catch (e2) { return afk_json({ error: "Couldn't remove it: " + e }); } }
  return afk_json({ ok: true }); }
/* show / hide a clip. js: {t, s, on} */
function afs_enable(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afk_json({ error: "no sequence" });
  var c = afk_find(seq.videoTracks[J.t], J.s); if (!c) return afk_json({ error: "Couldn't find the clip." }); try { c.disabled = !J.on; } catch (e) { return afk_json({ error: String(e) }); } return afk_json({ ok: true }); }
function afs_comp(c, names){ try { for (var i = 0; i < c.components.numItems; i++) { var m = c.components[i]; for (var q = 0; q < names.length; q++) if (m.displayName === names[q] || m.matchName === names[q]) return m; } } catch (e) {} return null; }
/* Corner Pin keyframes on a title / graphic. js: {t, s, keys:[[seqTime, ul, ur, ll, lr] (each [x, y] in SEQUENCE pixels)], SW, SH, clear, clearFrom, clearTo}
   Adds Corner Pin if the clip doesn't have it. Works out whether Premiere wants pixels or 0..1 from the effect's own defaults. */
function afs_cornerpin(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afk_json({ error: "Open a sequence in Premiere first." });
  var c = afk_find(seq.videoTracks[J.t], J.s); if (!c) return afk_json({ error: "Couldn't find the clip (was it moved?)." });
  var cp = afs_comp(c, ["Corner Pin", "ADBE Corner Pin", "AE.ADBE Corner Pin"]);
  if (!cp) { try { app.enableQE(); var qt = qe.project.getActiveSequence().getVideoTrackAt(J.t), it = null;
      for (var i = 0; i < qt.numItems; i++) { var x = qt.getItemAt(i); if (x && x.type === "Clip" && Math.abs(parseFloat(x.start.secs) - J.s) < 0.02) { it = x; break; } }
      var fx = qe.project.getVideoEffectByName("Corner Pin"); if (it && fx) it.addVideoEffect(fx); } catch (e) {}
    cp = afs_comp(c, ["Corner Pin", "ADBE Corner Pin", "AE.ADBE Corner Pin"]); }
  if (!cp) return afk_json({ error: "Couldn't add Premiere's Corner Pin effect to \"" + c.name + "\"." });
  var P = [afk_prop(cp, ["Upper Left"]), afk_prop(cp, ["Upper Right"]), afk_prop(cp, ["Lower Left"]), afk_prop(cp, ["Lower Right"])];
  for (var p = 0; p < 4; p++) if (!P[p]) return afk_json({ error: "Corner Pin is missing a corner setting." });
  var lr = null; try { lr = P[3].getValue(); } catch (e) {}
  var norm = lr && lr.length >= 2 && Math.abs(lr[0]) <= 2.5 && Math.abs(lr[1]) <= 2.5 && !(J.norm === 0); if (J.norm === 1) norm = true;
  var off = c.inPoint.seconds - c.start.seconds, n = 0, err = "";
  for (p = 0; p < 4; p++) { var Q = P[p];
    try { if (!Q.isTimeVarying()) Q.setTimeVarying(true); else if (J.clear) { try { Q.removeKeyRange(afk_time(J.clearFrom + off), afk_time(J.clearTo + off), false); } catch (e0) {} } } catch (e) {}
    for (var k = 0; k < J.keys.length; k++) { var K = J.keys[k], v = K[p + 1], val = norm ? [v[0] / J.SW, v[1] / J.SH] : [v[0], v[1]], sec = K[0] + off, ui = (p === 3 && k === J.keys.length - 1);
      try { var tt = afk_time(sec); Q.addKey(tt); Q.setValueAtKey(tt, val, ui); n++; } catch (e1) { try { Q.addKey(sec); Q.setValueAtKey(sec, val, ui); n++; } catch (e2) { err = String(e2); } } } }
  return afk_json({ keys: n, norm: norm, err: n ? "" : err });
}
/* Undo for Corner Pin: no keyframes, corners back to the layer's own corners. js: {t, s, SW, SH} */
function afs_cpreset(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afk_json({ error: "no sequence" });
  var c = afk_find(seq.videoTracks[J.t], J.s); if (!c) return afk_json({ error: "Couldn't find the clip." });
  var cp = afs_comp(c, ["Corner Pin", "ADBE Corner Pin", "AE.ADBE Corner Pin"]); if (!cp) return afk_json({ ok: true });
  var N = ["Upper Left", "Upper Right", "Lower Left", "Lower Right"], V = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (var p = 0; p < 4; p++) { var Q = afk_prop(cp, [N[p]]); if (!Q) continue; var cur = null;
    try { var ks = Q.getKeys(); if (ks && ks.length) cur = Q.getValueAtKey(ks[0]); else cur = Q.getValue(); } catch (e) {}
    var norm = J.norm === 1 || (cur && Math.abs(cur[0]) <= 2.5 && Math.abs(cur[1]) <= 2.5 && J.norm !== 0);
    try { Q.setTimeVarying(false); } catch (e) {} try { Q.setValue(norm ? V[p] : [V[p][0] * J.SW, V[p][1] * J.SH], p === 3); } catch (e) {} }
  return afk_json({ ok: true }); }
/* what's under the playhead: the selected clip (for 3D photo). Uses afk_sel's info + playhead */
"afs ok";
