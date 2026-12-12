/* AssetFlow 3D: two easy 3D tools inside Premiere (no After Effects).
   📌 Stick it in the game: drag 4 dots onto the ground / a wall; AssetFlow follows that surface through the shot (perspective included)
      and your picture sits on it. Pictures are rendered stuck onto the surface as a see-through clip on the track above (exact);
      titles / graphics get Corner Pin keyframes (editable). "Fix from here" corrects a slip and re-follows from that frame.
   🎥 3D photo: a still (or the frame under the playhead) becomes a short clip with a camera move that has real depth.
   Uses the Track tab's AI engine (af_track.py: commands plane / stickrender / photo3d) and its Premiere helper (af_track.jsx) + af_stick.jsx. */
(function(){
"use strict";
let fs, path, cp, os; try { fs = require("fs"); path = require("path"); cp = require("child_process"); os = require("os"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const blog = m => { try { window._afBootLog && _afBootLog("3D: " + m); } catch (e) {} };
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const jsx = (code, ms) => new Promise(r => { let done = false; const t = setTimeout(() => { if (!done) { done = true; r("EvalScript error. Premiere didn't answer"); } }, ms || 600000);
  try { cs ? cs.evalScript(code, v => { if (!done) { done = true; clearTimeout(t); r(v); } }) : (done = true, clearTimeout(t), r("")); } catch (e) { done = true; clearTimeout(t); r(""); } });
function extDir(){ try { const raw = (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath("extension")) || (cs && cs.getSystemPath("extension")) || "";
    if (raw) { const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } } catch (e) {} return ""; }
let ready = null;
function host(){ if (!ready) { const f = n => JSON.stringify(path.join(extDir(), "js", n).replace(/\\/g, "/"));
    ready = jsx("$.evalFile(" + f("af_track.jsx") + "); $.evalFile(" + f("af_stick.jsx") + ")").then(r => { if (!/afs ok/.test(r || "")) ready = null; return r; }); } return ready; }
async function callJ(fn, arg){ let h = await host(); if (!/afs ok/.test(h || "")) { ready = null; h = await host(); }
  if (!/afs ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper (" + String(h || "no answer").slice(0, 100) + ")");
  let r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")");
  if (/EvalScript error|is not a function|is undefined/.test(r || "")) { ready = null; await host(); r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")"); }
  let o; try { o = JSON.parse(r); } catch (e) { throw new Error("Premiere answered: " + String(r).slice(0, 120)); } if (o && o.error) throw new Error(o.error); return o; }
const T = () => window._afTrack;   // the Track tab's AI engine (shared)
const HOME = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "AssetFlow", "voice"), WORK = path.join(HOME, "track");
const ask = (cmd, J, on) => T().ask(cmd, J, on);
const IMG = /\.(png|jpe?g|webp|bmp|tiff?|gif|psd)$/i, VID = /\.(mp4|mov|mkv|avi|mxf|m4v|webm|ts|mts)$/i;
const imgSrc = f => "file:///" + String(f).replace(/\\/g, "/") + "?v=" + Date.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- maths ---------- */
const isNorm = v => Array.isArray(v) && Math.abs(v[0]) <= 2.5 && Math.abs(v[1]) <= 2.5;
function geo(c, W, H, SW, SH){ const pos = c.pos || [0.5, 0.5], an = c.anchor || [0.5, 0.5];
  return { px: isNorm(pos) ? pos[0] * SW : pos[0], py: isNorm(pos) ? pos[1] * SH : pos[1], ax: isNorm(an) ? an[0] * W : an[0], ay: isNorm(an) ? an[1] * H : an[1], k: (c.scale == null ? 100 : +c.scale) / 100, r: (+c.rot || 0) * Math.PI / 180, W, H }; }
function toSeq(G, u, v){ const dx = u * G.W - G.ax, dy = v * G.H - G.ay, c = Math.cos(G.r), s = Math.sin(G.r); return [G.px + G.k * (dx * c - dy * s), G.py + G.k * (dx * s + dy * c)]; }
function fromSeq(G, x, y){ const dx = (x - G.px) / G.k, dy = (y - G.py) / G.k, c = Math.cos(-G.r), s = Math.sin(-G.r); return [G.ax + dx * c - dy * s, G.ay + dx * s + dy * c]; }   // sequence px -> layer px
/* homography from 4 points to 4 points (3x3, row-major) */
function homog(src, dst){ const A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c] || 1e-12; for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / d; if (!f) continue; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; } }
  const h = b.map((v, i) => v / (A[i][i] || 1e-12)); return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]; }
const hmap = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
/* CSS matrix3d that maps a w x h box onto 4 screen points (UL UR LR LL) */
function cssPin(w, h, q){ const H = homog([[0, 0], [w, 0], [w, h], [0, h]], q);
  return "matrix3d(" + [H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]].map(v => +v.toFixed(9)).join(",") + ")"; }
function smoothQ(F, sig){ if (!(sig > 0.05)) return F; const R = Math.ceil(sig * 3), w = []; for (let i = -R; i <= R; i++) w.push(Math.exp(-i * i / (2 * sig * sig)));
  return F.map((_, i) => { const o = new Array(8).fill(0); let n = 0; for (let j = -R; j <= R; j++) { const k = i + j; if (k < 0 || k >= F.length) continue; for (let z = 0; z < 8; z++) o[z] += F[k][z] * w[j + R]; n += w[j + R]; } return o.map(v => v / n).concat([F[i][8]]); }); }

