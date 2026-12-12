/* AssetFlow Quick tools, Premiere side (ES3). Loaded after af_track.jsx (afk_*), af_anim.jsx (afa_*), af_stick.jsx (afs_*). */
function afq_json(v){ return afk_json(v); }
/* a setting of an effect: by name (any language-safe spelling), else by its usual place in the list */
function afq_prop(cp, re, idx){ var i, P = cp.properties, n = 0; try { n = P.numItems; } catch (e) { return null; } for (i = 0; i < n; i++) { if (re.test(String(P[i].displayName))) return P[i]; } return n > 8 && idx < n ? P[idx] : null; }
function afq_names(cp){ var a = []; try { for (var i = 0; i < cp.properties.numItems; i++) a.push(cp.properties[i].displayName); } catch (e) { return "no settings"; } return a.length ? a.join(", ") : "no settings"; }
function afq_bin(name){ var root = app.project.rootItem; for (var i = 0; i < root.children.numItems; i++) { var c = root.children[i]; if (c.type === ProjectItemType.BIN && c.name === name) return c; } return root.createBin(name); }
function afq_item(bin, path){ var want = String(path).replace(/\\/g, "/").toLowerCase();
  for (var i = bin.children.numItems - 1; i >= 0; i--) { var b = bin.children[i], mp = ""; try { mp = String(b.getMediaPath()).replace(/\\/g, "/").toLowerCase(); } catch (e) {} if (mp === want) return b; } return null; }
function afq_trackFree(tr, a, b){ var cl = tr.clips; for (var k = 0; k < cl.numItems; k++) { var x = cl[k]; if (x.end.seconds > a + 0.001 && x.start.seconds < b - 0.001) return false; } return true; }
/* the sequence and where things are: playhead, size, project folder */
function afq_info(){ var seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var fps = 30; try { fps = 1 / (Number(seq.timebase) / 254016000000); } catch (e) {}
  return afq_json({ ph: seq.getPlayerPosition().seconds, fps: fps, W: seq.frameSizeHorizontal, H: seq.frameSizeVertical, proj: String(app.project.path), seq: String(seq.sequenceID) }); }
/* put files on the timeline at `at`, above everything that's there. js: {items:[{path, kind: v|a, scale}], at, bin} -> {placed:[{path, kind, t, s, e}]} */
function afq_paste(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var bin = afq_bin(J.bin || "AssetFlow Pasted"), paths = [], i, out = [], at = J.at;
  for (i = 0; i < J.items.length; i++) paths.push(J.items[i].path);
  try { app.project.importFiles(paths, true, bin, false); } catch (e) { return afq_json({ error: "Premiere couldn't import that: " + e }); }
  for (i = 0; i < J.items.length; i++) { var it = J.items[i], pi = afq_item(bin, it.path); if (!pi) { out.push({ path: it.path, error: "didn't import" }); continue; }
    var dur = 5; try { var o = pi.getOutPoint().seconds - pi.getInPoint().seconds; if (o > 0.04 && o < 36000) dur = o; } catch (e) {}
    var tracks = it.kind === "a" ? seq.audioTracks : seq.videoTracks, top = -1, t;
    for (t = 0; t < tracks.numTracks; t++) if (!afq_trackFree(tracks[t], at, at + Math.min(dur, 0.5))) top = t;   /* above whatever is under the playhead */
    var ti = -1; for (t = top + 1; t < tracks.numTracks; t++) if (afq_trackFree(tracks[t], at, at + dur)) { ti = t; break; }
    if (ti < 0) { try { app.enableQE(); var q = qe.project.getActiveSequence(); if (it.kind === "a") q.addTracks(0, 0, 1, 1, seq.audioTracks.numTracks); else q.addTracks(1, seq.videoTracks.numTracks, 0); } catch (e) {}
      tracks = it.kind === "a" ? seq.audioTracks : seq.videoTracks; ti = tracks.numTracks - 1; if (ti <= top || !afq_trackFree(tracks[ti], at, at + dur)) { out.push({ path: it.path, error: "no free track: add one above your clips" }); continue; } }
    try { tracks[ti].overwriteClip(pi, afk_time(at).ticks); } catch (e) { try { tracks[ti].overwriteClip(pi, at); } catch (e2) { out.push({ path: it.path, error: String(e2) }); continue; } }
    var c = afk_find(tracks[ti], at);
    if (c && it.scale && it.kind !== "a") { var mo = afk_motion(c); var sp = mo ? afk_prop(mo, ["Scale"]) : null; try { if (sp) sp.setValue(it.scale, true); } catch (e) {} }
    out.push({ path: it.path, kind: it.kind || "v", t: ti, s: c ? c.start.seconds : at, e: c ? c.end.seconds : at + dur });
    at = c ? c.end.seconds : at + dur; }
  return afq_json({ placed: out }); }
