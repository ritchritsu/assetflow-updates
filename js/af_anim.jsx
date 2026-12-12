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
/* the preset's i-th setting on this effect: by its place in the list when the name matches there, otherwise the same-named one
   counted in order (Lumetri has two "Saturation"s, two "Input LUT"s, many unnamed ones; the name alone picked the wrong one) */
function afa_nn(s){ return String(s).replace(/[\u2018\u2019]/g, "'").replace(/^\s+|\s+$/g, ""); }
function afa_parP(cp, list, i){ var X = list[i], want = afa_nn(X.n), j, k, occ = 0;
  try { if (typeof X.i === "number" && X.i < cp.properties.numItems && afa_nn(cp.properties[X.i].displayName) === want) return cp.properties[X.i]; } catch (e) {}
  if (!want) { try { if (typeof X.i === "number" && X.i < cp.properties.numItems) { var B = cp.properties[X.i], bv = X.k && X.k.length ? X.k[0][1] : X.v;
        if (bv !== undefined && bv !== null && afa_sameType(B, bv)) return B; } } catch (e) {} return null; }
  for (k = 0; k < i; k++) if (afa_nn(list[k].n) === want) occ++;
  for (j = 0; j < cp.properties.numItems; j++) if (afa_nn(cp.properties[j].displayName) === want) { if (occ === 0) return cp.properties[j]; occ--; }
  return null; }
/* only write a value of the kind the setting holds (a checkbox gets true/false, a number gets a number): no "Illegal Parameter type" */
function afa_sameType(P, v){ var c; try { c = P.getValue(); } catch (e) { return true; } if (c === null || c === undefined) return true;
  var isA = function(x){ return x && typeof x === "object" && x.length !== undefined; };
  if (typeof c === "boolean" || typeof v === "boolean") return typeof c === typeof v;
  if (isA(c) || isA(v)) return !!(isA(c) && isA(v)) && c.length === v.length;
  return typeof c === typeof v; }
function afa_rgb(v){ var h = function(d){ return Math.floor(Math.floor(v / d) % 65536 / 256); }; return [h(4294967296), h(65536), h(1)]; }
/* ---------- exact keyframe easing ----------
   Premiere's scripting can only pick a keyframe's kind (linear / Bezier / hold), not its speed and influence, so a preset's
   eased keys came out with Premiere's default ease ("feels slower"). Its curve is worked out here from the speed + influence
   saved in the preset (and the path's own curve for Position) and written as one key per frame: every frame matches. */
function afa_cub(a, b, s){ var u = 1 - s; return 3 * u * u * s * a + 3 * u * s * s * b + s * s * s; }
function afa_ezY(x1, y1, x2, y2, x){ var lo = 0, hi = 1, m, i; for (i = 0; i < 40; i++) { m = (lo + hi) / 2; if (afa_cub(x1, x2, m) < x) lo = m; else hi = m; } return afa_cub(y1, y2, (lo + hi) / 2); }
function afa_isP(v){ return v && typeof v === "object" && v.length === 2; }
function afa_dist(a, b){ var x = b[0] - a[0], y = b[1] - a[1]; return Math.sqrt(x * x + y * y); }
/* value between keys a and b at u (0..1 of the time between them) */
function afa_segV(a, b, u, dt){ var v0 = a[1], v1 = b[1], ea = a[3], eb = b[3], pt = afa_isP(v0) && afa_isP(v1), i;
  if (a[2] === 4) return v0;
  var lin = !ea || !eb || (a[2] === 0 && b[2] === 0);
  var path = null, L = 0, D;
  if (pt) { var c1 = ea && ea.length >= 8 ? [v0[0] + ea[6], v0[1] + ea[7]] : v0, c2 = eb && eb.length >= 8 ? [v1[0] + eb[4], v1[1] + eb[5]] : v1;
    path = [[0, v0]]; var pr = v0;
    for (i = 1; i <= 48; i++) { var s = i / 48, q = 1 - s, w0 = q * q * q, w1 = 3 * q * q * s, w2 = 3 * q * s * s, w3 = s * s * s;
      var p = [w0 * v0[0] + w1 * c1[0] + w2 * c2[0] + w3 * v1[0], w0 * v0[1] + w1 * c1[1] + w2 * c2[1] + w3 * v1[1]]; L += afa_dist(pr, p); path.push([L, p]); pr = p; }
    D = L; } else D = v1 - v0;
  var f;
  if (lin || Math.abs(D) < 1e-12) f = u;
  else { var oi = a[2] === 0 ? 1 / 3 : ea[3], os = a[2] === 0 ? D / dt : ea[2], ii = b[2] === 0 ? 1 / 3 : eb[1], is = b[2] === 0 ? D / dt : eb[0];
    oi = Math.max(0.0001, Math.min(1, oi)); ii = Math.max(0.0001, Math.min(1, ii)); if (oi + ii > 1) { var sc = oi + ii; oi /= sc; ii /= sc; }
    var y1 = os * oi * dt / D, y2 = 1 - is * ii * dt / D;
    if (pt) { y1 = Math.max(0, Math.min(1, y1)); y2 = Math.max(0, Math.min(1, y2)); }   /* along a path Premiere doesn't run past the key */
    f = afa_ezY(oi, y1, 1 - ii, y2, u); }
  if (!pt) return v0 + (v1 - v0) * f;
  if (L < 1e-12) return v0;
  var d = Math.max(0, Math.min(1, f)) * L, j = 1; while (j < path.length - 1 && path[j][0] < d) j++;
  var A = path[j - 1], Bp = path[j], r = Bp[0] > A[0] ? (d - A[0]) / (Bp[0] - A[0]) : 0;
  return [A[1][0] + (Bp[1][0] - A[1][0]) * r, A[1][1] + (Bp[1][1] - A[1][1]) * r]; }
