/* AssetFlow's own looks as real LUTs (.cube, 33 points, Rec.709 in and out). They're made right here from colour math, so there
   are no third-party LUT files and no licence questions: AssetFlow writes the .cube files the first time they're needed.
   Also: read any .cube (yours, Premiere's own), apply a LUT to a picture for previews. Used by af_color.js (🎨 Color looks). */
(function(){
"use strict";
const N = 33, LW = [0.2126, 0.7152, 0.0722];
const cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin1 = x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
const gam1 = x => { x = cl(x); return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
const luma = c => c[0] * LW[0] + c[1] * LW[1] + c[2] * LW[2];
const hexc = h => [0, 2, 4].map(i => parseInt(h.slice(1 + i, 3 + i), 16) / 255);
const sat = (c, s) => { const L = luma(c); return c.map(v => L + (v - L) * s); };
function rgb2hsv(c){ const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn + 1e-9;
  let h = mx === r ? (((g - b) / d) % 6 + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
  const s = mx > 1e-6 ? (mx - mn) / (mx + 1e-9) : 0; return [((h % 1) + 1) % 1, s, mx]; }
function hsv2rgb(h, s, v){ const i = Math.floor(h * 6) % 6, f = h * 6 - Math.floor(h * 6), p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][(i + 6) % 6]; }
const hueW = (h, cen, wid) => { const d = Math.abs((((h * 360 - cen) + 180) % 360 + 360) % 360 - 180); return Math.pow(cl(1 - d / wid), 1.5); };
function hueshift(c, rules){ const [h, s, v] = rgb2hsv(c.map(cl)); let H = h, S = s, V = v;
  for (const [cen, wid, sh, sm2, vm] of rules) { const w = hueW(h, cen, wid) * sm(0.02, 0.25, s); H += w * sh / 360; S *= 1 + w * (sm2 - 1); V *= 1 + w * (vm - 1); }
  return hsv2rgb(((H % 1) + 1) % 1, cl(S), Math.max(0, Math.min(1.2, V))); }
/* soft S-curve that never clips: black lands on lift, white on gain (minus shoulder) */
function curve1(x, contrast, pivot, toe, shoulder, lift, gain){ const c = (contrast - 1) * 4, p = pivot; x = cl(x);
  const f = t => Math.abs(c) < 1e-4 ? t : c > 0 ? Math.tanh(c * t) / Math.tanh(c) : Math.atanh(Math.max(-0.999999, Math.min(0.999999, t * Math.tanh(-c)))) / -c;
  let y = x >= p ? p + (1 - p) * f((x - p) / (1 - p)) : p - p * f((p - x) / p);
  y -= toe * 0.04 * (1 - sm(0, 0.3, x)) * sm(0, 0.08, x);
  return lift + (gain - shoulder * 0.05 - lift) * cl(y); }
const curve = (c, contrast = 1, pivot = 0.45, toe = 0, shoulder = 0, lift = 0, gain = 1) => c.map(x => curve1(x, contrast, pivot, toe, shoulder, lift, gain));
function split(c, shadow, high, as, ah, bal = 0.5){ const L = luma(c), ws = (1 - sm(0, bal + 0.1, L)) * sm(-0.05, 0.12, L), wh = sm(bal - 0.1, 0.85, L) * (1 - sm(0.88, 1, L));
  const S = hexc(shadow), H = hexc(high), sl = luma(S), hl = luma(H), o = c.map((v, i) => v + ws * (S[i] - sl) * as + wh * (H[i] - hl) * ah), d = luma(o) - L; return o.map(v => v - d); }
function wb(c, temp = 0, tint = 0){ const m = [(1 + 0.12 * temp) * (1 + 0.04 * tint), 1 - 0.04 * Math.abs(temp) - 0.1 * tint, (1 - 0.14 * temp) * (1 + 0.04 * tint)];
  return c.map((v, i) => gam1(lin1(cl(v)) * m[i])); }
const mixBw = (c, r, g, b) => { const v = c[0] * r + c[1] * g + c[2] * b; return [v, v, v]; };

/* the looks: [file name, shown name, group, colour recipe] */
const LOOKS = [
 ["teal_orange", "Teal & Orange", "Cinematic", c => { c = wb(c, 0.05); c = hueshift(c, [[210, 70, -15, 1.15, 1], [120, 60, 50, 0.85, 0.95], [35, 35, -5, 1.1, 1.03]]);
   c = split(c, "#1f8a8a", "#ff9a4a", 0.35, 0.22, 0.45); c = curve(c, 1.18, 0.42, 0.2, 0.2); return sat(c, 1.05); }],
 ["cinematic", "Cinematic", "Cinematic", c => { c = split(c, "#2a6f8f", "#e8b27a", 0.25, 0.12, 0.5); c = curve(c, 1.12, 0.45, 0.3, 0.4, 0.03); c = sat(c, 0.85); return hueshift(c, [[120, 60, 25, 0.8, 1]]); }],
 ["moody", "Moody", "Cinematic", c => { c = wb(c, -0.08); c = hueshift(c, [[120, 70, 35, 0.55, 0.85], [40, 40, -4, 0.85, 1], [210, 60, 0, 0.8, 0.9]]);
   c = curve(c, 1.2, 0.5, 0, 0.5, 0.04, 0.95); c = split(c, "#24434f", "#c9b29a", 0.3, 0.1); return sat(c, 0.75); }],
 ["bleach", "Bleach Bypass", "Cinematic", c => { const L = luma(c); c = sat(c, 0.45); return curve(c.map(v => v * 0.6 + L * 0.4), 1.35, 0.45, 0.2, 0); }],
 ["neon_night", "Neon Night", "Cinematic", c => { c = hueshift(c, [[45, 40, -8, 0.8, 1], [210, 60, -20, 1.3, 1], [120, 60, 50, 0.9, 1]]); c = split(c, "#3a1f8a", "#ff7fd0", 0.32, 0.1, 0.45); return sat(curve(c, 1.2, 0.45, 0.2, 0.2), 1.05); }],
 ["dreamy", "Dreamy", "Soft & bright", c => { c = wb(c, 0.06, 0.05); c = curve(c, 0.82, 0.5, 0, 0.6, 0.06, 1); c = split(c, "#b48ad6", "#ffd9c2", 0.2, 0.15, 0.5); return sat(c, 0.9).map(v => v * 0.97 + 0.03); }],
 ["pastel", "Pastel", "Soft & bright", c => { c = curve(c, 0.78, 0.5, 0, 0.5, 0.1, 1); c = split(c, "#8fb6d6", "#ffd6e0", 0.2, 0.2); return sat(c, 0.85); }],
 ["golden", "Golden Hour", "Soft & bright", c => { c = wb(c, 0.22, -0.02); c = hueshift(c, [[120, 70, -25, 0.9, 1], [35, 40, 3, 1.15, 1.03]]); c = split(c, "#5a3b2e", "#ffc074", 0.15, 0.25, 0.4); return curve(c, 1.08, 0.45, 0.1, 0.3); }],
 ["summer", "Summer", "Soft & bright", c => { c = wb(c, 0.1); c = hueshift(c, [[210, 60, -10, 1.15, 1.02], [190, 40, -10, 1.1, 1]]); return sat(curve(c, 0.95, 0.5, 0, 0.5, 0.03, 1.02), 1.12); }],
 ["warm_vlog", "Warm Vlog", "Soft & bright", c => { c = wb(c, 0.08, -0.02); c = split(c, "#3a5f6e", "#ffd0a0", 0.15, 0.12); return sat(curve(c, 1.05, 0.45, 0.2, 0.3, 0.02), 1.05); }],
 ["vivid", "Vivid", "Soft & bright", c => { c = hueshift(c, [[25, 30, 0, 0.95, 1]]); const L = luma(c), s = cl(Math.max(...c) - Math.min(...c)); c = c.map(v => L + (v - L) * (1 + 0.45 * (1 - s))); return curve(c, 1.1, 0.45, 0.1, 0.2); }],
 ["portra", "Portra Film", "Film & retro", c => { c = hueshift(c, [[25, 35, 4, 0.92, 1.02], [120, 70, 18, 0.8, 1], [210, 60, -8, 0.85, 1]]); c = split(c, "#3d6f73", "#ffd2a6", 0.18, 0.16, 0.5); c = curve(c, 0.92, 0.5, 0.2, 0.6, 0.035); return sat(c, 0.92); }],
 ["fuji", "Fuji Film", "Film & retro", c => { c = wb(c, -0.04, -0.03); c = hueshift(c, [[120, 60, 10, 1.15, 1], [0, 30, 6, 1.05, 1], [210, 60, 8, 1.05, 1]]); c = split(c, "#2f6a55", "#f2d6e6", 0.22, 0.1, 0.5); return curve(c, 1.1, 0.45, 0.1, 0.4, 0.02); }],
 ["kodachrome", "Kodachrome", "Film & retro", c => { c = hueshift(c, [[0, 30, 0, 1.25, 0.95], [210, 50, 5, 1.25, 0.9], [55, 30, -6, 1.1, 1]]); c = wb(c, 0.08); return sat(curve(c, 1.25, 0.45, 0.2, 0.3), 1.08); }],
 ["retro70", "Retro 70s", "Film & retro", c => { c = wb(c, 0.15, -0.05); c = hueshift(c, [[210, 60, -25, 0.7, 1], [120, 60, -30, 0.8, 1]]); c = split(c, "#5b4a2e", "#f2d19b", 0.25, 0.2); return sat(curve(c, 0.9, 0.5, 0, 0.3, 0.08, 0.95), 0.8); }],
 ["polaroid", "Polaroid", "Film & retro", c => { c = wb(c, 0.05, -0.06); c = split(c, "#3d6f6a", "#fff0c8", 0.25, 0.2); return sat(curve(c, 0.85, 0.5, 0, 0.7, 0.07, 0.96), 0.85); }],
 ["vhs", "VHS", "Film & retro", c => { c = wb(c, -0.02, 0.08); c = hueshift(c, [[0, 30, 8, 1.2, 1], [300, 40, 0, 1.2, 1], [120, 60, 15, 0.7, 1]]); return sat(curve(c, 1.15, 0.5, 0, 0.5, 0.07, 0.9), 0.85); }],
 ["nordic", "Nordic", "Film & retro", c => { c = wb(c, -0.12, 0.02); c = hueshift(c, [[120, 60, 30, 0.6, 1], [30, 40, 0, 0.85, 1]]); return sat(curve(c, 0.95, 0.5, 0, 0.5, 0.04), 0.78); }],
 ["matrix", "Green Matrix", "Film & retro", c => { c = split(c, "#1f5c2e", "#c9f2b0", 0.35, 0.2); c = hueshift(c, [[45, 45, 12, 0.6, 1], [0, 30, 0, 0.7, 1]]); return sat(curve(c, 1.15, 0.45, 0.2, 0.3), 0.72); }],
 ["bw_film", "Black & White Film", "Film & retro", c => curve(mixBw(c, 0.35, 0.55, 0.1), 1.18, 0.45, 0.2, 0.3, 0.02)],
 ["noir", "Noir", "Film & retro", c => curve(mixBw(c, 0.5, 0.45, 0.05), 1.4, 0.5, 0.4, 0.4, 0, 0.98)]];

/* a LUT in memory: {n, d: Float32Array n*n*n*3 in .cube order (red changes fastest), lo, hi} */
function make(f){ const d = new Float32Array(N * N * N * 3); let i = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const o = f([r / (N - 1), g / (N - 1), b / (N - 1)]); d[i++] = cl(o[0]); d[i++] = cl(o[1]); d[i++] = cl(o[2]); }
  return { n: N, d, lo: [0, 0, 0], hi: [1, 1, 1] }; }
function toCube(lut, title){ const L = ['TITLE "' + title + '"', "# Made by AssetFlow. Free to use in your videos.", "LUT_3D_SIZE " + lut.n, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"], d = lut.d;
  for (let i = 0; i < d.length; i += 3) L.push(d[i].toFixed(4) + " " + d[i + 1].toFixed(4) + " " + d[i + 2].toFixed(4)); return L.join("\n") + "\n"; }
/* read a .cube (3D only; a 1D-only file comes back null) */
function parse(text){ let n = 0, lo = [0, 0, 0], hi = [1, 1, 1], d = null, k = 0, n1 = 0; const lines = String(text).split(/\r?\n/);
  for (let j = 0; j < lines.length; j++) { const s = lines[j].trim(); if (!s || s[0] === "#") continue; const c = s.charCodeAt(0);
    if ((c >= 48 && c <= 57) || c === 45 || c === 46) { if (!d) { if (n1) return null; continue; } const p = s.split(/\s+/); if (k + 3 > d.length) break; d[k++] = +p[0]; d[k++] = +p[1]; d[k++] = +p[2]; continue; }
    const p = s.split(/\s+/), key = p[0].toUpperCase();
    if (key === "LUT_3D_SIZE") { n = +p[1]; if (!(n >= 2 && n <= 256)) return null; d = new Float32Array(n * n * n * 3); }
    else if (key === "LUT_1D_SIZE") n1 = +p[1];
    else if (key === "DOMAIN_MIN") lo = [+p[1], +p[2], +p[3]];
    else if (key === "DOMAIN_MAX") hi = [+p[1], +p[2], +p[3]];
    else if (key === "LUT_3D_INPUT_RANGE") { lo = [+p[1], +p[1], +p[1]]; hi = [+p[2], +p[2], +p[2]]; } }
  if (![0, 1, 2].every(i => hi[i] > lo[i])) { lo = [0, 0, 0]; hi = [1, 1, 1]; }
  return d && k === d.length ? { n, d, lo, hi } : null; }
/* one colour through a LUT (trilinear) */
function look(lut, r, g, b, out){ const n = lut.n, d = lut.d, m = n - 1;
  const x = cl((r - lut.lo[0]) / (lut.hi[0] - lut.lo[0])) * m, y = cl((g - lut.lo[1]) / (lut.hi[1] - lut.lo[1])) * m, z = cl((b - lut.lo[2]) / (lut.hi[2] - lut.lo[2])) * m;
  const x0 = Math.min(m - 1, x | 0), y0 = Math.min(m - 1, y | 0), z0 = Math.min(m - 1, z | 0), fx = x - x0, fy = y - y0, fz = z - z0;
  const i000 = ((z0 * n + y0) * n + x0) * 3, dx = 3, dy = n * 3, dz = n * n * 3;
  for (let c = 0; c < 3; c++) { const a = i000 + c;
    const c00 = d[a] + (d[a + dx] - d[a]) * fx, c01 = d[a + dy] + (d[a + dy + dx] - d[a + dy]) * fx, c10 = d[a + dz] + (d[a + dz + dx] - d[a + dz]) * fx, c11 = d[a + dz + dy] + (d[a + dz + dy + dx] - d[a + dz + dy]) * fx;
    const c0 = c00 + (c01 - c00) * fy, c1 = c10 + (c11 - c10) * fy; out[c] = c0 + (c1 - c0) * fz; }
  return out; }
/* ImageData pixels through a LUT at a strength k (0..1, like Lumetri's Look Intensity at 0..100) */
function applyPx(px, lut, k){ const o = [0, 0, 0], q = k == null ? 1 : k;
  for (let i = 0; i < px.length; i += 4) { const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255; look(lut, r, g, b, o);
    px[i] = 255 * (r + (o[0] - r) * q); px[i + 1] = 255 * (g + (o[1] - g) * q); px[i + 2] = 255 * (b + (o[2] - b) * q); }
  return px; }
const cache = {};
const own = id => { if (cache[id]) return cache[id]; const L = LOOKS.find(x => x[0] === id); return L ? (cache[id] = make(L[3])) : null; };
window._afLuts = { LOOKS, N, make, own, toCube, parse, look, applyPx, fileName: L => "AF " + L[1].replace(/[\\/:*?"<>|&]/g, "and") + ".cube" };
})();