/* ---------- page ---------- */
document.head.appendChild(el("style", null,
  "#afs-panel{display:none;flex-direction:column;flex:1 1 auto;width:100%;min-width:0;min-height:0;overflow-y:auto;background:linear-gradient(180deg,rgba(32,32,32,.68) 0,rgba(20,20,20,.8) 100%);border-radius:var(--r,10px);border:1px solid rgba(255,255,255,.09);position:relative;z-index:2}" +
  "#afs-panel.open{display:flex}.afs-wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.afs-h{font-size:14px;font-weight:600;color:#eee}" +
  ".afs-modes{display:grid;grid-template-columns:1fr 1fr;gap:6px}.afs-modes button{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);border-radius:10px;color:#ddd;padding:9px 6px;cursor:pointer;text-align:left}" +
  ".afs-modes button b{display:block;font-size:12.5px}.afs-modes button small{display:block;font-size:10px;color:#8a8a8a;line-height:1.3;margin-top:2px}.afs-modes button.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.2)}.afs-modes button.on small{color:#bcd7ff}" +
  ".afs-card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:7px}" +
  ".afs-step{font-size:11.5px;font-weight:600;color:#ddd;display:flex;align-items:center;gap:7px}.afs-step i{font-style:normal;display:inline-flex;width:18px;height:18px;border-radius:50%;background:var(--accent,#0a84ff);color:#fff;font-size:10.5px;align-items:center;justify-content:center;flex:none}.afs-step.done i{background:#2e9e5b}" +
  ".afs-p{font-size:11px;color:#9a9a9a;line-height:1.45}.afs-p b{color:#ddd;font-weight:500}" +
  ".afs-btn{border:1px solid rgba(255,255,255,.16);border-radius:8px;background:rgba(255,255,255,.05);color:#ddd;font-size:12px;padding:7px 10px;cursor:pointer}.afs-btn:hover:not(:disabled){border-color:rgba(255,255,255,.35)}.afs-btn:disabled{opacity:.4;cursor:default}" +
  ".afs-go{--p:0%;width:100%;border:0;border-radius:9px;color:#fff;font-size:13px;font-weight:600;padding:11px;cursor:pointer;background:linear-gradient(90deg,rgba(255,255,255,.22) var(--p),transparent var(--p)),var(--accent,#0a84ff)}.afs-go:disabled{opacity:.5;cursor:default}" +
  ".afs-view{position:relative;width:100%;aspect-ratio:16/9;background:#0b0d12;border-radius:8px;overflow:hidden;user-select:none;touch-action:none}.afs-view img.fr{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}" +
  ".afs-pic{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;opacity:.88;background-size:100% 100%}.afs-pic.grid{background:repeating-linear-gradient(0deg,rgba(80,160,255,.5) 0 2px,transparent 2px 20px),repeating-linear-gradient(90deg,rgba(80,160,255,.5) 0 2px,transparent 2px 20px),rgba(40,120,255,.25)}" +
  ".afs-view svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.afs-dot{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#ffb020;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.6);z-index:3;pointer-events:none;transition:transform .08s}.afs-dot.drag{transform:scale(1.35);background:#fff}" +
  ".afs-hint{position:absolute;left:8px;bottom:8px;right:8px;font-size:10.5px;color:#fff;background:rgba(0,0,0,.62);padding:4px 8px;border-radius:6px;pointer-events:none;text-align:center}.afs-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;font-size:11.5px;color:#999}" +
  ".afs-seg{display:flex;flex-wrap:wrap;gap:4px}.afs-seg button{border:1px solid rgba(255,255,255,.12);background:transparent;color:#bbb;font-size:11px;padding:5px 10px;border-radius:14px;cursor:pointer}.afs-seg button.on{background:var(--accent,#0a84ff);border-color:var(--accent,#0a84ff);color:#fff}" +
  ".afs-moves{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:4px}.afs-moves button{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);border-radius:8px;color:#ddd;padding:7px;cursor:pointer;text-align:left}.afs-moves button b{display:block;font-size:11.5px}.afs-moves button small{font-size:9.5px;color:#8a8a8a}.afs-moves button.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.2)}" +
  ".afs-res{font-size:11.5px;line-height:1.5;border-radius:9px;padding:9px 10px;display:none}.afs-res.show{display:block}.afs-res.ok{background:rgba(52,199,89,.09);border:1px solid rgba(52,199,89,.28);color:#d6f5df}.afs-res.err{background:rgba(255,90,90,.08);border:1px solid rgba(255,90,90,.28);color:#ffd0d0}.afs-res.info{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:#ccc}" +
  ".afs-sl{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}.afs-sl label{display:grid;grid-template-columns:58px 1fr 34px;align-items:center;gap:6px;font-size:10.5px;color:#aaa}.afs-sl input{width:100%;min-width:0;accent-color:var(--accent,#0a84ff)}.afs-sl b{font-weight:500;color:#ddd;text-align:right;font-size:10.5px}" +
  ".afs-shp{flex:1 1 auto;font-size:11px;padding:6px 8px}.afs-shp.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.18)}.afs-opt{display:flex;gap:7px;align-items:flex-start;font-size:11px;color:#aaa;cursor:pointer;line-height:1.35}.afs-opt b{color:#ddd;font-weight:500}.afs-opt input{margin:2px 0 0}" +
  ".afs-view>*{pointer-events:none}.afs-view img{-webkit-user-drag:none}.afs-sub{font-size:10.5px;color:#999;min-height:14px}.afs-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.afs-lbl{font-size:10.5px;color:#999}"));