var AFA_BAKE = false;   /* per-frame keys: exact, but they hide the preset's two keys and you asked for the real keys back. Off. */
function afa_needBake(a, b){ return AFA_BAKE && a[2] !== 4 && !!(a[3] && b[3]) && !(a[2] === 0 && b[2] === 0) && (typeof a[1] === "number" || afa_isP(a[1])); }
/* write the preset's keys K ([sec, value, kind, ease]) onto P; eased stretches get a key on every frame. Returns keys written. */
function afa_bake(P, K, when, inv, base, s, fd, U){ var out = [], j, n = 0;
  for (j = 0; j < K.length; j++) { var a = K[j], ma = when(a[0]), pb = j > 0 && afa_needBake(K[j - 1], a);   /* pb: the stretch into this key was baked, so it lands linearly */
    if (j === K.length - 1 || !afa_needBake(a, K[j + 1])) { out.push([ma, a[1], a[2] === 4 ? 4 : a[2] === 0 || pb ? 0 : 5, 1]); continue; }
    var b = K[j + 1], mb = when(b[0]), dt = b[0] - a[0]; out.push([ma, a[1], 0, 1]);
    if (!(dt > 0) || !(mb > ma)) continue;
    var f0 = Math.floor((ma - base) / fd + 1e-6) + 1, f1 = Math.ceil((mb - base) / fd - 1e-6) - 1, c = 0;
    for (var fi = f0; fi <= f1 && c < 2000; fi++, c++) { var m = fi * fd + base; if (m <= ma + 1e-6 || m >= mb - 1e-6) continue;
      var u = (inv(m) - a[0]) / dt; if (!(u > 0 && u < 1)) continue; out.push([m, afa_segV(a, b, u, dt), 0, 0]); } }
  if (out.length > K.length) { var nf = afa_fit(P, out, U); if (nf) return nf; }   /* fewest keys Premiere's own curves need to follow the preset */
  out = afa_thin(out, U);
  for (j = 0; j < out.length; j++) if (afa_key(P, out[j][0], afa_pt(out[j][1], U), j === out.length - 1, out[j][2])) n++;
  return n; }
/* Premiere's curves can't be given the preset's ease, but they can be measured: put down the preset's own keys, read back what
   Premiere plays at every frame (getValueAtTime), add a key where it's furthest off, repeat until every frame is within 1 px.
   Tried with each key kind (Bezier, linear, auto…): the one needing the fewest keys wins. */
