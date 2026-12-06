/* AssetFlow Animate: Premiere side. Keyframes Motion / Opacity on the selected clips. ES3 only. */
var AFA_TPS = 254016000000;
function afa_json(v){
  if (v === null || v === undefined) return "null"; var t = typeof v;
  if (t === "number") return isFinite(v) ? String(v) : "null"; if (t === "boolean") return v ? "true" : "false";
  if (t === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\u0000-\u001f]/g, " ") + '"';
  if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(afa_json(v[i])); return "[" + a.join(",") + "]"; }
  var o = []; for (var k in v) if (v.hasOwnProperty(k)) o.push(afa_json(String(k)) + ":" + afa_json(v[k])); return "{" + o.join(",") + "}"; }
function afa_comp(c, n){ try { for (var i = 0; i < c.components.numItems; i++) if (c.components[i].displayName === n) return c.components[i]; } catch (e) {} return null; }
function afa_par(cp, n){ if (!cp) return null; var want = String(n).replace(/[\u2018\u2019]/g, "'"), j;   /* Premiere writes "Composition’s" with a curly apostrophe */
  for (j = 0; j < cp.properties.numItems; j++) { var d = cp.properties[j].displayName; if (d === n || String(d).replace(/[\u2018\u2019]/g, "'") === want) return cp.properties[j]; } return null; }
function afa_sel(){ var seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var n = 0, ph = 0; try { ph = seq.getPlayerPosition().seconds; } catch (e) {}
  for (var t = 0; t < seq.videoTracks.numTracks; t++) { var cl = seq.videoTracks[t].clips; for (var k = 0; k < cl.numItems; k++) { try { if (cl[k].isSelected()) n++; } catch (e) {} } }
  return afa_json({ n: n, ph: ph }); }
/* js: {tracks: [{p: "Scale"|"Position"|"Rotation"|"Opacity", k: [[sec, value], ...]}], at: "in"|"out"|"ph", dur, ease: 0 linear | 5 smooth, replace}
   values: Scale/Opacity are multipliers of the clip's own value (1 = as it is), Position is an offset [dx, dy] in frame widths, Rotation adds degrees */
function afa_apply(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var ph = 0; try { ph = seq.getPlayerPosition().seconds; } catch (e) {}
  var done = 0, skipped = 0, clips = [], at = [];
  for (var t = 0; t < seq.videoTracks.numTracks; t++) { var cl = seq.videoTracks[t].clips; for (var k = 0; k < cl.numItems; k++) { var on = false; try { on = cl[k].isSelected(); } catch (e) {} if (on) clips.push(cl[k]); } }
  if (!clips.length) return afa_json({ error: "Select one or more clips on the timeline first." });
  for (var c = 0; c < clips.length; c++) { var C = clips[c], s = C.start.seconds, e = C.end.seconds, len = e - s, ok = true;
    var t0 = J.at === "out" ? Math.max(s, e - J.dur) : J.at === "ph" ? Math.min(Math.max(ph, s), e - 0.02) : s;
    if (J.at === "ph" && (ph < s || ph > e)) { skipped++; continue; }
    var base = C.inPoint.seconds - s;   /* keyframe times are in the clip's own media time */
    for (var q = 0; q < J.tracks.length; q++) { var T = J.tracks[q], cp = T.p === "Opacity" ? afa_comp(C, "Opacity") : afa_comp(C, "Motion"), P = afa_par(cp, T.p);
      if (!P) { ok = false; continue; }
      try { var b = P.getValue(); if (P.isTimeVarying()) { var ks = P.getKeys(); if (J.replace && ks) { for (var r = ks.length - 1; r >= 0; r--) { var kt = ks[r].seconds; if (kt >= base + t0 - 0.001 && kt <= base + t0 + J.dur + 0.001) P.removeKey(ks[r]); } } b = P.getValueAtTime ? P.getValueAtTime(afa_t(base + t0)) : b; }
        else P.setTimeVarying(true);
        for (var i = 0; i < T.k.length; i++) { var kk = T.k[i], tt = afa_t(base + Math.min(e - 0.001, t0 + kk[0])), v;
          if (T.p === "Position") v = [b[0] + kk[1][0], b[1] + kk[1][1]]; else if (T.p === "Rotation") v = b + kk[1]; else v = b * kk[1];
          P.addKey(tt); P.setValueAtKey(tt, v, i === T.k.length - 1);
          try { P.setInterpolationTypeAtKey(tt, J.ease, false); } catch (e3) {} } }
      catch (e2) { ok = false; } }
    if (ok) { done++; at.push(t0); } else skipped++; }
  return afa_json({ done: done, skipped: skipped, at: at }); }