const Pn = el("div", null, '<div class="afs-wrap"><div class="afs-h" id="afs-ttl">📌 Stick it</div><div class="afs-p" id="afs-lead" style="margin-top:-6px"></div>' +
  '<div class="afs-modes" id="afs-modes" style="display:none"><button data-m="stick"><b>📌 Stick it in the game</b><small>Your picture or title sits on the ground or a wall and moves with the camera</small></button><button data-m="photo"><b>🎥 3D photo</b><small>A still gets a camera move with real depth</small></button></div>' +
  '<div class="afs-card" id="afs-setup" style="display:none"><div class="afs-step"><i>✦</i>One-time setup</div><div class="afs-p">These tools use the same AI engine as Track. It downloads once (about 0.5 GB, more if Isolate voice isn\'t set up yet).</div><button class="afs-go" id="afs-inst">Set up</button><div class="afs-sub" id="afs-isub"></div></div>' +
  /* ---- stick ---- */
  '<div id="afs-stick">' +
  '<div class="afs-card"><div class="afs-step" id="afs-s1"><i>1</i>Pick the clips</div><div class="afs-p" id="afs-selinfo">In the timeline, <b>Ctrl+click your gameplay clip and the picture or title on top of it</b>. Put the playhead where you want to place it. Then:</div><button class="afs-btn" id="afs-use">Use selected clips</button></div>' +
  '<div class="afs-card"><div class="afs-step" id="afs-s2"><i>2</i>Put the picture where it belongs</div>' +
  '<div class="afs-view" id="afs-view"><img class="fr" id="afs-fr" alt=""><div class="afs-pic grid" id="afs-pic"></div><svg id="afs-svg"></svg><div class="afs-empty" id="afs-empty">Pick the clips first</div><div class="afs-hint" id="afs-hint" style="display:none"></div></div>' +
  '<div class="afs-row"><button class="afs-btn afs-shp" id="afs-face" title="Flat to the screen">▢ Facing you</button><button class="afs-btn afs-shp" id="afs-flat" title="Lying on the ground or a table">▱ On the ground</button><button class="afs-btn afs-shp" id="afs-wl" title="On a wall that goes away to the left">◧ Wall left</button><button class="afs-btn afs-shp" id="afs-wr" title="On a wall that goes away to the right">◨ Wall right</button></div>' +
  '<div class="afs-sl" id="afs-sl"><label><span>Size</span><input type="range" id="afs-size" min="0.03" max="1.3" step="0.005"><b></b></label><label><span>Lean back</span><input type="range" id="afs-lean" min="-80" max="85" step="0.5"><b></b></label>' +
  '<label><span>Turn</span><input type="range" id="afs-turn" min="-75" max="75" step="0.5"><b></b></label><label><span>Spin</span><input type="range" id="afs-spin" min="-180" max="180" step="0.5"><b></b></label></div>' +
  '<div class="afs-row"><button class="afs-btn" id="afs-reset">Reset</button><button class="afs-btn" id="afs-here" title="Show the frame under Premiere\'s playhead">Use playhead frame</button></div></div>' +
  '<div class="afs-card"><div class="afs-step" id="afs-s3"><i>3</i>Stick it</div><label class="afs-opt"><input type="checkbox" id="afs-blend"> <span><b>Blend into the shot</b> · matches its light and colour</span></label><label class="afs-opt"><input type="checkbox" id="afs-mb"> <span><b>Motion blur</b> · when the camera moves fast</span></label><button class="afs-go" id="afs-go">📌 Stick it</button><div class="afs-sub" id="afs-sub"></div>' +
  '<div class="afs-row"><span class="afs-lbl">Steadiness</span><div class="afs-seg" id="afs-sm"><button data-v="0">Exact</button><button data-v="1">Smooth</button><button data-v="2">Extra smooth</button></div></div></div>' +
  '<div class="afs-res" id="afs-res"></div>' +
  '<div class="afs-card" id="afs-fix" style="display:none"><div class="afs-step"><i>✚</i>Slipped somewhere?</div><div class="afs-p">Move Premiere\'s playhead to where it slips, press <b>Load that frame</b>, drag the dots back onto the spot, then <b>Fix from here</b>. Everything before stays as it is.</div>' +
  '<div class="afs-row"><button class="afs-btn" id="afs-fixload">Load that frame</button><button class="afs-btn" id="afs-fixgo" disabled>Fix from here</button></div></div>' +
  '</div>' +
  /* ---- 3D photo ---- */
  '<div id="afs-photo" style="display:none">' +
  '<div class="afs-card"><div class="afs-step" id="afs-p1"><i>1</i>Pick a picture</div><div class="afs-p" id="afs-pinfo">Click a <b>picture clip</b> in your timeline, or a <b>video clip</b> with the playhead on the moment you want. Then:</div><button class="afs-btn" id="afs-puse">Use selected clip</button>' +
  '<div class="afs-view" id="afs-pview" style="display:none"><img class="fr" id="afs-pimg" alt=""></div></div>' +
  '<div class="afs-card"><div class="afs-step"><i>2</i>Choose the camera move</div><div class="afs-moves" id="afs-moves"></div>' +
  '<div class="afs-row"><span class="afs-lbl">Strength</span><div class="afs-seg" id="afs-str"><button data-v="0.6">Subtle</button><button data-v="1">Normal</button><button data-v="1.45">Strong</button></div></div>' +
  '<div class="afs-row"><span class="afs-lbl">Length</span><div class="afs-seg" id="afs-len"><button data-v="0">Same as the clip</button><button data-v="3">3 s</button><button data-v="5">5 s</button><button data-v="8">8 s</button></div></div></div>' +
  '<div class="afs-card"><div class="afs-step"><i>3</i>Make it</div><button class="afs-go" id="afs-pgo">🎥 Make 3D</button><div class="afs-sub" id="afs-psub"></div></div>' +
  '<div class="afs-res" id="afs-pres"></div></div>' +
  '</div>');
Pn.id = "afs-panel"; ["keydown", "keyup", "contextmenu"].forEach(t => Pn.addEventListener(t, e => e.stopPropagation()));
const $ = id => Pn.querySelector("#" + id);
function res(id, kind, html){ const r = $(id); r.className = "afs-res" + (html ? " show " + kind : ""); r.innerHTML = html || ""; }

/* ---------- mode ---------- */
let mode = LS.get("afs_mode", "stick");
function drawModes(){ $("afs-modes").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.m === mode)); $("afs-stick").style.display = mode === "stick" ? "" : "none"; $("afs-photo").style.display = mode === "photo" ? "" : "none"; }
$("afs-modes").querySelectorAll("button").forEach(b => b.onclick = () => { mode = b.dataset.m; LS.set("afs_mode", mode); drawModes(); }); drawModes();
function seg(id, key, def, onchg){ const box = $(id); let v = LS.get(key, def); const draw = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  box.querySelectorAll("button").forEach(b => b.onclick = () => { v = b.dataset.v; LS.set(key, v); draw(); onchg && onchg(v); }); draw(); return () => v; }
const smv = seg("afs-sm", "afs_sm", "1", () => { if (last) reapply(); });

/* ======================= 📌 STICK IT IN THE GAME ======================= */
let ctx = null, quad = null, refT = 0, last = null, undo = null, busy = false, picAspect = 16 / 9, fixQ = null, fixT = null;
const spd = () => { const c = ctx.src; if (c.speed > 0) return c.speed; const d = c.e - c.s; return d > 0 ? Math.max(0.01, (c.out - c.in) / d) : 1; };
const frate = () => (ctx.ifps > 0 && ctx.nfps > 0 && Math.abs(ctx.ifps / ctx.nfps - 1) > 0.01) ? ctx.ifps / ctx.nfps : 1;
const mt = t => ctx.cal ? ctx.cal.a + ctx.cal.b * t : (ctx.src.in * spd() + (t - ctx.src.s) * spd()) / frate();   // sequence time -> time inside the video file
const rate = () => ctx.cal ? ctx.cal.b : spd() / frate();
async function exportAt(t, hide){ const base = path.join(WORK, "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)), want = [base + ".png", base];
  await callJ("afk_frame", { t, out: base, hide }); let f = null;
  for (let k = 0; k < 60 && !f; k++) { f = want.find(x => { try { return fs.statSync(x).size > 1000; } catch (e) { return false; } }); if (!f) await sleep(100); }
  if (f) await sleep(150); return f; }
async function calibrate(){ const d = ctx.r1 - ctx.r0, Ts = [0.1, 0.5, 0.9].map(f => Math.round((ctx.r0 + f * d) * ctx.fps) / ctx.fps), shots = [];
  fs.mkdirSync(WORK, { recursive: true });
  for (const t of Ts) { const f = await exportAt(t, ctx.tg ? [{ t: ctx.tg.t, s: ctx.tg.s }] : []); if (f) shots.push({ t, png: f }); }
  if (shots.length < 2) throw new Error("Premiere didn't export the frames needed to line up the timing.");
  const g0 = (ctx.src.in * spd() + (Ts[0] - ctx.src.s) * spd()) / frate(), lo = Math.max(0, Math.min(g0, ctx.src.in * spd()) - 6), hi = lo + (ctx.r1 - ctx.r0) * 3 + 14;
  const c = await ask("calib", { file: ctx.src.path, shots, lo, hi });
  if (!(c.b > 0.05 && c.b < 20) || c.res > 0.08 || c.score < 0.35) throw new Error("timing match " + (c.score || 0).toFixed(2));
  ctx.cal = { a: c.a, b: c.b }; }
/* where the picture sits: a flat card in 3D (keeps the picture's own shape), seen through a camera. Corners can still be pulled by hand. */
const PL0 = () => ({ cx: 0.5, cy: 0.55, size: 0.3, lean: 0, turn: 0, spin: 0 });
let pl = PL0(), free = false;
const FA = () => (ctx && ctx.W > 0 && ctx.H > 0) ? ctx.W / ctx.H : 16 / 9;
function quadOf(P){ const fa = FA(), w = P.size, h = w / (picAspect || 1.78), f = 1.1, r = d => d * Math.PI / 180, L = r(P.lean), Tn = r(P.turn), S = r(P.spin);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => {
    let X = x * Math.cos(S) - y * Math.sin(S), Y = x * Math.sin(S) + y * Math.cos(S), Z = 0;
    const y2 = Y * Math.cos(L), z2 = -Y * Math.sin(L); Y = y2; Z = z2;                     // lean back: the top goes away
    const x3 = X * Math.cos(Tn) - Z * Math.sin(Tn), z3 = X * Math.sin(Tn) + Z * Math.cos(Tn); X = x3; Z = z3;   // turn: the right side goes away
    const k = f / Math.max(0.05, f + Z); return [P.cx + X * k, P.cy + Y * k * fa]; }); }