function afa_err(v, t){ if (v === null || v === undefined) return 1e9; if (afa_isP(t)) { if (!afa_isP(v)) return 1e9; var x = v[0] - t[0], y = v[1] - t[1]; return Math.sqrt(x * x + y * y); } return typeof v === "number" ? Math.abs(v - t) * 4 : 1e9; }
function afa_clearKeys(P, a, b){ try { if (!P.isTimeVarying()) return; var K = P.getKeys() || []; for (var r = K.length - 1; r >= 0; r--) { var kt = afa_kt(K[r]); if (kt >= a - 0.0005 && kt <= b + 0.0005) P.removeKey(K[r]); } } catch (e) {} }
function afa_fit(P, out, U){ if (out.length < 3 || !P.getValueAtTime) return 0;
  var a = out[0][0], b = out[out.length - 1][0], modes = [-5, 5, 0, -2, 2, 3, 1], best = null, c, it, i, q, T = [];
  for (i = 0; i < out.length; i++) T.push(afa_pt(out[i][1], U));
  for (c = 0; c < modes.length; c++) { var mode = modes[c], sel = {};
    for (i = 0; i < out.length; i++) if (out[i][3] || i === 0 || i === out.length - 1) sel[i] = 1;
    var km = function(q, o){ return o[2] === 4 ? 4 : mode < 0 ? (q === 0 ? 0 : -mode) : mode; }, added = -1;
    for (it = 0; it < 16; it++) { var idx = []; for (i = 0; i < out.length; i++) if (sel[i]) idx.push(i);
      if (best && idx.length >= best.idx.length) break;
      if (added < 0) { afa_clearKeys(P, a, b); if (!afa_tv(P)) return 0; for (q = 0; q < idx.length; q++) afa_key(P, out[idx[q]][0], T[idx[q]], false, km(q, out[idx[q]])); }
      else afa_key(P, out[added][0], T[added], false, km(1, out[added]));   /* only the new key: the others are already there */
      var w = -1, wi = -1;
      for (i = 0; i < out.length; i++) { if (sel[i]) continue; var v = null; try { v = P.getValueAtTime(afa_t(out[i][0])); } catch (e) {} var d = afa_err(v, T[i]); if (d > w) { w = d; wi = i; } }
      if (w <= 1) { best = { idx: idx, mode: mode }; break; }
      if (wi < 0) break; sel[wi] = 1; added = wi; } }
  afa_clearKeys(P, a, b); if (!best) return 0;
  for (q = 0; q < best.idx.length; q++) { var o2 = out[best.idx[q]]; afa_key(P, o2[0], T[best.idx[q]], q === best.idx.length - 1, o2[2] === 4 ? 4 : best.mode < 0 ? (q === 0 ? 0 : -best.mode) : best.mode); }
  AFA_FIT = best.idx.length + "k/m" + best.mode; return best.idx.length; }
var AFA_FIT = "";
/* drop the per-frame keys a straight line between their neighbours already lands on (within 0.05 px / 0.005): long gentle
   stretches need few keys, the fast curved part keeps one per frame. Preset keys (kind 5 / 4) are always kept. */
function afa_thin(K, U){ if (K.length < 4) return K; var keep = [], i, sx = U ? U[0] : 1, sy = U ? U[1] : 1;
  for (i = 0; i < K.length; i++) keep.push(K[i][2] !== 0 || i === 0 || i === K.length - 1);
  function dev(a, b, c){ var u = (K[c][0] - K[a][0]) / (K[b][0] - K[a][0]), va = K[a][1], vb = K[b][1], vc = K[c][1];
    if (afa_isP(va)) { var x = (va[0] + (vb[0] - va[0]) * u - vc[0]) * sx, y = (va[1] + (vb[1] - va[1]) * u - vc[1]) * sy; return Math.sqrt(x * x + y * y) / (U ? 0.05 : 0.0005); }
    return Math.abs(va + (vb - va) * u - vc) / 0.005; }
  var st = [], p0 = 0; for (i = 1; i < K.length; i++) if (keep[i]) { st.push([p0, i]); p0 = i; }   /* each stretch between keys that must stay */
  while (st.length) { var r = st.pop(), a = r[0], b = r[1]; if (b - a < 2) continue; var w = -1, wi = -1;
    for (i = a + 1; i < b; i++) { var d = dev(a, b, i); if (d > w) { w = d; wi = i; } }
    if (w > 1) { keep[wi] = true; st.push([a, wi]); st.push([wi, b]); } }
  var o = []; for (i = 0; i < K.length; i++) if (keep[i]) o.push(K[i]); return o; }
