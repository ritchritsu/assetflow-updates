/* AssetFlow Easing: writes REAL Bezier handles into a Premiere project file.
   Premiere's scripting can't set keyframe handles, but the project file stores them per keyframe:
     1D (Scale, Rotation, Opacity, sliders): ticks, value, interp, flag, inSpeed, inInfluence, outSpeed, outInfluence
     2D (Position, Anchor):                  same 8 + spatial fields (kept as they are)
   Speeds are value units per second (signed for 1D, along the path for 2D); influence is 0..1 of the gap.
   (Checked against thousands of keyframes in real projects: on Linear keys the stored speed is exactly the slope.)
   The keys to change are found by a marker key AssetFlow adds just before saving, so copies of the same animation elsewhere
   in the project are never touched. */
"use strict";
const zlib = require("zlib");
const TPS = 254016000000;
const num = x => { if (!isFinite(x)) x = 0; const s = String(+x.toPrecision(15)); return s; };
/* cubic-bezier (x1,y1,x2,y2) between A and B -> A's out handle + B's in handle */
function handles(c, slope, twoD){
  const x1 = Math.min(1, Math.max(0.01, c[0])), x2 = Math.min(0.99, Math.max(0, c[2]));
  let o = c[1] / x1 * slope, i = (1 - c[3]) / (1 - x2) * slope;
  if (twoD && (c[1] < 0 || c[1] > 1 || c[3] < 0 || c[3] > 1)) return null;   // overshoot/anticipation on a path: caller bakes this one
  return { outS: twoD ? Math.max(0, o) : o, outI: x1, inS: twoD ? Math.max(0, i) : i, inI: Math.min(1, Math.max(0.01, 1 - x2)) };
}
function parse(str){ return str.split(";").filter(Boolean).map(e => e.split(",")); }
const tk = e => Number(e[0]);
function vals(e){ const v = String(e[1]); return v.indexOf(":") >= 0 ? v.split(":").map(Number) : [Number(v)]; }
/* find the marked Keyframes of each spec. spec: {q, n, keys:[[sec, value]] (the originals, as Premiere's scripting reads them), curve}
   A match has n+1 keys, the extra one (AssetFlow's marker) inside the first gap, and the other keys at the same spacing and values
   as the originals. Plain copies of the same animation elsewhere have no marker, so they never match. */
function same(a, b){ return Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(a), Math.abs(b)); }
function locate(xml, specs){
  const re = /<Keyframes>([^<]*)<\/Keyframes>/g; let m; const hits = specs.map(() => []);
  while ((m = re.exec(xml))) { const E = parse(m[1]); if (E.length < 3) continue;
    specs.forEach((s, k) => { if (E.length !== s.n + 1) return;
      const K = E.filter((e, i) => i !== 1), t0 = tk(K[0]); if (!(tk(E[1]) > t0 && tk(E[1]) < tk(K[1]))) return;
      for (let i = 0; i < K.length; i++) { const want = s.keys[i]; if (Math.abs((tk(K[i]) - t0) / TPS - (want[0] - s.keys[0][0])) > 0.0021) return;
        const v = vals(K[i]), w = [].concat(want[1]); if (v.length !== w.length || v.some((x, j) => !same(x, w[j]))) return; }
      hits[k].push({ start: m.index + 11, end: m.index + 11 + m[1].length, E }); }); }
  return hits; }
/* new Keyframes text: marker removed, every gap gets the curve as real handles */
function build(E, curve, holds){
  const K = E.filter((e, i) => i !== 1).map(e => e.slice()), twoD = K[0].length >= 14 || String(K[0][1]).indexOf(":") >= 0, H = new Set(holds || []);
  for (let i = 0; i + 1 < K.length; i++) { const A = K[i], B = K[i + 1], d = (tk(B) - tk(A)) / TPS; if (!(d > 0) || H.has(i)) continue;   // Hold keys stay holds
    const va = vals(A), vb = vals(B); let slope;
    if (twoD) slope = Math.hypot(...va.map((x, j) => vb[j] - x)) / d; else slope = (vb[0] - va[0]) / d;
    const h = handles(curve, slope, twoD); if (!h) return null;
    A[2] = "5"; if (!H.has(i + 1)) B[2] = "5"; A[6] = num(h.outS); A[7] = num(h.outI); B[4] = num(h.inS); B[5] = num(h.inI); }
  return K.map(e => e.join(",")).join(";") + ";"; }
function gun(buf){ return buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf).toString("utf8") : buf.toString("utf8"); }
/* -> {xml (patched), done:[q...], bake:[q...] (couldn't be written as handles), missing:[q...]} */
function patch(xml, specs){
  const hits = locate(xml, specs), edits = [], done = [], bake = [], missing = [];
  /* several selected clips can carry the very same animation: then each marked copy is one of them, and they all get the same curve */
  const sig = s => JSON.stringify([s.n, s.keys, s.curve, s.holds || []]), group = new Map();
  specs.forEach((s, k) => { const g = sig(s); if (!group.has(g)) group.set(g, []); group.get(g).push(k); });
  const used = new Set();
  specs.forEach((s, k) => { const n = group.get(sig(s)).length, H = hits[k].filter(h => !used.has(h.start));
    if (hits[k].length !== n || !H.length) { missing.push(s.q); return; }
    const h = H[0], txt = build(h.E, s.curve, s.holds); if (txt == null) { bake.push(s.q); return; }
    used.add(h.start); edits.push([h.start, h.end, txt]); done.push(s.q); });
  edits.sort((a, b) => b[0] - a[0]); let out = xml;
  for (const [a, b, t] of edits) out = out.slice(0, a) + t + out.slice(b);
  return { xml: out, done, bake, missing }; }
module.exports = { TPS, handles, parse, build, locate, patch, gun, gz: s => zlib.gzipSync(Buffer.from(s, "utf8"), { level: 6 }) };