/* set one keyframe, robustly: Premiere versions differ in what addKey / setValueAtKey accept (a Time object or plain seconds).
   Returns true only if the key is really there afterwards. AFA_ERR keeps the first real error so the panel can show it. */
var AFA_ERR = "", AFA_NP = "";
function afa_names(cp){ var n = []; try { for (var j = 0; j < cp.properties.numItems; j++) n.push(cp.properties[j].displayName); } catch (e) {} return (cp.displayName || "?") + "[" + n.join("|") + "]"; }
function afa_key(P, sec, v, last, interp){
  var forms = [afa_t(sec), sec], ok = false, i, e1 = "";
  for (i = 0; i < forms.length && !ok; i++) { try { P.addKey(forms[i]); P.setValueAtKey(forms[i], v, last); ok = true; } catch (e) { e1 = String(e); } }
  if (!ok) { if (!AFA_ERR) AFA_ERR = P.displayName + ": " + e1; return false; }
  try { P.setInterpolationTypeAtKey(forms[i - 1], interp, false); } catch (e2) {}
  return true; }
function afa_tv(P){ try { if (!P.isTimeVarying()) P.setTimeVarying(true); return true; } catch (e) { if (!AFA_ERR) AFA_ERR = P.displayName + " (keyframes on): " + e; return false; } }
/* point values (Position, Anchor Point…): preset files store them as fractions of the frame, but Premiere's effects can
   want pixels. A fresh effect's Position is the centre, so it tells us which: if it's 960,540 the frame is 1920x1080 pixels. */
function afa_unit(cp){ var P = afa_par(cp, "Position") || afa_par(cp, "Center"), j;
  if (!P) for (j = 0; j < cp.properties.numItems && !P; j++) { var q0 = cp.properties[j]; if (/Center|Point/.test(q0.displayName)) { try { var w = q0.getValue(); if (w && w.length === 2) P = q0; } catch (e) {} } }
  if (!P) return null; var v = null; try { v = P.getValue(); } catch (e) {}
  if (!(v && v.length === 2 && (v[0] > 2 || v[1] > 2))) return null;
  if (cp.displayName === "Motion" || P.displayName !== "Position") { try { var q = app.project.activeSequence; return [q.frameSizeHorizontal, q.frameSizeVertical]; } catch (e) {} }   /* Motion may already be moved off centre */
  return [v[0] * 2, v[1] * 2]; }
function afa_pt(v, U){ return U && v && v.length === 2 && typeof v[0] === "number" ? [v[0] * U[0], v[1] * U[1]] : v; }
/* selected video clips with their track number: Premiere's own selection list (fast), not a walk over every clip */
function afa_selected(seq){ var R = [], S = null, t, k; try { S = seq.getSelection(); } catch (e) {}
  if (S && S.length !== undefined) { for (var i = 0; i < S.length; i++) { var c = S[i]; try { if (c.mediaType && c.mediaType !== "Video") continue; } catch (e) {}
      var ti = -1, st = c.start.seconds; try { if (typeof c.parentTrackIndex === "number") ti = c.parentTrackIndex; } catch (e) {}
      for (t = 0; t < seq.videoTracks.numTracks && ti < 0; t++) { var cl = seq.videoTracks[t].clips, lo = 0, hi = cl.numItems - 1;   /* clips are in time order: binary search by start */
        while (lo <= hi) { var m = (lo + hi) >> 1, x = cl[m], xs = x.start.seconds; if (Math.abs(xs - st) < 0.0005) { if (x.nodeId === c.nodeId) { ti = t; c = x; } break; } if (xs < st) lo = m + 1; else hi = m - 1; } }
      if (ti >= 0) R.push([c, ti]); }
    if (R.length || S.length === 0) return R; }
  for (t = 0; t < seq.videoTracks.numTracks; t++) { var cl2 = seq.videoTracks[t].clips; for (k = 0; k < cl2.numItems; k++) { var on = false; try { on = cl2[k].isSelected(); } catch (e) {} if (on) R.push([cl2[k], t]); } }
  return R; }