function defaultQuad(){ pl = PL0(); free = false; return quadOf(pl); }
function saveQ(){ if (ctx && !fixQ) LS.set(ctx.qkey, JSON.stringify({ q: quad, pl, free })); }

$("afs-use").onclick = async () => { if (busy) return; res("afs-res", "", ""); try {
    const r = await callJ("afk_sel"), C = r.clips;
    const vids = C.filter(c => VID.test(c.path || "")).sort((a, b) => a.t - b.t);
    if (!vids.length) throw new Error("Select your gameplay clip (and the picture or title on top of it).");
    const src = vids[0], above = C.filter(c => c !== src && c.t > src.t && c.e > src.s && c.s < src.e).sort((a, b) => a.t - b.t);
    if (!above.length) throw new Error("Also select the picture or title on top of the gameplay (Ctrl+click both).");
    const tg = above[0], r0 = Math.max(src.s, tg.s), r1 = Math.min(src.e, tg.e);
    ctx = { src, tg, r0, r1, fps: r.fps, SW: r.W, SH: r.H, kind: IMG.test(tg.path || "") ? "image" : "graphic" };
    refT = (r.ph >= r0 && r.ph < r1) ? r.ph : r0; last = null; undo = null; $("afs-fix").style.display = "none";
    picAspect = 16 / 9; if (ctx.kind === "image") { try { const im = new Image(); im.src = imgSrc(tg.path); await new Promise(ok => { im.onload = ok; im.onerror = ok; setTimeout(ok, 3000); }); if (im.naturalWidth) picAspect = im.naturalWidth / im.naturalHeight; ctx.iw = im.naturalWidth; ctx.ih = im.naturalHeight; } catch (e) {} }
    const key = "afs_q|" + src.path + "|" + tg.name; let q = null; try { q = JSON.parse(LS.get(key, "null")); } catch (e) {} ctx.qkey = key;
    if (q && q.pl && Array.isArray(q.q)) { pl = Object.assign(PL0(), q.pl); free = !!q.free; quad = free ? q.q : quadOf(pl); }
    else if (Array.isArray(q) && q.length === 4) { quad = q; free = true; pl = Object.assign(PL0(), { cx: q.reduce((n, p) => n + p[0], 0) / 4, cy: q.reduce((n, p) => n + p[1], 0) / 4, size: Math.max(0.05, (Math.abs(q[1][0] - q[0][0]) + Math.abs(q[2][0] - q[3][0])) / 2) }); }
    else quad = defaultQuad();
    $("afs-selinfo").innerHTML = "✓ Following <b>" + esc(src.name) + "</b> · placing <b>" + esc(tg.name) + "</b> (" + (ctx.kind === "image" ? "picture" : "title / graphic") + ") · " + (r1 - r0).toFixed(1) + " s";
    $("afs-s1").classList.add("done");
    try { const pr = await ask("probe", { file: src.path }); ctx.nfps = pr.fps; ctx.ifps = +src.ifps || 0; } catch (e) {}
    $("afs-empty").style.display = ""; $("afs-empty").textContent = "Lining up the timing with Premiere…";
    try { await calibrate(); } catch (e) { blog("calibration skipped: " + e.message); }
    await showFrame(refT); }
  catch (e) { res("afs-res", "err", esc(e.message)); } };
$("afs-here").onclick = async () => { if (!ctx) return; try { const r = await callJ("afk_sel"); refT = Math.min(ctx.r1 - 1 / ctx.fps, Math.max(ctx.r0, r.ph)); await showFrame(refT); } catch (e) { res("afs-res", "err", esc(e.message)); } };
$("afs-face").onclick = () => shape(0, 0); $("afs-flat").onclick = () => shape(62, 0); $("afs-wl").onclick = () => shape(0, -48); $("afs-wr").onclick = () => shape(0, 48);
$("afs-reset").onclick = () => { if (!ctx) return; quad = defaultQuad(); saveQ(); sliders(); drawQuad(); look(); };
async function showFrame(t, q){ const f = path.join(WORK, "stick_" + (Date.now() % 2) + ".jpg"); $("afs-empty").style.display = ""; $("afs-empty").textContent = "Reading the frame…";
  const r = await ask("frame", { file: ctx.src.path, t: mt(t), out: f }); ctx.W = r.W; ctx.H = r.H;
  if (!q) { ctx.bg = path.join(WORK, "stick_bg.jpg"); try { fs.copyFileSync(f, ctx.bg); } catch (e) { ctx.bg = f; } } $("afs-fr").src = imgSrc(f); $("afs-empty").style.display = "none"; if (q) quad = q.map(p => p.slice()); sliders(); drawQuad(); $("afs-fr").onload = () => look();
  const pic = $("afs-pic"); if (ctx.kind === "image") { pic.className = "afs-pic"; pic.style.backgroundImage = "url(\"" + imgSrc(ctx.tg.path) + "\")"; } else { pic.className = "afs-pic grid"; pic.style.backgroundImage = ""; } }
/* the 4 dots */
/* the picture on the frame: drag it to move, drag a corner to tilt it, scroll to resize. The 4 dots are made once and only moved
   (rebuilding them on every mouse move is what made dragging feel sticky). Drawing waits for the next screen refresh. */