function afa_preset(js){
  var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), t, k, i;
  if (!L.length) return afa_json({ error: "Select one or more clips on the timeline first." });
  var done = 0, missing = {}, keysSet = 0, spans = []; AFA_ERR = ""; AFA_NP = ""; AFA_NM = ""; AFA_FIT = ""; AFA_BAKE = J.exact === true;
  var wins = [];
  for (var c = 0; c < L.length; c++) { var C = L[c][0], s = C.start.seconds, e = C.end.seconds, len = e - s, base = C.inPoint.seconds - s, wa = 1e9, wb = -1e9;
    function when(x){ var r = J.ty === 2 ? len - (J.d - x) : J.ty === 0 && J.d > 0 ? x / J.d * len : x; return base + s + Math.max(0, Math.min(len - 0.001, r)); }
    function inv(m){ var r = m - base - s; return J.ty === 2 ? J.d - (len - r) : J.ty === 0 && J.d > 0 ? r * J.d / len : r; }   /* media second -> preset second */
    for (var f = 0; f < J.fx.length; f++) { var F = J.fx[f], comp = null;
      if (F.m === "AE.ADBE Motion" || F.dn === "Motion") comp = afa_comp(C, "Motion");
      else if (F.m === "AE.ADBE Opacity" || F.dn === "Opacity") comp = afa_comp(C, "Opacity");
      else if (F.dn === "Transform") { comp = afa_ours(seq, L[c][1], C, true); if (!comp) { missing[F.dn] = 1; continue; } }   /* into the clip's one AssetFlow Transform */
      else { comp = afa_newest(C, F.dn, 0);   /* the same effect again: reuse it instead of stacking another */
        if (!comp && F.only) continue;   /* only: change it if the clip has one (e.g. turn off a glow an earlier look added), never add it */
        if (!comp) { var q = afa_qeItem(seq, L[c][1], C), fx = null; try { fx = qe.project.getVideoEffectByName(F.dn); } catch (e) {}
          if (!q || !fx) { missing[F.dn] = 1; continue; }
          var n0 = afa_count(C, F.dn); try { q.addVideoEffect(fx); } catch (e) { missing[F.dn] = 1; continue; }
          comp = afa_newest(C, F.dn, n0); if (!comp) { missing[F.dn] = 1; continue; } } }
      if (!comp) continue;
      try { var nm = F.inm || J.n; if (nm) { var b0 = afa_cname(comp); try { comp.instanceName = nm; } catch (eA) {} try { if (afa_cname(comp) !== nm) comp.displayName = F.dn + " (" + nm + ")"; } catch (eB) {}
          AFA_NM = "was[" + b0 + "] now[" + afa_cname(comp) + "|" + comp.displayName + "]"; } } catch (eN) { AFA_NM = "rename: " + eN; }
      var U = afa_unit(comp);
      var ours = comp.displayName === "Transform" && afa_mark(comp) === AFA_MARK, pu = true, W0 = ours ? afa_wpar(comp) : null;
      for (i = 0; i < F.p.length; i++) if ((F.p[i].n === "Uniform Scale" || (afa_nn(F.p[i].n) === "" && F.p[i].i === 2)) && F.p[i].v === false) pu = false;
      var fd = 0; try { fd = Number(seq.timebase) / AFA_TPS; } catch (e) {} if (!(fd > 0.001 && fd < 1)) fd = 1 / 30;
      for (i = 0; i < F.p.length; i++) { var X = F.p[i];
        var P = afa_parP(comp, F.p, i) || (X.n === "Scale Height" ? afa_par(comp, "Scale") : X.n === "Scale" ? afa_par(comp, "Scale Height") : null);   /* Premiere calls it Scale or Scale Height depending on Uniform Scale */
        if (!P && /^\s*$/.test(X.n)) continue;
        /* in AssetFlow's own Transform the mark (Scale Width 4321) stays while the preset scales evenly: Scale Width does nothing then */
        if (ours && pu && P && (P === W0 || afa_nn(P.displayName) === "Scale Width")) continue;   /* an unnamed setting (Lumetri has many) that isn't where the preset had it: leave it */
        if (X.c === undefined && typeof X.v === "number" && X.v > 1e17) X = { n: X.n, c: afa_rgb(X.v) };   /* a colour saved as one big number by older AssetFlow */
        if (!P) { if (X.k && X.k.length && !AFA_NP) AFA_NP = "no " + X.n + " in " + afa_names(comp); continue; }
        if (X.k && X.k.length) { var ka = when(X.k[0][0]), kb = when(X.k[X.k.length - 1][0]); if (ka < wa) wa = ka; if (kb > wb) wb = kb;
            try { if (P.isTimeVarying()) { var ok = P.getKeys(); if (ok) for (var r = ok.length - 1; r >= 0; r--) { var kt = afa_kt(ok[r]); if (kt >= ka - 0.0005 && kt <= kb + 0.0005) P.removeKey(ok[r]); } } } catch (e5) {}   /* only its own stretch */
            if (!afa_tv(P)) continue;
            keysSet += afa_bake(P, X.k, when, inv, base, s, fd, U); }
        else if (X.c) { try { P.setColorValue(255, X.c[0], X.c[1], X.c[2], true); } catch (e3) { if (!AFA_ERR) AFA_ERR = X.n + ": " + e3; } }
        else if (X.v !== null && X.v !== undefined) { if (!afa_sameType(P, X.v)) continue; try { P.setValue(afa_pt(X.v, U), true); } catch (e2) { if (!AFA_ERR) AFA_ERR = X.n + ": " + e2; } } }
    }
    done++; spans.push([s, e]); if (wb >= wa) { wins.push([String(C.nodeId), wa, wb]); if (J.mark && J.n) afa_mkr(C, J.n, wa, wb); } }
  var M = []; for (var mk in missing) if (missing.hasOwnProperty(mk)) M.push(mk);
  return afa_json({ done: done, keys: keysSet, missing: M, spans: spans, wins: wins, err: AFA_ERR, np: AFA_NP, nm: AFA_NM + (AFA_FIT ? " fit " + AFA_FIT : "") }); }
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
  try { var uni = US ? !!US.getValue() : false, W = afa_wpar(cp), wv = W && !W.isTimeVarying() ? W.getValue() : 100;
    if (uni && wv > 100.5) return AFA_MARK;
    if (SK && (SK.isTimeVarying() || Math.abs(SK.getValue()) > 1e-6)) return -1;
    var sa = SA && !SA.isTimeVarying() ? Math.round(SA.getValue()) : 0; if (sa >= 7000 && sa <= AFA_MARK) return sa;
    if (UC && UC.getValue() === false) return 8000;   /* made by AssetFlow before (it always turns this off) */
    return 0; } catch (e) { return -1; } }