function afa_t(s){ var x = new Time(); x.seconds = s; return x; }
/* replay one of your Premiere presets on the selected clips. js: {fx:[{m, dn, p:[{n, v} | {n, k:[[t, v, interp]]}]}], ty: 0 stretch | 1 from the start | 2 from the end, d: preset length}
   effects that aren't Motion/Opacity are added fresh; values and keyframes are copied over by parameter name */
function afa_qeItem(seq, ti, c){ try { app.enableQE(); var qt = qe.project.getActiveSequence().getVideoTrackAt(ti);
    for (var i = 0; i < qt.numItems; i++) { var it = qt.getItemAt(i); if (it && it.type === "Clip" && Math.abs(parseFloat(it.start.secs) - c.start.seconds) < 0.02) return it; } } catch (e) {} return null; }
function afa_preset(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), t, k, i;
  if (!L.length) return afa_json({ error: "Select one or more clips on the timeline first." });
  var done = 0, missing = {}, keysSet = 0, spans = []; AFA_ERR = ""; AFA_NP = "";
  var wins = [];
  for (var c = 0; c < L.length; c++) { var C = L[c][0], s = C.start.seconds, e = C.end.seconds, len = e - s, base = C.inPoint.seconds - s, wa = 1e9, wb = -1e9;
    function when(x){ var r = J.ty === 2 ? len - (J.d - x) : J.ty === 0 && J.d > 0 ? x / J.d * len : x; return base + s + Math.max(0, Math.min(len - 0.001, r)); }
    for (var f = 0; f < J.fx.length; f++) { var F = J.fx[f], comp = null;
      if (F.m === "AE.ADBE Motion" || F.dn === "Motion") comp = afa_comp(C, "Motion");
      else if (F.m === "AE.ADBE Opacity" || F.dn === "Opacity") comp = afa_comp(C, "Opacity");
      else if (F.dn === "Transform") { comp = afa_ours(seq, L[c][1], C, true); if (!comp) { missing[F.dn] = 1; continue; } }   /* into the clip's one AssetFlow Transform */
      else { comp = afa_newest(C, F.dn, 0);   /* the same effect again: reuse it instead of stacking another */
        if (!comp) { var q = afa_qeItem(seq, L[c][1], C), fx = null; try { fx = qe.project.getVideoEffectByName(F.dn); } catch (e) {}
          if (!q || !fx) { missing[F.dn] = 1; continue; }
          var n0 = afa_count(C, F.dn); try { q.addVideoEffect(fx); } catch (e) { missing[F.dn] = 1; continue; }
          comp = afa_newest(C, F.dn, n0); if (!comp) { missing[F.dn] = 1; continue; } } }
      if (!comp) continue;
      var U = afa_unit(comp);
      var ours = comp.displayName === "Transform" && afa_mark(comp) === AFA_MARK;
      for (i = 0; i < F.p.length; i++) { var X = F.p[i], P = afa_par(comp, X.n); if (ours && /^Skew/.test(X.n)) continue; if (!P) { if (X.k && X.k.length && !AFA_NP) AFA_NP = "no " + X.n + " in " + afa_names(comp); continue; }
        if (X.k && X.k.length) { var ka = when(X.k[0][0]), kb = when(X.k[X.k.length - 1][0]); if (ka < wa) wa = ka; if (kb > wb) wb = kb;
            try { if (P.isTimeVarying()) { var ok = P.getKeys(); if (ok) for (var r = ok.length - 1; r >= 0; r--) { var kt = afa_kt(ok[r]); if (kt >= ka - 0.0005 && kt <= kb + 0.0005) P.removeKey(ok[r]); } } } catch (e5) {}   /* only its own stretch */
            if (!afa_tv(P)) continue;
            for (var j = 0; j < X.k.length; j++) if (afa_key(P, when(X.k[j][0]), afa_pt(X.k[j][1], U), j === X.k.length - 1, X.k[j][2])) keysSet++; }
        else if (X.c) { try { P.setColorValue(255, X.c[0], X.c[1], X.c[2], true); } catch (e3) { if (!AFA_ERR) AFA_ERR = X.n + ": " + e3; } }
        else if (X.v !== null && X.v !== undefined) { try { P.setValue(afa_pt(X.v, U), true); } catch (e2) { if (!AFA_ERR) AFA_ERR = X.n + ": " + e2; } } }
    }
    done++; spans.push([s, e]); if (wb >= wa) wins.push([String(C.nodeId), wa, wb]); }
  var M = []; for (var mk in missing) if (missing.hasOwnProperty(mk)) M.push(mk);
  return afa_json({ done: done, keys: keysSet, missing: M, spans: spans, wins: wins, err: AFA_ERR, np: AFA_NP }); }
