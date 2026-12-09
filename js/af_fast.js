/* AssetFlow speed-ups for scrolling and saving (loaded after the main scripts; replaces three slow helpers in place):
   1. Thumbnail lookups: every card used to check up to 8 possible "cover image" files one by one, synchronously, while
      you scrolled (slow on big libraries, network and external drives). Now each folder is listed once (refreshed
      every minute) and cards look their cover up in that list.
   2. MOGRT previews: the whole .mogrt (up to 80 MB) was read and scanned byte by byte, and EVERY video in it unpacked,
      for each card that scrolled into view (the "MOGRTs" page froze). Now only the zip's index and the one preview file
      are read, and the result is remembered.
   3. Library cache: saved with a blocking write (up to ~0.8 s freeze after a library change). Now written in the
      background to a temp file and swapped in (a crash mid-save can no longer leave a broken cache), coalesced so
      back-to-back saves only write once. */
(function(){
"use strict";
let fs, path, zlib; try { fs = require("fs"); path = require("path"); zlib = require("zlib"); } catch (e) { return; }
const blog = m => { try { window._afBootLog && _afBootLog(m); } catch (e) {} };

/* ---------- 1. folder listings for thumbnail lookups ---------- */
const DIRS = new Map(), DIR_TTL = 60000, DIR_MAX = 400;
window._afHas = function(p){
  const d = path.dirname(p), now = Date.now(); let L = DIRS.get(d);
  if (!L || now - L.t > DIR_TTL) {
    try { L = { t: now, s: new Set(fs.readdirSync(d).map(n => n.toLowerCase())) }; }
    catch (e) { try { return fs.existsSync(p); } catch (e2) { return false; } }
    DIRS.delete(d); DIRS.set(d, L); if (DIRS.size > DIR_MAX) DIRS.delete(DIRS.keys().next().value); }
  return L.s.has(path.basename(p).toLowerCase()); };
window._afHasForget = d => { if (d) DIRS.delete(d); else DIRS.clear(); };

/* ---------- 2. MOGRT previews from the zip index ---------- */
const MG = new Map(); let mgBytes = 0; const MG_MAX = 120 * 1048576, MG_N = 60;
function zipIndex(fd, size){
  const tl = Math.min(size, 65557), tail = Buffer.alloc(tl); fs.readSync(fd, tail, 0, tl, size - tl);
  let i = tl - 22; while (i >= 0 && tail.readUInt32LE(i) !== 0x06054b50) i--;
  if (i < 0) return null;
  const cdSize = tail.readUInt32LE(i + 12), cdOff = tail.readUInt32LE(i + 16);
  if (cdOff === 0xffffffff || cdSize === 0xffffffff || cdOff + cdSize > size) return null;   // zip64 / odd file: use the old reader
  const cd = Buffer.alloc(cdSize); fs.readSync(fd, cd, 0, cdSize, cdOff);
  const E = []; let p = 0;
  while (p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50) {
    const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
    E.push({ m: cd.readUInt16LE(p + 10), cs: cd.readUInt32LE(p + 20), us: cd.readUInt32LE(p + 24), off: cd.readUInt32LE(p + 42), name: cd.slice(p + 46, p + 46 + nl).toString("utf8") });
    p += 46 + nl + xl + cl; }
  return E; }
function readEntry(fd, e){
  const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, e.off); if (h.readUInt32LE(0) !== 0x04034b50) return null;
  const raw = Buffer.alloc(e.cs); fs.readSync(fd, raw, 0, e.cs, e.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28));
  if (e.m === 0) return raw; if (e.m === 8) { try { return zlib.inflateRawSync(raw); } catch (x) { return null; } } return null; }
function fastMogrt(a){
  let fd = -1;
  try { const st = fs.statSync(a.path); fd = fs.openSync(a.path, "r"); const E = zipIndex(fd, st.size); if (!E) return undefined;
    const pick = re => E.filter(e => re.test(e.name) && e.cs > 0 && e.cs < 64 * 1048576).sort((x, y) => y.us - x.us);
    for (const e of pick(/\.(mp4|m4v)$/i)) { const d = readEntry(fd, e); if (d && d.length > 1000) return { type: "video", data: d, mime: "video/mp4" }; }
    for (const e of pick(/\.(png|jpe?g)$/i)) { const d = readEntry(fd, e); if (d && d.length > 500) return { type: "image", data: d, mime: d[0] === 137 && d[1] === 80 ? "image/png" : "image/jpeg" }; }
    return null; }
  catch (e) { return undefined; } finally { if (fd >= 0) try { fs.closeSync(fd); } catch (e) {} } }
if (typeof window._extractMogrtPreviewMedia === "function") {
  const old = window._extractMogrtPreviewMedia;
  window._extractMogrtPreviewMedia = function(a){
    if (!a || !a.path) return old.apply(this, arguments);
    let k = a.path; try { const st = fs.statSync(a.path); k += "|" + st.size + "|" + st.mtimeMs; } catch (e) {}
    if (MG.has(k)) { const v = MG.get(k); MG.delete(k); MG.set(k, v); return v; }
    let r = fastMogrt(a); if (r === undefined) r = old.apply(this, arguments);
    MG.set(k, r); mgBytes += r && r.data ? r.data.length : 0;
    while (MG.size > MG_N || mgBytes > MG_MAX) { const [k0, v0] = MG.entries().next().value; MG.delete(k0); mgBytes -= v0 && v0.data ? v0.data.length : 0; }
    return r; }; }