function afa_close(a, b){ return a && b && a.length === 2 && b.length === 2 && Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01; }
function afa_idle(cp){ var j; for (j = 0; j < cp.properties.numItems; j++) { try { if (cp.properties[j].isTimeVarying()) return false; } catch (e) {} }
  try { var S = afa_par(cp, "Scale"), R = afa_par(cp, "Rotation"), O = afa_par(cp, "Opacity"), A = afa_par(cp, "Anchor Point"), Q = afa_par(cp, "Position");
    if (S && Math.abs(S.getValue() - 100) > 0.01) return false; if (R && Math.abs(R.getValue()) > 0.01) return false; if (O && Math.abs(O.getValue() - 100) > 0.01) return false;
    if (A && Q && !afa_close(A.getValue(), Q.getValue())) return false; } catch (e) { return false; } return true; }
function afa_own(cp){ afa_set(cp, "Skew", 0); afa_set(cp, "Use Composition's Shutter Angle", false);
  if (!afa_storedW(cp)) { var W = afa_wpar(cp); try { if (W) { if (W.isTimeVarying()) W.setTimeVarying(false); W.setValue(AFA_WMARK, true); } } catch (e) {} }
  afa_set(cp, "Uniform Scale", true);   /* last, so Effect Controls folds back to one "Scale" row and the mark isn't on show */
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
  if (mine && afa_mark(mine) === AFA_MARK) return mine;   /* already ours: leave its settings (a preset's own shutter, skew…) alone */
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
function afa_shutter(cp, want){ var P = afa_par(cp, "Shutter Angle"); if (!P || !want) return; afa_set(cp, "Use Composition's Shutter Angle", false); try { var v = P.isTimeVarying() ? 0 : P.getValue(); if (!(v >= want)) afa_set(cp, "Shutter Angle", want); } catch (e) {} }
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

/* one-off check (Presets page, "Check…"): what this Premiere offers for applying real presets */
function afa_probe(){ var o = {}, j; try { o.ver = app.version; o.build = app.build; } catch (e) {}
  try { app.enableQE(); o.qe = qe.reflect.methods.join(","); o.qeProject = qe.project.reflect.methods.join(","); o.qeProjectProps = qe.project.reflect.properties.join(",");
    var s = qe.project.getActiveSequence(); if (s) { var t = s.getVideoTrackAt(0); o.qeTrack = t.reflect.methods.join(",");
      for (var i = 0; i < t.numItems; i++) { var it = t.getItemAt(i); if (it && it.type === "Clip") { o.qeItem = it.reflect.methods.join(","); o.qeItemProps = it.reflect.properties.join(","); break; } } } } catch (e) { o.qeErr = String(e); }
  try { var L = afa_selected(app.project.activeSequence); if (L.length) { var C = L[0][0], cs = []; o.trackItem = C.reflect.methods.join(",");
      for (j = 0; j < C.components.numItems; j++) { var cp = C.components[j]; cs.push(cp.displayName + "|" + cp.matchName); } o.comps = cs.join(" ; ");
      var c0 = C.components[C.components.numItems - 1]; o.compMethods = c0.reflect.methods.join(","); o.compProps = c0.reflect.properties.join(",");
      if (c0.properties.numItems) o.propMethods = c0.properties[0].reflect.methods.join(","); } else o.sel = "no clip selected"; } catch (e) { o.domErr = String(e); }
  try { o.app = app.reflect.methods.join(","); o.project = app.project.reflect.methods.join(","); o.seq = app.project.activeSequence.reflect.methods.join(","); } catch (e) {}
  return afa_json(o); }
var AFA_NM = "";
/* the real preset, put on through Premiere's Effects panel (af_apply.ps1): before / after, to know it really landed */
function afa_cname(cp){ var n = ""; try { n = String(cp.instanceName || ""); } catch (e) {} return n; }
function afa_snap(){ var seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq), c = []; for (var i = 0; i < L.length; i++) c.push([String(L[i][0].nodeId), L[i][0].components.numItems]);
  return afa_json({ n: L.length, c: c }); }