/* ---------- each animation as its own Transform effect (stack them, remove one at a time) ----------
   Premiere won't let scripts rename an effect, so each one AssetFlow adds is tagged through its Skew Axis
   (with Skew at 0, Skew Axis changes nothing on screen). tag = 7000 + animation number. */
/* the effect we just added: the newest one with that name (it isn't always last in the list, e.g. after Lumetri) */
function afa_newest(C, name, before){ var last = null, n = 0; for (var i = 0; i < C.components.numItems; i++) { var c = C.components[i]; if (c.displayName === name) { n++; last = c; } } return n > before ? last : null; }
function afa_count(C, name){ var n = 0; for (var i = 0; i < C.components.numItems; i++) if (C.components[i].displayName === name) n++; return n; }
/* Basic 3D for the 3D moves (Swivel = turn left/right, Tilt = lean back/forward) */
function afa_add3d(seq, ti, C){ var have = null; for (var i = 0; i < C.components.numItems; i++) if (C.components[i].displayName === "Basic 3D") have = C.components[i]; if (have) return have;   /* one Basic 3D per clip, reused */
  var q = afa_qeItem(seq, ti, C), fx = null; try { fx = qe.project.getVideoEffectByName("Basic 3D"); } catch (e) {}
  if (!q || !fx) return null; var n0 = afa_count(C, "Basic 3D"); try { q.addVideoEffect(fx); } catch (e) { return null; } return afa_newest(C, "Basic 3D", n0); }
function afa_addTransform(seq, ti, C){ var q = afa_qeItem(seq, ti, C), fx = null; try { fx = qe.project.getVideoEffectByName("Transform"); } catch (e) {}
  if (!q || !fx) return null; var n0 = afa_count(C, "Transform"); try { q.addVideoEffect(fx); } catch (e) { return null; }
  return afa_newest(C, "Transform", n0); }
function afa_set(cp, name, v){ var P = afa_par(cp, name); if (!P) return false; try { if (P.isTimeVarying()) P.setTimeVarying(false); P.setValue(v, true); return true; } catch (e) { return false; } }
/* ---------- ONE Transform per clip for everything AssetFlow animates (moves, zooms, transitions, presets) ----------
   It's marked through Skew Axis = 9000 (Skew stays 0, so nothing changes on screen). Each new animation only replaces the
   keyframes in its own stretch of time, so a move at the start, a zoom in the middle and a transition at the end all live in it.
   Older AssetFlow Transforms (tags 7000..8999) and empty do-nothing Transforms are reused instead of adding another. */