/* ---------- 3. library cache saved in the background ---------- */
if (typeof window._saveAssetCache === "function" && typeof window._getCachePath === "function") {
  let writing = false, next = null;
  /* v2 = compact: folders, extensions and categories stored once, one flat row per file (5x smaller, ~4x faster to load than v1) */
  const SEP = (() => { try { return require("path").sep || "\\"; } catch (x) { return "\\"; } })(), RW = 10;
  const pack = (e, t) => { let az = false; try { if (typeof _afNC === "function") { e = e.slice().sort(_afNC); az = true; } } catch (x) {}   /* saved A-Z: the next start-up's sort finds it already in order (one pass instead of ~0.1 s) */
    const D = new Map(), X = new Map(), C = new Map(), dirs = [], exts = [], cats = [], R = new Array(e.length * RW);
    const ix = (M, L, v) => { let i = M.get(v); if (i === undefined) { i = L.length; L.push(v); M.set(v, i); } return i; };
    for (let k = 0, j = 0; k < e.length; k++, j += RW) { const a = e[k], dir = a.dir || "", fn = a.filename || "", ext = a.ext || "";
      R[j] = ix(D, dirs, dir); R[j + 1] = fn; R[j + 2] = ix(X, exts, ext); R[j + 3] = ix(C, cats, a.category || "");
      R[j + 4] = a.size || 0; R[j + 5] = a.mtime || 0; R[j + 6] = a._needsDurationRefine ? 1 : 0; R[j + 7] = a._estimatedDuration || 0;
      R[j + 8] = a.name === fn.slice(0, fn.length - ext.length) ? 0 : a.name;                       /* name only when it isn't file name minus extension */
      R[j + 9] = a.path === (dir.endsWith(SEP) ? dir : dir + SEP) + fn ? 0 : a.path; }             /* full path only when it isn't folder + name */
    return JSON.stringify({ version: 2, scanRoots: t, savedAt: Date.now(), rw: RW, az: az ? 1 : 0, dirs, exts, cats, rows: R }); };
  window._afUnpackCache = function(o){ const R = o.rows, n = (R.length / RW) | 0, out = new Array(n), D = o.dirs.map(d => d.endsWith(SEP) ? d : d + SEP);
    for (let k = 0, j = 0; k < n; k++, j += RW) { const di = R[j], fn = R[j + 1], ext = o.exts[R[j + 2]];
      out[k] = { name: R[j + 8] || fn.slice(0, fn.length - ext.length), filename: fn, path: R[j + 9] || D[di] + fn, ext, category: o.cats[R[j + 3]], size: R[j + 4], mtime: R[j + 5], dir: o.dirs[di], _needsDurationRefine: R[j + 6] === 1, _estimatedDuration: R[j + 7] }; }
    return out; };
  if (typeof window._loadAssetCache === "function") window._loadAssetCache = function(roots){ const f = _getCachePath(); if (!f) return null;
    try { if (!fs.existsSync(f)) return null; const o = JSON.parse(fs.readFileSync(f, "utf8"));
      if ((o.scanRoots || []).slice().sort().join("|") !== (roots || []).slice().sort().join("|")) return null;
      if (o.version === 2 && Array.isArray(o.rows) && o.rw === RW) { o.assets = window._afUnpackCache(o); window._afSortedSrc = o.az === 1 ? o.assets : null; o.rows = null; o.version = 1; return o; }
      if (o.version !== 1) return null;
      /* an old-format cache is rewritten once in the new format, quietly a few seconds after start-up */
      const A = o.assets, S = o.scanRoots; setTimeout(() => { const go = () => { try { const cur = typeof allAssets !== "undefined" && Array.isArray(allAssets) && allAssets.length ? allAssets : A;   /* the newest list, if the re-check already changed it */
          window._saveAssetCache(cur, cur === A ? S : getLibraryRoots()); } catch (x) {} };
        window.requestIdleCallback ? requestIdleCallback(go, { timeout: 5000 }) : go(); }, 8000);
      return o; } catch (x) { return null; } };
  function flush(){
    if (writing || !next) return; const { f, j } = next; next = null; writing = true;
    const tmp = f + "." + process.pid + "." + Date.now() + ".tmp", t0 = Date.now();
    fs.writeFile(tmp, j, "utf8", er => {
      const done = () => { writing = false; if (Date.now() - t0 > 2000) blog("library cache saved in " + (Date.now() - t0) + "ms (background)"); flush(); };
      if (er) { console.warn("[AssetFlow] Cache save failed:", er.message); try { fs.unlinkSync(tmp); } catch (x) {} return done(); }
      fs.rename(tmp, f, er2 => { if (er2) { try { fs.writeFileSync(f, j, "utf8"); } catch (x) { console.warn("[AssetFlow] Cache save failed:", x.message); } try { fs.unlinkSync(tmp); } catch (x) {} } done(); }); }); }
  window._saveAssetCache = function(e, t){
    const f = _getCachePath(); if (!f || !Array.isArray(e)) return;
    try { next = { f, j: pack(e, t) }; } catch (x) { console.warn("[AssetFlow] Cache save failed:", x.message); return; }
    flush(); };
  /* closing the panel mid-save: finish the newest one synchronously so the next start-up has it */
  window.addEventListener("beforeunload", () => { if (next) { try { fs.writeFileSync(next.f, next.j, "utf8"); } catch (e) {} next = null; } });
}
})();