/* Undo for paste / pictures: take placed clips off again. js: {items:[{kind, t, s}]} */
function afq_unplace(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "no sequence" }); var n = 0;
  for (var i = 0; i < J.items.length; i++) { var x = J.items[i], tr = x.kind === "a" ? seq.audioTracks[x.t] : seq.videoTracks[x.t], c = tr ? afk_find(tr, x.s) : null;
    if (c) { try { c.remove(false, false); n++; } catch (e) { try { c.disabled = true; n++; } catch (e2) {} } } }
  return afq_json({ removed: n }); }
/* the size of a clip's own picture (from Premiere's metadata), for zooms on scaled footage */
function afq_size(pi){ try { var m = pi.getProjectMetadata(), r = /VideoInfo>\s*(\d+)\s*x\s*(\d+)/.exec(m); if (r) return [Number(r[1]), Number(r[2])]; } catch (e) {} return null; }
/* the selected video clip under the playhead (or the first selected) with its picture size and Motion */
function afq_target(){ var seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), ph = seq.getPlayerPosition().seconds, pick = null, i;
  for (i = 0; i < L.length; i++) { var c = L[i][0]; if (ph >= c.start.seconds && ph < c.end.seconds && (!pick || L[i][1] > pick[1])) pick = L[i]; }
  if (!pick && L.length) pick = L[0]; if (!pick) return afq_json({ error: "Click the clip you want to zoom into (in the timeline) first." });
  var C = pick[0], sz = afa_lsize(seq, pick[1], C, true), info = afk_info(C, "V", pick[1]);   /* the size the Transform works in (measured once) */
  info.w = sz[0]; info.h = sz[1]; info.ph = ph; info.W = seq.frameSizeHorizontal; info.H = seq.frameSizeVertical;
  var fps = 30; try { fps = 1 / (Number(seq.timebase) / 254016000000); } catch (e) {} info.fps = fps; return afq_json(info); }
/* a zoom: keyframes in the clip's one AssetFlow Transform (with motion blur). js: {t, s, blur, px, py, keys:[[sec, scale %, ax, ay (0..1 of the clip's picture)]]} */
function afq_zoom(js){ var J = eval("(" + js + ")"), K = [];
  for (var i = 0; i < J.keys.length; i++) K.push([J.keys[i][0], J.keys[i][1], J.keys[i][2], J.keys[i][3], J.px, J.py, 0]);
  J.keys = K; J.shutter = 180; return afq_tkeys(afk_json(J)); }
/* Undo a zoom / transition: its keyframes go (only in its own stretch of time). js: {t, s, a, b (media seconds)} (old: {tag}) */
function afq_unzoom(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "no sequence" });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "Couldn't find the clip." });
  var cp = afa_ours(seq, J.t, C, false); if (!cp) return afq_json({ ok: false }); var a = typeof J.a === "number" ? J.a : -1e9, b = typeof J.b === "number" ? J.b : 1e9;
  afa_clearWin(cp, AFA_MOVE, a, b, afa_unitC(cp, C)); afa_clearOthers(C, cp, a, b); return afq_json({ ok: true }); }
/* a new picture in place of a picture clip: on the track above, same time, same look (scale adjusted for the new size), original switched off.
   js: {t, s, path, factor (new pixels / old pixels)} -> {t, s} */