var AFA_MARK = 9000;
/* Premiere doesn't keep a value written into Skew Axis, so the mark is the Scale Width (ignored while Uniform Scale is on) = 4321,
   or a measured picture width (>100.5). Transforms made by older versions are known by "Use Composition's Shutter Angle" off with Skew 0. */
var AFA_WMARK = 4321;
function afa_mark(cp){ var SA = afa_par(cp, "Skew Axis"), SK = afa_par(cp, "Skew"), US = afa_par(cp, "Uniform Scale"), UC = afa_par(cp, "Use Composition's Shutter Angle");
  try { if (SK && (SK.isTimeVarying() || Math.abs(SK.getValue()) > 1e-6)) return -1;
    var uni = US ? !!US.getValue() : false, W = afa_wpar(cp), wv = W && !W.isTimeVarying() ? W.getValue() : 100;
    if (uni && wv > 100.5) return AFA_MARK;
    var sa = SA && !SA.isTimeVarying() ? Math.round(SA.getValue()) : 0; if (sa >= 7000 && sa <= AFA_MARK) return sa;
    if (UC && UC.getValue() === false) return 8000;   /* made by AssetFlow before (it always turns this off) */
    return 0; } catch (e) { return -1; } }
function afa_close(a, b){ return a && b && a.length === 2 && b.length === 2 && Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01; }
function afa_idle(cp){ var j; for (j = 0; j < cp.properties.numItems; j++) { try { if (cp.properties[j].isTimeVarying()) return false; } catch (e) {} }
  try { var S = afa_par(cp, "Scale"), R = afa_par(cp, "Rotation"), O = afa_par(cp, "Opacity"), A = afa_par(cp, "Anchor Point"), Q = afa_par(cp, "Position");
    if (S && Math.abs(S.getValue() - 100) > 0.01) return false; if (R && Math.abs(R.getValue()) > 0.01) return false; if (O && Math.abs(O.getValue() - 100) > 0.01) return false;
    if (A && Q && !afa_close(A.getValue(), Q.getValue())) return false; } catch (e) { return false; } return true; }
function afa_own(cp){ afa_set(cp, "Uniform Scale", true); afa_set(cp, "Skew", 0); afa_set(cp, "Use Composition's Shutter Angle", false);
  if (!afa_storedW(cp)) { var W = afa_wpar(cp); try { if (W) { if (W.isTimeVarying()) W.setTimeVarying(false); W.setValue(AFA_WMARK, true); } } catch (e) {} }
  return cp; }
/* The Transform works in the clip's own picture pixels, and that size isn't always the file's size: with "Scale to Frame Size"
   Premiere shrinks the picture to the sequence first. The only sure way to know is a fresh Transform's centre, so it's measured once,
   when AssetFlow makes the clip's Transform, and kept in its Scale Width (unused while Uniform Scale is on). */
function afa_wpar(cp){ var P = afa_par(cp, "Scale Width"); if (P) return P; var i, n = cp.properties.numItems;
  for (i = 0; i < n - 1; i++) { var d = cp.properties[i].displayName; if (d === "Scale" || d === "Scale Height") return cp.properties[i + 1]; } return null; }
function afa_storedW(cp){ var P = afa_wpar(cp); try { var v = P && !P.isTimeVarying() ? P.getValue() : 0; return v > 100.5 && Math.abs(v - AFA_WMARK) > 0.01 ? v : 0; } catch (e) { return 0; } }
/* a new Transform, measured: its fresh Position is the centre of the picture it works on */
function afa_addMeasured(seq, ti, C){ var n0 = afa_count(C, "Transform"), n = afa_addTransform(seq, ti, C), t, v = null, tr = seq.videoTracks[ti], st = C.start.seconds; if (!n) return null;
  for (t = 0; t < 15; t++) { if (t) $.sleep(80); var C2 = (typeof afk_find === "function" ? afk_find(tr, st) : null) || C; n = afa_newest(C2, "Transform", n0) || n;   /* Premiere hands back a fresh effect late: look it up again */
    var P = afa_par(n, "Position"); try { v = P ? P.getValue() : null; } catch (e) { v = null; } if (!(v && v.length === 2)) continue;
    if (v[0] > 2) { var W = afa_wpar(n); try { if (W) W.setValue(v[0] * 2, true); } catch (e) {} }
    afa_own(n); if (afa_mark(n) === AFA_MARK) break; }
  return n; }