/* js: {n: preset name, dn: [effect names], snap: [[id, count]]} -> {good, added, names} */
function afa_check(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence, L = afa_selected(seq), good = 0, added = 0, names = [], wrong = 0, i, k;
  var want = String(J.n).toLowerCase();
  for (i = 0; i < L.length; i++) { var C = L[i][0], id = String(C.nodeId), was = -1; for (k = 0; k < J.snap.length; k++) if (J.snap[k][0] === id) was = J.snap[k][1];
    if (was < 0) continue; var n = C.components.numItems; if (n <= was) continue; added++; var hit = false, any = false;
    for (k = was; k < n; k++) { var cp = C.components[k], nm = afa_cname(cp); names.push(cp.displayName + "|" + nm); if (nm) any = true; if (nm.toLowerCase().indexOf(want) >= 0) hit = true;
      for (var q = 0; q < J.dn.length; q++) if (!nm && cp.displayName === J.dn[q]) hit = true; }
    if (hit) good++; else if (any) wrong++; }
  return afa_json({ good: good, added: added, wrong: wrong, names: names.slice(0, 12) }); }
function afa_undo(){ try { app.enableQE(); qe.project.undo(); return afa_json({ ok: true }); } catch (e) { return afa_json({ ok: false, err: String(e) }); } }
/* a clip marker named after the preset over its keyframes: shows on the clip in the timeline and in Effect Controls (Premiere won't let plugins rename the effect) */
function afa_mkr(C, name, a, b){ try { var M = C.projectItem.getMarkers(), m = M.getFirstMarker(), del = [];
    while (m) { try { if (String(m.comments) === "AssetFlow preset" && m.start.seconds <= b + 0.01 && m.end.seconds >= a - 0.01) del.push(m); } catch (e) {} m = M.getNextMarker(m); }
    for (var i = 0; i < del.length; i++) { try { M.deleteMarker(del[i]); } catch (e) {} }
    var k = M.createMarker(a); k.name = name; k.comments = "AssetFlow preset"; try { var t = new Time(); t.seconds = Math.max(b, a + 0.04); k.end = t; } catch (e) {} try { k.setColorByIndex(5); } catch (e) {} return true; } catch (e) { if (!AFA_ERR) AFA_ERR = "marker: " + e; return false; } }