function afq_swap(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "Couldn't find the clip (was it moved?)." });
  var info = afk_info(C, "V", J.t), r = eval("(" + afs_place(afk_json({ path: J.path, t: J.t, at: C.start.seconds, dur: J.dur > 0 ? J.dur : C.end.seconds - C.start.seconds, bin: "AssetFlow Pictures" })) + ")");
  if (r.error) return afq_json(r);
  var N = afk_find(seq.videoTracks[r.track], r.s), mo = N ? afk_motion(N) : null;
  if (mo) { var sc = afk_prop(mo, ["Scale"]), po = afk_prop(mo, ["Position"]), ro = afk_prop(mo, ["Rotation"]), an = afk_prop(mo, ["Anchor Point"]);
    try { if (sc && typeof info.scale === "number") sc.setValue(info.scale / (J.factor || 1), true); } catch (e) {}
    try { if (po && info.pos) po.setValue(info.pos, true); } catch (e) {}
    try { if (ro && typeof info.rot === "number") ro.setValue(info.rot, true); } catch (e) {}
    try { if (an && info.anchor) an.setValue(info.anchor, true); } catch (e) {} }   /* anchor is 0..1 when Premiere reports it that way: same picture shape, same spot */
  if (J.hide) { try { C.disabled = true; } catch (e) {} }   /* v100: the original stays on by default (Ritsu wants to compare both) */
  return afq_json({ t: r.track, s: r.s }); }
/* Premiere's own video effects (for the command bar) */
function afq_effects(){ var L = []; try { app.enableQE(); var r = qe.project.getVideoEffectList(); if (r && r.length) for (var i = 0; i < r.length; i++) L.push(String(r[i])); } catch (e) {}
  return afq_json({ list: L }); }
/* put one of Premiere's effects on every selected video clip. js: {name} */
function afq_addfx(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq); if (!L.length) return afq_json({ error: "Select one or more clips first." });
  var fx = null; try { app.enableQE(); fx = qe.project.getVideoEffectByName(J.name); } catch (e) {} if (!fx) return afq_json({ error: "Premiere doesn't have an effect called \"" + J.name + "\"." });
  var n = 0; for (var i = 0; i < L.length; i++) { var q = afa_qeItem(seq, L[i][1], L[i][0]); if (!q) continue; try { q.addVideoEffect(fx); n++; } catch (e) {} }
  return afq_json({ done: n }); }

/* ---------- transitions, map zoom paths, text behind, jump anywhere ---------- */
/* keyframes for Scale, Anchor, Position and Rotation (all in 0..1 of the clip's own picture) in the clip's ONE AssetFlow Transform.
   Only the stretch of time these keys cover is replaced, so the clip's other AssetFlow moves stay. Position is the same in every key, so it's keyed at the two ends only.
   js: {t, s, blur, shutter, keys:[[sequence sec, scale %, ax, ay, px, py, rot]]} -> {keys, a, b (media seconds, for Undo)} */
function afq_tkeys(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "Couldn't find the clip (was it moved?)." });
  var cp = null, PA = null, PP = null, PS = null, PR = null, tries;
  for (tries = 0; tries < 12; tries++) {   /* Premiere can take a moment to fill in a new effect's settings: look again until they're there */
    if (tries) { $.sleep(80); C = afk_find(seq.videoTracks[J.t], J.s) || C; }
    cp = afa_ours(seq, J.t, C, tries === 0); if (!cp) continue;
    PA = afq_prop(cp, /^anchor/i, 0); PP = afq_prop(cp, /^position$/i, 1); PS = afq_prop(cp, /^scale( height)?$/i, 3); PR = afq_prop(cp, /^rotation$/i, 7);
    if (PA && PP && PS && PR) break; }
  if (!cp) return afq_json({ error: "Couldn't add a Transform effect to the clip." });
  if (!PA || !PP || !PS) return afq_json({ error: "Premiere's Transform effect didn't show its settings (" + afq_names(cp) + "). Try once more." });
  var U = afa_unitC(cp, C), off = C.inPoint.seconds - C.start.seconds, n = 0, i, rot = false, N = J.keys.length; AFA_ERR = "";
  var a = J.keys[0][0] + off, b = J.keys[N - 1][0] + off;
  afa_clearWin(cp, AFA_MOVE, a - 0.001, b + 0.001, U); afa_clearOthers(C, cp, a - 0.001, b + 0.001);
  if (J.blur) afa_shutter(cp, J.shutter || 180);
  for (i = 0; i < N; i++) if (Math.abs(J.keys[i][6] || 0) > 0.01) rot = true;
  if (!afa_tv(PA) || !afa_tv(PS) || !afa_tv(PP) || (rot && PR && !afa_tv(PR))) return afq_json({ error: AFA_ERR || "Premiere wouldn't take keyframes." });
  for (i = 0; i < N; i++) { var K = J.keys[i], last = i === N - 1, tt = K[0] + off;
    if (afa_key(PS, tt, K[1], false, 0)) n++; afa_key(PA, tt, afa_pt([K[2], K[3]], U), false, 0);
    if (i === 0 || last) afa_key(PP, tt, afa_pt([K[4], K[5]], U), last, 0);
    if (rot && PR) afa_key(PR, tt, K[6] || 0, last, 0); }
  return afq_json({ keys: n, a: a - 0.001, b: b + 0.001, err: AFA_ERR }); }