/* the clip's AssetFlow Transform (add = make one if there isn't a measured one; older ones are then emptied so only this one acts) */
function afa_ours(seq, ti, C, add){ var idle = null, i, mine = null;
  for (i = 0; i < C.components.numItems; i++) { var cp = C.components[i]; if (cp.displayName !== "Transform") continue; var m = afa_mark(cp);
    if (m === AFA_MARK) { mine = cp; break; } if (m >= 7000 && !mine) mine = cp; else if (!idle && m === 0 && afa_idle(cp)) idle = cp; }
  if (mine) return afa_own(mine); if (idle) return afa_own(idle); if (!add) return null;
  return afa_addMeasured(seq, ti, C); }
/* the picture size the clip's Transform works in: [w, h] (h from the file's shape) */
function afa_lsize(seq, ti, C, make){ var cp = afa_ours(seq, ti, C, make), w = cp ? afa_storedW(cp) : 0, S = afa_size(C.projectItem), W = seq.frameSizeHorizontal, H = seq.frameSizeVertical;
  if (w) return [w, w * (S ? S[1] / S[0] : H / W)]; return S || [W, H]; }
function afa_kt(k){ try { return typeof k.seconds === "number" ? k.seconds : Number(k); } catch (e) { return NaN; } }
/* where a setting rests: its first keyframe, or its value */
function afa_restOf(P){ try { if (P.isTimeVarying()) { var K = P.getKeys(); if (K && K.length) return P.getValueAtKey(K[0]); } return P.getValue(); } catch (e) { return null; } }
/* take away the keyframes of these settings between a and b (the clip's own media seconds); a setting left with none goes back to rest */
function afa_clearWin(cp, names, a, b, U0){ var left = {}, i, r;
  for (i = 0; i < names.length; i++) { var P = afa_par(cp, names[i]); if (!P) continue; var n = 0;
    try { if (P.isTimeVarying()) { var K = P.getKeys() || []; n = K.length; for (r = K.length - 1; r >= 0; r--) { var kt = afa_kt(K[r]); if (kt >= a - 0.0005 && kt <= b + 0.0005) { try { P.removeKey(K[r]); n--; } catch (e) {} } }
        if (n <= 0) P.setTimeVarying(false); } } catch (e) {}
    left[names[i]] = n > 0; }
  var A = afa_par(cp, "Anchor Point"), Q = afa_par(cp, "Position");
  if (A && Q && (left.hasOwnProperty("Anchor Point") || left.hasOwnProperty("Position"))) { var U = U0 !== undefined ? U0 : afa_unit(cp), c = afa_pt([0.5, 0.5], U), ka = left["Anchor Point"], kp = left["Position"];
    try { if (!ka && !kp && !A.isTimeVarying() && !Q.isTimeVarying()) { A.setValue(c, true); Q.setValue(c, true); } else if (!ka && !A.isTimeVarying()) A.setValue(afa_restOf(Q) || c, true); else if (!kp && !Q.isTimeVarying()) Q.setValue(afa_restOf(A) || c, true); } catch (e) {} }
  var D = { "Scale": 100, "Rotation": 0, "Opacity": 100, "Swivel": 0, "Tilt": 0 };
  for (var d in D) if (D.hasOwnProperty(d) && left.hasOwnProperty(d) && !left[d]) { var X = afa_par(cp, d); try { if (X && !X.isTimeVarying()) X.setValue(D[d], true); } catch (e) {} } }