const dots = [0, 1, 2, 3].map(i => { const d = el("div", "afs-dot"); d.dataset.i = i; return d; });
let rafQ = 0, lookF = "";
function drawQuad(){ if (rafQ) return; rafQ = requestAnimationFrame(() => { rafQ = 0; paint(); }); }
function paint(){ const v = $("afs-view"), W = v.clientWidth, H = v.clientHeight;
  if (!ctx || !quad) { $("afs-svg").innerHTML = ""; $("afs-pic").style.display = "none"; dots.forEach(d => d.remove()); return; }
  const P = quad.map(([u, w]) => [u * W, w * H]);
  $("afs-svg").innerHTML = '<polygon points="' + P.map(p => p.join(",")).join(" ") + '" fill="none" stroke="#ffb020" stroke-width="1.5" stroke-dasharray="5 4"/>';
  const pic = $("afs-pic"), bw = 400, bh = Math.round(400 / (picAspect || 1.78)); pic.style.display = ""; pic.style.width = bw + "px"; pic.style.height = bh + "px"; pic.style.transform = cssPin(bw, bh, P);
  pic.style.filter = $("afs-blend").checked && ctx.kind === "image" ? lookF : ""; pic.style.opacity = drag ? ".75" : "1";
  dots.forEach((d, i) => { if (d.parentNode !== v) v.appendChild(d); d.style.left = P[i][0] + "px"; d.style.top = P[i][1] + "px"; d.classList.toggle("drag", !!drag && drag.i === i); });
  $("afs-hint").style.display = ""; $("afs-hint").textContent = fixQ ? "Drag the picture or its corners back onto the spot, then press Fix from here" : "Drag to move · pull a corner to bend it · scroll to resize";
  $("afs-s2").classList.toggle("done", !!last); }
/* the mouse position inside the frame view (0..1). Right with AssetFlow's interface zoom too (it used to be off by the zoom, so grabbing missed) */
function pt(e){ const v = $("afs-view"); if (window._afXY) { const r = window._afXY(v, e); return [r[0] / r[2], r[1] / r[3], r[2], r[3]]; }
  const b = v.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, b.width, b.height]; }
function inQuad(P, x, y){ let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function hit(u, v, W, H){ const x = u * W, y = v * H, P = quad.map(([a, b]) => [a * W, b * H]);
  const edge = Math.min(...P.map((p, i) => Math.hypot(P[(i + 1) % 4][0] - p[0], P[(i + 1) % 4][1] - p[1])));
  let best = -1, bd = Math.max(7, Math.min(22, edge * 0.3)); P.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = i; } });   // corners win close to them (less on a small picture, so it can still be moved)
  if (best >= 0) return { kind: "corner", i: best };
  if (inQuad(P, x, y)) return { kind: "move" };
  /* a small picture is hard to hit: anywhere close to it still moves it */
  const c = [0, 1].map(k => P.reduce((n, p) => n + p[k], 0) / 4), rad = Math.max(...P.map(p => Math.hypot(p[0] - c[0], p[1] - c[1])));
  return Math.hypot(x - c[0], y - c[1]) < rad + 18 ? { kind: "move" } : null; }
let drag = null;
const view = $("afs-view");
view.addEventListener("dragstart", e => e.preventDefault());
view.addEventListener("pointerdown", e => { if (busy || !ctx || !quad || e.button !== 0) return; const [u, v, W, H] = pt(e), h = hit(u, v, W, H); if (!h) return;
  drag = Object.assign(h, { u0: u, v0: v, q0: quad.map(p => p.slice()), pl0: Object.assign({}, pl) });
  try { view.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); view.style.cursor = h.kind === "corner" ? "crosshair" : "grabbing"; drawQuad(); });
view.addEventListener("pointermove", e => { const [u, v, W, H] = pt(e);
  if (!drag) { if (ctx && quad && !busy) { const h = hit(u, v, W, H); view.style.cursor = !h ? "default" : h.kind === "corner" ? "crosshair" : "grab"; } return; }
  const du = u - drag.u0, dv = v - drag.v0, cl = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  if (drag.kind === "move") { const cx = cl(drag.pl0.cx + du, -0.3, 1.3), cy = cl(drag.pl0.cy + dv, -0.3, 1.3); quad = drag.q0.map(([a, b]) => [a + cx - drag.pl0.cx, b + cy - drag.pl0.cy]); pl.cx = cx; pl.cy = cy; }
  else { quad = drag.q0.map(p => p.slice()); quad[drag.i] = [cl(drag.q0[drag.i][0] + du, -0.5, 1.5), cl(drag.q0[drag.i][1] + dv, -0.5, 1.5)]; free = true; }
  drawQuad(); });
const up = () => { if (!drag) return; drag = null; view.style.cursor = ""; saveQ(); sliders(); drawQuad(); look(); };
view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up); view.addEventListener("lostpointercapture", up);
let wheelSave = null;
view.addEventListener("wheel", e => { if (!ctx || !quad || busy) return; e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0012), c = [0, 1].map(k => quad.reduce((n, p) => n + p[k], 0) / 4);
  pl.size = Math.max(0.02, Math.min(1.5, pl.size * f)); quad = free ? quad.map(p => [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f]) : quadOf(pl); sliders(); drawQuad();
  clearTimeout(wheelSave); wheelSave = setTimeout(() => { saveQ(); look(); }, 250); }, { passive: false });
/* sliders: size, lean back, turn, spin. Moving one rebuilds the picture's shape from them (hand-pulled corners are let go) */
const SL = [["afs-size", "size", v => Math.round(v * 100) + "%"], ["afs-lean", "lean", v => Math.round(v) + "°"], ["afs-turn", "turn", v => Math.round(v) + "°"], ["afs-spin", "spin", v => Math.round(v) + "°"]];
function sliders(){ SL.forEach(([id, k, f]) => { const i = $(id); i.value = pl[k]; i.nextElementSibling.textContent = f(pl[k]); });
  const on = !free && Math.abs(pl.turn) < 0.5 && Math.abs(pl.spin) < 0.5;
  $("afs-face").classList.toggle("on", on && Math.abs(pl.lean) < 0.5); $("afs-flat").classList.toggle("on", on && Math.abs(pl.lean - 62) < 0.5);
  $("afs-wl").classList.toggle("on", !free && Math.abs(pl.turn + 48) < 0.5 && Math.abs(pl.lean) < 0.5); $("afs-wr").classList.toggle("on", !free && Math.abs(pl.turn - 48) < 0.5 && Math.abs(pl.lean) < 0.5); }
SL.forEach(([id, k, f]) => { const i = $(id); i.addEventListener("input", () => { if (!ctx) return; pl[k] = +i.value; free = false; quad = quadOf(pl); i.nextElementSibling.textContent = f(pl[k]); sliders(); drawQuad(); });
  i.addEventListener("change", () => { saveQ(); look(); }); i.addEventListener("dblclick", () => { pl[k] = PL0()[k]; free = false; quad = quadOf(pl); sliders(); drawQuad(); saveQ(); }); });