/* the two clips at a cut: two selected clips next to each other on one track, or the selected clip and its neighbour nearest the playhead */
function afq_cutpair(){ var seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), ph = seq.getPlayerPosition().seconds, a = null, b = null, i, j, ti = -1, fps = 30;
  try { fps = 1 / (Number(seq.timebase) / 254016000000); } catch (e) {}
  for (i = 0; i < L.length && !a; i++) for (j = 0; j < L.length; j++) if (i !== j && L[i][1] === L[j][1] && Math.abs(L[i][0].end.seconds - L[j][0].start.seconds) < 0.02) { a = L[i][0]; b = L[j][0]; ti = L[i][1]; break; }
  if (!a) { var pick = null; for (i = 0; i < L.length; i++) { var c = L[i][0]; if (!pick || Math.abs((c.start.seconds + c.end.seconds) / 2 - ph) < Math.abs((pick[0].start.seconds + pick[0].end.seconds) / 2 - ph)) pick = L[i]; }
    if (!pick) return afq_json({ error: "Click the two clips at the cut (Ctrl+click), or one of them with the playhead near the cut." });
    ti = pick[1]; var tr = seq.videoTracks[ti], cl = tr.clips, c0 = pick[0], prev = null, next = null;
    for (i = 0; i < cl.numItems; i++) { var x = cl[i]; if (Math.abs(x.end.seconds - c0.start.seconds) < 0.02) prev = x; if (Math.abs(x.start.seconds - c0.end.seconds) < 0.02) next = x; }
    var dEnd = Math.abs(ph - c0.end.seconds), dStart = Math.abs(ph - c0.start.seconds);
    if (next && (!prev || dEnd <= dStart)) { a = c0; b = next; } else if (prev) { a = prev; b = c0; }
    else return afq_json({ error: "There's no clip right next to that one on its track (a transition needs two clips that touch)." }); }
  function info(C){ return afq_cinfo(seq, C, ti); }
  return afq_json({ a: info(a), b: info(b), cut: b.start.seconds, W: seq.frameSizeHorizontal, H: seq.frameSizeVertical, fps: fps, ph: ph }); }
/* a rendered clip on the track above `t`, with the Motion of another clip (so it lines up exactly). js: {path, t, at, dur, src:{t, s}, bin} */
function afq_over(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var S = afk_find(seq.videoTracks[J.src.t], J.src.s); if (!S) return afq_json({ error: "Couldn't find the gameplay clip (was it moved?)." });
  var info = afk_info(S, "V", J.src.t), r = eval("(" + afs_place(afk_json({ path: J.path, t: J.t, at: J.at, dur: J.dur, bin: J.bin || "AssetFlow Pictures" })) + ")");
  if (r.error) return afq_json(r);
  var N = afk_find(seq.videoTracks[r.track], r.s), mo = N ? afk_motion(N) : null;
  if (mo) { var sc = afk_prop(mo, ["Scale"]), po = afk_prop(mo, ["Position"]), ro = afk_prop(mo, ["Rotation"]), an = afk_prop(mo, ["Anchor Point"]);
    try { if (sc && typeof info.scale === "number") sc.setValue(info.scale, true); } catch (e) {}
    try { if (po && info.pos) po.setValue(info.pos, true); } catch (e) {}
    try { if (ro && typeof info.rot === "number") ro.setValue(info.rot, true); } catch (e) {}
    try { if (an && info.anchor) an.setValue(info.anchor, true); } catch (e) {} }
  return afq_json({ t: r.track, s: r.s }); }
/* every bin and sequence in the project (for the search) */
function afq_proj(){ var bins = [], seqs = [], n = 0, i;
  function walk(it, path){ if (n > 4000) return; for (var k = 0; k < it.children.numItems; k++) { var c = it.children[k]; n++;
      if (c.type === ProjectItemType.BIN) { var p = path ? path + " / " + c.name : c.name; bins.push({ name: c.name, path: p, id: String(c.nodeId) }); walk(c, p); } } }
  try { walk(app.project.rootItem, ""); } catch (e) {}
  try { for (i = 0; i < app.project.sequences.numSequences; i++) { var s = app.project.sequences[i]; seqs.push({ name: s.name, id: String(s.sequenceID) }); } } catch (e) {}
  return afq_json({ bins: bins, seqs: seqs }); }