function afa_shutter(cp, want){ var P = afa_par(cp, "Shutter Angle"); if (!P || !want) return; try { var v = P.isTimeVarying() ? 0 : P.getValue(); if (!(v >= want)) afa_set(cp, "Shutter Angle", want); } catch (e) {} }
function afa_first(C, name){ for (var i = 0; i < C.components.numItems; i++) if (C.components[i].displayName === name) return C.components[i]; return null; }
var AFA_MOVE = ["Scale", "Anchor Point", "Position", "Rotation", "Opacity"];
/* the clip's own picture size (from Premiere's metadata): the Transform's pixel units. Reading it off the Transform's Position only works
   while that Position is still in the middle, which isn't true for a reused one. */
function afa_size(pi){ try { var m = pi.getProjectMetadata(), r = /VideoInfo>\s*(\d+)\s*x\s*(\d+)/.exec(m); if (r) return [Number(r[1]), Number(r[2])]; } catch (e) {} return null; }
function afa_unitC(cp, C){ var w = afa_storedW(cp); if (w) { var S = null; try { S = afa_size(C.projectItem); } catch (e) {} var seq = app.project.activeSequence;
    return [w, w * (S ? S[1] / S[0] : seq.frameSizeVertical / seq.frameSizeHorizontal)]; }
  return afa_unit(cp); }   /* not measured (made by an older version): its centre is the best guess */
/* other AssetFlow Transforms on the clip (stacked up by older versions): emptied, so they can't add on top of the one we use
   (a zoom inside a zoom goes black; a zoom that stays at its last spot holds to the end of the clip, so clearing part of it isn't enough) */
function afa_clearOthers(C, keep){ for (var i = 0; i < C.components.numItems; i++) { var cp = C.components[i]; if (cp === keep || cp.displayName !== "Transform") continue;
    var m = afa_mark(cp); if (m >= 7000 && m <= AFA_MARK) { afa_clearWin(cp, AFA_MOVE, -1e9, 1e9, afa_unitC(cp, C)); afa_set(cp, "Shutter Angle", 0); afa_set(cp, "Skew Axis", 0); } } }
/* js: like afa_apply plus {tag, blur, loop}. Goes into the clip's one AssetFlow Transform; only its own stretch of time is replaced.
   -> {done, skipped, at, keys, wins:[[clip id, from, to (media seconds)]]} */