/* one-click shapes (keep where it is and how big it is) */
function shape(lean, turn){ if (!ctx || !quad) return; pl.lean = lean; pl.turn = turn; pl.spin = 0; free = false; quad = quadOf(pl); saveQ(); sliders(); drawQuad(); look(); }
/* the look in the preview: the picture takes on the brightness and contrast of the spot (the final clip also takes its colour) */
function stats(img, w, h, inside){ const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
  const D = g.getImageData(0, 0, w, h).data; let n = 0, m = 0, m2 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (D[i + 3] < 128 || (inside && !inside(x / w, y / h))) continue; const L = 0.299 * D[i] + 0.587 * D[i + 1] + 0.114 * D[i + 2]; n++; m += L; m2 += L * L; }
  if (n < 20) return null; m /= n; return [m, Math.sqrt(Math.max(1, m2 / n - m * m))]; }
let picImg = null;
function look(){ try { if (!ctx || !quad || ctx.kind !== "image") return; const fr = $("afs-fr"); if (!fr.naturalWidth) return;
    if (!picImg || picImg._p !== ctx.tg.path) { picImg = new Image(); picImg._p = ctx.tg.path; picImg.onload = () => look(); picImg.src = imgSrc(ctx.tg.path); return; } if (!picImg.naturalWidth) return;
    const B = stats(fr, 160, 90, (x, y) => inQuad(quad, x, y)), A = stats(picImg, 64, Math.max(8, Math.round(64 / (picAspect || 1.78))), null); if (!A || !B) { lookF = ""; return; }
    const tL = A[0] + (Math.max(A[0] - 60, Math.min(A[0] + 40, B[0])) - A[0]) * 0.45, gL = 1 + (Math.max(0.6, Math.min(1.25, B[1] / A[1])) - 1) * 0.35;
    lookF = "brightness(" + (tL / Math.max(1, A[0])).toFixed(3) + ") contrast(" + gL.toFixed(3) + ")"; drawQuad(); }
  catch (e) { lookF = ""; } }
$("afs-blend").checked = LS.get("afs_blend", "1") === "1"; $("afs-blend").onchange = () => { LS.set("afs_blend", $("afs-blend").checked ? "1" : "0"); drawQuad(); if (last) reapply(); };
$("afs-mb").checked = LS.get("afs_mb", "1") === "1"; $("afs-mb").onchange = () => { LS.set("afs_mb", $("afs-mb").checked ? "1" : "0"); if (last) reapply(); };
window.addEventListener("resize", () => { if (Pn.classList.contains("open")) drawQuad(); });
const sub = m => { $("afs-sub").textContent = m || ""; }, prog = f => $("afs-go").style.setProperty("--p", Math.round(f * 100) + "%");

/* the tracked corners (0..1 of the video) -> sequence pixels, per timeline frame */
function seqQuads(){ const G = geo(ctx.src, last.W, last.H, ctx.SW, ctx.SH), sig = [0, 1.2, 3][+smv()] || 0, F = smoothQ(last.fr, sig);
  return F.map(r => [0, 1, 2, 3].map(i => toSeq(G, r[i * 2], r[i * 2 + 1]))); }
async function track(a, b, ref, q, forwardOnly){
  return ask("plane", { file: ctx.src.path, a: mt(a), b: mt(b), ref: mt(ref), fps: ctx.fps / rate(), quad: q, forwardOnly: !!forwardOnly },
    m => { if (m.ev === "prog") { prog(m.f); sub("Following the surface… " + Math.round(m.f * 100) + "%" + (m.fps ? " · " + m.fps + " frames/s" : "")); } else if (m.msg) sub(m.msg); }); }
async function apply(){ const Q = seqQuads(), n = Q.length, t0 = Date.now();
  if (ctx.kind === "image") {
    const dir = path.join(path.dirname(ctx.src.path), "AssetFlow 3D"); try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const out = path.join(dir, path.basename(ctx.tg.path).replace(/\.[^.]+$/, "") + " - stuck " + Date.now().toString(36) + ".mov");
    sub("Putting the picture into the shot…");
    await ask("stickrender", { img: ctx.tg.path, W: ctx.SW, H: ctx.SH, fps: ctx.fps, quads: Q.map(q => q.flat()), out, blend: $("afs-blend").checked, bg: ctx.bg, bgq: (ctx.bgq || quad).flat(), mblur: $("afs-mb").checked }, m => { if (m.ev === "prog") { prog(m.f); sub("Putting the picture into the shot… " + Math.round(m.f * 100) + "%"); } });
    if (undo && undo.placed) { try { await callJ("afs_remove", undo.placed); } catch (e) {} }
    sub("Adding it to your timeline…"); const p = await callJ("afs_place", { path: out, t: ctx.src.t, at: ctx.r0, dur: ctx.r1 - ctx.r0 });
    /* v100: the original picture stays on (Ritsu wants to compare both) */
    undo = { placed: { t: p.track, s: p.s }, hidden: { t: ctx.tg.t, s: ctx.tg.s } };
    return "on <b>V" + (p.track + 1) + "</b> (your original picture is still on underneath, so you can compare)"; }
  /* titles / graphics: Corner Pin keyframes. Map the graphic's visible box onto the surface */
  if (!ctx.box) { sub("Finding where your title sits…");
    try { const t = Math.round(refT * ctx.fps) / ctx.fps, A = await exportAt(t, []), B = await exportAt(t, [{ t: ctx.tg.t, s: ctx.tg.s }]); const r = A && B ? await ask("diffbox", { a: A, b: B }) : null;
      ctx.box = r && r.box ? [r.box[0] * ctx.SW, r.box[1] * ctx.SH, r.box[2] * ctx.SW, r.box[3] * ctx.SH] : null; } catch (e) { ctx.box = null; }
    if (!ctx.box) ctx.box = [0, 0, ctx.SW, ctx.SH]; }
  const [x0, y0, x1, y1] = ctx.box, Gg = geo(ctx.tg, ctx.SW, ctx.SH, ctx.SW, ctx.SH), boxC = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], frame = [[0, 0], [ctx.SW, 0], [ctx.SW, ctx.SH], [0, ctx.SH]];
  const K = Q.map((q, i) => { const Hm = homog(boxC, q), c = frame.map(([x, y]) => fromSeq(Gg, ...hmap(Hm, x, y)));   // the layer's corners such that its visible box lands on the surface
    return [ctx.r0 + i / ctx.fps, c[0], c[1], c[3], c[2]]; });                                                         // Premiere's order: UL, UR, LL, LR
  let total = 0, norm = null;
  for (let i = 0; i < K.length; i += 120) { sub("Writing keyframes… " + Math.round(i / K.length * 100) + "%");
    const r = await callJ("afs_cornerpin", { t: ctx.tg.t, s: ctx.tg.s, keys: K.slice(i, i + 120), SW: ctx.SW, SH: ctx.SH, clear: i === 0, clearFrom: ctx.r0, clearTo: ctx.r1, norm: norm === null ? undefined : norm ? 1 : 0 });
    total += r.keys; norm = r.norm; if (!r.keys) throw new Error("Premiere didn't accept the Corner Pin keyframes: " + (r.err || "unknown reason")); }
  undo = { cp: { t: ctx.tg.t, s: ctx.tg.s, SW: ctx.SW, SH: ctx.SH, norm: norm ? 1 : 0 } };
  return "with Premiere's <b>Corner Pin</b> effect on <b>" + esc(ctx.tg.name) + "</b> (" + Math.round(total / 4) + " keyframes, editable)"; }