/* jump: open a sequence, or show a bin in the Project panel. js: {kind: seq|bin, id} */
function afq_goto(js){ var J = eval("(" + js + ")"), i;
  if (J.kind === "seq") { try { if (app.project.openSequence(J.id)) return afq_json({ ok: true }); } catch (e) {}
    try { for (i = 0; i < app.project.sequences.numSequences; i++) { var s = app.project.sequences[i]; if (String(s.sequenceID) === J.id) { app.project.activeSequence = s; return afq_json({ ok: true }); } } } catch (e) {}
    return afq_json({ error: "Couldn't open that sequence." }); }
  var hit = null; function find(it){ for (var k = 0; k < it.children.numItems && !hit; k++) { var c = it.children[k]; if (String(c.nodeId) === J.id) { hit = c; return; } if (c.type === ProjectItemType.BIN) find(c); } }
  try { find(app.project.rootItem); } catch (e) {} if (!hit) return afq_json({ error: "That bin isn't there any more." });
  try { hit.select(); return afq_json({ ok: true }); } catch (e) { return afq_json({ error: "Premiere couldn't show the bin (" + e + ")." }); } }

/* ---------- Premiere's own transitions (incl. the Film Impact ones built in since 25.5) ---------- */
function afq_trlist(){ var L = []; try { app.enableQE(); var r = qe.project.getVideoTransitionList(); if (r && r.length) for (var i = 0; i < r.length; i++) L.push(String(r[i])); } catch (e) {}
  return afq_json({ list: L }); }
function afq_cinfo(seq, C, ti){ var sz = afa_lsize(seq, ti, C, true), o = afk_info(C, "V", ti); o.w = sz[0]; o.h = sz[1]; return o; }
/* every cut among the selected clips (clips that touch on one track), left to right */
function afq_cuts(){ var seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), out = [], fps = 30, seen = {}, i, j; try { fps = 1 / (Number(seq.timebase) / 254016000000); } catch (e) {}
  for (i = 0; i < L.length; i++) for (j = 0; j < L.length; j++) if (i !== j && L[i][1] === L[j][1] && Math.abs(L[i][0].end.seconds - L[j][0].start.seconds) < 0.02) {
    var k = L[i][1] + "@" + L[i][0].start.seconds; if (seen[k]) continue; seen[k] = 1;
    out.push({ a: afq_cinfo(seq, L[i][0], L[i][1]), b: afq_cinfo(seq, L[j][0], L[j][1]), cut: L[j][0].start.seconds }); }
  if (!out.length) return afq_json({ error: "Select two or more clips next to each other on one track (they need to touch)." });
  out.sort(function(x, y){ return x.cut - y.cut; });
  return afq_json({ cuts: out, W: seq.frameSizeHorizontal, H: seq.frameSizeVertical, fps: fps }); }
/* a length the way Premiere's addTransition reads it: "seconds:frames" (e.g. "0:21") */
function afq_tc(sec, fps){ var r = Math.round(fps) || 30, f = Math.max(2, Math.round(sec * fps)), ss = Math.floor(f / r), ff = f - ss * r; return ss + ":" + (ff < 10 ? "0" : "") + ff; }
/* the transition on this track that touches the cut (Premiere's own list): {it, from, to} */
function afq_trNear(seq, ti, cut){ try { var L = seq.videoTracks[ti].transitions; for (var i = 0; i < L.numItems; i++) { var x = L[i], a = x.start.seconds, b = x.end.seconds; if (a - 0.02 <= cut && cut <= b + 0.02) return { it: x, from: a, to: b }; } } catch (e) {} return null; }
/* put one of Premiere's transitions on cuts, centred on the cut. js: {name, dur (sec), fps, cuts:[{t, s}] (the clip before each cut)} */
function afq_addtr(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var tr = null; try { app.enableQE(); tr = qe.project.getVideoTransitionByName(J.name); } catch (e) {}
  if (!tr) return afq_json({ error: "Premiere doesn't have a transition called \"" + J.name + "\"." });
  var done = 0, one = 0, err = "", tc = afq_tc(J.dur || 0.7, J.fps || 30), i;
  for (i = 0; i < J.cuts.length; i++) { var c = J.cuts[i], C = afk_find(seq.videoTracks[c.t], c.s); if (!C) { err = "a clip was moved"; continue; }
    var q = afa_qeItem(seq, c.t, C); if (!q) { err = "couldn't reach the clip"; continue; }
    var cut = C.end.seconds, ok = false;
    try { q.addTransition(tr, false, tc, "0:00", 0.5, false, true); ok = true; }   /* once: false = at the end of the clip before the cut, 0.5 = centred, false = both sides */
    catch (e) { err = String(e); try { q.addTransition(tr, false, tc); ok = true; } catch (e2) { err = String(e2); } }
    if (!ok) continue;
    /* centred when both clips have spare footage past the cut; otherwise Premiere slides it to the side that has (still a two-clip transition) */
    var T = afq_trNear(seq, c.t, cut); if (T && (T.from > cut - 0.01 || T.to < cut + 0.01)) one++;
    done++; }
  return afq_json({ done: done, total: J.cuts.length, shifted: one, err: err }); }