/* ---------- 🎨 Color looks: a new adjustment layer over the selected clips (or 5 s at the playhead) ----------
   Scripts can't make a new adjustment layer, so the project's own one is reused (File > New > Adjustment Layer once). */
function afcl_findAdj(bin, depth){ if (!bin || depth > 4) return null; var i, c, n = 0;
  for (i = 0; i < bin.children.numItems && n < 4000; i++, n++) { c = bin.children[i];
    try { if (c.type === ProjectItemType.BIN) { var f = afcl_findAdj(c, depth + 1); if (f) return f; continue; } } catch (e) {}
    try { if (typeof c.isAdjustmentLayer === "function" && c.isAdjustmentLayer()) return c; } catch (e) {}
    try { var mp = ""; try { mp = String(c.getMediaPath() || ""); } catch (e2) {} if (c.type === ProjectItemType.CLIP && !mp && /adjust/i.test(c.name)) return c; } catch (e) {} }
  return null; }
function afcl_adj(js){ var seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var pi = afcl_findAdj(app.project.rootItem, 0); if (!pi) return afa_json({ error: "noadj" });
  var L = afa_selected(seq), a = 1e9, b = -1e9, top = -1, i, t;
  for (i = 0; i < L.length; i++) { var C = L[i][0]; if (C.start.seconds < a) a = C.start.seconds; if (C.end.seconds > b) b = C.end.seconds; if (L[i][1] > top) top = L[i][1]; }
  if (!L.length) { a = seq.getPlayerPosition().seconds; b = a + 5; }
  var tracks = seq.videoTracks, ti = -1;
  for (t = top + 1; t < tracks.numTracks; t++) if (afq_trackFree(tracks[t], a, b)) { ti = t; break; }
  if (ti < 0) { try { app.enableQE(); qe.project.getActiveSequence().addTracks(1, seq.videoTracks.numTracks, 0); } catch (e) {}
    tracks = seq.videoTracks; ti = tracks.numTracks - 1; if (ti <= top || !afq_trackFree(tracks[ti], a, b)) return afa_json({ error: "No free video track above your clips: add one, then try again." }); }
  var at = new Time(); at.seconds = a;
  try { tracks[ti].overwriteClip(pi, at.ticks); } catch (e) { try { tracks[ti].overwriteClip(pi, a); } catch (e2) { return afa_json({ error: "Premiere wouldn't place the adjustment layer: " + e2 }); } }
  var it = null, cl = tracks[ti].clips; for (i = 0; i < cl.numItems; i++) if (Math.abs(cl[i].start.seconds - a) < 0.02) { it = cl[i]; break; }
  if (!it) return afa_json({ error: "The adjustment layer didn't land on the timeline." });
  var trim = true; if (Math.abs(it.end.seconds - b) > 0.02) { try { var e = new Time(); e.seconds = b; it.end = e; } catch (e3) {} if (Math.abs(it.end.seconds - b) > 0.02) { try { it.end = b; } catch (e4) {} } trim = Math.abs(it.end.seconds - b) <= 0.05; }
  try { for (t = 0; t < seq.videoTracks.numTracks; t++) { var cc = seq.videoTracks[t].clips; for (i = 0; i < cc.numItems; i++) if (cc[i].isSelected()) cc[i].setSelected(false, true); }
    for (t = 0; t < seq.audioTracks.numTracks; t++) { var ca = seq.audioTracks[t].clips; for (i = 0; i < ca.numItems; i++) if (ca[i].isSelected()) ca[i].setSelected(false, true); } } catch (e5) {}
  try { it.setSelected(true, true); } catch (e6) {}
  return afa_json({ t: ti, a: a, b: b, trim: trim, name: pi.name }); }
/* ---------- 🎨 Color looks: a LUT in Lumetri Color's Creative › Look ----------
   Scripts can't use Lumetri's "Browse…", so AssetFlow tries the known ways and the panel checks a rendered frame to see which one
   Premiere really takes. Lumetri's list (any Premiere version): [path] [data] "Look" menu, hidden "Look", "Intensity"; the same shape
   for "Input LUT" near the top. js: {path, k: Look Intensity 0..200, route: "look" (path + menu 1) | "asset" (LookAsset) | "input"
   (Input LUT path + menu 1) | "idx" (menu number js.idx, for LUTs in Premiere's own Look list), off: 1 = no look, probe: 1 = only report} */
