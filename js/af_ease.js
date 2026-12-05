/* AssetFlow Easing: shape how motion speeds up and slows down between your keyframes, like Flow in After Effects.
   Drag the two handles (or pick a preset); the preview loops with your clip's own movement and updates while you drag.
   Apply writes REAL Bezier handles: Premiere's scripting can't set them, so AssetFlow saves the project, writes the
   handles into the project file (af_ease_bz.js) and reloads it, then checks Premiere plays the curve. Anything that can't
   be a handle (overshoot on a Position path) gets in-between keyframes instead. "Live" bakes quick in-between keys while
   you adjust (no reload); "Restore" puts your original keyframes back. */
(function(){
"use strict";
let fs, path, os, cp; try { fs = require("fs"); path = require("path"); os = require("os"); cp = require("child_process"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const jsx = code => new Promise(r => { try { cs ? cs.evalScript(code, v => r(v)) : r("no CSInterface"); } catch (e) { r(String(e)); } });
function extDir(){ let p = ""; try { p = cs.getSystemPath(SystemPath.EXTENSION); } catch (e) {} return decodeURI(String(p).replace(/^file:\/{2,3}/, "")).replace(/^\/([A-Za-z]:)/, "$1"); }
let ready = null;
function host(){ if (!ready) ready = jsx("$.evalFile(" + JSON.stringify(path.join(extDir(), "js", "af_ease.jsx").replace(/\\/g, "/")) + ")").then(r => { if (!/afe ok/.test(r || "")) ready = null; return r; }); return ready; }
async function call(fn, arg){ const h = await host(); if (!/afe ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper (" + String(h || "no answer").slice(0, 80) + ")");
  const r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")"); let o; try { o = JSON.parse(r); } catch (e) { throw new Error(String(r).slice(0, 160)); } if (o && o.error) throw new Error(o.error); return o; }

/* ---------- the curve: cubic Bezier from (0,0) to (1,1) with handles (x1,y1) (x2,y2), like CSS / Flow ---------- */
const PRESETS = [["linear", [0, 0, 1, 1]], ["easeIn", [0.42, 0, 1, 1]], ["easeOut", [0, 0, 0.58, 1]], ["ease", [0.42, 0, 0.58, 1]],
  ["sineIn", [0.12, 0, 0.39, 0]], ["sineOut", [0.61, 1, 0.88, 1]], ["sine", [0.37, 0, 0.63, 1]],
  ["quadIn", [0.11, 0, 0.5, 0]], ["quadOut", [0.5, 1, 0.89, 1]], ["quad", [0.45, 0, 0.55, 1]],
  ["cubicIn", [0.32, 0, 0.67, 0]], ["cubicOut", [0.33, 1, 0.68, 1]], ["cubic", [0.65, 0, 0.35, 1]],
  ["quartIn", [0.5, 0, 0.75, 0]], ["quartOut", [0.25, 1, 0.5, 1]], ["quart", [0.76, 0, 0.24, 1]],
  ["quintIn", [0.64, 0, 0.78, 0]], ["quintOut", [0.22, 1, 0.36, 1]], ["quint", [0.83, 0, 0.17, 1]],
  ["expoIn", [0.7, 0, 0.84, 0]], ["expoOut", [0.16, 1, 0.3, 1]], ["expo", [0.87, 0, 0.13, 1]],
  ["circIn", [0.55, 0, 1, 0.45]], ["circOut", [0, 0.55, 0.45, 1]], ["circ", [0.85, 0, 0.15, 1]],
  ["backIn", [0.36, 0, 0.66, -0.56]], ["backOut", [0.34, 1.56, 0.64, 1]], ["back", [0.68, -0.6, 0.32, 1.6]]];
const bez = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
function table(c, n = 120){ const T = []; for (let i = 0; i <= n; i++) { const t = i / n; T.push([bez(c[0], c[2], t), bez(c[1], c[3], t)]); } T.sort((p, q) => p[0] - q[0]); T[0] = [0, 0]; T[T.length - 1] = [1, 1]; return T; }
function ease(u, T){ const n = T.length; if (u <= 0) return T[0][1]; if (u >= 1) return T[n - 1][1]; let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][0] <= u) lo = m; else hi = m; } const a = T[lo], b = T[hi], f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0; return a[1] + (b[1] - a[1]) * f; }
const mix = (a, b, e) => typeof a === "number" ? a + (b - a) * e : a.map((x, i) => x + (b[i] - x) * e);
let curve = (LS.get("afe_curve", "") || "0.65,0,0.35,1").split(",").map(Number); if (curve.length !== 4 || curve.some(x => !isFinite(x))) curve = [0.65, 0, 0.35, 1];
let T = table(curve);

/* ---------- page ---------- */
document.head.appendChild(el("style", null,
  "#afe-panel{display:none;flex-direction:column;flex:1 1 auto;width:100%;min-width:0;min-height:0;overflow-y:auto;background:linear-gradient(180deg,rgba(32,32,32,.68) 0,rgba(20,20,20,.8) 100%);border-radius:var(--r,10px);border:1px solid rgba(255,255,255,.09);position:relative;z-index:2}" +
  "#afe-panel.open{display:flex}.afe-wrap{padding:16px 14px 24px;display:flex;flex-direction:column;gap:10px}.afe-h{font-size:14px;font-weight:600;color:var(--text,#eee)}.afe-p{font-size:11px;color:var(--text3,#999);line-height:1.45}" +
  ".afe-card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px}.afe-row{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--text2,#bbb);flex-wrap:wrap}" +
  ".afe-cv{width:100%;aspect-ratio:1/1;max-height:300px;display:block;touch-action:none;cursor:crosshair;border-radius:8px;background:#151a24}" +
  ".afe-stage{position:relative;width:100%;aspect-ratio:16/9;background:#0e1118;border-radius:8px;overflow:hidden;contain:strict}.afe-stage img,.afe-stage .afe-box{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%;will-change:transform,opacity}" +
  ".afe-box{background:transparent}.afe-box:after{content:'';position:absolute;left:42%;top:38%;width:16%;height:24%;border-radius:8px;background:#6a73ff}.afe-frame{position:absolute;inset:0;border:1px dashed rgba(255,255,255,.18);pointer-events:none}" +
  ".afe-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:2px}.afe-chips button{display:flex;flex-direction:column;align-items:center;gap:1px;border:0;border-radius:4px;background:transparent;color:#9a9a9a;font-size:9.5px;padding:4px 0 3px;cursor:pointer;min-width:0}" +
  ".afe-chips button svg{width:30px;height:30px;overflow:visible}.afe-chips button path{fill:none;stroke:#d8d8d8;stroke-width:1.6}.afe-chips button:hover{background:rgba(255,255,255,.06)}.afe-chips button.on{background:var(--accent,#0a84ff);color:#fff}.afe-chips button.on path{stroke:#fff}.afe-chips button.mine path{stroke:#ffc04d}.afe-chips button span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
  "@media (min-width:560px){.afe-ed{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:10px;align-items:start}}" +
  ".afe-in{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:7px;color:#eee;font:11px ui-monospace,Consolas,monospace;padding:5px 7px;outline:none;flex:1;min-width:0}.afe-in:focus{border-color:var(--accent,#0a84ff)}" +
  ".afe-go{border:0;border-radius:8px;background:var(--accent,#0a84ff);color:#fff;font-size:12px;font-weight:600;padding:9px;cursor:pointer;flex:1}.afe-go:disabled{opacity:.5}.afe-ghost{border:1px solid rgba(255,255,255,.16);border-radius:8px;background:transparent;color:#ddd;font-size:12px;padding:8px 10px;cursor:pointer}" +
  ".afe-st{font-size:11px;color:var(--text2,#aaa);min-height:14px}.afe-props{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;color:#ccc}.afe-props label{display:flex;align-items:center;gap:4px}.afe-dim{color:var(--text3,#888)}" +
  ".afe-seg{display:flex;gap:3px}.afe-seg button{border:1px solid rgba(255,255,255,.12);background:transparent;color:#bbb;font-size:10.5px;padding:3px 9px;border-radius:12px;cursor:pointer}.afe-seg button.on{background:rgba(255,255,255,.12);color:#fff}"));
const Pn = el("div", null, '<div class="afe-wrap"><div class="afe-h">Easing</div>' +
  '<div class="afe-p">Shape how your keyframes speed up and slow down. Select a clip with keyframes, press ↻, drag the handles: the preview loops your clip\'s real movement while you adjust. Apply puts the curve on the clip.</div>' +
  '<div class="afe-card"><div class="afe-row"><button class="afe-ghost" id="afe-read">↻ Use selected clip</button><span id="afe-clip" class="afe-dim">No clip yet</span></div><div class="afe-props" id="afe-props" style="margin-top:8px"></div></div>' +
  '<div class="afe-stage" id="afe-stage"><div class="afe-box" id="afe-obj"></div><div class="afe-frame"></div></div>' +
  '<div class="afe-ed"><div><canvas class="afe-cv" id="afe-cv"></canvas>' +
  '<div class="afe-row"><input class="afe-in" id="afe-num" spellcheck="false" title="cubic-bezier numbers: paste from Flow, CSS or anywhere"><button class="afe-ghost" id="afe-save" title="Save this curve to your presets">☆ Save</button></div>' +
  '</div><div class="afe-chips" id="afe-chips"></div></div>' +
  '<div class="afe-row"><span>Keyframe every</span><div class="afe-seg" id="afe-step"><button data-v="1">1 frame</button><button data-v="2">2</button><button data-v="3">3</button></div></div>' +
  '<div class="afe-row"><label title="Re-applies to the clip a moment after each change (as quick in-between keys), so Premiere\'s loop shows it for real"><input type="checkbox" id="afe-live"> Live in Premiere</label></div>' +
  '<div class="afe-row"><label title="Apply saves your project, writes real Bezier handles into it and reloads it (a few seconds). Ctrl+Z history starts fresh after the reload; Restore original still works."><input type="checkbox" id="afe-real"> Real Bezier handles <span class="afe-dim">(saves + reloads the project)</span></label></div>' +
  '<div class="afe-row"><button class="afe-go" id="afe-go">Apply to clip</button><button class="afe-ghost" id="afe-undo" title="Put the original keyframes back">Restore original</button></div>' +
  '<div class="afe-st" id="afe-st"></div></div>');
Pn.id = "afe-panel"; ["keydown", "keyup", "contextmenu"].forEach(t => Pn.addEventListener(t, e => e.stopPropagation()));
const $ = id => Pn.querySelector("#" + id), st = m => { $("afe-st").textContent = m; };
let R = null, img = null, step = +LS.get("afe_step", "2"), off = new Set();

/* ---------- curve editor ---------- */
const cv = $("afe-cv"), Y0 = -0.7, Y1 = 1.7;   // room above/below for overshoot and anticipation
function geo(){ const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(10, r.width), h = Math.max(10, r.height);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const pad = 18, x0 = pad, x1 = w - pad - 22, sy = (h - 2 * pad) / (Y1 - Y0); return { d, w, h, X: x => x0 + x * (x1 - x0), Y: y => h - pad - (y - Y0) * sy, ix: px => (px - x0) / (x1 - x0), iy: py => (h - pad - py) / sy + Y0 }; }
let tPlay = 0;
function draw(){ const g = geo(), c = cv.getContext("2d"); c.setTransform(g.d, 0, 0, g.d, 0, 0); c.clearRect(0, 0, g.w, g.h);
  c.strokeStyle = "rgba(255,255,255,.06)"; c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const x = g.X(i / 4); c.beginPath(); c.moveTo(x, g.Y(Y0)); c.lineTo(x, g.Y(Y1)); c.stroke(); }
  [0, 1].forEach(y => { c.strokeStyle = "rgba(255,255,255,.18)"; c.beginPath(); c.moveTo(g.X(0), g.Y(y)); c.lineTo(g.X(1), g.Y(y)); c.stroke(); });
  c.fillStyle = "rgba(255,255,255,.35)"; c.font = "9px system-ui"; c.fillText("start", g.X(0) + 2, g.Y(0) + 11); c.fillText("end", g.X(1) - 18, g.Y(1) - 4);
  const [x1, y1, x2, y2] = curve;
  c.strokeStyle = "rgba(255,255,255,.4)"; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(g.X(0), g.Y(0)); c.lineTo(g.X(x1), g.Y(y1)); c.moveTo(g.X(1), g.Y(1)); c.lineTo(g.X(x2), g.Y(y2)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = "#4d9eff"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(g.X(0), g.Y(0)); c.bezierCurveTo(g.X(x1), g.Y(y1), g.X(x2), g.Y(y2), g.X(1), g.Y(1)); c.stroke();
  [[x1, y1, "#ff9f43"], [x2, y2, "#ff6b9a"]].forEach(([x, y, col]) => { c.fillStyle = col; c.beginPath(); c.arc(g.X(x), g.Y(y), 6.5, 0, 7); c.fill(); c.strokeStyle = "#111"; c.lineWidth = 1.5; c.stroke(); });
  if (tPlay >= 0) {   // the moving ball: rides the curve, with guides to the time axis and a value ball on the right bar (that one shows the "feel")
    const e = ease(tPlay, T), bx = g.X(tPlay), by = g.Y(e), rx = g.w - 14;
    c.strokeStyle = "rgba(255,255,255,.22)"; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(bx, g.Y(Y0)); c.lineTo(bx, by); c.moveTo(bx, by); c.lineTo(rx, by); c.stroke(); c.setLineDash([]);
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(rx, g.Y(0)); c.lineTo(rx, g.Y(1)); c.stroke(); c.lineCap = "butt";
    c.fillStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.arc(bx, g.Y(Y0) - 1, 2.5, 0, 7); c.fill();
    c.shadowColor = "rgba(77,158,255,.9)"; c.shadowBlur = 10; c.fillStyle = "#fff";
    c.beginPath(); c.arc(bx, by, 6, 0, 7); c.fill(); c.beginPath(); c.arc(rx, by, 7, 0, 7); c.fill(); c.shadowBlur = 0;
    c.strokeStyle = "#4d9eff"; c.lineWidth = 2; c.beginPath(); c.arc(bx, by, 6, 0, 7); c.stroke(); } }
let drag = -1;
cv.addEventListener("pointerdown", e => { const g = geo(), r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  const d = [[curve[0], curve[1]], [curve[2], curve[3]]].map(([x, y]) => Math.hypot(g.X(x) - px, g.Y(y) - py)); drag = d[0] <= d[1] ? 0 : 1; cv.setPointerCapture(e.pointerId); move(e); });
cv.addEventListener("pointermove", e => { if (drag >= 0) move(e); });
cv.addEventListener("pointerup", () => { if (drag >= 0) { drag = -1; changed(true); } });
function move(e){ const g = geo(), r = cv.getBoundingClientRect(); let x = g.ix(e.clientX - r.left), y = g.iy(e.clientY - r.top);
  x = Math.max(0, Math.min(1, x)); y = Math.max(Y0, Math.min(Y1, y)); if (e.shiftKey) { x = Math.round(x * 20) / 20; y = Math.round(y * 20) / 20; }
  curve[drag * 2] = +x.toFixed(3); curve[drag * 2 + 1] = +y.toFixed(3); changed(false); }
function changed(final){ T = table(curve); $("afe-num").value = curve.map(v => +v.toFixed(3)).join(", "); LS.set("afe_curve", curve.join(",")); markOn(); if (final) live(); }
$("afe-num").addEventListener("change", () => { const v = ($("afe-num").value.match(/-?\d*\.?\d+/g) || []).map(Number);
  if (v.length >= 4) { curve = [Math.max(0, Math.min(1, v[0])), v[1], Math.max(0, Math.min(1, v[2])), v[3]]; changed(true); } else changed(false); });

/* ---------- presets (built-in + your own) ---------- */
const mine = () => { try { return JSON.parse(LS.get("afe_mine", "[]")) || []; } catch (e) { return []; } };
const thumb = c => { const X = x => 3 + x * 24, Y = y => 25 - y * 20;   // room above/below for back/overshoot
  return '<svg viewBox="0 0 30 30"><path d="M' + X(0) + " " + Y(0) + "C" + X(c[0]) + " " + Y(c[1]) + " " + X(c[2]) + " " + Y(c[3]) + " " + X(1) + " " + Y(1) + '"/></svg>'; };
let ALL = [];
function markOn(){ const bs = $("afe-chips").children; for (let i = 0; i < bs.length; i++) { const c = ALL[i] && ALL[i][1]; bs[i].classList.toggle("on", !!c && c.every((v, k) => Math.abs(v - curve[k]) < 0.002)); } }
function chips(){ const all = ALL = PRESETS.concat(mine().map(m => [m[0], m[1], 1])), same = c => c.every((v, i) => Math.abs(v - curve[i]) < 0.002);
  $("afe-chips").innerHTML = all.map(([n, c, m], i) => '<button data-i="' + i + '" class="' + (same(c) ? "on " : "") + (m ? "mine" : "") + '" title="' + c.join(", ") + (m ? " (right-click to delete)" : "") + '">' + thumb(c) + "<span>" + n.replace(/</g, "&lt;") + "</span></button>").join("");
  $("afe-chips").querySelectorAll("button").forEach(b => { const p = all[+b.dataset.i];
    b.onclick = () => { curve = p[1].slice(); changed(true); };
    if (p[2]) b.oncontextmenu = e => { e.preventDefault(); LS.set("afe_mine", JSON.stringify(mine().filter(m => m[0] !== p[0]))); chips(); }; }); }
$("afe-save").onclick = () => { const n = (prompt("Name this curve:", "My curve") || "").trim(); if (!n) return;
  LS.set("afe_mine", JSON.stringify(mine().filter(m => m[0] !== n).concat([[n, curve.slice()]]))); chips(); st("Saved \"" + n + "\" to your curves."); };
function seg(){ $("afe-step").querySelectorAll("button").forEach(b => { b.classList.toggle("on", +b.dataset.v === step); b.onclick = () => { step = +b.dataset.v; LS.set("afe_step", String(step)); seg(); live(); }; }); }

/* ---------- the clip: its keyframes (the originals are remembered, so re-applying never stacks) ---------- */
const origKey = r => "afe_orig_" + r.seq + "|" + r.ti + "|" + r.st;   // survives the project reload (clip ids don't)
async function read(){
  st("Reading the selected clip…");
  try { const r = await call("afe_read");
    const saved = (() => { try { return JSON.parse(LS.get(origKey(r), "null")); } catch (e) { return null; } })();
    if (saved && saved.props && saved.props.length) {   // this clip was eased before: keep using its ORIGINAL keys
      const same = saved.props.every(sp => { const cur = r.props.find(p => p.c === sp.c && p.p === sp.p); return cur && Math.abs(cur.keys[0][0] - sp.keys[0][0]) < 0.002 && Math.abs(cur.keys[cur.keys.length - 1][0] - sp.keys[sp.keys.length - 1][0]) < 0.002; });
      if (same) { r.props = r.props.filter(p => !saved.props.some(sp => sp.c === p.c && sp.p === p.p)).concat(saved.props); r.eased = true; } else LS.del(origKey(r)); }
    R = r; off = new Set();
    if (!R.props.length) { $("afe-clip").textContent = R.clip + ": no keyframes"; $("afe-props").innerHTML = '<span class="afe-dim">Add at least 2 keyframes to Position, Scale, Rotation, Opacity or any effect setting first.</span>'; st(""); return; }
    $("afe-clip").textContent = R.clip + (R.eased ? " (eased: your original keys are kept)" : "");
    $("afe-props").innerHTML = R.props.map((p, i) => '<label><input type="checkbox" data-i="' + i + '" checked> ' + (p.comp === "Motion" || p.comp === "Opacity" ? "" : p.comp + " › ") + p.name + ' <span class="afe-dim">' + p.keys.length + " keys</span></label>").join("");
    $("afe-props").querySelectorAll("input").forEach(x => x.onchange = () => { x.checked ? off.delete(+x.dataset.i) : off.add(+x.dataset.i); live(); });
    st(""); frame(); }
  catch (e) { st("⚠ " + e.message); } }
$("afe-read").onclick = read;
function frame(){   // a still of the clip for the preview (falls back to a box for graphics / nested sequences)
  const o = $("afe-obj"); img = null; o.className = "afe-box"; o.style.backgroundImage = "";
  if (!R || !R.media || !fs.existsSync(R.media)) return;
  const ff = [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")].find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }); if (!ff) return;
  const out = path.join(os.tmpdir(), "afe_" + String(R.id).replace(/\W/g, "") + ".jpg"), t = Math.max(0, R.props[0].keys[0][0]);
  cp.execFile(ff, ["-hide_banner", "-loglevel", "error", "-y", "-ss", t.toFixed(3), "-i", R.media, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", out], { windowsHide: true, timeout: 15000 }, err => {
    if (err || !fs.existsSync(out)) return; try { o.className = ""; o.style.background = "center/cover no-repeat url(data:image/jpeg;base64," + fs.readFileSync(out).toString("base64") + ")"; img = true; } catch (e) {} }); }

/* ---------- preview loop: the clip's real Position / Scale / Rotation / Opacity, through the curve ---------- */
function valueAt(p, t){ const K = p.keys; if (t <= K[0][0]) return K[0][1]; if (t >= K[K.length - 1][0]) return K[K.length - 1][1];
  for (let i = 0; i + 1 < K.length; i++) if (t <= K[i + 1][0]) { const a = K[i], b = K[i + 1]; return mix(a[1], b[1], ease((t - a[0]) / (b[0] - a[0] || 1), T)); } return K[K.length - 1][1]; }
let t0 = performance.now();
function tick(now){ requestAnimationFrame(tick); if (!Pn.classList.contains("open")) return;
  const o = $("afe-obj"), act = R && R.props ? R.props.filter((p, i) => !off.has(i)) : [];
  const find = n => act.find(p => p.name === n && (p.comp === "Motion" || p.comp === "Opacity")) || act.find(p => p.name === n);
  const Pp = find("Position"), Ps = find("Scale"), Pr = find("Rotation"), Po = find("Opacity");
  if (!act.length || !(Pp || Ps || Pr || Po)) {   // nothing visual (or no clip yet): a box crossing the frame with the curve
    const D = 1.2, cyc = (now - t0) / 1000 % (D + 0.6), u = Math.min(1, cyc / D); tPlay = u; const e = ease(u, T);
    o.style.transform = "translateX(" + ((e - 0.5) * 70) + "%)"; o.style.opacity = 1; draw(); return; }
  const all = act.flatMap(p => p.keys.map(k => k[0])), a = Math.min(...all), b = Math.max(...all), D = Math.max(0.05, b - a), hold = 0.5;
  const cyc = (now - t0) / 1000 % (D + hold), t = a + Math.min(D, cyc);
  const lead = act.reduce((m, p) => (p.keys[p.keys.length - 1][0] - p.keys[0][0]) > (m.keys[m.keys.length - 1][0] - m.keys[0][0]) ? p : m, act[0]), seg = lead.keys; let u = 0;   // the ball follows the longest animation, so it's always moving
  for (let i = 0; i + 1 < seg.length; i++) if (t <= seg[i + 1][0] || i + 2 === seg.length) { u = Math.max(0, Math.min(1, (t - seg[i][0]) / (seg[i + 1][0] - seg[i][0] || 1))); break; }
  tPlay = u;
  const W = R.W || 1920, H = R.H || 1080; let tx = 0, ty = 0, s = 1, rot = 0, op = 1;
  if (Pp) { const v = valueAt(Pp, t); if (v && v.length >= 2) { const px = v[0] > 2 || v[1] > 2; tx = px ? (v[0] - W / 2) / W * 100 : (v[0] - 0.5) * 100; ty = px ? (v[1] - H / 2) / H * 100 : (v[1] - 0.5) * 100; } }
  if (Ps) { const v = valueAt(Ps, t); s = (typeof v === "number" ? v : v[0]) / 100; }
  if (Pr) { const v = valueAt(Pr, t); rot = typeof v === "number" ? v : v[0]; }
  if (Po) { const v = valueAt(Po, t); op = Math.max(0, Math.min(1, (typeof v === "number" ? v : v[0]) / 100)); }
  o.style.transform = "translate(" + tx + "%," + ty + "%) scale(" + s + ") rotate(" + rot + "deg)"; o.style.opacity = op; draw(); }

/* ---------- apply / live / restore ---------- */
let busy = false, again = false, liveT = null;
function payload(restore){ const props = restore ? R.props : R.props.filter((p, i) => !off.has(i)); const fpsStep = step / (R.fps || 30);
  return { id: R.id, step: fpsStep, restore: !!restore, curve: restore ? [[0, 0], [1, 1]] : table(curve, 100).map(([u, e]) => [+u.toFixed(4), +e.toFixed(4)]), props: props.map(p => ({ c: p.c, p: p.p, keys: p.keys })) }; }
async function apply(restore){
  if (!R || !R.props.length) { st("Select a clip with keyframes and press ↻ first."); return; }
  if (busy) { again = true; return; } busy = true; $("afe-go").disabled = true;
  const t = Date.now();
  try {
    if (!restore) LS.set(origKey(R), JSON.stringify({ props: R.props }));   // remember the originals before the first change
    const r = await call("afe_apply", payload(restore));
    if (restore) { LS.del(origKey(R)); R.eased = false; $("afe-clip").textContent = R.clip; }
    else R.eased = true;
    st((restore ? "↩ Original keyframes back" : "✓ Curve applied") + " (" + r.keys + " keyframes, " + ((Date.now() - t) / 1000).toFixed(1) + " s)" + (r.err ? " · " + r.err : "")); }
  catch (e) { st("⚠ " + e.message); }
  finally { busy = false; $("afe-go").disabled = false; if (again) { again = false; if ($("afe-live").checked) apply(false); } } }
function live(){ if (!$("afe-live").checked || !R || !R.props.length) return; clearTimeout(liveT); liveT = setTimeout(() => { st("Updating Premiere…"); apply(false); }, 300); }
$("afe-go").onclick = () => $("afe-real").checked ? real() : apply(false);
$("afe-real").checked = LS.get("afe_real", "1") === "1"; $("afe-real").onchange = () => LS.set("afe_real", $("afe-real").checked ? "1" : "0");

/* ---------- real Bezier handles ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bezE = (c, u) => { let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (bez(c[0], c[2], m) < u) lo = m; else hi = m; } return bez(c[1], c[3], (lo + hi) / 2); };
function logLine(m){ try { const d = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "AssetFlow"); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, "ease_log.txt"), new Date().toISOString() + " " + m + "\n"); } catch (e) {} }
function backup(file, buf){ try { const d = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "AssetFlow", "ease_backups"); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, path.basename(file, ".prproj") + " " + new Date().toISOString().replace(/[:.]/g, "-") + ".prproj"), buf);
    fs.readdirSync(d).filter(f => f.endsWith(".prproj")).map(f => [f, fs.statSync(path.join(d, f)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(8).forEach(([f]) => { try { fs.unlinkSync(path.join(d, f)); } catch (e) {} }); } catch (e) {} }
function writeSafe(file, buf){ const tmp = file + ".afe_new"; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file); }
async function real(){
  if (!R || !R.props.length) { st("Select a clip with keyframes and press ↻ first."); return; }
  if (busy) return; busy = true; $("afe-go").disabled = true; const T0 = Date.now(), c = curve.slice();
  const picked = R.props.map((p, i) => [p, i]).filter(([p, i]) => !off.has(i)).map(([p]) => p);
  let BZ; try { BZ = require(path.join(extDir(), "js", "af_ease_bz.js")); } catch (e) { busy = false; $("afe-go").disabled = false; st("⚠ Missing af_ease_bz.js: " + e.message); return; }
  const bakeOnly = async (props, why) => { if (!props.length) return 0; const keep = off; off = new Set(R.props.map((p, i) => i).filter(i => !props.some(q => q.c === R.props[i].c && q.p === R.props[i].p)));
    busy = false; try { await apply(false); } finally { off = keep; busy = true; } logLine("baked " + props.map(p => p.name).join(",") + ": " + why); return props.length; };
  try {
    LS.set(origKey(R), JSON.stringify({ props: R.props }));
    st("Saving the project…");
    const m = await call("afe_mark", { id: R.id, props: picked.map(p => ({ c: p.c, p: p.p, keys: p.keys })) });
    const file = m.path, buf = fs.readFileSync(file), xml = BZ.gun(buf), gz = buf[0] === 0x1f && buf[1] === 0x8b;
    const specs = picked.map((p, q) => ({ q, n: p.keys.length, keys: p.keys.map(k => [k[0], k[1]]), curve: c }));
    const r = BZ.patch(xml, specs), done = r.done.map(q => picked[q]), rest = r.bake.concat(r.missing).map(q => picked[q]);
    if (!done.length) { await bakeOnly(picked, r.bake.length ? "overshoot on a path" : "keys not found in the project file");
      st("✓ Curve applied as in-between keys (" + (r.bake.length ? "Position can't overshoot with handles" : "couldn't find these keys in the saved project") + ")"); return; }
    backup(file, buf);
    writeSafe(file, gz ? BZ.gz(r.xml) : Buffer.from(r.xml, "utf8"));
    st("Reloading the project with real handles…");
    const cl = await call("afe_close");
    if (!cl.ok) { writeSafe(file, buf); await bakeOnly(picked, "project wouldn't close"); st("✓ Curve applied as in-between keys (Premiere wouldn't reload the project)"); return; }
    await call("afe_open", { path: file });
    let f = null; for (let i = 0; i < 120; i++) { try { f = await call("afe_find", { path: file, seq: m.seq, ph: m.ph, ti: R.ti, st: R.st }); } catch (e) { f = { error: e.message }; } if (!f.wait) break; await sleep(1000); }
    if (!f || f.wait || f.error) { st("⚠ Project reloaded with the handles, but select the clip again (" + ((f && f.error) || "timed out") + ")"); return; }
    const before = R; await read(); if (!R || !R.props.length) { st("⚠ Reloaded, but the clip's keys look different: check it"); return; }
    const find = p => R.props.find(x => x.c === p.c && x.p === p.p);
    /* does Premiere now play the curve? sample each gap at ¼ ½ ¾ */
    const chk = done.map(p => { const t = [], want = []; for (let i = 0; i + 1 < p.keys.length; i++) { const a = p.keys[i], b = p.keys[i + 1];
        [0.25, 0.5, 0.75].forEach(u => { t.push(a[0] + (b[0] - a[0]) * u); want.push([mix(a[1], b[1], bezE(c, u)), a[1], b[1]]); }); } return { c: p.c, p: p.p, t, want }; });
    let bad = [], unk = 0;
    try { const v = await call("afe_verify", { props: chk.map(x => ({ c: x.c, p: x.p, t: x.t })) });
      chk.forEach((x, k) => { const got = v.props[k].v; let worst = 0, n = 0;
        x.want.forEach(([w, a, b], j) => { const g = got[j]; if (g == null) return; n++; const G = [].concat(g), W = [].concat(w), A = [].concat(a), B = [].concat(b);
          const span = Math.max(1e-6, Math.hypot(...A.map((q, z) => B[z] - q))); worst = Math.max(worst, Math.hypot(...G.map((q, z) => q - W[z])) / span); });
        if (!n) unk++; else if (worst > 0.03) { bad.push(done[k]); logLine("check failed " + done[k].name + " worst " + worst.toFixed(3) + " curve " + c.join(",") + " got " + JSON.stringify(got) + " want " + JSON.stringify(x.want.map(q => q[0]))); }
        else logLine("ok " + done[k].name + " worst " + worst.toFixed(4)); }); } catch (e) { unk = done.length; }
    const toBake = rest.concat(bad).map(find).filter(Boolean);
    if (toBake.length) await bakeOnly(toBake, "after reload");
    const good = done.length - bad.length;
    if (!good) st("✓ Curve applied as in-between keys: Premiere played the handles differently than expected (noted in AssetFlow\\ease_log.txt so it can be fixed)" + " · " + ((Date.now() - T0) / 1000).toFixed(1) + " s"); else
    st("✓ Real Bezier handles on " + good + " setting" + (good === 1 ? "" : "s") + (toBake.length ? ", in-between keys on " + toBake.map(p => p.name).join(", ") + (bad.length ? " (Premiere played the handles differently)" : " (overshoot on a path)") : "") +
       (unk ? " · couldn't double-check " + unk : "") + " · " + ((Date.now() - T0) / 1000).toFixed(1) + " s");
    R.eased = true; $("afe-clip").textContent = R.clip + " (eased: your original keys are kept)";
  } catch (e) { st("⚠ " + e.message); logLine("error " + e.message); }
  finally { busy = false; $("afe-go").disabled = false; } }