function done(where, t0){ const lost = last.fr.filter(f => !f[8]).length;
  res("afs-res", "ok", "<b>✓ Stuck!</b> It follows the surface for " + (ctx.r1 - ctx.r0).toFixed(1) + " s, " + where + ". Play it in Premiere." +
    (lost > 2 ? "<br>⚠ The surface was hard to see for " + lost + " frames there; if it slips, use <b>Slipped somewhere?</b> below." : "") +
    "<br><span style='color:#9a9a9a'>" + ((Date.now() - t0) / 1000).toFixed(1) + " s · change Steadiness to re-apply without tracking again.</span>" +
    '<div class="afs-row" style="margin-top:7px"><button class="afs-btn" id="afs-undo">↶ Undo</button></div>');
  $("afs-undo").onclick = doUndo; $("afs-fix").style.display = ""; $("afs-s3").classList.add("done"); $("afs-s2").classList.add("done"); }
$("afs-go").onclick = async () => { if (busy) return; if (!ctx) return res("afs-res", "err", "Pick the clips first (step 1).");
  busy = true; const go = $("afs-go"); go.disabled = true; res("afs-res", "", ""); prog(0); const t0 = Date.now();
  try { go.textContent = "Following the surface…"; ctx.bgq = quad.map(p => p.slice()); const T2 = await track(ctx.r0, ctx.r1, refT, quad); last = T2; ctx.box = null;
    go.textContent = "Putting it in…"; const where = await apply(); done(where, t0); blog("stuck " + last.fr.length + " frames"); }
  catch (e) { res("afs-res", "err", "<b>Couldn't stick it</b><br>" + esc(e.message)); blog("stick failed: " + e.message); }
  finally { busy = false; go.disabled = false; go.textContent = "📌 Stick it"; prog(0); sub(""); } };
async function reapply(){ if (busy || !last) return; busy = true; try { const t0 = Date.now(); const where = await apply(); done(where, t0); } catch (e) { res("afs-res", "err", esc(e.message)); } finally { busy = false; sub(""); prog(0); } }
/* fix: load the frame under the playhead with where the surface was tracked, drag, re-follow from there on */
$("afs-fixload").onclick = async () => { if (!last || busy) return; try { const r = await callJ("afk_sel"); fixT = Math.min(ctx.r1 - 1 / ctx.fps, Math.max(ctx.r0, r.ph));
    const k = Math.max(0, Math.min(last.fr.length - 1, Math.round((fixT - ctx.r0) * ctx.fps))), row = last.fr[k]; fixQ = [0, 1, 2, 3].map(i => [row[i * 2], row[i * 2 + 1]]);
    await showFrame(fixT, fixQ); $("afs-fixgo").disabled = false; } catch (e) { res("afs-res", "err", esc(e.message)); } };
$("afs-fixgo").onclick = async () => { if (!last || busy || fixT == null) return; busy = true; const go = $("afs-fixgo"); go.disabled = true; const t0 = Date.now();
  try { const k0 = Math.max(0, Math.min(last.fr.length - 1, Math.round((fixT - ctx.r0) * ctx.fps)));
    const T2 = await track(fixT, ctx.r1, fixT, quad, true); const N = T2.fr.length;
    for (let i = 0; i < N && k0 + i < last.fr.length; i++) last.fr[k0 + i] = T2.fr[i];   // from the fixed frame on: the new track
    for (let j = 1; j <= 6 && k0 - j >= 0; j++) { const a = last.fr[k0 - j], b = last.fr[k0], w = (7 - j) / 7 * 0.5; last.fr[k0 - j] = a.map((v, z) => z < 8 ? v * (1 - w) + b[z] * w : v); }   // ease into the fix
    fixQ = null; fixT = null; const where = await apply(); done(where, t0); }
  catch (e) { res("afs-res", "err", esc(e.message)); } finally { busy = false; sub(""); prog(0); } };
async function doUndo(){ if (!undo) return; try {
    if (undo.placed) await callJ("afs_remove", undo.placed);
    if (undo.hidden) await callJ("afs_enable", Object.assign({ on: true }, undo.hidden));
    if (undo.cp) await callJ("afs_cpreset", undo.cp);
    undo = null; res("afs-res", "info", "↶ Undone: back to how it was."); $("afs-fix").style.display = "none"; } catch (e) { res("afs-res", "err", esc(e.message)); } }

/* ======================= 🎥 3D PHOTO ======================= */
const MOVES = [["push", "Push in", "moves toward it"], ["pull", "Pull out", "moves away"], ["orbit", "Orbit", "slides around it"], ["rise", "Rise", "camera floats up"], ["drift", "Drift", "slow and dreamy"]];
let pmove = LS.get("afs_move", "push"), psel = null, pundo = null, pbusy = false;
$("afs-moves").innerHTML = MOVES.map(([k, n, d]) => '<button data-v="' + k + '"><b>' + n + "</b><small>" + d + "</small></button>").join("");
const drawMoves = () => $("afs-moves").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === pmove));
$("afs-moves").querySelectorAll("button").forEach(b => b.onclick = () => { pmove = b.dataset.v; LS.set("afs_move", pmove); drawMoves(); }); drawMoves();
const strv = seg("afs-str", "afs_str", "1"), lenv = seg("afs-len", "afs_len", "0");
$("afs-puse").onclick = async () => { if (pbusy) return; res("afs-pres", "", ""); try {
    const r = await callJ("afk_sel"), C = r.clips.filter(c => IMG.test(c.path || "") || VID.test(c.path || ""));
    if (!C.length) throw new Error("Click a picture or video clip in your timeline first.");
    const onPh = C.filter(c => r.ph >= c.s && r.ph < c.e).sort((a, b) => b.t - a.t), c = onPh[0] || C.sort((a, b) => b.t - a.t)[0], isImg = IMG.test(c.path);
    const ph = r.ph >= c.s && r.ph < c.e ? r.ph : c.s, sp = c.speed > 0 ? c.speed : 1;
    psel = { c, isImg, t: isImg ? 0 : c.in * sp + (ph - c.s) * sp, at: isImg ? c.s : ph, clipDur: isImg ? c.e - c.s : 4, fps: r.fps, SW: r.W, SH: r.H };
    $("afs-pinfo").innerHTML = "✓ <b>" + esc(c.name) + "</b>" + (isImg ? " (picture)" : " · the frame at " + ph.toFixed(2) + " s");
    $("afs-p1").classList.add("done"); $("afs-pview").style.display = "";
    if (isImg) $("afs-pimg").src = imgSrc(c.path);
    else { const f = path.join(WORK, "p3d_" + (Date.now() % 2) + ".jpg"); await ask("frame", { file: c.path, t: psel.t, out: f }); $("afs-pimg").src = imgSrc(f); } }
  catch (e) { res("afs-pres", "err", esc(e.message)); } };