function afcl_find(cp, name, from){ for (var j = from || 0; j < cp.properties.numItems; j++) if (afa_nn(cp.properties[j].displayName) === name) return j; return -1; }
function afcl_str(P){ try { var v = P.getValue(); return v === null || v === undefined ? "" : String(v).slice(0, 160); } catch (e) { return "!" + e; } }
function afcl_lut(js){ var J = eval("(" + js + ")"), seq = app.project.activeSequence; if (!seq) return afa_json({ error: "Open a sequence in Premiere first." });
  var L = afa_selected(seq); if (!L.length) return afa_json({ error: "Select one or more clips on the timeline first." });
  var done = 0, err = "", spans = [], info = "", added = 0, ph = 0; try { ph = seq.getPlayerPosition().seconds; } catch (e) {}
  for (var c = 0; c < L.length; c++) { var C = L[c][0], cp = afa_newest(C, "Lumetri Color", 0);
    if (!cp && (J.off || J.probe)) { spans.push([C.start.seconds, C.end.seconds]); continue; }
    if (!cp) { var q = afa_qeItem(seq, L[c][1], C), fx = null; try { fx = qe.project.getVideoEffectByName("Lumetri Color"); } catch (e) {}
      if (!q || !fx) { err = "nolumetri"; continue; } var n0 = afa_count(C, "Lumetri Color"); try { q.addVideoEffect(fx); } catch (e) { err = "nolumetri"; continue; }
      cp = afa_newest(C, "Lumetri Color", n0); if (!cp) { err = "nolumetri"; continue; } added++; }
    var lk = afcl_find(cp, "Look"), il = afcl_find(cp, "Input LUT"), m = J.route === "input" ? il : lk;
    if (m < 2) { err = "This Premiere's Lumetri Color has no Look setting AssetFlow can find."; continue; }
    var menu = cp.properties[m], pathP = cp.properties[m - 2], kI = afcl_find(cp, "Intensity", lk + 1), asset = afcl_find(cp, "LookAsset");
    if (!info) info = "look@" + lk + " in@" + il + " int@" + kI + " asset@" + asset + " was[" + afcl_str(pathP) + "|" + afcl_str(menu) + "]";
    if (J.probe) { done++; spans.push([C.start.seconds, C.end.seconds]); continue; }
    try {
      if (J.off) { if (lk >= 2) cp.properties[lk].setValue(0, true); if (J.input0 && il >= 2) cp.properties[il].setValue(0, true); }
      else if (J.route === "idx") { menu.setValue(J.idx, true); }
      else if (J.route === "asset") { if (asset < 0) throw new Error("no LookAsset"); cp.properties[asset].setValue(J.path, true); }
      else { menu.setValue(0, true); pathP.setValue(J.path, true); menu.setValue(1, true); }
      if (!J.off && J.route !== "input" && kI > 0 && typeof J.k === "number") cp.properties[kI].setValue(J.k, true);
      done++; spans.push([C.start.seconds, C.end.seconds]);
    } catch (e) { if (!err) err = String(e); } }
  return afa_json({ done: done, err: err, spans: spans, ph: ph, info: info, added: added }); }
/* where things live: Premiere's own Creative LUTs (to list them) and your Adobe LUT folder (Premiere adds .cube files there to the Look menu at start) */
function afcl_dirs(){ var o = { app: "", user: "", own: [] }, i;
  try { o.app = Folder.appPackage.fsName; } catch (e) {} try { o.user = Folder.userData.fsName; } catch (e) {}
  var tries = [o.app + "/Lumetri/LUTs/Creative", o.app + "/Contents/Lumetri/LUTs/Creative"];
  for (i = 0; i < tries.length && !o.own.length; i++) { try { var F = new Folder(tries[i]); if (!F.exists) continue; var fl = F.getFiles(); for (var j = 0; j < fl.length; j++) if (fl[j] instanceof File) o.own.push(fl[j].fsName); o.ownDir = F.fsName; } catch (e) {} }
  return afa_json(o); }
"afa ok";
