/* AssetFlow 🎨 Color looks (Edit): one-click LUT looks in Premiere's own Lumetri Color (Creative › Look, strength = Look Intensity).
   - AssetFlow's own 21 looks (real .cube LUTs made by af_luts.js, free to use), your own LUT folder (e.g. from FreshLUTs), and
     Premiere's own Creative looks. Every look is previewed on YOUR frame with the real LUT maths.
   - Lights & grain (VR Glow, Lens Flare, Noise) go on top of any look.
   - Scripts can't press Lumetri's "Browse…", so the first time AssetFlow tries the known ways and checks a rendered frame to see
     which one your Premiere takes (remembered after that). If none does, it puts the looks in Premiere's own Look list. */
(function(){
"use strict";
let fs, path, os, cp; try { fs = require("fs"); path = require("path"); os = require("os"); cp = require("child_process"); } catch (e) { return; }
function start(){ const Q = window._afQuick && window._afQuick.lib, A = window._afLuts; if (!Q || !A || !document.getElementById("sidebar")) return false;
const { callJ, toast, esc, el, LS } = Q;
const blog = m => { try { window._afBootLog && _afBootLog("Color: " + m); } catch (e) {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROAM = process.platform === "win32" ? (process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")) : path.join(os.homedir(), "Library", "Application Support");
const OWN_DIR = path.join(ROAM, "AssetFlow", "LUTs"), DEF_MINE = path.join(ROAM, "AssetFlow", "My LUTs"), PR_LIST = path.join(ROAM, "Adobe", "Common", "LUTs", "Creative");
const mineDir = () => LS.get("afcl_dir", DEF_MINE);
const FRESH = "https://freshluts.com/";

/* ---------- lights & grain: added on top of the look, never touch Lumetri ---------- */
const LIGHTS = [
  ["glow", "Soft glow", { glow: [0.55, 150, 1, null] }],
  ["leak", "Light leak", { glow: [0.3, 400, 1.2, [255, 140, 60]], flare: [0.08, 0.1, 60] }],
  ["sun", "Sun flare", { flare: [0.85, 0.15, 110] }],
  ["bloom", "Bloom", { glow: [0.4, 200, 1.4, null] }],
  ["pink", "Pink glow", { glow: [0.5, 180, 1, [255, 90, 190]] }],
  ["grain", "Film grain", { noise: 10 }],
  ["nolight", "No lights", {}]];
function fxOf(X, k){ const g = X.glow, f = X.flare, r = v => Math.round(v * 1000) / 1000, out = [];
  out.push(g ? { dn: "VR Glow", m: "AE.Mettle SkyBox Glow", p: [{ n: "Luma Threshold", v: g[0] }, { n: "Glow Radius", v: g[1] }, { n: "Glow Brightness", v: r(g[2] * k) }, { n: "Use Tint Color", v: !!g[3] }].concat(g[3] ? [{ n: "Tint Color", c: g[3] }] : []) }
    : { dn: "VR Glow", only: 1, p: [{ n: "Glow Brightness", v: 0 }] });   // only: turn off one an earlier click left, never add one
  out.push(f ? { dn: "Lens Flare", m: "AE.ADBE Lens Flare", p: [{ n: "Flare Center", v: [f[0], f[1]] }, { n: "Flare Brightness", v: r(f[2] * k) }, { n: "Blend With Original", v: 0 }] }
    : { dn: "Lens Flare", only: 1, p: [{ n: "Flare Brightness", v: 0 }, { n: "Blend With Original", v: 100 }] });
  out.push(X.noise ? { dn: "Noise", m: "AE.ADBE Noise2", p: [{ n: "Amount of Noise", v: r(X.noise * k) }] } : { dn: "Noise", only: 1, p: [{ n: "Amount of Noise", v: 0 }] });
  return out; }
function lights(g, W, H, X, k){ if (X.noise) { const D = g.getImageData(0, 0, W, H), p = D.data, a = X.noise * k / 100 * 0.45 * 255;
    for (let i = 0; i < p.length; i += 4) { const z = (Math.random() - 0.5) * a; p[i] += z; p[i + 1] += z; p[i + 2] += z; } g.putImageData(D, 0, 0); }
  if (X.glow) { const [th, rad, br, tint] = X.glow, gc = document.createElement("canvas"); gc.width = W; gc.height = H; const gx = gc.getContext("2d"), G = g.getImageData(0, 0, W, H), q = G.data;
    for (let i = 0; i < q.length; i += 4) { const Lm = (0.2126 * q[i] + 0.7152 * q[i + 1] + 0.0722 * q[i + 2]) / 255, m = Math.max(0, (Lm - th) / (1 - th + 1e-3));
      q[i] = (tint ? tint[0] : q[i]) * m; q[i + 1] = (tint ? tint[1] : q[i + 1]) * m; q[i + 2] = (tint ? tint[2] : q[i + 2]) * m; }
    gx.putImageData(G, 0, 0); g.save(); g.globalCompositeOperation = "screen"; g.globalAlpha = Math.min(1, br * k * 0.85); g.filter = "blur(" + Math.max(1, rad / 1920 * W * 0.6).toFixed(1) + "px)"; g.drawImage(gc, 0, 0); g.drawImage(gc, 0, 0); g.restore(); }
  if (X.flare) { const [fx, fy, fb] = X.flare, R = Math.max(W, H) * 0.7, gr = g.createRadialGradient(fx * W, fy * H, 0, fx * W, fy * H, R), a = Math.min(1, fb / 130) * k;
    gr.addColorStop(0, "rgba(255,245,220," + a + ")"); gr.addColorStop(0.08, "rgba(255,220,170," + a * 0.7 + ")"); gr.addColorStop(0.35, "rgba(255,170,90," + a * 0.25 + ")"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.save(); g.globalCompositeOperation = "screen"; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore(); } }

/* ---------- the looks ---------- */
const lutCache = new Map();   // file -> parsed LUT (null = unreadable)
async function lutOf(it){ if (it.kind === "af") return A.own(it.id); if (lutCache.has(it.file)) return lutCache.get(it.file);
  let L = null; try { L = A.parse(await fs.promises.readFile(it.file, "utf8")); } catch (e) {} lutCache.set(it.file, L); return L; }
const nameOf = f => path.basename(f).replace(/\.cube$/i, "").replace(/_+/g, " ");
function scan(dir, max){ const out = []; const walk = (d, depth) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const x of L) { if (out.length >= max) return; const f = path.join(d, x.name); if (x.isDirectory()) { if (depth < 2) walk(f, depth + 1); } else if (/\.cube$/i.test(x.name)) out.push(f); } };
  walk(dir, 0); return out.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: "base" })); }
let PR = [];   // Premiere's own Creative .cube files (from afcl_dirs)
function items(){ const R = A.LOOKS.map(L => ({ id: L[0], name: L[1], group: L[2], kind: "af" }));
  try { fs.mkdirSync(mineDir(), { recursive: true }); } catch (e) {}
  scan(mineDir(), 300).forEach(f => R.push({ id: "m:" + f, name: nameOf(f), group: "My LUTs", kind: "mine", file: f }));
  PR.forEach(f => R.push({ id: "p:" + f, name: nameOf(f), group: "Premiere's own", kind: "pr", file: f }));
  return R; }
/* the .cube file Premiere gets: AssetFlow's own looks are written once into AppData\Roaming\AssetFlow\LUTs */
function fileFor(it){ if (it.kind !== "af") return it.file; const L = A.LOOKS.find(x => x[0] === it.id), f = path.join(OWN_DIR, A.fileName(L));
  try { if (!fs.existsSync(f)) { fs.mkdirSync(OWN_DIR, { recursive: true }); fs.writeFileSync(f + ".tmp", A.toCube(A.own(it.id), "AF " + L[1])); fs.renameSync(f + ".tmp", f); } } catch (e) { throw new Error("Couldn't write the LUT file: " + e.message); }
  return f; }

/* ---------- preview ---------- */
function shade(src, W, H, lut, k, X){ const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.drawImage(src, 0, 0, W, H);
  if (lut) { const D = g.getImageData(0, 0, W, H); A.applyPx(D.data, lut, k); g.putImageData(D, 0, 0); }
  if (X) lights(g, W, H, X, k); return c; }
/* when Premiere isn't there (or no frame yet): a little sunset scene with a face, so every look still shows */
function sample(){ const c = document.createElement("canvas"); c.width = 320; c.height = 180; const g = c.getContext("2d");
  let gr = g.createLinearGradient(0, 0, 0, 180); gr.addColorStop(0, "#5b86c9"); gr.addColorStop(0.55, "#f2a66b"); gr.addColorStop(1, "#7a4d3a"); g.fillStyle = gr; g.fillRect(0, 0, 320, 180);
  g.fillStyle = "#ffe9a8"; g.beginPath(); g.arc(240, 70, 18, 0, 7); g.fill(); g.fillStyle = "#2f5a43"; g.beginPath(); g.ellipse(80, 185, 160, 60, 0, 0, 7); g.fill(); g.fillStyle = "#233f31"; g.beginPath(); g.ellipse(270, 190, 140, 50, 0, 0, 7); g.fill();
  g.fillStyle = "#2b2b33"; g.fillRect(120, 110, 70, 70); g.fillStyle = "#e0ac8a"; g.beginPath(); g.arc(155, 92, 24, 0, 7); g.fill(); g.fillStyle = "#3a2618"; g.beginPath(); g.arc(155, 82, 24, Math.PI, 0); g.fill(); return c; }

/* ---------- page ---------- */
document.head.appendChild(el("style", null, ".afcl-big{position:relative;border-radius:10px;overflow:hidden;background:#000;aspect-ratio:16/9}.afcl-big canvas{width:100%;height:100%;display:block;object-fit:contain}" +
  ".afcl-big .lb{position:absolute;left:8px;top:6px;font-size:10.5px;color:#fff;background:rgba(0,0,0,.45);padding:2px 7px;border-radius:10px}.afcl-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:#bbb}" +
  ".afcl-row input[type=range]{flex:1;min-width:90px;accent-color:var(--accent,#0a84ff)}.afcl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}.afcl-g{grid-column:1/-1;font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--text3,#888);margin:6px 2px -2px}" +
  ".afcl-card{border:1px solid rgba(255,255,255,.1);border-radius:9px;overflow:hidden;cursor:pointer;background:rgba(255,255,255,.03)}.afcl-card:hover{border-color:var(--accent,#0a84ff)}.afcl-card.busy{opacity:.5;pointer-events:none}.afcl-card.done{border-color:rgba(52,199,89,.7)}" +
  ".afcl-card canvas{width:100%;aspect-ratio:16/9;display:block;background:#111}.afcl-card .nm{font-size:11px;color:#ddd;padding:5px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
  ".afcl-mine{grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11px;color:#999}.afcl-mine .afq-btn{padding:4px 9px;font-size:11px}" +
  ".afcl-pr{grid-column:1/-1}.afcl-pr>summary{cursor:pointer;font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--text3,#888);margin:6px 2px}.afcl-pr>.afcl-grid{margin-top:6px}" +
  "#afcl-panel.drop .afq-wrap{outline:2px dashed var(--accent,#0a84ff);outline-offset:-6px}"));
const P = el("div", "afq-page", '<div class="afq-wrap"><div class="afq-h">🎨 Color looks</div>' +
  '<div class="afq-lead">Select clips (or your adjustment layer) in the timeline, then <b>click a look</b>. Hover one to see it on your frame. Each look is a LUT in Premiere\'s own Lumetri Color, so you can still tweak it after.</div>' +
  '<div class="afcl-big"><canvas id="afcl-big" width="480" height="270"></canvas><span class="lb" id="afcl-lb">Your frame</span></div>' +
  '<div class="afcl-row"><button class="afq-btn" id="afcl-load">↻ Use the frame at the playhead</button><span id="afcl-src" style="color:#888"></span></div>' +
  '<div class="afcl-row">Strength <input type="range" id="afcl-k" min="10" max="100" step="5"><span id="afcl-kv" style="width:34px;text-align:right"></span></div>' +
  '<div class="afcl-row">Put it on <div class="afq-seg" id="afcl-on"><button data-v="sel">Selected clips</button><button data-v="adj">New adjustment layer</button></div></div>' +
  '<div class="afq-res" id="afcl-res"></div><div class="afcl-grid" id="afcl-grid"></div></div>');
P.id = "afcl-panel"; ["keydown", "keyup", "contextmenu"].forEach(t => P.addEventListener(t, e => e.stopPropagation()));
const $ = id => P.querySelector("#" + id);
function res(kind, html){ const r = $("afcl-res"); r.className = "afq-res" + (html ? " show " + kind : ""); r.innerHTML = html || ""; }
let src = sample(), K = Math.max(0.1, Math.min(1, (+LS.get("afcl_k", "100") || 100) / 100)), ON = LS.get("afcl_on", "sel"), hover = null, cur = null, curLight = null, ITEMS = [];
$("afcl-k").value = Math.round(K * 100); $("afcl-kv").textContent = Math.round(K * 100) + "%";
const segDraw = () => $("afcl-on").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === ON));
$("afcl-on").querySelectorAll("button").forEach(b => b.onclick = () => { ON = b.dataset.v; LS.set("afcl_on", ON); segDraw(); }); segDraw();
let bigN = 0;
async function big(){ const n = ++bigN, c = $("afcl-big"), g = c.getContext("2d"), w = c.width, h = c.height, hl = hover && hover.light;
  const it = hl ? cur : hover || cur, L = hl ? hover.light : curLight, lut = it && it.kind !== "none" ? await lutOf(it) : null; if (n !== bigN) return;
  const X = L && L[0] !== "nolight" ? L[2] : null, sc = Math.min(w / src.width, h / src.height), dw = Math.round(src.width * sc), dh = Math.round(src.height * sc);
  g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.drawImage(lut || X ? shade(src, dw, dh, lut, K, X) : src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const nm = [it && it.kind !== "none" ? it.name : "", X ? L[1] : ""].filter(Boolean).join(" + ");
  $("afcl-lb").textContent = nm ? nm + (K < 1 ? " · " + Math.round(K * 100) + "%" : "") : "Your frame"; }
/* cards draw a few at a time so a big LUT folder never freezes the panel */
let drawN = 0;
function card(name, title, onclick, onhover){ const c = el("div", "afcl-card"), cv = document.createElement("canvas"); cv.width = 192; cv.height = 108; c.appendChild(cv); c.appendChild(el("div", "nm", esc(name)));
  c.title = title; c.onclick = onclick; c.onmouseenter = () => { hover = onhover; big(); }; c.onmouseleave = () => { if (hover === onhover) { hover = null; big(); } }; return c; }
function draw(){ const n = ++drawN, G = $("afcl-grid"); G.innerHTML = ""; ITEMS = items(); const jobs = [], tw = 192, th = Math.round(tw * src.height / src.width) || 108;
  const where = () => ON === "adj" ? "a new adjustment layer" : "the selected clips", hasMine = ITEMS.some(x => x.kind === "mine");
  let box = G, grp = "", mineShown = false;
  const head = g => { grp = g;
    if (g === "Premiere's own") { if (!mineShown) head("My LUTs"); grp = g; const d = el("details", "afcl-pr"); d.open = LS.get("afcl_pr", "0") === "1"; d.ontoggle = () => LS.set("afcl_pr", d.open ? "1" : "0");
      d.appendChild(el("summary", null, "Premiere's own looks (" + PR.length + ")")); box = el("div", "afcl-grid"); d.appendChild(box); G.appendChild(d); return; }
    box = G; G.appendChild(el("div", "afcl-g", esc(g)));
    if (g === "My LUTs") { mineShown = true; const m = el("div", "afcl-mine", '<button class="afq-btn" data-a="open">📂 Open my LUT folder</button><button class="afq-btn" data-a="pick">Choose folder…</button>' +
        '<button class="afq-btn" data-a="fresh">🌐 Get free LUTs (FreshLUTs)</button><button class="afq-btn" data-a="re" title="Look in the folder again">↻</button>' +
        '<span>' + (hasMine ? "" : "Put .cube files in your LUT folder (or drop them on this page), then press ↻.") + '</span>');
      m.querySelectorAll("button").forEach(b => b.onclick = () => mineAct(b.dataset.a)); G.appendChild(m); } };
  const add = it => { if (it.group !== grp) head(it.group);
    const c = card(it.name, it.name + " · click to put it on " + where(), () => apply(it, c), it); c.dataset.id = it.id; if (cur && cur.id === it.id) c.classList.add("done"); box.appendChild(c);
    jobs.push(async () => { const lut = await lutOf(it); if (n !== drawN) return; const cv = c.querySelector("canvas"); cv.width = tw; cv.height = th;
      if (!lut) { c.title = it.name + " · AssetFlow can't read this LUT for a preview (you can still use it)"; const g = cv.getContext("2d"); g.drawImage(src, 0, 0, tw, th); g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(0, 0, tw, th); return; }
      cv.getContext("2d").drawImage(shade(src, tw, th, lut, K), 0, 0); }); };
  head("Cinematic");
  { const none = { kind: "none", id: "none", name: "No look" }, c = card("No look", "Take the look off the selected clips", () => apply(none, c), none); c.dataset.id = "none"; const cv = c.querySelector("canvas"); cv.width = tw; cv.height = th; cv.getContext("2d").drawImage(src, 0, 0, tw, th); G.appendChild(c); }
  ITEMS.forEach(add); if (!mineShown) head("My LUTs");
  box = G; G.appendChild(el("div", "afcl-g", "Lights &amp; grain (go on top of the look)"));
  LIGHTS.forEach(L => { const h = { light: L }, c = card(L[1], L[1] + (L[0] === "nolight" ? " · take glow, flare and grain off" : " · click to add it to " + where()), () => applyLight(L, c), h); c.dataset.id = "l:" + L[0]; if (curLight && curLight[0] === L[0]) c.classList.add("done"); G.appendChild(c);
    jobs.push(async () => { if (n !== drawN) return; const cv = c.querySelector("canvas"); cv.width = tw; cv.height = th; cv.getContext("2d").drawImage(shade(src, tw, th, null, K, L[0] === "nolight" ? null : L[2]), 0, 0); }); });
  (async () => { for (let i = 0; i < jobs.length; i++) { if (n !== drawN) return; await jobs[i](); if (i % 4 === 3) await sleep(0); } })();
  big(); }
$("afcl-k").oninput = () => { K = +$("afcl-k").value / 100; $("afcl-kv").textContent = Math.round(K * 100) + "%"; LS.set("afcl_k", String(Math.round(K * 100))); clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };

/* ---------- your LUT folder ---------- */
const openUrl = u => { try { window.cep.util.openURLInDefaultBrowser(u); } catch (e) { try { cp.exec(process.platform === "win32" ? 'start "" "' + u + '"' : 'open "' + u + '"'); } catch (e2) {} } };
const openDir = d => { try { fs.mkdirSync(d, { recursive: true }); cp.spawn(process.platform === "win32" ? "explorer" : "open", [d], { detached: true }); } catch (e) { res("err", esc(e.message)); } };
function mineAct(a){ if (a === "open") openDir(mineDir());
  else if (a === "pick") { try { const r = window.cep.fs.showOpenDialogEx(false, true, "Your LUT folder", mineDir()); if (r && r.data && r.data[0]) { LS.set("afcl_dir", decodeURIComponent(r.data[0].replace(/^file:\/\//, ""))); draw(); } } catch (e) { res("err", "Couldn't open the folder picker: " + esc(e.message)); } }
  else if (a === "fresh") { openUrl(FRESH); res("ok", "FreshLUTs is open in your browser. Download the <b>.cube</b> files you like into your LUT folder (or drop them on this page), then press ↻. Each LUT there has its own licence, so check it before using it for clients."); }
  else draw(); }
P.addEventListener("dragover", e => { if (e.dataTransfer && [...(e.dataTransfer.items || [])].some(x => x.kind === "file")) { e.preventDefault(); P.classList.add("drop"); } });
P.addEventListener("dragleave", e => { if (e.target === P) P.classList.remove("drop"); });
P.addEventListener("drop", e => { P.classList.remove("drop"); const F = [...((e.dataTransfer && e.dataTransfer.files) || [])].map(f => f.path).filter(f => f && /\.cube$/i.test(f)); if (!F.length) return; e.preventDefault();
  let n = 0; try { fs.mkdirSync(mineDir(), { recursive: true }); } catch (e2) {} F.forEach(f => { try { fs.copyFileSync(f, path.join(mineDir(), path.basename(f))); n++; } catch (e3) {} });
  res("ok", "✓ Added " + n + " LUT" + (n === 1 ? "" : "s") + " to your LUT folder."); draw(); });

async function frameAt(t){ const f = await Q.exportFrame(t); if (!f) throw new Error("Premiere didn't export the frame");
  const im = new Image(); await new Promise((ok, bad) => { im.onload = ok; im.onerror = () => bad(new Error("couldn't read the frame")); im.src = Q.fileUrl(f); }); setTimeout(() => { try { fs.unlink(f, () => {}); } catch (e) {} }, 2000); return im; }
async function loadFrame(quiet){ const b = $("afcl-load"); b.disabled = true; $("afcl-src").textContent = "Getting the frame…";
  try { const info = await callJ("afq_info"); if (info.error) throw new Error(info.error); const t = Math.round(info.ph * info.fps) / info.fps, im = await frameAt(t);
    const c = document.createElement("canvas"), w = 480, h = Math.max(1, Math.round(w * im.naturalHeight / im.naturalWidth)); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h); src = c;
    $("afcl-src").textContent = "Frame at " + t.toFixed(2) + " s"; draw(); }
  catch (e) { $("afcl-src").textContent = quiet ? "Showing a sample picture (open a sequence for your own frame)" : "⚠ " + e.message; if (!quiet) res("err", esc(e.message)); }
  finally { b.disabled = false; } }
$("afcl-load").onclick = () => loadFrame(false);

/* ---------- does Premiere take the LUT? (first time only) ----------
   Renders the frame with no look, then with AssetFlow's Noir (black & white, so the change is obvious) through each way, and
   compares with what that LUT should give. The way that matches is remembered (LS afcl_route). */
const ROUTES = ["look", "input", "asset"];
const px = (im, w) => { const h = Math.max(1, Math.round(w * im.naturalHeight / im.naturalWidth)), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(im, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
const diff = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.length; i += 4) { s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; } return s / n / 255; };
function score(Apx, Bpx, lut){ const Ppx = A.applyPx(new Uint8ClampedArray(Apx), lut, 1), dBA = diff(Bpx, Apx), dPA = diff(Ppx, Apx), dBP = diff(Bpx, Ppx);
  return { ok: dBA > 0.01 && dBP < Math.max(0.03, 0.35 * dPA), dBA: +dBA.toFixed(4), dPA: +dPA.toFixed(4), dBP: +dBP.toFixed(4) }; }
function pickT(r){ const S = r.spans || [], ph = r.ph || 0; if (S.some(s => ph >= s[0] + 0.02 && ph < s[1] - 0.02)) return ph; const s = S[0]; return s ? (s[0] + s[1]) / 2 : ph; }
async function findRoute(){ const file = fileFor({ kind: "af", id: "noir" }), lut = A.own("noir"), log = [];
  const r0 = await callJ("afcl_lut", { off: 1, input0: 1 }); if (!r0.spans || !r0.spans.length) throw new Error("Select clips in the timeline first.");
  const t = pickT(r0), Apx = px(await frameAt(t), 160);
  for (const route of ROUTES) { let r; try { r = await callJ("afcl_lut", { path: file, k: 100, route }); } catch (e) { log.push(route + " err " + e.message); continue; }
    if (!r.done) { log.push(route + " none " + (r.err || "")); continue; }
    await sleep(150); const s = score(Apx, px(await frameAt(t), 160), lut); log.push(route + " " + JSON.stringify(s) + " " + (r.info || ""));
    await callJ("afcl_lut", { off: 1, input0: 1 }).catch(() => {});
    if (s.ok) { blog("route check t=" + t.toFixed(2) + " -> " + route + " | " + log.join(" | ")); return route; } }
  blog("route check t=" + t.toFixed(2) + " -> none | " + log.join(" | ")); return null; }
/* last resort: put the looks into Premiere's own Look list (Adobe's LUT folder, read when Premiere starts) */
function addToPremiere(){ let n = 0; try { fs.mkdirSync(PR_LIST, { recursive: true }); } catch (e) {}
  ITEMS.filter(x => x.kind === "af" || x.kind === "mine").forEach(it => { try { const f = fileFor(it), to = path.join(PR_LIST, path.basename(f)); if (!fs.existsSync(to)) { fs.copyFileSync(f, to); n++; } } catch (e) {} });
  return n; }

let busy = false;
const mark = id => P.querySelectorAll(".afcl-card").forEach(x => { if (!/^l:/.test(x.dataset.id)) x.classList.toggle("done", x.dataset.id === id); });
async function onAdj(){ if (ON !== "adj") return ""; const a = await callJ("afcl_adj", {}).catch(e => ({ error: e.message }));
  if (a.error === "noadj") throw new Error("There's no adjustment layer in this project yet. Make one once (File › New › Adjustment Layer, or the New Item button in the Project panel), then click the look again.");
  if (a.error) throw new Error(a.error); return " on a new adjustment layer (V" + (a.t + 1) + ")" + (a.trim === false ? ". Drag its end to cover your clips" : ""); }
async function apply(it, c){ if (busy) return; busy = true; c && c.classList.add("busy"); res("", "");
  try { const where = await onAdj();
    if (it.kind === "none") { const r = await callJ("afcl_lut", { off: 1, input0: LS.get("afcl_route", "") === "input" ? 1 : 0 }); if (!r.spans || !r.spans.length) throw new Error("Select clips in the timeline first.");
      cur = null; mark(""); res("ok", "✓ Look taken off. Lights and grain stay (click <b>No lights</b> for those)."); big(); return; }
    const file = fileFor(it); let route = LS.get("afcl_route", "");
    if (!route) { $("afcl-src").textContent = "First time: checking how your Premiere takes LUTs (a few seconds)…";
      try { route = await findRoute(); } finally { $("afcl-src").textContent = ""; }
      if (!route) { const n = addToPremiere(); const e = new Error("Your Premiere didn't take a LUT from a script. So I put " + (n ? n + " looks" : "the looks") + " into Premiere's own Look list instead. <b>Restart Premiere once</b>, then pick them in Lumetri Color › Creative › Look (they start with “AF”)."); e.html = 1; throw e; }
      LS.set("afcl_route", route); }
    const r = await callJ("afcl_lut", { path: file, k: Math.round(K * 100), route });
    blog("lut " + it.name + " via " + route + " k" + Math.round(K * 100) + " on " + r.done + (ON === "adj" ? " adj" : "") + " err " + (r.err || "-") + " " + (r.info || ""));
    if (!r.done) throw new Error(r.err === "nolumetri" ? "Premiere couldn't add Lumetri Color to that clip." : r.err || "Nothing changed. Select clips in the timeline first.");
    cur = it; mark(it.id);
    res("ok", "✓ <b>" + esc(it.name) + "</b>" + (where || " on " + r.done + " clip" + (r.done === 1 ? "" : "s")) + ". " +
      (route === "input" ? "It's in Lumetri Color › Basic Correction › Input LUT (that one has no strength setting, so it's at full)." : "Strength is Lumetri Color › Creative › Intensity.") +
      ' <span style="color:#9a9a9a">(Ctrl+Z in Premiere undoes it)</span>');
    toast("✓ " + it.name); big(); }
  catch (e) { res("err", e.html ? e.message : esc(e.message)); blog("lut " + it.name + " failed: " + e.message.replace(/<[^>]+>/g, "")); }
  finally { busy = false; c && c.classList.remove("busy"); } }
async function applyLight(L, c){ if (busy) return; busy = true; c && c.classList.add("busy"); res("", "");
  try { const where = await onAdj(), r = await callJ("afa_preset", { fx: fxOf(L[2], K), ty: 0, d: 1 }); if (r.error) throw new Error(r.error);
    const miss = r.missing || [];
    if (!r.done) throw new Error("Nothing changed. Select clips in the timeline first.");
    blog("light " + L[0] + " k" + Math.round(K * 100) + " on " + r.done + " miss " + miss.join("|") + " err " + (r.err || "-"));
    curLight = L[0] === "nolight" ? null : L; P.querySelectorAll(".afcl-card").forEach(x => { if (/^l:/.test(x.dataset.id)) x.classList.toggle("done", !!curLight && x.dataset.id === "l:" + L[0]); });
    res("ok", L[0] === "nolight" ? "✓ Lights and grain turned off." : "✓ <b>" + esc(L[1]) + "</b>" + (where || " on " + r.done + " clip" + (r.done === 1 ? "" : "s")) + ". It sits on top of the look." + (miss.length ? '<br><span style="color:#e9c46a">Your Premiere has no ' + esc(miss.join(", ")) + ", so that part was left out.</span>" : ""));
    toast("✓ " + L[1]); big(); }
  catch (e) { res("err", esc(e.message)); blog("light " + L[0] + " failed: " + e.message); }
  finally { busy = false; c && c.classList.remove("busy"); } }

/* Premiere's own Creative looks: listed once Premiere answers */
let asked = false;
async function askPr(){ if (asked) return; asked = true; try { const d = await callJ("afcl_dirs"); PR = (d.own || []).filter(f => /\.cube$/i.test(f)).sort((a, b) => nameOf(a).localeCompare(nameOf(b))); blog("premiere looks " + PR.length + " in " + (d.ownDir || "?")); if (PR.length) draw(); } catch (e) { asked = false; } }
window._afColor = { LIGHTS, fxOf, items: () => ITEMS, apply: id => { const it = id === "none" ? { kind: "none", id: "none", name: "No look" } : ITEMS.find(x => x.id === id); return it ? apply(it, [...P.querySelectorAll(".afcl-card")].find(x => x.dataset.id === it.id)) : null; },
  light: id => { const L = LIGHTS.find(x => x[0] === id); return L ? applyLight(L, P.querySelector('.afcl-card[data-id="l:' + id + '"]')) : null; },
  loadFrame, draw, findRoute, score, fileFor, askPr, dirs: { OWN_DIR, DEF_MINE, PR_LIST, mine: mineDir }, _src: c => { src = c; draw(); } };

/* ---------- sidebar: under Edit, after Memes ---------- */
let first = true, hidGrid = false;
function open(nav){ const gw = document.getElementById("grid-wrap");
  document.querySelectorAll(".afq-page.open,#freesound-panel.open,#downloader-panel.open,#timestamp-panel.open,#markers-panel.open,#versioning-panel.open,#settings-panel.open,#afx-qc.open,#afl-panel.open,#afv-panel.open,#afk-panel.open,#aft-panel.open,#afa-panel.open,#afe-panel.open,#afs-panel.open,#afw-panel.open,#afr-panel.open")
    .forEach(e => { if (e !== P) e.classList.remove("open"); });
  const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
  if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
  document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); P.classList.add("open");
  if (first) { first = false; draw(); loadFrame(true); askPr(); } }
function install(){ const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afmm-nav") || document.getElementById("afg-nav") || document.getElementById("afp-nav");
  if (!side || !gw || !after) return false; if (document.getElementById("afcl-nav")) return true;
  const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="Color looks">🎨</span> <span class="cat-label">Color looks</span>'); nav.id = "afcl-nav"; nav.dataset.cat = "__afcl-nav__"; nav.dataset.tooltip = "Color looks";
  after.parentNode.insertBefore(nav, after.nextSibling); gw.parentNode.insertBefore(P, gw.nextSibling);
  nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); open(nav); }, true);
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && it !== nav && P.classList.contains("open")) { P.classList.remove("open"); if (hidGrid && gw && !document.querySelector(".afq-page.open")) { gw.style.display = ""; hidGrid = false; } } }, true);
  try { window._afLayout && window._afLayout.arrange(); } catch (e) {}
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
return true; }
if (!start()) { let n = 0; const iv = setInterval(() => { if (start() || ++n > 150) clearInterval(iv); }, 200); }
})();