/* what Premiere really has on a clip (for finding problems): every effect's settings, values, keyframes, sizes. js: {t, s} */
function afq_diag(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "no sequence" });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "no clip" });
  function v2(x){ try { if (x && x.length) { var a = []; for (var i = 0; i < x.length && i < 4; i++) a.push(typeof x[i] === "number" ? Math.round(x[i] * 1000) / 1000 : String(x[i])); return a; } return typeof x === "number" ? Math.round(x * 1000) / 1000 : String(x); } catch (e) { return "?"; } }
  var out = { clip: C.name, start: C.start.seconds, end: C.end.seconds, inP: C.inPoint.seconds, file: afa_size(C.projectItem), seq: [seq.frameSizeHorizontal, seq.frameSizeVertical], fx: [] };
  for (var i = 0; i < C.components.numItems; i++) { var cp = C.components[i], f = { n: cp.displayName, p: [] };
    if (cp.displayName === "Transform" || cp.displayName === "Motion" || cp.displayName === "Opacity") {
      for (var j = 0; j < cp.properties.numItems; j++) { var P = cp.properties[j], o = { n: P.displayName }; try { o.v = v2(P.getValue()); } catch (e) { o.v = "err"; }
        try { if (P.isTimeVarying()) { var K = P.getKeys() || []; o.k = K.length; if (K.length) { o.k0 = [afa_kt(K[0]), v2(P.getValueAtKey(K[0]))]; o.k1 = [afa_kt(K[K.length - 1]), v2(P.getValueAtKey(K[K.length - 1]))]; } } } catch (e) { o.k = "err"; }
        f.p.push(o); }
      if (cp.displayName === "Transform") { f.mark = afa_mark(cp); f.w = afa_storedW(cp); f.U = afa_unitC(cp, C); } }
    out.fx.push(f); }
  return afq_json(out); }

/* ---------- zoom on a picture: the clip's own Motion (Scale + Position), no Transform, no motion blur ----------
   Big pictures (maps) through a Transform with motion blur can run Premiere's graphics card out of memory (black frames everywhere).
   Motion is how Premiere itself draws pictures, at the size they're shown. The maths needs no picture size: a frame point c shown
   s times bigger and centred means Position = middle - s * (c - Position), Scale = Scale * s.
   js: {t, s, keys:[[sequence sec, s (1 = as it is), cu, cv (0..1 of the frame)]]} -> {keys, a, b, base:{k, p}} */