$("afe-undo").onclick = () => apply(true);
$("afe-live").checked = LS.get("afe_live", "0") === "1";
$("afe-live").onchange = () => { LS.set("afe_live", $("afe-live").checked ? "1" : "0"); if ($("afe-live").checked) { if (!R) read().then(live); else live(); } };
chips(); changed(false); seg(); requestAnimationFrame(tick);
window._afEase = { curve: () => curve.slice(), table, ease };

/* ---------- sidebar entry (right under Animate) ---------- */
let hidGrid = false;
function setOpen(on, nav){ const gw = document.getElementById("grid-wrap");
  if (on) { ["freesound-panel", "downloader-panel", "timestamp-panel", "markers-panel", "versioning-panel", "settings-panel", "afx-qc", "afl-panel", "afv-panel", "afk-panel", "aff-panel", "aft-panel", "afa-panel"].forEach(x => { const e = document.getElementById(x); e && e.classList.remove("open"); });
    const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
    if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
    document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); Pn.classList.add("open"); draw(); if (!R) read(); }
  else if (Pn.classList.contains("open")) { Pn.classList.remove("open"); if (hidGrid && gw) { gw.style.display = ""; hidGrid = false; } } }
function install(){
  const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afa-nav"); if (!side || !gw || !after) return false; if (document.getElementById("afe-nav")) return true;
  const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="Easing">〰️</span> <span class="cat-label">Easing</span>'); nav.id = "afe-nav"; nav.dataset.cat = "__afe__"; nav.dataset.tooltip = "Easing";
  after.parentNode.insertBefore(nav, after.nextSibling); gw.parentNode.insertBefore(Pn, gw.nextSibling);
  nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); setOpen(true, nav); }, true);
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && it !== nav) setOpen(false); }, true);
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
})();