function afa_layer(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var ph = 0; try { ph = seq.getPlayerPosition().seconds; } catch (e) {}
  var L = afa_selected(seq);
  if (!L.length) return afa_json({ error: "Select one or more clips on the timeline first." });
  var done = 0, skipped = 0, at = [], noFx = 0, keys = 0, wins = []; AFA_ERR = ""; AFA_NP = "";
  for (var c = 0; c < L.length; c++) { var C = L[c][0], s = C.start.seconds, e = C.end.seconds;
    var t0 = J.at === "out" ? Math.max(s, e - J.dur) : J.at === "ph" ? Math.min(Math.max(ph, s), e - 0.02) : s;
    var reps = J.loop ? Math.max(1, Math.floor((e - t0) / Math.max(0.1, J.dur) + 1e-6)) : 1;   /* Alive: the cycle repeats to the end of the clip */
    if (J.at === "ph" && (ph < s || ph > e)) { skipped++; continue; }
    var need3 = false; for (var q3 = 0; q3 < J.tracks.length; q3++) if (J.tracks[q3].p === "RotY" || J.tracks[q3].p === "RotX") need3 = true;
    var fit = reps > 1 ? (e - t0) / reps / J.dur : 1;   /* Alive: cycles stretched a little so they end exactly at the clip end */
    var cp = afa_ours(seq, L[c][1], C, true); if (!cp) { noFx++; continue; }
    var b3 = need3 ? afa_add3d(seq, L[c][1], C) : afa_first(C, "Basic 3D");
    var base = C.inPoint.seconds - s, U = afa_unitC(cp, C), w0 = base + t0, w1 = base + Math.min(e - 0.001, t0 + reps * J.dur * fit);
    afa_clearWin(cp, AFA_MOVE, w0, w1, U); afa_clearOthers(C, cp, w0, w1); if (b3) afa_clearWin(b3, ["Swivel", "Tilt"], w0, w1);   /* a new animation replaces whatever was there in its own stretch */
    if (J.blur) afa_shutter(cp, 180);
    var A0 = afa_restOf(afa_par(cp, "Anchor Point")) || afa_pt([0.5, 0.5], U);   /* moves happen around where the picture rests */
    var B = { Position: A0, Scale: 100, Rotation: 0, Opacity: 100 };
    for (var q = 0; q < J.tracks.length; q++) { var T = J.tracks[q], is3 = T.p === "RotY" || T.p === "RotX", host = is3 ? b3 : cp, P = host ? afa_par(host, T.p === "RotY" ? "Swivel" : T.p === "RotX" ? "Tilt" : T.p) : null;
      if (!P) { if (!AFA_NP) AFA_NP = "no " + T.p + " in " + (host ? afa_names(host) : "Basic 3D (not available)"); continue; }
      if (!afa_tv(P)) continue;
      var drift = (is3 || T.p === "Rotation") ? T.k[T.k.length - 1][1] - T.k[0][1] : 0;   /* a full turn keeps turning: each cycle carries on from the last */
      for (var r = 0; r < reps; r++) for (var i = 0; i < T.k.length; i++) { if (r > 0 && i === 0) continue; var kk = T.k[i], b = B[T.p], v, tk = t0 + (r * J.dur + kk[0]) * fit;
        if (tk > e - 0.001) { if (reps > 1 && tk > e + 0.001) break; tk = e - 0.001; }
        if (T.p === "Position") { var o = afa_pt(kk[1], U); v = [b[0] + o[0], b[1] + o[1]]; } else if (T.p === "Rotation") v = b + kk[1] + r * drift; else if (is3) v = kk[1] + r * drift; else v = b * kk[1];
        if (afa_key(P, base + tk, v, r === reps - 1 && i === T.k.length - 1, J.ease)) keys++; } }
    done++; at.push(t0); wins.push([String(C.nodeId), w0, w1]); }
  if (!done && noFx) return afa_json({ error: "Couldn't add a Transform effect (Premiere's effect list wasn't reachable)." });
  return afa_json({ done: done, skipped: skipped, at: at, keys: keys, wins: wins, err: AFA_ERR, np: AFA_NP }); }
/* the first selected clip: does it have AssetFlow motion? -> {clip, id, keyed} */
function afa_list(){ var seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq); if (!L.length) return afa_json({ clip: null });
  var C = L[0][0], cp = afa_ours(seq, L[0][1], C, false), keyed = false;
  if (cp) for (var j = 0; j < cp.properties.numItems && !keyed; j++) { try { keyed = cp.properties[j].isTimeVarying(); } catch (e) {} }
  return afa_json({ clip: C.name, id: String(C.nodeId), keyed: keyed }); }
/* take one animation off: its keyframes (in its stretch of time) go, the rest stays. js: {id, a, b} or {all: true} -> on the selected clips */
function afa_remove(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), n = 0; if (!L.length) return afa_json({ error: "Select the clip first." });
  for (var c = 0; c < L.length; c++) { var C = L[c][0]; if (J.id && String(C.nodeId) !== J.id) continue;
    var cp = afa_ours(seq, L[c][1], C, false), b3 = afa_first(C, "Basic 3D"), a = J.all ? -1e9 : J.a, b = J.all ? 1e9 : J.b;
    if (cp) { afa_clearWin(cp, AFA_MOVE, a, b, afa_unitC(cp, C)); afa_clearOthers(C, cp, a, b); n++; } if (b3) afa_clearWin(b3, ["Swivel", "Tilt"], a, b); }
  return n ? afa_json({ ok: 1 }) : afa_json({ error: "There's no AssetFlow animation on the selected clip." }); }
"afa ok";