$("afs-pgo").onclick = async () => { if (pbusy) return; if (!psel) return res("afs-pres", "err", "Pick a picture first (step 1).");
  pbusy = true; const go = $("afs-pgo"); go.disabled = true; res("afs-pres", "", ""); const t0 = Date.now();
  const P = m => { if (m.ev === "prog") { go.style.setProperty("--p", Math.round(m.f * 100) + "%"); $("afs-psub").textContent = "Rendering… " + Math.round(m.f * 100) + "%"; } else if (m.msg) $("afs-psub").textContent = m.msg; };
  try { const L = +lenv(), dur = L > 0 ? L : (psel.isImg ? Math.max(1, Math.min(20, psel.clipDur)) : 4), c = psel.c;
    const dir = path.join(path.dirname(c.path), "AssetFlow 3D"); try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const out = path.join(dir, path.basename(c.path).replace(/\.[^.]+$/, "") + " - 3D " + pmove + " " + Date.now().toString(36) + ".mp4");
    go.textContent = "Making it 3D…";
    await ask("photo3d", Object.assign(psel.isImg ? { img: c.path } : { file: c.path, t: psel.t }, { W: psel.SW, H: psel.SH, fps: psel.fps, dur, move: pmove, strength: +strv(), out }), P);
    $("afs-psub").textContent = "Adding it to your timeline…";
    const p = await callJ("afs_place", { path: out, t: c.t, at: psel.at, dur });
    pundo = { t: p.track, s: p.s };
    res("afs-pres", "ok", "<b>✓ Made it 3D!</b> It's on <b>V" + (p.track + 1) + "</b>, " + dur.toFixed(1) + " s, right above your clip. Play it in Premiere." +
      "<br><span style='color:#9a9a9a'>" + ((Date.now() - t0) / 1000).toFixed(1) + " s · try another move and press Make 3D again (Undo takes this one away).</span>" +
      '<div class="afs-row" style="margin-top:7px"><button class="afs-btn" id="afs-pundo">↶ Undo</button></div>');
    $("afs-pundo").onclick = async () => { try { if (pundo) await callJ("afs_remove", pundo); pundo = null; res("afs-pres", "info", "↶ Undone: the 3D clip is off your timeline (the file stays in the AssetFlow 3D folder)."); } catch (e) { res("afs-pres", "err", esc(e.message)); } }; }
  catch (e) { res("afs-pres", "err", "<b>Couldn't make it</b><br>" + esc(e.message)); blog("3d photo failed: " + e.message); }
  finally { pbusy = false; go.disabled = false; go.textContent = "🎥 Make 3D"; go.style.setProperty("--p", "0%"); $("afs-psub").textContent = ""; } };

/* ---------- setup + sidebar ---------- */
function refresh(){ const ok = !!(T() && T().ready && T().ready()); $("afs-setup").style.display = ok ? "none" : ""; $("afs-stick").style.opacity = $("afs-photo").style.opacity = ok ? "" : ".45";
  $("afs-stick").style.pointerEvents = $("afs-photo").style.pointerEvents = ok ? "" : "none"; if (ok) drawModes(); }
$("afs-inst").onclick = async () => { const b = $("afs-inst"); if (b.disabled || !T()) return; b.disabled = true;
  try { await T().setup((f, m) => { b.style.setProperty("--p", Math.round(f * 100) + "%"); $("afs-isub").textContent = m; }); refresh(); }
  catch (e) { $("afs-isub").innerHTML = '<span style="color:#ff7b7b">' + esc(e.message) + "</span>"; } finally { b.disabled = false; } };
/* two pages in the sidebar, each with one job: 📌 Stick it (Motion) and 🎥 3D photo (Pictures). Same engine underneath. */
let hidGrid = false;
const OTHER = ["freesound-panel", "downloader-panel", "timestamp-panel", "markers-panel", "versioning-panel", "settings-panel", "afx-qc", "afl-panel", "afv-panel", "afk-panel", "aft-panel", "afa-panel", "afe-panel", "afp-panel", "afz-panel", "afi-panel", "afw-panel", "afr-panel"];
function setOpen(m, nav){ const gw = document.getElementById("grid-wrap");
  if (m) { OTHER.forEach(x => { const e = document.getElementById(x); e && e.classList.remove("open"); });
    const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
    if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
    mode = m; LS.set("afs_mode", mode); $("afs-ttl").textContent = m === "stick" ? "📌 Stick it" : "🎥 3D photo";
    $("afs-lead").textContent = m === "stick" ? "Put a picture or title on the ground or a wall in your gameplay; it stays there while the camera moves." : "A still picture gets a camera move with real depth.";
    document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); Pn.classList.add("open"); refresh(); drawModes(); setTimeout(drawQuad, 30); }
  else if (Pn.classList.contains("open")) { Pn.classList.remove("open"); if (hidGrid && gw) { gw.style.display = ""; hidGrid = false; } } }
function install(){
  const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afe-nav") || document.getElementById("afa-nav"); if (!side || !gw || !after) return false; if (document.getElementById("afs-nav")) return true;
  const mk = (id, emo, name, m) => { const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="' + name + '">' + emo + '</span> <span class="cat-label">' + name + "</span>"); nav.id = id; nav.dataset.cat = "__" + id + "__"; nav.dataset.tooltip = name;
    nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); setOpen(m, nav); }, true); return nav; };
  const a = mk("afs-nav", "📌", "Stick it", "stick"), b = mk("afs3-nav", "🎥", "3D photo", "photo");
  after.parentNode.insertBefore(a, after.nextSibling); a.parentNode.insertBefore(b, a.nextSibling); gw.parentNode.insertBefore(Pn, gw.nextSibling);
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && it !== a && it !== b) setOpen(null); }, true);
  try { window._afLayout && window._afLayout.arrange(); } catch (e) {}
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
window._afStick = { homog, hmap, cssPin, geo, toSeq, fromSeq };
})();
