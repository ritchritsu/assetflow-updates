/* AssetFlow Easing: shape how your keyframes speed up and slow down, like Flow in After Effects.
   - Drag the two handles or pick a curve (hover a curve to try it). The preview and the ball on the curve show the feel.
   - "Loop in Premiere" plays the animation over and over in the Program Monitor and updates the clip while you drag.
   - Apply writes REAL Bezier handles: Premiere's scripting can't set them, so AssetFlow saves the project, writes the handles
     into the project file (af_ease_bz.js), reloads it and checks Premiere plays the curve; anything that can't be a handle
     (overshoot on a Position path, or a check that fails) gets in-between keyframes instead.
   - Works on every selected clip at once. AssetFlow's own Undo/Redo steps through whole curve changes (Premiere's Ctrl+Z
     sees each scripted keyframe separately, and a reload clears it). Restore puts the original keyframes back.
   Follows your selection in Premiere by itself. */
(function(){
"use strict";
let fs, path, os, cp; try { fs = require("fs"); path = require("path"); os = require("os"); cp = require("child_process"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const jsx = (code, ms) => new Promise(r => { let done = false; const fin = v => { if (!done) { done = true; clearTimeout(to); r(v); } };
  const to = setTimeout(() => fin("NO ANSWER"), ms || 60000);   // Premiere can drop an answer (e.g. while a project closes): never wait forever
  try { cs ? cs.evalScript(code, v => fin(v)) : fin("no CSInterface"); } catch (e) { fin(String(e)); } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
function extDir(){ let p = ""; try { p = cs.getSystemPath(SystemPath.EXTENSION); } catch (e) {} return decodeURI(String(p).replace(/^file:\/{2,3}/, "")).replace(/^\/([A-Za-z]:)/, "$1"); }
let ready = null;
function host(){ if (!ready) ready = jsx("$.evalFile(" + JSON.stringify(path.join(extDir(), "js", "af_ease.jsx").replace(/\\/g, "/")) + ")").then(r => { if (!/afe ok/.test(r || "")) ready = null; return r; }); return ready; }
/* Premiere can drop loaded scripts (e.g. when a project closes/opens): reload the helper and try once more */
async function call(fn, arg, retry, ms){ try { return await call1(fn, arg, ms); }
  catch (e) { if (retry === false || !/EvalScript|not a function|is undefined|not defined|Couldn't load|NO ANSWER/i.test(e.message)) throw e; ready = null; return await call1(fn, arg, ms); } }
async function call1(fn, arg, ms){ const h = await host(); if (!/afe ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper (" + String(h || "no answer").slice(0, 80) + ")");
  const r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")", ms); let o; try { o = JSON.parse(r); } catch (e) { throw new Error(String(r).slice(0, 160)); } if (o && o.error) throw new Error(o.error); return o; }
function logLine(m){ try { const d = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "AssetFlow"); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, "ease_log.txt"), new Date().toISOString() + " " + m + "\n"); } catch (e) {} }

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
/* the big buttons: plain names a kid gets. The full list (Flow's names) is under "More curves". */
const FEELS = [["Smooth", "slow, fast, slow", [0.65, 0, 0.35, 1]], ["Soft stop", "fast start, gentle stop", [0.22, 1, 0.36, 1]],
  ["Soft start", "gentle start, fast end", [0.64, 0, 0.78, 0]], ["Snappy", "zips in, settles", [0.16, 1, 0.3, 1]],
  ["Bouncy", "goes past, comes back", [0.34, 1.56, 0.64, 1]], ["Wind-up", "pulls back first", [0.36, 0, 0.66, -0.56]],
  ["Gentle", "calm and even", [0.37, 0, 0.63, 1]], ["Steady", "same speed all the way", [0, 0, 1, 1]]];
const Y0 = -0.7, Y1 = 1.7;   // how far handles can go below/above (anticipation / overshoot)
const bez = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
function table(c, n = 120){ const T = []; for (let i = 0; i <= n; i++) { const t = i / n; T.push([bez(c[0], c[2], t), bez(c[1], c[3], t)]); } T.sort((p, q) => p[0] - q[0]); T[0] = [0, 0]; T[T.length - 1] = [1, 1]; return T; }
function ease(u, T){ const n = T.length; if (u <= 0) return T[0][1]; if (u >= 1) return T[n - 1][1]; let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][0] <= u) lo = m; else hi = m; } const a = T[lo], b = T[hi], f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0; return a[1] + (b[1] - a[1]) * f; }
const bezE = (c, u) => { let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (bez(c[0], c[2], m) < u) lo = m; else hi = m; } return bez(c[1], c[3], (lo + hi) / 2); };
const mix = (a, b, e) => typeof a === "number" ? a + (b - a) * e : a.map((x, i) => x + (b[i] - x) * e);
const clampC = c => [Math.max(0, Math.min(1, c[0])), Math.max(Y0, Math.min(Y1, c[1])), Math.max(0, Math.min(1, c[2])), Math.max(Y0, Math.min(Y1, c[3]))].map(v => +(+v).toFixed(3));
const sameC = (a, b) => !!a && !!b && a.every((v, i) => Math.abs(v - b[i]) < 0.002);
let curve = (LS.get("afe_curve", "") || "").split(",").map(Number); if (curve.length !== 4 || curve.some(x => !isFinite(x))) curve = [0.42, 0, 0.58, 1]; curve = clampC(curve);
let T = table(curve), hov = null, hovT = null;   // hov: a curve you're hovering in the grid (tried, not applied)
const curT = () => hovT || T, curC = () => hov || curve;

/* ---------- page ---------- */
document.head.appendChild(el("style", null,
  "#afe-panel{display:none;flex-direction:column;flex:1 1 auto;width:100%;min-width:0;min-height:0;overflow-y:auto;background:linear-gradient(180deg,rgba(32,32,32,.68) 0,rgba(20,20,20,.8) 100%);border-radius:var(--r,10px);border:1px solid rgba(255,255,255,.09);position:relative;z-index:2;outline:none}" +
  "#afe-panel.open{display:flex}.afe-wrap{padding:12px 12px 0;display:flex;flex-direction:column;gap:10px;min-height:100%}" +
  ".afe-top{display:flex;align-items:center;gap:8px}.afe-h{font-size:14px;font-weight:600;color:var(--text,#eee);flex:1}" +
  ".afe-icon{border:1px solid rgba(255,255,255,.14);border-radius:7px;background:transparent;color:#ddd;font-size:12px;min-width:28px;height:26px;cursor:pointer;padding:0 6px;line-height:1}.afe-icon:hover:not(:disabled){border-color:rgba(255,255,255,.35)}.afe-icon:disabled{opacity:.35;cursor:default}" +
  /* 1-2-3 guide */
  ".afe-steps{display:flex;gap:4px}.afe-steps span{flex:1;text-align:center;font-size:10.5px;color:#8a8a8a;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:4px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
  ".afe-steps span.now{color:#fff;border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.18)}.afe-steps span.done{color:#7ee2a8;border-color:rgba(126,226,168,.35)}" +
  /* the clip */
  ".afe-card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}" +
  ".afe-clip{font-size:12px;color:#eee;min-width:0}.afe-clip b{font-weight:500;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.afe-clip small{color:var(--text3,#8a8a8a);font-size:10.5px;display:block;margin-top:1px;line-height:1.35}.afe-clip.none{color:#bbb}.afe-clip.none b{white-space:normal}" +
  ".afe-props{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.afe-props em{font-style:normal;font-size:10.5px;color:#8a8a8a;margin-right:2px}" +
  ".afe-props button{border:1px solid rgba(10,132,255,.55);background:rgba(10,132,255,.18);color:#fff;font-size:11px;padding:3px 9px 3px 7px;border-radius:12px;cursor:pointer}.afe-props button:before{content:'✓ ';color:#8fc0ff}" +
  ".afe-props button.off{background:transparent;border-color:rgba(255,255,255,.14);color:#888}.afe-props button.off:before{content:'○ ';color:#666}.afe-props button i{font-style:normal;color:#8fb8ff;margin-left:4px;font-size:10px}" +
  /* editor */
  ".afe-ed{display:flex;flex-direction:column;gap:10px}@media (min-width:560px){.afe-ed{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}}.afe-col{display:flex;flex-direction:column;gap:6px;min-width:0}" +
  ".afe-cv{width:100%;aspect-ratio:1/1;max-height:320px;display:block;touch-action:none;cursor:crosshair;border-radius:8px;background:#151a24}.afe-cv.near{cursor:grab}.afe-cv.drag{cursor:grabbing}" +
  ".afe-hint{font-size:10.5px;color:#8a8a8a;text-align:center;line-height:1.35}.afe-hint b{color:#ff9f43;font-weight:500}.afe-hint b+b{color:#ff6b9a}" +
  ".afe-stage{position:relative;width:100%;aspect-ratio:16/9;max-height:170px;background:#0e1118;border-radius:8px;overflow:hidden;contain:strict}.afe-stage .afe-obj{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:50% 50%;will-change:transform,opacity;background:center/cover no-repeat}" +
  ".afe-obj.box:after{content:'';position:absolute;left:42%;top:36%;width:16%;height:28%;border-radius:8px;background:#6a73ff}.afe-frame{position:absolute;inset:0;border:1px dashed rgba(255,255,255,.16);pointer-events:none;border-radius:8px}" +
  ".afe-tag{position:absolute;left:6px;top:5px;font-size:9.5px;color:rgba(255,255,255,.55);background:rgba(0,0,0,.35);padding:1px 6px;border-radius:8px;pointer-events:none}.afe-empty{position:absolute;left:8px;right:8px;bottom:8px;text-align:center;font-size:10.5px;color:rgba(255,255,255,.6);pointer-events:none}" +
  /* feels */
  ".afe-lbl{font-size:11px;color:#bbb;font-weight:600;margin-top:2px}.afe-feels{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:4px}" +
  ".afe-feels button{display:flex;align-items:center;gap:7px;text-align:left;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);border-radius:8px;padding:5px 7px;cursor:pointer;color:#ddd;min-width:0}" +
  ".afe-feels button:hover{border-color:rgba(255,255,255,.28);background:rgba(255,255,255,.07)}.afe-feels button.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.22)}" +
  ".afe-feels svg{width:30px;height:30px;flex:none;overflow:visible}.afe-feels path,.afe-chips path{fill:none;stroke:#d8d8d8;stroke-width:1.7}.afe-feels button.on path{stroke:#fff}.afe-feels b{display:block;font-size:11.5px;font-weight:600}.afe-feels small{display:block;font-size:9.5px;color:#8a8a8a;line-height:1.25}" +
  ".afe-link{border:0;background:transparent;color:#8fb8ff;font-size:11px;cursor:pointer;padding:2px 0;text-align:left}.afe-link:hover{text-decoration:underline}" +
  ".afe-chips{display:none;grid-template-columns:repeat(auto-fill,minmax(50px,1fr));gap:2px}.afe-chips.open{display:grid}.afe-chips button{display:flex;flex-direction:column;align-items:center;gap:1px;border:0;border-radius:5px;background:transparent;color:#9a9a9a;font-size:9.5px;padding:4px 0 3px;cursor:pointer;min-width:0}" +
  ".afe-chips svg{width:26px;height:26px;overflow:visible}.afe-chips button:hover{background:rgba(255,255,255,.07);color:#ddd}.afe-chips button.on{background:var(--accent,#0a84ff);color:#fff}.afe-chips button.on path{stroke:#fff}.afe-chips button.mine path{stroke:#ffc04d}.afe-chips span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
  /* more options */
  ".afe-adv{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:0 10px}.afe-adv summary{cursor:pointer;font-size:11px;color:#aaa;padding:8px 0;outline:none}.afe-adv[open]{padding-bottom:10px}.afe-adv .afe-row{margin-top:6px}.afe-adv p{margin:3px 0 0;font-size:10px;color:#7c7c7c;line-height:1.4}" +
  ".afe-row{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--text2,#bbb);flex-wrap:wrap}" +
  ".afe-in{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:7px;color:#eee;font:11px ui-monospace,Consolas,monospace;padding:5px 7px;outline:none;flex:1;min-width:0}.afe-in:focus{border-color:var(--accent,#0a84ff)}.afe-in.bad{border-color:#ff6b6b}" +
  ".afe-seg{display:flex;gap:2px;flex-wrap:wrap}.afe-seg button{border:1px solid rgba(255,255,255,.12);background:transparent;color:#bbb;font-size:10.5px;padding:2px 8px;border-radius:11px;cursor:pointer}.afe-seg button.on{background:rgba(255,255,255,.14);color:#fff}" +
  ".afe-opt{display:flex;align-items:flex-start;gap:6px;cursor:pointer;font-size:11px;color:#ccc}.afe-opt input{margin-top:1px}" +
  /* bottom bar */
  ".afe-bar{position:sticky;bottom:0;margin:0 -12px;padding:10px 12px 12px;background:linear-gradient(180deg,#181818,#141414);box-shadow:0 -10px 14px -6px rgba(0,0,0,.55);border-top:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:7px;margin-top:auto;z-index:3}" +
  ".afe-go{border:0;border-radius:8px;background:var(--accent,#0a84ff);color:#fff;font-size:13px;font-weight:600;padding:9px 12px;cursor:pointer;flex:1.2;min-width:0}.afe-go:disabled{opacity:.4;cursor:default}" +
  ".afe-ghost{border:1px solid rgba(255,255,255,.16);border-radius:8px;background:transparent;color:#ddd;font-size:12px;padding:8px 10px;cursor:pointer;white-space:nowrap;min-width:0}.afe-ghost:hover:not(:disabled){border-color:rgba(255,255,255,.35)}.afe-ghost:disabled{opacity:.35;cursor:default}" +
  ".afe-loop{flex:1;overflow:hidden;text-overflow:ellipsis}.afe-loop.on{background:rgba(255,80,80,.16);border-color:#ff6b6b;color:#fff}.afe-small{font-size:11px;padding:5px 9px;flex:1}" +
  ".afe-st{font-size:11px;color:var(--text2,#aaa);min-height:15px;line-height:1.4}.afe-st.ok{color:#7ee2a8}.afe-st.warn{color:#ffc04d}.afe-st.err{color:#ff8080}" +
  "@keyframes afe-spin{to{transform:rotate(360deg)}}.afe-spin{display:inline-block;width:10px;height:10px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:afe-spin .8s linear infinite;vertical-align:-1px;margin-right:5px}"));
const HELP = "How it works: pick a clip that moves (it needs 2 or more keyframes), choose a feel, press Apply.\n\nDrag the orange and pink dots to make your own feel: steeper = faster.\nShift = snap · arrow keys = nudge a dot (Tab switches dot) · double-click = reset a dot\nSpace = preview in Premiere · Ctrl+Z / Ctrl+Y = undo / redo";
const Pn = el("div", null, '<div class="afe-wrap">' +
  '<div class="afe-top"><div class="afe-h">Easing</div><button class="afe-icon" id="afe-help" title="' + esc(HELP) + '">?</button><button class="afe-icon" id="afe-read" title="Look at Premiere again (AssetFlow also follows what you click by itself)">↻</button></div>' +
  '<div class="afe-steps"><span id="afe-s1" title="Click a clip that moves in Premiere">1 Clip</span><span id="afe-s2" title="Pick a feel below, or drag the dots">2 Feel</span><span id="afe-s3" title="Press ✓ Apply">3 Apply</span></div>' +
  '<div class="afe-card"><div class="afe-clip none" id="afe-clip"></div><div class="afe-props" id="afe-props"></div><button class="afe-link" id="afe-all" title="Every clip in this sequence that has keyframes gets the feel">Use the whole sequence</button></div>' +
  '<div class="afe-ed"><div class="afe-col"><canvas class="afe-cv" id="afe-cv"></canvas>' +
  '<div class="afe-hint">Drag the <b>orange</b> and <b>pink</b> dots to change the feel · steeper = faster</div></div>' +
  '<div class="afe-col"><div class="afe-stage" id="afe-stage"><div class="afe-obj box" id="afe-obj"></div><div class="afe-frame"></div><span class="afe-tag">preview</span><div class="afe-empty" id="afe-empty"></div></div>' +
  '<div class="afe-lbl">Choose a feel</div><div class="afe-feels" id="afe-feels"></div>' +
  '<button class="afe-link" id="afe-more">More curves ▾</button><div class="afe-chips" id="afe-chips"></div></div></div>' +
  '<details class="afe-adv" id="afe-adv"><summary>More options</summary>' +
  '<div class="afe-row"><input class="afe-in" id="afe-num" spellcheck="false" title="The curve as 4 numbers (cubic-bezier). Paste numbers from Flow, CSS or easings.net here"><button class="afe-icon" id="afe-copy" title="Copy the numbers">Copy</button><button class="afe-icon" id="afe-save" title="Keep this curve in your list">☆ Save</button></div>' +
  '<div class="afe-row"><span>Keyframes added</span><div class="afe-seg" id="afe-step"><button data-v="1">every frame</button><button data-v="2">every 2 frames</button><button data-v="3">every 3 frames</button></div></div>' +
  '<p>How often AssetFlow adds a keyframe along the curve. Every 2 frames looks the same as every frame and is lighter.</p>' +
  '<label class="afe-opt afe-row"><input type="checkbox" id="afe-real"><span>Real curve handles (no extra keyframes)<p>Instead of extra keyframes, Apply puts real handles on your keyframes (you can drag them in Premiere later). To do that it saves, closes and reopens your project, which takes a few seconds.</p></span></label>' +
  '</details>' +
  '<div class="afe-bar">' +
  '<div class="afe-row"><button class="afe-ghost afe-loop" id="afe-loop" title="Plays the animation over and over in Premiere\'s Program Monitor so you see the real thing; your changes show up as you drag (Space)">▶ Preview</button><button class="afe-go" id="afe-go">✓ Apply</button></div>' +
  '<div class="afe-row"><button class="afe-ghost afe-small" id="afe-undo" title="Undo (Ctrl+Z)">↶ Undo</button><button class="afe-ghost afe-small" id="afe-redo" title="Redo (Ctrl+Y)">↷ Redo</button><button class="afe-ghost afe-small" id="afe-restore" title="Put the clip back exactly how it was before AssetFlow">⟲ Reset clip</button></div>' +
  '<div class="afe-st" id="afe-st"></div></div></div>');
Pn.id = "afe-panel"; Pn.tabIndex = -1;
["keydown", "keyup", "keypress", "contextmenu"].forEach(t => Pn.addEventListener(t, e => e.stopPropagation()));   // keys stay in the panel, not Premiere
const $ = id => Pn.querySelector("#" + id);
function st(m, kind){ const s = $("afe-st"); s.className = "afe-st" + (kind ? " " + kind : ""); s.innerHTML = m || ""; }
const spin = m => '<span class="afe-spin"></span>' + esc(m);

/* ---------- state ----------
   S: what's selected {seq, proj, fps, W, H, clips:[{ti, st, name, id, start, end, inPt, speed, media, props:[{c, p, comp, name, keys:[[t, v, interp]]}], eased}]}
   off: settings you switched off, by name (Motion › Scale …), across all clips */
let S = null, off = new Set((() => { try { const a = JSON.parse(LS.get("afe_off", "[]")); return Array.isArray(a) ? a.filter(x => typeof x === "string") : []; } catch (e) { return []; } })()), step = Math.max(1, Math.min(3, +LS.get("afe_step", "2") || 2));
let busy = false, again = false, looping = false, dragging = -1, active = 1;
const pkey = p => (p.comp === "Motion" || p.comp === "Opacity" ? "" : p.comp + " › ") + p.name;
const NICE = { "Position": "Move", "Scale": "Size", "Scale Width": "Width", "Scale Height": "Height", "Rotation": "Spin", "Opacity": "Fade", "Anchor Point": "Anchor" };
const nice = k => NICE[k] || k;
const clipKey = (seq, c) => seq + "|" + c.ti + "|" + c.st;
const lead = () => S && S.clips.find(c => c.props.length);
const hasKeys = () => !!(S && S.clips.some(c => c.props.some(p => !off.has(pkey(p)))));
const sigOf = s => s ? [s.seq].concat(s.clips.map(c => c.ti + "@" + c.st)).join("|") : "";

/* ---------- curve editor ---------- */
const cv = $("afe-cv");
function geo(){ const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(10, r.width), h = Math.max(10, r.height);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const pad = 16, x0 = pad, x1 = w - pad - 24, sy = (h - 2 * pad) / (Y1 - Y0); return { d, w, h, X: x => x0 + x * (x1 - x0), Y: y => h - pad - (y - Y0) * sy, ix: px => (px - x0) / (x1 - x0), iy: py => (h - pad - py) / sy + Y0 }; }
let tPlay = 0;
function draw(){ const g = geo(), c = cv.getContext("2d"), C = curC(), TT = curT(); c.setTransform(g.d, 0, 0, g.d, 0, 0); c.clearRect(0, 0, g.w, g.h);
  c.strokeStyle = "rgba(255,255,255,.05)"; c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const x = g.X(i / 4); c.beginPath(); c.moveTo(x, g.Y(Y0)); c.lineTo(x, g.Y(Y1)); c.stroke(); }
  [0, 1].forEach(y => { c.strokeStyle = "rgba(255,255,255,.18)"; c.beginPath(); c.moveTo(g.X(0), g.Y(y)); c.lineTo(g.X(1), g.Y(y)); c.stroke(); });
  c.fillStyle = "rgba(255,255,255,.32)"; c.font = "9px system-ui"; c.fillText("start", g.X(0) + 2, g.Y(0) + 11); c.fillText("end", g.X(1) - 18, g.Y(1) - 4);
  if (hov) { c.strokeStyle = "rgba(77,158,255,.28)"; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(g.X(0), g.Y(0)); c.bezierCurveTo(g.X(curve[0]), g.Y(curve[1]), g.X(curve[2]), g.Y(curve[3]), g.X(1), g.Y(1)); c.stroke(); c.setLineDash([]); }
  const [x1, y1, x2, y2] = C;
  c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(g.X(0), g.Y(0)); c.lineTo(g.X(x1), g.Y(y1)); c.moveTo(g.X(1), g.Y(1)); c.lineTo(g.X(x2), g.Y(y2)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = hov ? "#8fc0ff" : "#4d9eff"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(g.X(0), g.Y(0)); c.bezierCurveTo(g.X(x1), g.Y(y1), g.X(x2), g.Y(y2), g.X(1), g.Y(1)); c.stroke();
  [[x1, y1, "#ff9f43", 0], [x2, y2, "#ff6b9a", 1]].forEach(([x, y, col, k]) => { const big = dragging === k || (!hov && active === k && document.activeElement === Pn);
    c.fillStyle = col; c.beginPath(); c.arc(g.X(x), g.Y(y), big ? 8 : 6.5, 0, 7); c.fill(); c.strokeStyle = big ? "#fff" : "#111"; c.lineWidth = 1.5; c.stroke(); });
  if (tPlay >= 0) {   // the ball rides the curve; the one on the right bar only moves up and down: that's the feel
    const e = ease(tPlay, TT), bx = g.X(tPlay), by = g.Y(e), rx = g.w - 13;
    c.strokeStyle = "rgba(255,255,255,.2)"; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(bx, g.Y(Y0)); c.lineTo(bx, by); c.lineTo(rx, by); c.stroke(); c.setLineDash([]);
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(rx, g.Y(0)); c.lineTo(rx, g.Y(1)); c.stroke(); c.lineCap = "butt";
    c.shadowColor = "rgba(77,158,255,.9)"; c.shadowBlur = 10; c.fillStyle = "#fff";
    c.beginPath(); c.arc(bx, by, 5.5, 0, 7); c.fill(); c.beginPath(); c.arc(rx, by, 7, 0, 7); c.fill(); c.shadowBlur = 0;
    c.strokeStyle = "#4d9eff"; c.lineWidth = 2; c.beginPath(); c.arc(bx, by, 5.5, 0, 7); c.stroke(); } }
/* where the mouse is on the curve box, right with AssetFlow's interface zoom too */
function rel(e, r){ if (window._afXY) { const q = window._afXY(cv, e); return [q[0] * r.width / q[2], q[1] * r.height / q[3]]; } return [e.clientX - r.left, e.clientY - r.top]; }
function nearest(e){ const g = geo(), r = cv.getBoundingClientRect(), [px, py] = rel(e, r);
  const d = [[curve[0], curve[1]], [curve[2], curve[3]]].map(([x, y]) => Math.hypot(g.X(x) - px, g.Y(y) - py)); return d[0] <= d[1] ? [0, d[0]] : [1, d[1]]; }
cv.addEventListener("pointerdown", e => { if (e.button !== 0) return; hoverOff(); Pn.focus(); const [k] = nearest(e); dragging = active = k; cv.classList.add("drag"); try { cv.setPointerCapture(e.pointerId); } catch (x) {} move(e); });
cv.addEventListener("pointermove", e => { if (dragging >= 0) move(e); else cv.classList.toggle("near", nearest(e)[1] < 14); });
const endDrag = () => { if (dragging < 0) return; dragging = -1; cv.classList.remove("drag"); changed(true); };
cv.addEventListener("pointerup", endDrag); cv.addEventListener("pointercancel", endDrag); cv.addEventListener("lostpointercapture", endDrag);
cv.addEventListener("dblclick", () => { curve = active === 0 ? [0, 0, curve[2], curve[3]] : [curve[0], curve[1], 1, 1]; changed(true); });   // double-click: that handle back to linear
function move(e){ const g = geo(), r = cv.getBoundingClientRect(), q = rel(e, r); let x = g.ix(q[0]), y = g.iy(q[1]);
  if (e.shiftKey) { x = Math.round(x * 20) / 20; y = Math.round(y * 20) / 20; }
  const c = curve.slice(); c[dragging * 2] = x; c[dragging * 2 + 1] = y; curve = clampC(c); changed(false, true); }
function changed(final, drag){ T = table(curve); const n = $("afe-num"); if (document.activeElement !== n) n.value = curve.join(", "); n.classList.remove("bad");
  LS.set("afe_curve", curve.join(",")); markOn();
  if (drag || final) live(); if (final && looping) commit(); ui(); }
$("afe-num").addEventListener("change", () => { const v = ($("afe-num").value.match(/-?\d*\.?\d+(e-?\d+)?/gi) || []).map(Number);
  if (v.length === 4 && v.every(isFinite)) { curve = clampC(v); $("afe-num").value = curve.join(", "); changed(true); } else { $("afe-num").classList.add("bad"); st("Type 4 numbers, like 0.42, 0, 0.58, 1", "warn"); } });
$("afe-num").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = curve.join(", "); e.target.blur(); } });
$("afe-copy").onclick = () => { const t = "cubic-bezier(" + curve.join(", ") + ")"; try { const ta = el("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); st("Copied " + t, "ok"); } catch (e) { st(t); } };

/* ---------- curves grid (built-in + yours): click to use, hover to try ---------- */
const mine = () => { try { const m = JSON.parse(LS.get("afe_mine", "[]")); return Array.isArray(m) ? m.filter(x => x && typeof x[0] === "string" && Array.isArray(x[1]) && x[1].length === 4 && x[1].every(isFinite)) : []; } catch (e) { return []; } };
const thumb = c => { const X = x => 3 + x * 22, Y = y => 24 - y * 18; return '<svg viewBox="0 0 28 28"><path d="M' + X(0) + " " + Y(0) + "C" + X(c[0]) + " " + Y(c[1]) + " " + X(c[2]) + " " + Y(c[3]) + " " + X(1) + " " + Y(1) + '"/></svg>'; };
let ALL = [];
function markOn(){ const bs = $("afe-chips").children; for (let i = 0; i < bs.length; i++) bs[i].classList.toggle("on", sameC(ALL[i] && ALL[i][1], curve));
  const fs2 = $("afe-feels").children; for (let i = 0; i < fs2.length; i++) fs2[i].classList.toggle("on", sameC(FEELS[i][2], curve)); }
/* what to call the current curve in messages */
function feelName(c){ const f = FEELS.find(x => sameC(x[2], c)); if (f) return "“" + f[0] + "”"; const p = ALL.find(x => sameC(x[1], c)); return p ? "“" + p[0] + "”" : "your curve"; }
function feels(){ const X = x => 3 + x * 24, Y = y => 25 - y * 18;
  $("afe-feels").innerHTML = FEELS.map(([n, d, c], i) => '<button data-i="' + i + '" title="' + esc(n + ": " + d) + '"><svg viewBox="0 0 30 30"><path d="M' + X(0) + " " + Y(0) + "C" + X(c[0]) + " " + Y(c[1]) + " " + X(c[2]) + " " + Y(c[3]) + " " + X(1) + " " + Y(1) + '"/></svg><span><b>' + esc(n) + "</b><small>" + esc(d) + "</small></span></button>").join("");
  $("afe-feels").querySelectorAll("button").forEach(b => { const c = FEELS[+b.dataset.i][2];
    b.onclick = () => { hoverOff(); curve = clampC(c); changed(true); };
    b.onmouseenter = () => { if (dragging >= 0) return; hov = clampC(c); hovT = table(hov); };
    b.onmouseleave = () => hoverOff(); }); }
$("afe-more").onclick = () => { const o = $("afe-chips").classList.toggle("open"); $("afe-more").textContent = o ? "Fewer curves ▴" : "More curves ▾"; LS.set("afe_more", o ? "1" : "0"); };
if (LS.get("afe_more", "0") === "1") { $("afe-chips").classList.add("open"); $("afe-more").textContent = "Fewer curves ▴"; }
$("afe-help").onclick = () => st(esc(HELP).replace(/\n/g, "<br>"));
function hoverOff(){ if (hov) { hov = hovT = null; } }
function chips(){ ALL = PRESETS.concat(mine().map(m => [m[0], m[1], 1]));
  $("afe-chips").innerHTML = ALL.map(([n, c, m], i) => '<button data-i="' + i + '" class="' + (m ? "mine" : "") + '" title="' + esc(n) + ": " + c.join(", ") + (m ? " · right-click to delete" : "") + '">' + thumb(c) + "<span>" + esc(n) + "</span></button>").join("");
  $("afe-chips").querySelectorAll("button").forEach(b => { const p = ALL[+b.dataset.i];
    b.onclick = () => { hoverOff(); curve = clampC(p[1]); changed(true); };
    b.onmouseenter = () => { if (dragging >= 0) return; hov = clampC(p[1]); hovT = table(hov); };
    b.onmouseleave = () => hoverOff();
    if (p[2]) b.oncontextmenu = e => { e.preventDefault(); LS.set("afe_mine", JSON.stringify(mine().filter(m => m[0] !== p[0]))); hoverOff(); chips(); st("Deleted \"" + esc(p[0]) + "\"", "ok"); }; });
  markOn(); }
$("afe-save").onclick = () => { let n = null; try { n = prompt("Name this curve:", "my curve " + (mine().length + 1)); } catch (e) {} n = (n || "").trim().slice(0, 24); if (!n) return;
  LS.set("afe_mine", JSON.stringify(mine().filter(m => m[0] !== n).concat([[n, curve.slice()]]))); chips(); st("Saved \"" + esc(n) + "\" (yellow, at the end of the grid; right-click it to delete)", "ok"); };
function seg(){ $("afe-step").querySelectorAll("button").forEach(b => { b.classList.toggle("on", +b.dataset.v === step); b.onclick = () => { if (step === +b.dataset.v) return; step = +b.dataset.v; LS.set("afe_step", String(step)); seg(); live(); }; }); }

/* ---------- the clips (their original keys are remembered, so re-applying never stacks) ---------- */
const origKey = (seq, c) => "afe_orig_" + clipKey(seq, c);   // by place in the sequence: survives the project reload (clip ids don't)
function merge(r){   // a clip AssetFlow eased before: keep using its ORIGINAL keys
  r.clips.forEach(c => { let saved = null; try { saved = JSON.parse(LS.get(origKey(r.seq, c), "null")); } catch (e) {}
    c.touched = []; if (!saved || !saved.props || !saved.props.length) return;
    const same = saved.props.every(sp => { const cur = c.props.find(p => p.c === sp.c && p.p === sp.p); return cur && Math.abs(cur.keys[0][0] - sp.keys[0][0]) < 0.002 && Math.abs(cur.keys[cur.keys.length - 1][0] - sp.keys[sp.keys.length - 1][0]) < 0.002; });
    if (same) { c.props = c.props.filter(p => !saved.props.some(sp => sp.c === p.c && sp.p === p.p)).concat(saved.props).sort((a, b) => a.c - b.c || a.p - b.p); c.touched = saved.touched || saved.props.map(pkey); c.eased = c.touched.length > 0; }
    else LS.del(origKey(r.seq, c)); }); }
let reading = null;
async function read(quiet){
  if (resuming) quiet = true;
  if (reading) { if (quiet) return reading; try { await reading; } catch (e) {} }
  reading = (async () => {
    if (!quiet) st(spin("Reading the selected clips…"));
    try { const r = await call("afe_read"); merge(r); r.sig = sigOf(r);
      if (S && looping && r.sig !== S.sig) loopStop("");
      S = r; render(); if (!quiet || /Reading|Open a sequence|Select a clip|Select clips|select the clip again/.test($("afe-st").textContent)) st(""); frame(); }
    catch (e) { if (!quiet) st("⚠ " + esc(e.message), "warn"); if (/Select a clip|Open a sequence/.test(e.message)) { if (!looping) { S = null; render(); } } }
    finally { reading = null; } })();
  return reading; }
$("afe-read").onclick = () => read(false);
/* the whole sequence: read in pieces with progress; AssetFlow then stops following your selection until you go back */
async function readAll(){ if (busy) return; busy = true; ui(); const all = []; let pos = { ti: 0, k: 0 }, info = null, t0 = Date.now();
  try { for (let guard = 0; guard < 2000; guard++) { const r = await call("afe_readAll", { ti: pos.ti, k: pos.k, n: 120 }, undefined, 120000); info = r; all.push(...r.clips);
      st(spin("Looking through the whole sequence… " + all.length + " clips with keyframes so far")); if (r.done || all.length >= 1500) break; pos = { ti: r.ti, k: r.k }; }
    if (!all.length) { st("No clips with keyframes in this sequence.", "warn"); return; }
    const r = { seq: info.seq, proj: info.proj, fps: info.fps, W: info.W, H: info.H, clips: all, all: true, more: all.length >= 1500 ? 1 : 0 };
    merge(r); r.sig = "ALL|" + r.seq; r.nsig = r.sig; if (looping) loopStop(""); S = r; render(); frame();
    st("Whole sequence: " + all.length + " clips with keyframes. Choose a feel, then ✓ Apply changes all of them (Undo works too).", "ok"); }
  catch (e) { st("⚠ " + esc(e.message), "err"); }
  finally { busy = false; ui(); } }
$("afe-all").onclick = () => S && S.all ? (S = null, read(false)) : readAll();
function render(){
  const c = $("afe-clip"), P = $("afe-props");
  $("afe-all").textContent = "Use the whole sequence";
  if (!S || !S.clips.length) { c.className = "afe-clip none"; c.innerHTML = "<b>Click a clip that moves in your Premiere timeline</b><small>It needs 2 or more keyframes (on Position, Scale, Opacity, Rotation or any effect).</small>"; P.innerHTML = ""; ui(); return; }
  const L = S.clips, withK = L.filter(x => x.props.length), names = new Map();
  L.forEach(x => x.props.forEach(p => { const k = pkey(p); names.set(k, (names.get(k) || 0) + 1); }));
  c.className = "afe-clip" + (withK.length ? "" : " none");
  const meta = [L.length > 1 ? "and " + (L.length - 1) + " more clip" + (L.length > 2 ? "s" : "") + (S.more ? " (" + S.more + " more were too many)" : "") : "",
    !withK.length ? "this clip doesn't move yet: give it 2 or more keyframes in Premiere first" : withK.length < L.length ? (L.length - withK.length) + " without keyframes (left alone)" : "",
    L.some(x => x.eased) ? "changed by AssetFlow · Reset clip puts it back" : ""].filter(Boolean).join(" · ");
  c.innerHTML = S.all ? "<b>Whole sequence · " + L.length + " clips</b><small>" + esc((S.more ? "the first 1500 clips with keyframes · " : "") + (L.some(x => x.eased) ? "changed by AssetFlow · Reset clip puts them back" : "every clip with keyframes")) + "</small>"
    : "<b>" + esc(L[0].name) + "</b>" + (meta ? "<small>" + esc(meta) + "</small>" : "");
  P.innerHTML = (names.size ? "<em>Change:</em>" : "") + [...names].map(([k, n]) => '<button data-k="' + esc(k) + '" class="' + (off.has(k) ? "off" : "") + '" title="' + esc(k) + (off.has(k) ? ": left alone. Click to change it too" : ": will change. Click to leave it alone") + '">' + esc(nice(k)) + (L.length > 1 ? "<i>×" + n + "</i>" : "") + "</button>").join("");
  P.querySelectorAll("button").forEach(b => b.onclick = () => { const k = b.dataset.k; off.has(k) ? off.delete(k) : off.add(k); LS.set("afe_off", JSON.stringify([...off])); render(); live(); if (looping) commit(); });
  $("afe-all").textContent = S.all ? "← Back to the clips I selected" : "Use the whole sequence"; ui(); }
function frame(){   // a still of the clip for the preview (graphics / nested sequences / no ffmpeg: a box)
  const o = $("afe-obj"), L = lead(); o.className = "afe-obj box"; o.style.backgroundImage = "";
  if (!L || !L.media || !/\.(mp4|mov|mxf|mkv|avi|webm|m4v|mts|png|jpe?g|tiff?|psd|gif|bmp|webp)$/i.test(L.media)) return;
  let ok = false; try { ok = fs.existsSync(L.media); } catch (e) {} if (!ok) return;
  const ff = [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")].find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }); if (!ff) return;
  const want = clipKey(S.seq, L), out = path.join(os.tmpdir(), "afe_" + want.replace(/\W/g, "_").slice(-60) + ".jpg"), t = Math.max(0, L.props[0].keys[0][0]);
  const img = /\.(png|jpe?g|tiff?|psd|gif|bmp|webp)$/i.test(L.media), args = ["-hide_banner", "-loglevel", "error", "-y"].concat(img ? [] : ["-ss", t.toFixed(3)], ["-i", L.media, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", out]);
  cp.execFile(ff, args, { windowsHide: true, timeout: 15000 }, err => {
    const now = lead(); if (err || !now || clipKey(S.seq, now) !== want) return;
    try { o.style.backgroundImage = "url(data:image/jpeg;base64," + fs.readFileSync(out).toString("base64") + ")"; o.className = "afe-obj"; } catch (e) {} }); }

/* ---------- preview loop: the lead clip's real Position / Scale / Rotation / Opacity through the curve ---------- */
function valueAt(p, t, TT){ const K = p.keys; if (t <= K[0][0]) return K[0][1]; if (t >= K[K.length - 1][0]) return K[K.length - 1][1];
  for (let i = 0; i + 1 < K.length; i++) if (t <= K[i + 1][0]) { const a = K[i], b = K[i + 1]; if (a[2] === 4) return a[1]; return mix(a[1], b[1], ease((t - a[0]) / (b[0] - a[0] || 1), TT)); } return K[K.length - 1][1]; }
/* ONE clock for all three (the ball on the curve, the preview, Premiere's playhead). Time is sequence time over the lead clip's
   animation window (a bit before the first key to a bit after the last), so a sped-up clip (200%) plays at the speed Premiere plays it.
   While the loop runs, the preview and the ball show the very frame Premiere's playhead is on. */
let t0 = performance.now(), loopT = null;
function win(){ const L = lead(); if (!L) return null; const act = L.props.filter(p => !off.has(pkey(p))), use = act.length ? act : L.props, sp = L.speed || 1;
  const all = use.flatMap(p => p.keys.map(k => k[0])), a = L.start + (Math.min(...all) - L.inPt) / sp, b = L.start + (Math.max(...all) - L.inPt) / sp;
  const w0 = Math.max(L.start, a - 0.2), w1 = Math.max(Math.min(L.end, b + 0.45), a + 0.1); return { L, sp, w0, w1, D: w1 - w0 }; }
/* the loop only runs while this page is open and the panel is visible (it used to run all the time, keeping the GPU busy) */
let rafE = 0;
function loopOn(){ if (!rafE && Pn.classList.contains("open") && !document.hidden) rafE = requestAnimationFrame(tick); }
function tick(now){ rafE = 0; if (!Pn.classList.contains("open") || document.hidden) return; rafE = requestAnimationFrame(tick);
  const o = $("afe-obj"), L = lead(), act = L ? L.props.filter(p => !off.has(pkey(p))) : [], TT = curT();
  const find = n => act.find(p => p.name === n && (p.comp === "Motion" || p.comp === "Opacity")) || act.find(p => p.name === n);
  const Pp = find("Position"), Ps = find("Scale"), Pr = find("Rotation"), Po = find("Opacity");
  $("afe-empty").textContent = !S ? "pick a clip to see it here" : !L ? "this clip doesn't move yet" : !act.length ? "everything is switched off above" : (Pp || Ps || Pr || Po) ? "" : "the dot on the curve shows the feel";
  if (!act.length) {   // no clip: a box crossing the frame with the curve
    const D = 1.1, cyc = (now - t0) / 1000 % (D + 0.5), u = Math.min(1, cyc / D); tPlay = u; const e = ease(u, TT);
    o.style.transform = "translateX(" + ((e - 0.5) * 70).toFixed(2) + "%)"; o.style.opacity = 1; draw(); return; }
  const w = win(), ts = looping && loopT != null ? loopT : w.w0 + ((now - t0) / 1000) % w.D, t = L.inPt + (ts - L.start) * w.sp;   // sequence time -> the clip's own (media) time
  const ld = act.reduce((m, p) => (p.keys[p.keys.length - 1][0] - p.keys[0][0]) > (m.keys[m.keys.length - 1][0] - m.keys[0][0]) ? p : m, act[0]), K = ld.keys; let u = 0;   // the ball follows the longest animation
  if (t <= K[0][0]) u = 0; else if (t >= K[K.length - 1][0]) u = 1;
  else for (let i = 0; i + 1 < K.length; i++) if (t <= K[i + 1][0]) { u = Math.max(0, Math.min(1, (t - K[i][0]) / (K[i + 1][0] - K[i][0] || 1))); break; }
  tPlay = u;
  if (!(Pp || Ps || Pr || Po)) { const e = ease(u, TT); o.style.transform = "translateX(" + ((e - 0.5) * 70).toFixed(2) + "%)"; o.style.opacity = 1; draw(); return; }
  const W = S.W || 1920, H = S.H || 1080; let tx = 0, ty = 0, s = 1, rot = 0, op = 1;
  if (Pp) { const v = valueAt(Pp, t, TT); if (v && v.length >= 2) { const px = Math.abs(v[0]) > 4 || Math.abs(v[1]) > 4; tx = px ? (v[0] - W / 2) / W * 100 : (v[0] - 0.5) * 100; ty = px ? (v[1] - H / 2) / H * 100 : (v[1] - 0.5) * 100; } }
  if (Ps) { const v = valueAt(Ps, t, TT); s = Math.max(0, (typeof v === "number" ? v : v[0]) / 100); }
  if (Pr) { const v = valueAt(Pr, t, TT); rot = typeof v === "number" ? v : v[0]; }
  if (Po) { const v = valueAt(Po, t, TT); op = Math.max(0, Math.min(1, (typeof v === "number" ? v : v[0]) / 100)); }
  o.style.transform = "translate(" + tx.toFixed(2) + "%," + ty.toFixed(2) + "%) scale(" + s.toFixed(4) + ") rotate(" + rot.toFixed(2) + "deg)"; o.style.opacity = op; draw(); }

/* ---------- putting the curve on the clips ---------- */
function payload(mode){ const fps = S.fps || 30;   // mode "ease" | "restore"
  return { seq: S.seq, step: step / fps, curve: table(curve, 100).map(([u, e]) => [+u.toFixed(5), +e.toFixed(5)]),
    clips: S.clips.map(c => ({ ti: c.ti, st: c.st, props: c.props.filter(p => mode === "ease" ? (!off.has(pkey(p)) || c.touched.includes(pkey(p))) : c.touched.includes(pkey(p)) || mode === "restoreAll")
      .map(p => ({ c: p.c, p: p.p, keys: p.keys, restore: mode !== "ease" || off.has(pkey(p)) })) })).filter(c => c.props.length) }; }
function remember(mode){ S.clips.forEach(c => { if (!c.props.length) return;
  if (mode === "ease") { c.touched = c.props.map(pkey).filter(k => !off.has(k)); c.eased = c.touched.length > 0; }
  else { c.touched = []; c.eased = false; }
  if (c.eased) LS.set(origKey(S.seq, c), JSON.stringify({ props: c.props, touched: c.touched })); else LS.del(origKey(S.seq, c)); }); }
/* baked (in-between keys): fast, no reload. The newest request wins while Premiere is busy. Returns true when it went through. */
async function apply(mode, quiet){
  if (!hasKeys() && mode === "ease") { st("Select clips with keyframes first.", "warn"); return false; }
  if (busy) { again = mode === "ease"; return false; } busy = true; ui();
  const t = Date.now(); let ok = false; if (!quiet) st(spin(mode === "ease" ? "Putting the curve on…" : "Putting the original keyframes back…"));
  try { const P = payload(mode); if (!P.clips.length) { ok = true; return true; }
    let r = { keys: 0, miss: 0, err: "" };
    for (let i = 0; i < P.clips.length; i += 15) {   // big jobs in pieces: Premiere stays responsive and you see progress
      if (P.clips.length > 15 && !quiet) st(spin((mode === "ease" ? "Putting the curve on… " : "Putting them back… ") + Math.min(P.clips.length, i + 15) + " / " + P.clips.length + " clips"));
      const q = await call("afe_apply", Object.assign({}, P, { clips: P.clips.slice(i, i + 15) }), undefined, 300000); r.keys += q.keys; r.miss += q.miss; if (q.err) r.err = q.err; }
    if (!r.keys && r.err) throw new Error("Premiere refused the keyframes (" + r.err + ")");
    remember(mode); ok = true; render();
    appliedAs = mode === "ease" ? applyKey() : null;
    if (!quiet) st((mode === "ease" ? "✓ Done! " + feelName(curve) + " is on " : "↩ Back to how it was: ") + clipsTxt(P.clips.length) + (r.miss ? " · " + r.miss + " clip(s) moved, skipped" : "") + (r.err ? " · " + esc(r.err) : ""), r.err || r.miss ? "warn" : "ok"); }
  catch (e) { st("⚠ " + esc(e.message), "err"); }
  finally { busy = false; ui(); if (again) { again = false; apply("ease", true); } }   // the newest change always lands, even if the preview was stopped meanwhile
  return ok; }
const clipsTxt = n => n === 1 ? "the clip" : n + " clips";
const changedLook = () => { ui(); };
function live(){ if (!looping || !S) return; apply("ease", true); }

/* ---------- AssetFlow's own undo / redo: whole curve changes, per selection ---------- */
const HIST = new Map();
function hist(){ const k = S ? S.sig : ""; let h = HIST.get(k); if (!h) HIST.set(k, h = { list: [null], i: 0 }); return h; }
const state = () => ({ c: curve.slice(), off: [...off] });
function commit(s){ if (!S) return; const h = hist(), v = s === undefined ? state() : s;
  if (JSON.stringify(h.list[h.i]) === JSON.stringify(v)) return; h.list.splice(h.i + 1); h.list.push(v); if (h.list.length > 80) h.list.shift(); h.i = h.list.length - 1; ui(); }
async function go(dir){ if (!S || busy) return; const h = hist(), j = h.i + dir; if (j < 0 || j >= h.list.length) { st(dir < 0 ? "Nothing to undo on these clips." : "Nothing to redo.", "warn"); return; }
  const v = h.list[j];
  if (v) { curve = clampC(v.c); off = new Set(v.off); LS.set("afe_off", JSON.stringify([...off])); changed(false); render(); }
  const ok = await apply(v ? "ease" : "restore", true); if (!ok) return; h.i = j; ui();
  st((dir < 0 ? "↶ Undone: " : "↷ Redone: ") + (v ? feelName(curve) : "back to how it was"), "ok"); }
$("afe-undo").onclick = () => go(-1); $("afe-redo").onclick = () => go(1);
$("afe-restore").onclick = async () => { if (await apply("restore")) commit(null); };

/* ---------- real Bezier handles ---------- */
function backup(file, buf){ try { const d = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "AssetFlow", "ease_backups"); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, path.basename(file, ".prproj") + " " + new Date().toISOString().replace(/[:.]/g, "-") + ".prproj"), buf);
    fs.readdirSync(d).filter(f => f.endsWith(".prproj")).map(f => [f, fs.statSync(path.join(d, f)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(8).forEach(([f]) => { try { fs.unlinkSync(path.join(d, f)); } catch (e) {} }); return true; } catch (e) { return false; } }
/* outside Premiere: waits ~12 s and opens the project (Windows opens .prproj in the running Premiere) unless Premiere-side code
   wrote the flag first, which it does right before it reopens the project itself */
function safetyOpen(file, flag){ try { if (process.platform !== "win32") return; const q = x => "'" + String(x).replace(/'/g, "''") + "'";
    const ps = "$f=" + q(flag) + "; for($i=0;$i -lt 24;$i++){ if(Test-Path -LiteralPath $f){exit}; Start-Sleep -Milliseconds 500 }; Invoke-Item -LiteralPath " + q(file);   // LiteralPath: folder names like [25] are not wildcards
    cp.spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps], { detached: true, stdio: "ignore", windowsHide: true }).unref(); } catch (e) { logLine("safety opener: " + e.message); } }
/* if the panel itself restarted during a reload, finish the job when it comes back */
let resuming = false;
async function resume(){ let P = null; try { P = JSON.parse(LS.get("afe_pending", "null")); } catch (e) {} if (!P || !P.path || Date.now() - P.at > 10 * 60000) { LS.del("afe_pending"); return; }
  resuming = true; busy = true; ui(); st(spin("Finishing the real-handles apply (waiting for the project)…"));
  let f = null; for (let i = 0; i < 180; i++) { try { f = await call("afe_find", P); } catch (e) { f = { error: e.message }; } if (!f.wait) break; await sleep(1000); }
  LS.del("afe_pending"); logLine("resumed: " + JSON.stringify(f)); resuming = false; busy = false; ui();
  if (f && f.ok) { await read(true); st("✓ Real curve handles applied (" + esc((P.names || []).join(", ")) + "): the project was reloaded", "ok"); }
  else st("⚠ The handles are saved in your project. If it isn't open, open it again (File › Open Recent)", "warn"); }
function writeSafe(file, buf){ const tmp = file + ".afe_new"; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file); }
async function real(){
  if (!hasKeys()) { st("Select clips with keyframes first.", "warn"); return false; }
  if (busy) return false; let BZ; try { BZ = require(path.join(extDir(), "js", "af_ease_bz.js")); } catch (e) { const ok = await apply("ease", true); if (ok) st("✓ Curve on " + clipsTxt(S.clips.filter(c => c.props.length).length) + " as in-between keys (AssetFlow's handle writer af_ease_bz.js is missing: update AssetFlow to get real handles)", "warn"); return ok; }
  busy = true; ui(); const T0 = Date.now(), c = curve.slice(), secs = () => ((Date.now() - T0) / 1000).toFixed(1) + " s";
  const items = [];   // [clip, prop] that get the curve
  S.clips.forEach(cl => cl.props.forEach(p => { if (!off.has(pkey(p))) items.push([cl, p]); }));
  const fallback = async (list, why) => { if (!list.length) return true; const keepOff = off, keepS = S, sel = new Set(list.map(([cl, p]) => clipKey(S.seq, cl) + "#" + p.c + "." + p.p));
    const S2 = Object.assign({}, S, { clips: S.clips.map(cl => Object.assign({}, cl, { props: cl.props.filter(p => sel.has(clipKey(S.seq, cl) + "#" + p.c + "." + p.p)) })) });
    busy = false; S = S2; let ok = false; try { ok = await apply("ease", true); } finally { S = keepS; busy = true; off = keepOff; }
    if (ok) { S.clips.forEach(cl => { const x = S2.clips.find(y => y.ti === cl.ti && y.st === cl.st); if (x && x.props.length) { cl.touched = [...new Set(cl.touched.concat(x.touched))]; cl.eased = true; LS.set(origKey(S.seq, cl), JSON.stringify({ props: cl.props, touched: cl.touched })); } }); }
    logLine("in-between keys on " + list.map(([cl, p]) => cl.name + "/" + p.name).join(", ") + ": " + why); return ok; };
  let stage = "start";   // start -> marked (marker keys added) -> written (file has handles) -> reloading
  try {
    remember("ease");   // originals saved before anything changes
    st(spin("Saving the project…"));
    const clips = S.clips.map(cl => ({ ti: cl.ti, st: cl.st, props: cl.props.filter(p => !off.has(pkey(p))).map(p => ({ c: p.c, p: p.p, keys: p.keys })) })).filter(x => x.props.length);
    stage = "marked"; const m = await call("afe_mark", { seq: S.seq, clips });
    const file = m.path; let buf;
    try { buf = fs.readFileSync(file); } catch (e) { throw new Error("Couldn't read the saved project (" + e.message + ")"); }
    const gz = buf[0] === 0x1f && buf[1] === 0x8b, xml = BZ.gun(buf);
    const holdsOf = p => p.keys.map((k, i) => k[2] === 4 ? i : -1).filter(i => i >= 0);
    const specs = items.map(([cl, p], q) => ({ q, n: p.keys.length, keys: p.keys.map(k => [k[0], k[1]]), curve: c, holds: holdsOf(p) }));
    const r = BZ.patch(xml, specs), done = r.done.map(q => items[q]), rest = r.bake.concat(r.missing).map(q => items[q]);
    logLine("patch: handles " + done.length + ", overshoot-on-path " + r.bake.length + ", not found " + r.missing.length);
    if (!done.length) { const ok = await fallback(items, r.bake.length ? "overshoot on a path" : "keys not found in the saved project");
      st(ok ? "✓ Curve on " + clipsTxt(clips.length) + " as in-between keys (" + (r.bake.length === items.length ? "a Position path can't overshoot with handles" : "couldn't find the keys in the saved project, no reload needed") + ") · " + secs() : "⚠ Couldn't apply", ok ? "ok" : "err"); return ok; }
    if (!backup(file, buf)) throw new Error("Couldn't make a backup of the project, so nothing was changed");
    writeSafe(file, gz ? BZ.gz(r.xml) : Buffer.from(r.xml, "utf8")); stage = "written";
    st(spin("Reloading the project with real handles…"));
    stage = "reloading";
    const flag = path.join(os.tmpdir(), "afe_reopen_" + Date.now() + ".flag");
    LS.set("afe_pending", JSON.stringify({ at: Date.now(), path: file, seq: m.seq, ph: m.ph, clips: clips.map(x => ({ ti: x.ti, st: x.st })), curve: c, names: done.map(([dc, p]) => p.name) }));
    safetyOpen(file, flag);   // if Premiere drops the reopen half-way, this reopens the project from outside after ~12 s
    let o = null, answered = false;   // not awaited: Premiere may never answer this one, so look for the reopened project at the same time
    call("afe_reload", { path: file, flag }, false, 300000).then(v => { o = v; }, e => { logLine("reload answered: " + e.message); }).then(() => { answered = true; logLine("reload: " + JSON.stringify(o)); });
    for (let i = 0; i < 40 && !answered; i++) await sleep(50);
    if (o && o.ok && !o.closed) { try { fs.writeFileSync(flag, "x"); } catch (e) {} writeSafe(file, buf); LS.del("afe_pending"); const ok = await fallback(items, "project wouldn't close"); st(ok ? "✓ Curve as in-between keys (Premiere wouldn't reload the project) · " + secs() : "⚠ Couldn't apply", ok ? "ok" : "err"); return ok; }
    let f = null; for (let i = 0; i < 240; i++) { const maxWait = o && o.closed && !o.opened ? 45 : 240;   // Premiere said it couldn't open it: only the outside opener can, give it a little while
      if (o && o.ok && !o.closed) break; try { f = await call("afe_find", { path: file, seq: m.seq, ph: m.ph, clips: clips.map(x => ({ ti: x.ti, st: x.st })) }); } catch (e) { f = { error: e.message }; } if (!f.wait) break;
      if (i >= maxWait) break;
      st(spin("Reloading the project with real handles… " + (i + 1) + " s")); await sleep(1000); }
    if (o && o.ok && !o.closed) { try { fs.writeFileSync(flag, "x"); } catch (e) {} writeSafe(file, buf); LS.del("afe_pending"); const ok = await fallback(items, "project wouldn't close"); st(ok ? "✓ Curve as in-between keys (Premiere wouldn't reload the project) · " + secs() : "⚠ Couldn't apply", ok ? "ok" : "err"); return ok; }
    logLine("reopen: " + JSON.stringify(f) + " after " + secs()); LS.del("afe_pending"); try { fs.writeFileSync(flag, "x"); } catch (e) {}
    if (!f || f.wait || f.error) { let s3 = null; try { s3 = await call("afe_state"); } catch (e) {}
      if (s3 && !s3.open) { st("⚠ Premiere didn't reopen the project. Open it again (File › Open Recent): the handles are saved in it. Backup: AppData\\Local\\AssetFlow\\ease_backups", "err"); return false; }
      st("⚠ The project reloaded with the handles, but " + esc((f && f.error) || "Premiere took too long") + ": select the clip again", "warn"); return true; }
    const keepSig = S.sig; S = null; await read(true); if (!S) { st("⚠ Reloaded: select the clip again to keep working", "warn"); return true; }
    if (S.sig !== keepSig) { const h = HIST.get(keepSig); if (h) HIST.set(S.sig, h); }
    /* does Premiere now play the curve? each gap at ¼ ½ ¾ */
    const look = done.map(([dc, p]) => { const t = [], want = []; for (let i = 0; i + 1 < p.keys.length; i++) { const a = p.keys[i], b = p.keys[i + 1]; if (a[2] === 4) continue;
        [0.25, 0.5, 0.75].forEach(u => { t.push(a[0] + (b[0] - a[0]) * u); want.push([mix(a[1], b[1], bezE(c, u)), a[1], b[1]]); }); } return { dc, p, t, want }; });
    const byClip = new Map(); look.forEach(x => { const k = x.dc.ti + "@" + x.dc.st; if (!byClip.has(k)) byClip.set(k, []); byClip.get(k).push(x); });
    const bad = [], unknown = [];
    try { const ask = [...byClip.values()].map(L => ({ ti: L[0].dc.ti, st: L[0].dc.st, props: L.map(x => ({ c: x.p.c, p: x.p.p, t: x.t })) }));
      const v = await call("afe_verify", { seq: S.seq, clips: ask });
      [...byClip.values()].forEach((L, ci) => L.forEach((x, k) => { const got = v.clips[ci][k]; let worst = 0, n = 0;
        x.want.forEach(([w, a, b], j) => { const g = got[j]; if (g == null) return; n++; const G = [].concat(g), Wv = [].concat(w), A = [].concat(a), B = [].concat(b);
          const span = Math.max(1e-6, Math.hypot(...A.map((q, z) => B[z] - q))); worst = Math.max(worst, Math.hypot(...G.map((q, z) => q - Wv[z])) / span); });
        if (!n) unknown.push(x); else if (worst > 0.03) { bad.push(x); logLine("check failed " + x.dc.name + "/" + x.p.name + " worst " + worst.toFixed(3) + " curve " + c.join(",") + " got " + JSON.stringify(got) + " want " + JSON.stringify(x.want.map(q => q[0]))); }
        else logLine("ok " + x.dc.name + "/" + x.p.name + " worst " + worst.toFixed(4)); })); }
    catch (e) { logLine("verify: " + e.message); look.forEach(x => unknown.push(x)); }
    const now = ([dc, p]) => { const C2 = S.clips.find(y => y.ti === dc.ti && y.st === dc.st), P2 = C2 && C2.props.find(y => y.c === p.c && y.p === p.p); return C2 && P2 ? [C2, P2] : null; };
    const redo = rest.concat(bad.map(x => [x.dc, x.p])).map(now).filter(Boolean);
    if (redo.length) await fallback(redo, "after the reload");
    S.clips.forEach(cl => { cl.touched = cl.props.map(pkey).filter(k => !off.has(k)); cl.eased = cl.touched.length > 0; if (cl.eased) LS.set(origKey(S.seq, cl), JSON.stringify({ props: cl.props, touched: cl.touched })); });
    render(); const good = done.length - bad.length;
    if (!good) st("✓ Curve on " + clipsTxt(clips.length) + " as in-between keys: Premiere played the handles differently than expected (written to AssetFlow\\ease_log.txt so it can be fixed) · " + secs(), "warn");
    appliedAs = applyKey(); if (good) st("✓ Done! Real curve handles on " + good + " setting" + (good === 1 ? "" : "s") + (redo.length ? " · in-between keys on " + redo.map(([x, p]) => p.name).join(", ") + (bad.length ? " (Premiere played those handles differently)" : " (overshoot on a Position path)") : "") +
      (unknown.length ? " · couldn't double-check " + unknown.length : "") + " · " + secs(), redo.length ? "warn" : "ok");
    return true;
  } catch (e) { logLine("error at " + stage + ": " + e.message);
    if (stage === "marked" || stage === "start") {   // nothing reloaded yet: leave the clips clean, with the curve as in-between keys
      busy = false; const ok = await apply("ease", true); busy = true;
      st(ok ? "✓ Curve on " + clipsTxt(S.clips.filter(c => c.props.length).length) + " as in-between keys (real handles didn't work here: " + esc(e.message) + ")" : "⚠ " + esc(e.message), ok ? "warn" : "err"); return ok; }
    st("⚠ " + esc(e.message), "err"); return false; }
  finally { busy = false; ui(); } }
$("afe-go").onclick = async () => { if (busy) return; hoverOff(); const v = state();
  let ok; if ($("afe-real").checked) { loopStop(""); ok = await real(); } else ok = await apply("ease"); if (ok) commit(v); };
$("afe-real").checked = LS.get("afe_real2", "0") === "1"; $("afe-real").onchange = () => { LS.set("afe_real2", $("afe-real").checked ? "1" : "0"); ui(); };

/* ---------- Loop in Premiere: the playhead runs through the animation over and over at real speed, so the Program Monitor
   shows the real clip; every change goes onto the clip as you drag. Moving the playhead yourself stops it. ---------- */
let loopRun = 0, homePos = null;
function range(){ const w = win(); return [w.w0, w.w1]; }
async function loopStart(){
  if (!S) await read(); if (!hasKeys()) { st("Select clips with keyframes first.", "warn"); return; }
  if (busy) { st("One moment…"); return; }
  looping = true; const run = ++loopRun; ui(); st("▶ Playing in Premiere over and over: try feels or drag the dots and watch your Program Monitor. Press ■ Stop (or Space) when you like it");
  const v = state(); if (await apply("ease", true)) commit(v); if (!looping || run !== loopRun) return;
  const fps = S.fps || 30, [a, b] = range(), D = b - a, tol = Math.max(0.07, 1.6 / fps), start = performance.now(); let last = -1; loopT = null;
  try { const p = await call("afe_seek", { t: -1, expect: -1 }); homePos = p.pos; } catch (e) {}
  while (looping && run === loopRun) {
    const t = a + Math.floor(((performance.now() - start) / 1000 % D) * fps) / fps;
    if (Math.abs(t - last) < 0.5 / fps) { await sleep(4); continue; }
    let r; try { r = await call("afe_seek", { t, expect: last, tol }); } catch (e) { r = { error: e.message }; }
    if (!looping || run !== loopRun) return;
    if (r.moved) { loopStop("■ Preview stopped because you moved the playhead", true); return; }
    if (r.error) { loopStop("⚠ Preview stopped: " + esc(r.error)); return; }
    last = t; loopT = t; } }
function loopStop(msg, moved){ if (!looping) return; looping = false; loopT = null; t0 = performance.now(); loopRun++; ui();
  if (homePos != null && !moved) call("afe_seek", { t: homePos, expect: -1 }).catch(() => {}); homePos = null; if (msg) st(msg); else if (/Playing in Premiere/.test($("afe-st").textContent)) st(""); }
$("afe-loop").onclick = () => looping ? loopStop("■ Preview stopped. The clip keeps this feel (↶ Undo goes back)") : loopStart();

/* ---------- buttons on/off ---------- */
let appliedAs = null;   // what was last put on the clip (for the ✓ on step 3)
function applyKey(){ return (S ? S.sig : "") + JSON.stringify(state()); }
function ui(){ const k = hasKeys(), h = S ? hist() : null, done = k && appliedAs === applyKey();
  $("afe-go").disabled = busy || !k; $("afe-go").textContent = busy ? "Working…" : done ? "✓ Applied" : $("afe-real").checked ? "✓ Apply (real handles)" : "✓ Apply";
  $("afe-loop").disabled = !k && !looping; $("afe-loop").classList.toggle("on", looping); $("afe-loop").textContent = looping ? "■ Stop" : "▶ Preview";
  $("afe-undo").disabled = busy || !h || h.i <= 0; $("afe-redo").disabled = busy || !h || h.i >= h.list.length - 1;
  $("afe-restore").disabled = busy || !S || !S.clips.some(c => c.eased);
  const s1 = $("afe-s1"), s2 = $("afe-s2"), s3 = $("afe-s3");
  s1.className = k ? "done" : "now"; s1.textContent = (k ? "✓ " : "1 ") + "Clip";
  s2.className = k && !done ? "now" : done ? "done" : ""; s2.textContent = (done ? "✓ " : "2 ") + "Feel";
  s3.className = done ? "done" : k ? "now" : ""; s3.textContent = (done ? "✓ " : "3 ") + (done ? "Applied" : "Apply"); }

/* ---------- keys (only while this panel has focus) ---------- */
Pn.addEventListener("pointerdown", e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) setTimeout(() => { if (!/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) Pn.focus(); }, 0); });
Pn.addEventListener("keydown", e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key, ctl = e.ctrlKey || e.metaKey;
  if (ctl && k.toLowerCase() === "z") { e.preventDefault(); go(e.shiftKey ? 1 : -1); return; }
  if (ctl && k.toLowerCase() === "y") { e.preventDefault(); go(1); return; }
  if (k === " " && !ctl) { e.preventDefault(); $("afe-loop").click(); return; }
  if (k === "Escape" && looping) { loopStop("■ Preview stopped"); return; }
  if (k === "Tab" && !ctl && document.activeElement === Pn) { e.preventDefault(); active = 1 - active; draw(); return; }
  if (/^Arrow/.test(k) && !ctl) { e.preventDefault(); const d = e.shiftKey ? 0.05 : 0.01, c = curve.slice(), i = active * 2;
    if (k === "ArrowLeft") c[i] -= d; if (k === "ArrowRight") c[i] += d; if (k === "ArrowUp") c[i + 1] += d; if (k === "ArrowDown") c[i + 1] -= d;
    curve = clampC(c); changed(false, true); clearTimeout(nudgeT); nudgeT = setTimeout(() => changed(true), 450); } });
let nudgeT = null;
Pn.addEventListener("keyup", e => { if (e.key === " " && !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });

/* ---------- follow the selection in Premiere ---------- */
let pollT = null;
async function poll(){ clearTimeout(pollT); if (!Pn.classList.contains("open")) return;
  if (!busy && !looping && dragging < 0 && !reading && !document.hidden) { try { const r = await call("afe_sel", undefined, false); if (r.sig && r.sig !== "?" && (!S || (!S.all && r.sig !== S.nsig))) await read(true); } catch (e) {} }
  pollT = setTimeout(poll, 700); }

chips(); feels(); changed(false); seg(); render(); loopOn(); resume();
try { new MutationObserver(loopOn).observe(Pn, { attributes: true, attributeFilter: ["class"] }); document.addEventListener("visibilitychange", loopOn); } catch (e) {}
/* the command bar: put a feel on the selected clips without opening this tab */
async function quick(c){ curve = clampC(c); changed(false); if (!(S && S.all)) await read(true);
  if (!hasKeys()) return "⚠ Select clips that have keyframes first";
  const ok = await apply("ease", false); return ok ? "✓ " + feelName(curve).replace(/[“”]/g, "") + " on " + clipsTxt(S.clips.length) : "⚠ " + ($("afe-st").textContent || "Couldn't ease them"); }
window._afEase = { curve: () => curve.slice(), table, ease, state: () => S, clock: () => ({ tPlay, loopT, win: win() }), quick };

/* ---------- sidebar entry (right under Animate) ---------- */
let hidGrid = false;
function setOpen(on, nav){ const gw = document.getElementById("grid-wrap");
  if (on) { ["freesound-panel", "downloader-panel", "timestamp-panel", "markers-panel", "versioning-panel", "settings-panel", "afx-qc", "afl-panel", "afv-panel", "afk-panel", "aff-panel", "aft-panel", "afa-panel", "afs-panel"].forEach(x => { const e = document.getElementById(x); e && e.classList.remove("open"); });
    const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
    if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
    document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); Pn.classList.add("open"); draw(); read(!!S).then(poll); }
  else if (Pn.classList.contains("open")) { loopStop(""); clearTimeout(pollT); Pn.classList.remove("open"); if (hidGrid && gw) { gw.style.display = ""; hidGrid = false; } } }
function install(){
  const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afa-nav"); if (!side || !gw || !after) return false; if (document.getElementById("afe-nav")) return true;
  const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="Easing">〰️</span> <span class="cat-label">Easing</span>'); nav.id = "afe-nav"; nav.dataset.cat = "__afe__"; nav.dataset.tooltip = "Easing";
  after.parentNode.insertBefore(nav, after.nextSibling); gw.parentNode.insertBefore(Pn, gw.nextSibling);
  nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); setOpen(true, nav); }, true);
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && it !== nav) setOpen(false); }, true);
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
})();