function afq_mzoom(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "Couldn't find the clip (was it moved?)." });
  var mo = afa_comp(C, "Motion"), PS = afa_par(mo, "Scale"), PP = afa_par(mo, "Position"), PR = afa_par(mo, "Rotation"); if (!PS || !PP) return afq_json({ error: "The clip's Motion settings aren't reachable." });
  var off = C.inPoint.seconds - C.start.seconds, N = J.keys.length, a = J.keys[0][0] + off - 0.001, b = J.keys[N - 1][0] + off + 0.001, W = seq.frameSizeHorizontal, H = seq.frameSizeVertical, n = 0, i, r;
  /* an earlier zoom over the same stretch (Motion keys, or an AssetFlow Transform zoom) goes first, so zooms never stack */
  for (var q = 0; q < 2; q++) { var P = q ? PP : PS; try { if (P.isTimeVarying()) { var K = P.getKeys() || []; for (r = K.length - 1; r >= 0; r--) { var kt = afa_kt(K[r]); if (kt >= a && kt <= b) P.removeKey(K[r]); } if (!(P.getKeys() || []).length) P.setTimeVarying(false); } } catch (e) {} }
  for (i = 0; i < C.components.numItems; i++) { var cp = C.components[i]; if (cp.displayName === "Transform" && afa_mark(cp) >= 7000) afa_clearWin(cp, AFA_MOVE, a, b, afa_unitC(cp, C)); }
  var k = afa_restOf(PS), p = afa_restOf(PP); if (typeof k !== "number" || !p) return afq_json({ error: "Couldn't read the clip's Motion." });
  try { if (PR && Math.abs(afa_restOf(PR) || 0) > 0.01) return afq_json({ error: "rotated" }); } catch (e) {}
  var px = p[0] > 2.5, cx = px ? p[0] / W : p[0], cy = px ? p[1] / H : p[1]; AFA_ERR = "";
  if (!afa_tv(PS) || !afa_tv(PP)) return afq_json({ error: AFA_ERR || "Premiere wouldn't take keyframes." });
  for (i = 0; i < N; i++) { var Kk = J.keys[i], tt = Kk[0] + off, s = Kk[1], nx = 0.5 - s * (Kk[2] - cx), ny = 0.5 - s * (Kk[3] - cy), last = i === N - 1;
    if (afa_key(PS, tt, k * s, false, 0)) n++; afa_key(PP, tt, px ? [nx * W, ny * H] : [nx, ny], last, 0); }
  return afq_json({ keys: n, a: a, b: b, base: { k: k, p: p }, err: AFA_ERR }); }
/* Undo for a picture zoom: its Motion keys go, the clip goes back to how it was. js: {t, s, a, b, base} */
function afq_unmzoom(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "no sequence" });
  var C = afk_find(seq.videoTracks[J.t], J.s); if (!C) return afq_json({ error: "Couldn't find the clip." });
  var mo = afa_comp(C, "Motion"), L = [[afa_par(mo, "Scale"), J.base.k], [afa_par(mo, "Position"), J.base.p]], r;
  for (var q = 0; q < 2; q++) { var P = L[q][0]; if (!P) continue; try { if (P.isTimeVarying()) { var K = P.getKeys() || []; for (r = K.length - 1; r >= 0; r--) { var kt = afa_kt(K[r]); if (kt >= J.a && kt <= J.b) P.removeKey(K[r]); } if (!(P.getKeys() || []).length) P.setTimeVarying(false); }
      if (!P.isTimeVarying()) P.setValue(L[q][1], true); } catch (e) {} }
  return afq_json({ ok: true }); }

/* Premiere's audio effects too (like the Effects panel): names, and putting one on every selected audio clip. js: {name} */
function afq_aeffects(){ var L = []; try { app.enableQE(); var r = qe.project.getAudioEffectList(); if (r && r.length) for (var i = 0; i < r.length; i++) L.push(String(r[i])); } catch (e) {} return afq_json({ list: L }); }
function afq_addafx(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afq_json({ error: "Open a sequence in Premiere first." });
  var fx = null; try { app.enableQE(); fx = qe.project.getAudioEffectByName(J.name); } catch (e) {} if (!fx) return afq_json({ error: "Premiere doesn't have an audio effect called \"" + J.name + "\"." });
  var S = []; try { S = seq.getSelection(); } catch (e) {} var n = 0, qs = qe.project.getActiveSequence();
  for (var i = 0; i < S.length; i++) { var c = S[i]; try { if (c.mediaType !== "Audio") continue; } catch (e) { continue; }
    for (var t = 0; t < seq.audioTracks.numTracks; t++) { var cl = seq.audioTracks[t].clips, hit = false; for (var k = 0; k < cl.numItems && !hit; k++) if (cl[k].nodeId === c.nodeId) hit = true;
      if (!hit) continue; var qt = qs.getAudioTrackAt(t);
      for (var j = 0; j < qt.numItems; j++) { var it = qt.getItemAt(j); if (it && it.type === "Clip" && Math.abs(parseFloat(it.start.secs) - c.start.seconds) < 0.02) { try { it.addAudioEffect(fx); n++; } catch (e) {} break; } }
      break; } }
  return afq_json({ done: n }); }

"afq ok";
