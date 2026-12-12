/* AssetFlow: three small pages that each do one job fast (each has its own place in the sidebar)
   📋 Paste (Edit): images, screenshots, GIFs, image links, files, colours, text -> straight onto the timeline at the playhead (Ctrl+Shift+V in Premiere; you can pick another key).
   🔍 Zoom (Motion): draw a box on the frame -> a smooth camera zoom there (Easing feels, motion blur), as its own Transform effect.
   🖼 Cut out & upscale (Pictures): remove the background or upscale 4x (Real-ESRGAN, like Upscayl) on your PC.
   Also the search for everything (sidebar 🔎 or Ctrl+Space in Premiere) and the little helper that listens for the shortcuts. */
(function(){
"use strict";
let fs, path, cp, os, https, http; try { fs = require("fs"); path = require("path"); cp = require("child_process"); os = require("os"); https = require("https"); http = require("http"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const blog = m => { try { window._afBootLog && _afBootLog("Quick: " + m); } catch (e) {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const jsx = (code, ms) => new Promise(r => { let done = false; const t = setTimeout(() => { if (!done) { done = true; r("EvalScript error. Premiere didn't answer"); } }, ms || 300000);
  try { cs ? cs.evalScript(code, v => { if (!done) { done = true; clearTimeout(t); r(v); } }) : (done = true, clearTimeout(t), r("")); } catch (e) { done = true; clearTimeout(t); r(""); } });
function extDir(){ try { const raw = (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath("extension")) || (cs && cs.getSystemPath("extension")) || "";
    if (raw) { const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } } catch (e) {} return ""; }
let ready = null;
function host(){ if (!ready) { const f = n => JSON.stringify(path.join(extDir(), "js", n).replace(/\\/g, "/"));
    ready = jsx("$.evalFile(" + f("af_track.jsx") + "); $.evalFile(" + f("af_anim.jsx") + "); $.evalFile(" + f("af_stick.jsx") + "); $.evalFile(" + f("af_quick.jsx") + ")").then(r => { if (!/afq ok/.test(r || "")) ready = null; return r; }); } return ready; }
async function callJ(fn, arg){ let h = await host(); if (!/afq ok/.test(h || "")) { ready = null; h = await host(); }
  if (!/afq ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper (" + String(h || "no answer").slice(0, 100) + ")");
  const code = fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")"; let r = await jsx(code);
  if (/EvalScript error|is not a function|is undefined/.test(r || "")) { ready = null; await host(); r = await jsx(code); }
  let o; try { o = JSON.parse(r); } catch (e) { throw new Error("Premiere answered: " + String(r).slice(0, 120)); } if (o && o.error) throw new Error(o.error); return o; }
const T = () => window._afTrack;
const AF = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "AssetFlow"), WORK = path.join(AF, "voice", "track");
const IMG = /\.(png|jpe?g|bmp|tiff?|gif|psd|tga)$/i, CONV = /\.(webp|avif|heic|jfif|ico)$/i, VID = /\.(mp4|mov|mkv|avi|mxf|m4v|webm|ts|mts|wmv|flv)$/i, AUD = /\.(wav|mp3|aac|m4a|flac|ogg|aif|aiff|wma)$/i;
const fileUrl = f => "file:///" + String(f).replace(/\\/g, "/") + "?v=" + Date.now();
const stamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const ffmpeg = () => { for (const p of [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")]) { try { if (fs.existsSync(p)) return p; } catch (e) {} } return "ffmpeg"; };
const run = (exe, args, ms) => new Promise((ok, bad) => { let out = "", err = ""; const p = cp.spawn(exe, args, { windowsHide: true }); const t = setTimeout(() => { try { p.kill(); } catch (e) {} bad(new Error("took too long")); }, ms || 30000);
  p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d); p.on("error", e => { clearTimeout(t); bad(e); }); p.on("close", c => { clearTimeout(t); c === 0 ? ok(out) : bad(new Error((err || out).trim().slice(-300) || "exit " + c)); }); });
/* easing curves for zooms (same as the Easing tab) */
const bez = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
const ease = (c, u) => { if (u <= 0) return 0; if (u >= 1) return 1; let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (bez(c[0], c[2], m) < u) lo = m; else hi = m; } return bez(c[1], c[3], (lo + hi) / 2); };
const FEELS = { smooth: [0.65, 0, 0.35, 1], snappy: [0.16, 1, 0.3, 1], soft: [0.22, 1, 0.36, 1], steady: [0, 0, 1, 1] };

/* ---------- page ---------- */
document.head.appendChild(el("style", null,
  ".afq-page{display:none;flex-direction:column;flex:1 1 auto;width:100%;min-width:0;min-height:0;overflow-y:auto;background:linear-gradient(180deg,rgba(32,32,32,.68) 0,rgba(20,20,20,.8) 100%);border-radius:var(--r,10px);border:1px solid rgba(255,255,255,.09);position:relative;z-index:2;outline:none}" +
  ".afq-page.open{display:flex}.afq-wrap{padding:12px;display:flex;flex-direction:column;gap:10px}.afq-h{font-size:14px;font-weight:600;color:#eee}" +
  ".afq-card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:7px}" +
  ".afq-t{font-size:12.5px;font-weight:600;color:#eee}.afq-p{font-size:11px;color:#9a9a9a;line-height:1.45}.afq-p b{color:#ddd;font-weight:500}.afq-k{display:inline-block;border:1px solid rgba(255,255,255,.25);border-bottom-width:2px;border-radius:4px;padding:0 4px;font:10.5px ui-monospace,Consolas,monospace;color:#ddd}" +
  ".afq-go{--p:0%;border:0;border-radius:9px;color:#fff;font-size:12.5px;font-weight:600;padding:10px;cursor:pointer;background:linear-gradient(90deg,rgba(255,255,255,.22) var(--p),transparent var(--p)),var(--accent,#0a84ff);flex:1}.afq-go:disabled{opacity:.5;cursor:default}" +
  ".afq-btn{border:1px solid rgba(255,255,255,.16);border-radius:8px;background:rgba(255,255,255,.05);color:#ddd;font-size:11.5px;padding:7px 10px;cursor:pointer}.afq-btn:hover:not(:disabled){border-color:rgba(255,255,255,.35)}.afq-btn:disabled{opacity:.4;cursor:default}" +
  ".afq-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.afq-lbl{font-size:10.5px;color:#999;min-width:44px}" +
  ".afq-h2{font-weight:600;font-size:12.5px;margin-bottom:2px}.afq-more{margin-top:6px}.afq-more>summary{cursor:pointer;font-size:11px;color:#9a9a9a}.afq-more .afez-body{display:flex;flex-direction:column;gap:6px;padding-top:6px}" +
  ".afq-seg{display:flex;flex-wrap:wrap;gap:3px}.afq-seg button{border:1px solid rgba(255,255,255,.12);background:transparent;color:#bbb;font-size:11px;padding:4px 9px;border-radius:13px;cursor:pointer}.afq-seg button.on{background:var(--accent,#0a84ff);border-color:var(--accent,#0a84ff);color:#fff}" +
  ".afq-res{font-size:11.5px;line-height:1.5;border-radius:8px;padding:8px 10px;display:none}.afq-res.show{display:block}.afq-res.ok{background:rgba(52,199,89,.09);border:1px solid rgba(52,199,89,.28);color:#d6f5df}.afq-res.err{background:rgba(255,90,90,.08);border:1px solid rgba(255,90,90,.28);color:#ffd0d0}.afq-res.info{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:#ccc}" +
  ".afq-res button{margin-top:6px}.afq-sub{font-size:10.5px;color:#999;min-height:13px}" +
  ".afq-view{position:relative;width:100%;aspect-ratio:16/9;background:#0b0d12;border-radius:8px;overflow:hidden;user-select:none;touch-action:none;cursor:crosshair}.afq-view img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;transform-origin:0 0}" +
  ".afq-box{position:absolute;border:2px solid #ffb020;pointer-events:none;border-radius:2px}.afq-dim{position:absolute;inset:0;background:rgba(0,0,0,.45);pointer-events:none}.afq-zb2{position:absolute;border:1.5px dashed rgba(255,255,255,.75);pointer-events:none;border-radius:2px}" +
  ".afq-box b,.afq-zb2 b{position:absolute;left:3px;top:2px;font:700 11px system-ui;color:#000;background:#ffb020;border-radius:8px;padding:0 5px;line-height:15px}.afq-zb2 b{background:#fff}.afq-spot.on{border-color:#ffb020;color:#ffb020}" +
  ".afq-box i{position:absolute;width:10px;height:10px;background:#ffb020;border:2px solid #fff;border-radius:50%;margin:-6px 0 0 -6px}" +
  ".afq-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:14px;font-size:11.5px;color:#999;pointer-events:none}.afq-hint{position:absolute;left:8px;right:8px;bottom:7px;font-size:10.5px;color:#fff;background:rgba(0,0,0,.6);padding:3px 8px;border-radius:6px;text-align:center;pointer-events:none}" +
  ".afq-opt{display:flex;align-items:center;gap:6px;font-size:11px;color:#ccc;cursor:pointer}.afq-view>*{pointer-events:none}" +
  ".afq-sel{background:#262626;color:#ddd;border:1px solid rgba(255,255,255,.16);border-radius:7px;font-size:11.5px;padding:4px 6px;min-width:150px}" +
  ".afq-lead{font-size:11.5px;color:#a8a8a8;line-height:1.5;margin-top:-4px}.afq-kinds{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:10.5px;color:#9a9a9a}.afq-kinds span:before{content:'✓ ';color:#5bd17f}" +
  ".afq-rec{display:flex;flex-direction:column;gap:4px}.afq-ri{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:8px;background:rgba(255,255,255,.03)}.afq-ri img,.afq-ri .ic{width:34px;height:24px;object-fit:contain;border-radius:4px;background:#0b0d12;flex:none;display:flex;align-items:center;justify-content:center;font-size:12px}" +
  ".afq-ri .nm{flex:1;min-width:0;font-size:11px;color:#ccc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.afq-ri button{flex:none;padding:3px 8px;font-size:10.5px}.afq-empty2{font-size:10.5px;color:#777}" +
  ".afq-ba{display:grid;grid-template-columns:1fr 1fr;gap:6px}.afq-ba figure{margin:0;display:flex;flex-direction:column;gap:3px}.afq-ba img{width:100%;aspect-ratio:4/3;object-fit:contain;border-radius:6px;background:repeating-conic-gradient(#2a2a2a 0 25%,#1d1d1d 0 50%) 0 0/14px 14px}.afq-ba figcaption{font-size:10px;color:#888;text-align:center}"));
const K = k => k.split("+").map(x => '<span class="afq-k">' + x + "</span>").join("+");
/* the shortcuts you can pick (stored as "paste=…;cmd=…") */
const PASTE_KEYS = [["Ctrl+V", "Ctrl+V (smart)"], ["Ctrl+Shift+V", "Ctrl+Shift+V"], ["Alt+Shift+V", "Alt+Shift+V"]], CMD_KEYS = [["Ctrl+Space", "Ctrl+Space"], ["Ctrl+Shift+Space", "Ctrl+Shift+Space"], ["Alt+Space", "Alt+Space"]];
const keyOf = n => { const m = new RegExp("(^|;)" + n + "=([^;]*)").exec(LS.get("afq_keymap3", "paste=Ctrl+V;cmd=Ctrl+Space")); return m ? m[2] : ""; };
const opts = (L, v) => L.map(([k, t]) => '<option value="' + k + '"' + (k === v ? " selected" : "") + ">" + t + "</option>").join("") + '<option value=""' + (v ? "" : " selected") + ">Off</option>";
const PP = el("div", "afq-page", '<div class="afq-wrap"><div class="afq-h">📋 Paste</div><div class="afq-lead">Copy something anywhere, then press <span id="afq-pk">' + K(keyOf("paste") || "the button") + '</span> in Premiere. It goes on the timeline at the playhead, above your clips.</div>' +
  '<div class="afq-card"><button class="afq-go" id="afq-paste">📋 Paste from clipboard</button><div class="afq-res" id="afq-pres"></div>' +
  '<div class="afq-kinds"><span>Screenshots &amp; pictures</span><span>Files from Explorer</span><span>GIF &amp; image links</span><span>Videos &amp; sounds</span><span>Text (as a title)</span><span>Colours (#ff3366)</span></div></div>' +
  '<div class="afq-card"><div class="afq-t">Pasted lately</div><div class="afq-rec" id="afq-rec"></div></div>' +
  '<div class="afq-card"><div class="afq-t">Shortcuts</div><div class="afq-p">They work while Premiere is the window in front.</div>' +
  '<div class="afq-row"><span class="afq-lbl" style="min-width:58px">Paste</span><select class="afq-sel" id="afq-kp">' + opts(PASTE_KEYS, keyOf("paste")) + '</select></div>' +
  '<div class="afq-row"><span class="afq-lbl" style="min-width:58px">Search</span><select class="afq-sel" id="afq-kc">' + opts(CMD_KEYS, keyOf("cmd")) + '</select></div>' +
  '<div class="afq-p" id="afq-knote"></div><input type="checkbox" id="afq-keys" checked style="display:none"><span class="afq-sub" id="afq-ksub"></span></div></div>');
const PZ = el("div", "afq-page", '<div class="afq-wrap"><div class="afq-h">🔍 Zoom</div><div class="afq-lead">A smooth camera zoom onto anything in the shot. Add more spots to fly from one to the next (great for maps).</div>' +
  '<div class="afq-card"><div class="afq-p"><b>1.</b> Click your clip in the timeline and put the playhead where the zoom starts. <b>2.</b> Load the frame. <b>3.</b> Drag a box around what to zoom into. <b>+ Add a spot</b> for a path (world → region → battle).</div>' +
  '<div class="afq-row"><button class="afq-btn" id="afq-zload">Load frame</button></div>' +
  '<div class="afq-view" id="afq-zview"><img id="afq-zimg" alt="" draggable="false"><div class="afq-dim" id="afq-zdim" style="display:none"></div><div class="afq-box" id="afq-zbox" style="display:none"><i style="left:0;top:0"></i><i style="left:100%;top:0"></i><i style="left:100%;top:100%"></i><i style="left:0;top:100%"></i></div><div class="afq-empty" id="afq-zempty">Load a frame first</div><div class="afq-hint" id="afq-zhint" style="display:none">Drag a box around what to zoom into · drag the box to move it · drag a corner to resize</div></div>' +
  '<div class="afq-row" id="afq-zspots"></div><div class="afq-p" id="afq-ztip" style="display:none"></div></div>' +
  '<div class="afq-card"><div class="afq-row"><span class="afq-lbl">Zoom</span><div class="afq-seg" id="afq-zmode"><button data-v="back">Back out at the end</button><button data-v="stay">Stay at the last spot</button></div></div>' +
  '<div class="afq-row" id="afq-zholdrow"><span class="afq-lbl">Hold</span><div class="afq-seg" id="afq-zhold"><button data-v="0.5">0.5 s</button><button data-v="1">1 s</button><button data-v="2">2 s</button><button data-v="4">4 s</button></div></div>' +
  '<div class="afq-row"><span class="afq-lbl">Speed</span><div class="afq-seg" id="afq-zspd"><button data-v="0.25">Fast</button><button data-v="0.45">Normal</button><button data-v="0.9">Slow</button></div></div>' +
  '<div class="afq-row"><span class="afq-lbl">Feel</span><div class="afq-seg" id="afq-zfeel"><button data-v="smooth">Smooth</button><button data-v="snappy">Snappy</button><button data-v="soft">Soft stop</button><button data-v="steady">Steady</button></div></div>' +
  '<label class="afq-opt"><input type="checkbox" id="afq-zblur"> Motion blur</label>' +
  '<div class="afq-row"><button class="afq-btn" id="afq-zprev" title="Play it here first">▶ Preview</button><button class="afq-go" id="afq-zgo">🔍 Zoom here</button></div><div class="afq-res" id="afq-zres"></div></div></div>');
const PI = el("div", "afq-page", '<div class="afq-wrap"><div class="afq-h">🖼 Cut out &amp; upscale</div><div class="afq-lead">Click a clip in the timeline: a <b>picture</b>, a <b>meme</b> or a <b>video</b>. Runs on your PC, no uploads.</div>' +
  '<div class="afq-card"><div class="afq-row"><button class="afq-go" id="afq-up" data-op="up">⤢ Upscale</button><button class="afq-go" id="afq-cut" data-op="cut">✂ Remove background</button></div>' +
  '<div class="afq-row"><button class="afq-btn" id="afq-both" data-op="both">Both at once</button><span class="afq-sub" id="afq-isub"></span></div><div class="afq-res" id="afq-ires"></div>' +
  '<details class="afez-more afq-more" id="afq-upmore"><summary>Upscale options</summary><div class="afez-body">' +
  '<div class="afq-row"><span class="afq-lbl">Looks like</span><div class="afq-seg" id="afq-ukind"><button data-v="auto">Auto</button><button data-v="photo">Real footage</button><button data-v="cartoon">Cartoon / drawing</button></div></div>' +
  '<div class="afq-row"><span class="afq-lbl">Size</span><div class="afq-seg" id="afq-uscale"><button data-v="0">Auto</button><button data-v="2">2×</button><button data-v="4">4×</button></div></div>' +
  '<div class="afq-row"><span class="afq-lbl">Video</span><div class="afq-seg" id="afq-uvid"><button data-v="clip">Whole clip</button><button data-v="frame">Just the frame at the playhead</button></div></div>' +
  '<div class="afq-p">Auto size: pictures get 4× (up to 8000 px), videos get just big enough to fill your sequence (up to 4K). Same AI as Upscayl.</div></div></details>' +
  '<div class="afq-row"><button class="afq-btn" id="afq-card">▢ Make it a card</button><label class="afq-opt"><input type="checkbox" id="afq-cardb"> white border</label><span class="afq-p">rounded corners + soft shadow, for screenshots (then add a 3D move in Animate)</span></div>' +
  '<div class="afq-ba" id="afq-ba" style="display:none"><figure><img id="afq-bai" alt=""><figcaption>Before</figcaption></figure><figure><img id="afq-bao" alt=""><figcaption>After</figcaption></figure></div></div>' +
  '<div class="afq-card" id="afq-slowcard"><div class="afq-h2">🐢 Smooth slow-mo</div><div class="afq-p">Click a video clip. The AI draws the missing frames, so it’s smoother than Premiere’s Optical Flow.</div>' +
  '<div class="afq-row"><span class="afq-lbl">Slower</span><div class="afq-seg" id="afq-sslow"><button data-v="2">2×</button><button data-v="4">4×</button><button data-v="8">8×</button></div><button class="afq-go" id="afq-slow">🐢 Make slow-mo</button></div>' +
  '<div class="afq-row"><span class="afq-sub" id="afq-ssub"></span></div><div class="afq-res" id="afq-sres"></div>' +
  '<details class="afez-more afq-more" id="afq-slowmore"><summary>Slow-mo options</summary><div class="afez-body">' +
  '<div class="afq-row"><span class="afq-lbl">Quality</span><div class="afq-seg" id="afq-squal"><button data-v="best">Best</button><button data-v="fast">Faster</button></div></div>' +
  '<label class="afq-opt"><input type="checkbox" id="afq-scuts"> Don\'t blend across cuts (keeps hard cuts clean)</label>' +
  '<div class="afq-p">The slow clip goes on the track above and is longer than the original, so it covers what comes after it: trim it to taste. The sound stays as it was.</div></div></details></div>' +
  '<div class="afq-card"><div class="afq-p">New files are saved next to the original and go on the track above; the original stays on underneath so you can compare (Undo takes the new one off). Upscaled pictures and clips are placed smaller, so they look the same size, just sharper.</div></div></div>');
[[PP, "afp-panel"], [PZ, "afz-panel"], [PI, "afi-panel"]].forEach(([P, id]) => { P.id = id; ["keydown", "keyup", "contextmenu"].forEach(t => P.addEventListener(t, e => e.stopPropagation())); });
const $ = id => PP.querySelector("#" + id) || PZ.querySelector("#" + id) || PI.querySelector("#" + id);
function res(id, kind, html){ const r = $(id); r.className = "afq-res" + (html ? " show " + kind : ""); r.innerHTML = html || ""; }
function seg(id, key, def, on){ const box = $(id); let v = LS.get(key, def); const draw = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  box.querySelectorAll("button").forEach(b => b.onclick = () => { v = b.dataset.v; LS.set(key, v); draw(); on && on(v); }); draw(); return () => v; }
let viaHelper = 0;   // a search from the Ctrl+Space window: show the result there too (the panel may be hidden behind Premiere)
function toast(msg, kind){ if (Date.now() < viaHelper && hk && hk.palette) { viaHelper = 0; try { hk.stdin.write("toast " + (kind === "err" ? "err" : "ok") + "\t" + String(msg).replace(/[\t\r\n]+/g, " ") + "\n"); } catch (e) {} } try { const d = document.getElementById("afq-toast") || el("div"); d.id = "afq-toast";
    d.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:92%;z-index:99999;padding:8px 12px;border-radius:9px;font-size:12px;box-shadow:0 6px 24px rgba(0,0,0,.5);" + (kind === "err" ? "background:#3a1414;color:#ffd0d0;border:1px solid #803030" : "background:#14301e;color:#d6f5df;border:1px solid #2e7a48");
    d.textContent = msg; document.body.appendChild(d); clearTimeout(d._t); d._t = setTimeout(() => d.remove(), 4500); } catch (e) {} }

/* ======================= 📋 PASTE ANYTHING ======================= */
function clipPs(){ const f = path.join(extDir(), "af_clip.ps1"); return f; }
async function readClipboard(outPng){
  if (window.__afFakeClip) return window.__afFakeClip(outPng);   // tests
  const fast = await helperClip(outPng); if (fast && fast.kind !== "error") return fast;   // the helper that's already running: instant
  const o = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-File", clipPs(), "-Out", outPng], 20000);
  try { return JSON.parse(o.trim().split(/\r?\n/).pop()); } catch (e) { throw new Error("Couldn't read the clipboard (" + o.slice(0, 120) + ")"); } }
function download(url, dir, base, hops){ return new Promise((ok, bad) => {
  if (window.__afFakeGet) return window.__afFakeGet(url, dir, base).then(ok, bad);
  if ((hops || 0) > 5) return bad(new Error("too many redirects"));
  const lib = /^https:/i.test(url) ? https : http, req = lib.get(url, { headers: { "User-Agent": "Mozilla/5.0 AssetFlow", "Accept": "image/*,video/*,*/*" }, timeout: 20000 }, r => {
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return download(new URL(r.headers.location, url).href, dir, base, (hops || 0) + 1).then(ok, bad); }
    if (r.statusCode !== 200) { r.resume(); return bad(new Error("the link answered " + r.statusCode)); }
    const ct = String(r.headers["content-type"] || ""), ext = /png/.test(ct) ? ".png" : /jpe?g/.test(ct) ? ".jpg" : /gif/.test(ct) ? ".gif" : /webp/.test(ct) ? ".webp" : /avif/.test(ct) ? ".avif" : /svg/.test(ct) ? ".svg" : /mp4/.test(ct) ? ".mp4" : /webm/.test(ct) ? ".webm" : (path.extname(new URL(url).pathname).toLowerCase() || "");
    if (!ext || /html|json|text\/plain/.test(ct)) { r.resume(); return bad(new Error("that link isn't a picture or video")); }
    const out = path.join(dir, base + ext), w = fs.createWriteStream(out); let got = 0;
    r.on("data", d => { got += d.length; if (got > 200e6) { req.destroy(); bad(new Error("too big")); } }); r.pipe(w); w.on("finish", () => ok(out)); w.on("error", bad); });
  req.on("timeout", () => req.destroy(new Error("the link took too long"))); req.on("error", bad); }); }
async function toPng(file){ if (!CONV.test(file) && !/\.svg$/i.test(file)) return file; const out = file.replace(/\.[^.]+$/, "") + ".png";
  if (/\.svg$/i.test(file)) { await canvasPng(out, (c, g) => new Promise(r => { const im = new Image(); im.onload = () => { c.width = Math.max(64, im.naturalWidth || 1024) * 2; c.height = Math.max(64, im.naturalHeight || 1024) * 2; g.drawImage(im, 0, 0, c.width, c.height); r(); }; im.onerror = r; im.src = fileUrl(file); })); return out; }
  await run(ffmpeg(), ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-frames:v", "1", out], 30000); return out; }
async function canvasPng(out, draw){ const c = document.createElement("canvas"), g = c.getContext("2d"); await draw(c, g);
  fs.writeFileSync(out, Buffer.from(c.toDataURL("image/png").split(",")[1], "base64")); return out; }
const COLOR = /^\s*(#[0-9a-f]{3}([0-9a-f]{3})?([0-9a-f]{2})?|rgba?\([^)]*\)|hsla?\([^)]*\))\s*$/i;
async function textPng(text, out){ return canvasPng(out, (c, g) => { const px = text.length < 4 && /\p{Extended_Pictographic}/u.test(text) ? 400 : 96, font = "800 " + px + "px 'Segoe UI', Inter, Arial, sans-serif";
  g.font = font; const words = text.trim().split(/\s+/), lines = []; let cur = "";
  for (const w of words) { const t = cur ? cur + " " + w : w; if (g.measureText(t).width > 1600 && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur);
  const W = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + 60, H = Math.ceil(lines.length * px * 1.2) + 60; c.width = W; c.height = H;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = px * 0.12; g.strokeStyle = "rgba(0,0,0,.9)"; g.fillStyle = "#fff";
  lines.forEach((l, i) => { const y = 30 + px * 0.6 + i * px * 1.2; g.strokeText(l, W / 2, y); g.fillText(l, W / 2, y); }); }); }
async function imgSize(file){ return new Promise(r => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight]); im.onerror = () => r(null); im.src = fileUrl(file); setTimeout(() => r(null), 4000); }); }
let pundo = null, pbusy = false;
async function paste(pre){ if (pbusy) return; pbusy = true; const b = $("afq-paste"); b.disabled = true; res("afq-pres", "", ""); const t0 = Date.now();
  try { const info = await callJ("afq_info"); const dir = path.join(info.proj && /\.prproj$/i.test(info.proj) ? path.dirname(info.proj) : path.join(AF, "pasted"), "AssetFlow Pasted"); fs.mkdirSync(dir, { recursive: true });
    const base = (pre && pre.name ? String(pre.name).replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 40) + " " : "Pasted ") + stamp(); let clip = pre && pre.kind && pre.kind !== "error" ? pre : await readClipboard(path.join(dir, base + ".png")); const items = [];
    if (pre && pre.kind && clip.kind === "image" && clip.file) { const to = path.join(dir, base + ".png"); try { fs.copyFileSync(clip.file, to); clip = Object.assign({}, clip, { file: to }); } catch (e) {} }   // read the instant the key was pressed; kept with the project
    const addFile = async f => { if (AUD.test(f)) items.push({ path: f, kind: "a" }); else if (VID.test(f)) items.push({ path: f, kind: "v" }); else if (IMG.test(f) || CONV.test(f) || /\.svg$/i.test(f)) { const p = await toPng(f); items.push({ path: p, kind: "v", img: true }); } };
    if (clip.kind === "files") { for (const f of clip.files || []) await addFile(f); if (!items.length) throw new Error("Those files aren't pictures, videos or sounds."); }
    else if (clip.kind === "image") items.push({ path: clip.file, kind: "v", img: true });
    else if (clip.kind === "text" || clip.kind === "html") { const txt = String(clip.text || "").trim(), src = clip.src || (/^https?:\/\/\S+$/i.test(txt) ? txt : "");
      if (src && /^data:image\//i.test(src)) { const m = /^data:image\/(\w+);base64,(.*)$/i.exec(src), f = path.join(dir, base + "." + (m ? m[1].replace("jpeg", "jpg") : "png")); fs.writeFileSync(f, Buffer.from(m ? m[2] : "", "base64")); await addFile(f); }
      else if (src) { const f = await download(src, dir, base); await addFile(f); if (!items.length) throw new Error("That link isn't a picture or video."); }
      else if (COLOR.test(txt)) items.push({ path: await canvasPng(path.join(dir, base + " colour.png"), (c, g) => { c.width = info.W; c.height = info.H; g.fillStyle = txt; g.fillRect(0, 0, c.width, c.height); }), kind: "v", img: true });
      else if (txt) items.push({ path: await textPng(txt.slice(0, 400), path.join(dir, base + " text.png")), kind: "v", img: true });
      else throw new Error("The clipboard is empty."); }
    else throw new Error("Nothing to paste: copy a picture, a link, files, a colour or some text first.");
    for (const it of items) if (it.img) { const sz = await imgSize(it.path); if (sz && (sz[0] > info.W || sz[1] > info.H)) it.scale = Math.round(Math.min(info.W / sz[0], info.H / sz[1]) * 10000) / 100; }   // big pictures fit the frame
    const r = await callJ("afq_paste", { items: items.map(({ path: p, kind, scale }) => ({ path: p, kind, scale })), at: info.ph });
    const okd = r.placed.filter(x => !x.error), bad = r.placed.filter(x => x.error);
    if (!okd.length) throw new Error(bad.map(x => path.basename(x.path) + ": " + x.error).join(" · "));
    pundo = okd; const what = okd.length === 1 ? path.basename(okd[0].path) : okd.length + " things";
    res("afq-pres", "ok", "✓ Pasted <b>" + esc(what) + "</b> on " + okd.map(x => (x.kind === "a" ? "A" : "V") + (x.t + 1)).filter((v, i, a) => a.indexOf(v) === i).join(", ") + (bad.length ? " · couldn't: " + esc(bad.map(x => path.basename(x.path)).join(", ")) : "") + ' <span style="color:#9a9a9a">' + ((Date.now() - t0) / 1000).toFixed(1) + " s</span>" + '<br><button class="afq-btn" id="afq-pundo">↶ Undo</button>');
    $("afq-pundo").onclick = async () => { try { await callJ("afq_unplace", { items: pundo }); pundo = null; res("afq-pres", "info", "↶ Taken off the timeline (still in the AssetFlow Pasted bin)."); } catch (e) { res("afq-pres", "err", esc(e.message)); } };
    remember(okd); toast("✓ Pasted " + what); blog("pasted " + okd.length + " in " + (Date.now() - t0) + " ms"); return true; }
  catch (e) { res("afq-pres", "err", esc(e.message)); toast("Paste: " + e.message, "err"); blog("paste failed: " + e.message); return false; }
  finally { pbusy = false; b.disabled = false; } }
$("afq-paste").onclick = paste;
/* pasted lately: put any of them on the timeline again with one click */
function recent(){ try { return JSON.parse(LS.get("afq_recent", "[]")).filter(r => { try { return fs.existsSync(r.path); } catch (e) { return true; } }); } catch (e) { return []; } }
function remember(L){ const R = recent().filter(r => !L.some(x => x.path === r.path)); LS.set("afq_recent", JSON.stringify(L.map(x => ({ path: x.path, kind: x.kind })).concat(R).slice(0, 20))); L.forEach(x => used(x.path)); drawRecent(); }
/* how often you put each file in (memes, sounds, anything): the most used come first in Ctrl+Space */
function uses(){ try { return JSON.parse(LS.get("afq_uses", "{}")) || {}; } catch (e) { return {}; } }
function used(p){ const U = uses(); U[p] = { n: ((U[p] && U[p].n) || 0) + 1, t: Date.now() }; const k = Object.keys(U); if (k.length > 300) k.sort((a, b) => U[a].t - U[b].t).slice(0, k.length - 300).forEach(x => delete U[x]); LS.set("afq_uses", JSON.stringify(U)); }
function drawRecent(){ const R = recent(), box = $("afq-rec");
  box.innerHTML = R.length ? R.slice(0, 6).map((r, i) => '<div class="afq-ri">' + (IMG.test(r.path) ? '<img src="' + esc(fileUrl(r.path)) + '" alt="">' : '<span class="ic">' + (r.kind === "a" ? "🔊" : "🎞️") + "</span>") +
    '<span class="nm" title="' + esc(r.path) + '">' + esc(path.basename(r.path)) + '</span><button class="afq-btn" data-i="' + i + '">Place again</button></div>').join("") : '<div class="afq-empty2">Nothing yet. What you paste shows up here.</div>';
  box.querySelectorAll("button[data-i]").forEach(b => b.onclick = async () => { const r = R[+b.dataset.i]; b.disabled = true;
    try { const info = await callJ("afq_info"); const p = await callJ("afq_paste", { items: [{ path: r.path, kind: r.kind }], at: info.ph }); const ok = p.placed.filter(x => !x.error);
      if (!ok.length) throw new Error(p.placed[0] && p.placed[0].error || "didn't place"); pundo = ok; res("afq-pres", "ok", "✓ Placed <b>" + esc(path.basename(r.path)) + '</b> again.<br><button class="afq-btn" id="afq-pundo">↶ Undo</button>');
      $("afq-pundo").onclick = async () => { try { await callJ("afq_unplace", { items: pundo }); res("afq-pres", "info", "↶ Taken off the timeline."); } catch (e) { res("afq-pres", "err", esc(e.message)); } }; }
    catch (e) { res("afq-pres", "err", esc(e.message)); } finally { b.disabled = false; } }); }
drawRecent();

/* ======================= 🔍 DRAG ZOOM ======================= */
const zmode = seg("afq-zmode", "afq_zmode", "back"), zhold = seg("afq-zhold", "afq_zhold", "1"), zspd = seg("afq-zspd", "afq_zspd", "0.45"), zfeel = seg("afq-zfeel", "afq_zfeel", "smooth");

$("afq-zblur").checked = LS.get("afq_zblur", "1") === "1"; $("afq-zblur").onchange = () => LS.set("afq_zblur", $("afq-zblur").checked ? "1" : "0");
let Z = null, box = null, zundo = null;   // Z: the clip + frame; box: the spot being edited, [x0, y0, x1, y1] 0..1 of the frame (same shape as the frame)
let boxes = [], bi = 0;                    // all the spots, in order (a path: frame -> spot 1 -> spot 2 ...)
const syncBox = () => { if (box) boxes[bi] = box; };
async function exportFrame(t){ const base = path.join(WORK, "z_" + Date.now()), want = [base + ".png", base]; fs.mkdirSync(WORK, { recursive: true });
  await callJ("afk_frame", { t, out: base, hide: [] }); let f = null;
  for (let k = 0; k < 60 && !f; k++) { f = want.find(x => { try { return fs.statSync(x).size > 1000; } catch (e) { return false; } }); if (!f) await sleep(100); } if (f) await sleep(120); return f; }
$("afq-zload").onclick = async () => { res("afq-zres", "", ""); try { $("afq-zempty").style.display = ""; $("afq-zempty").textContent = "Getting the frame from Premiere…";
    const c = await callJ("afq_target"); const t = Math.round(c.ph * c.fps) / c.fps, f = await exportFrame(t); if (!f) throw new Error("Premiere didn't export the frame.");
    Z = { c, t }; callJ("afq_diag", { t: c.t, s: c.s }).then(d => blog("zoom load diag " + JSON.stringify({ target: c, d }))).catch(() => {}); $("afq-zimg").src = fileUrl(f); $("afq-zempty").style.display = "none"; $("afq-zhint").style.display = ""; if (!boxes.length) { boxes = [[0.3, 0.3, 0.7, 0.7]]; bi = 0; } box = boxes[bi]; drawBox();
    $("afq-zload").textContent = "Load frame again"; }
  catch (e) { $("afq-zempty").textContent = "Load a frame first"; res("afq-zres", "err", esc(e.message)); } };
/* cheap to redraw while dragging: only the box and the dimmed outside move; the spot buttons and the other boxes are rebuilt only when they change */
let spotSig = "";
function drawBox(){ syncBox(); const b = $("afq-zbox"), dim = $("afq-zdim"), place = (e, q) => { e.style.left = q[0] * 100 + "%"; e.style.top = q[1] * 100 + "%"; e.style.width = (q[2] - q[0]) * 100 + "%"; e.style.height = (q[3] - q[1]) * 100 + "%"; };
  if (!box || !Z) { b.style.display = "none"; dim.style.display = "none"; zv.querySelectorAll(".afq-zb2").forEach(x => x.remove()); $("afq-zspots").innerHTML = ""; spotSig = ""; return; }
  b.style.display = ""; place(b, box); dim.style.display = "";
  const P = v => (v * 100).toFixed(3) + "%"; dim.style.clipPath = "polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0," + P(box[0]) + " " + P(box[1]) + "," + P(box[2]) + " " + P(box[1]) + "," + P(box[2]) + " " + P(box[3]) + "," + P(box[0]) + " " + P(box[3]) + "," + P(box[0]) + " " + P(box[1]) + ")";
  const sig = boxes.length + ":" + bi + ":" + boxes.map((q, i) => i === bi ? "" : q.map(x => x.toFixed(4)).join(",")).join("|");
  if (sig !== spotSig) { spotSig = sig;
    let lab = b.querySelector("b"); if (!lab) { lab = document.createElement("b"); b.appendChild(lab); } lab.textContent = boxes.length > 1 ? String(bi + 1) : ""; lab.style.display = boxes.length > 1 ? "" : "none";
    zv.querySelectorAll(".afq-zb2").forEach(x => x.remove());
    boxes.forEach((q, i) => { if (i === bi) return; const d = el("div", "afq-zb2", "<b>" + (i + 1) + "</b>"); place(d, q); zv.appendChild(d); });
    $("afq-zspots").innerHTML = (boxes.length > 1 ? boxes.map((q, i) => '<button class="afq-btn afq-spot' + (i === bi ? " on" : "") + '" data-i="' + i + '">Spot ' + (i + 1) + "</button>").join("") : "") +
      (boxes.length < 6 ? '<button class="afq-btn" id="afq-zadd">+ Add a spot</button>' : "") + (boxes.length > 1 ? '<button class="afq-btn" id="afq-zdel">Remove spot ' + (bi + 1) + "</button>" : "");
    $("afq-zspots").querySelectorAll(".afq-spot").forEach(x => x.onclick = () => { bi = +x.dataset.i; box = boxes[bi]; drawBox(); });
    const add = $("afq-zadd"); if (add) add.onclick = () => { const l = boxes[boxes.length - 1], w = (l[2] - l[0]) * 0.5, cx = (l[0] + l[2]) / 2, cy = (l[1] + l[3]) / 2;
      boxes.push([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2]); bi = boxes.length - 1; box = boxes[bi]; drawBox(); };
    const del = $("afq-zdel"); if (del) del.onclick = () => { boxes.splice(bi, 1); bi = Math.max(0, bi - 1); box = boxes[bi]; drawBox(); }; }
  const deep = Math.max(...boxes.map(q => 1 / Math.max(0.02, q[2] - q[0]))), img = Z && IMG.test(Z.c.path || "");
  $("afq-ztip").style.display = deep > 2.5 ? "" : "none";
  $("afq-ztip").innerHTML = deep > 2.5 ? "Deep zoom (" + deep.toFixed(1) + "×)." + (img ? " For sharp detail, upscale the picture 4× first (<b>Cut out &amp; upscale</b>), click the new picture and load the frame again." : " Video gets soft past about 2× unless it was recorded bigger than your sequence.") : ""; }
/* pointer moves come faster than the screen: draw once per frame */
let zraf = 0; const drawSoon = () => { if (!zraf) zraf = requestAnimationFrame(() => { zraf = 0; drawBox(); }); };
let zd = null;
const zv = $("afq-zview");
const zpt = e => { if (window._afXY) { const q = window._afXY(zv, e); return [q[0] / q[2], q[1] / q[3], q[2], q[3]]; } const b = zv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, b.width, b.height]; };
zv.addEventListener("dragstart", e => e.preventDefault());
zv.addEventListener("pointerdown", e => { if (!Z || e.button !== 0) return; const [u, v, rw, rh] = zpt(e), r = { width: rw, height: rh };
  if (boxes.length > 1 && !(box && u > box[0] && u < box[2] && v > box[1] && v < box[3])) { const j = boxes.findIndex(q => u > q[0] && u < q[2] && v > q[1] && v < q[3]); if (j >= 0) { bi = j; box = boxes[j]; drawBox(); } }
  const C = box ? [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]] : [], near = C.findIndex(([x, y]) => Math.hypot((x - u) * r.width, (y - v) * r.height) < 16);
  if (near >= 0) zd = { kind: "corner", fx: C[(near + 2) % 4] };   // resize from the opposite corner
  else if (box && u > box[0] && u < box[2] && v > box[1] && v < box[3]) zd = { kind: "move", u0: u, v0: v, b0: box.slice() };
  else zd = { kind: "corner", fx: [u, v] };
  try { zv.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
zv.addEventListener("pointermove", e => { if (!zd) return; const q = zpt(e), u = Math.max(0, Math.min(1, q[0])), v = Math.max(0, Math.min(1, q[1]));
  if (zd.kind === "move") { const w = zd.b0[2] - zd.b0[0], h = zd.b0[3] - zd.b0[1]; let x0 = Math.max(0, Math.min(1 - w, zd.b0[0] + u - zd.u0)), y0 = Math.max(0, Math.min(1 - h, zd.b0[1] + v - zd.v0)); box = [x0, y0, x0 + w, y0 + h]; }
  else { const [fx, fy] = zd.fx, sx = u < fx ? -1 : 1, sy = v < fy ? -1 : 1;   // same shape as the frame: one size for both sides, kept inside the picture
    const room = Math.min(sx < 0 ? fx : 1 - fx, sy < 0 ? fy : 1 - fy), k = Math.max(0.05, Math.min(room, Math.max(Math.abs(u - fx), Math.abs(v - fy))));
    const x0 = sx < 0 ? fx - k : fx, y0 = sy < 0 ? fy - k : fy; box = [x0, y0, x0 + k, y0 + k];
    const dx = Math.max(0, -box[0]) - Math.max(0, box[2] - 1), dy = Math.max(0, -box[1]) - Math.max(0, box[3] - 1); box = [box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy]; }
  drawSoon(); });
const zup = () => { zd = null; }; zv.addEventListener("pointerup", zup); zv.addEventListener("lostpointercapture", zup);
/* the zoom as keys: [time in the sequence, scale %, view centre u, v (0..1 of the frame)], one per frame while moving.
   A path: whole frame -> spot 1 -> spot 2 ... (holding on each), then back out (or stay). Each leg is a real camera move: one point stays still. */
function zoomKeys(){ syncBox(); const c = Z.c, fps = c.fps || 30, d = +zspd(), hold = +zhold(), stay = zmode() === "stay", curve = FEELS[zfeel()] || FEELS.smooth;
  const V = [[0.5, 0.5, 1]].concat(boxes.map(q => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2, Math.max(0.02, q[2] - q[0])])); if (!stay) V.push([0.5, 0.5, 1]);
  const K = [], n = Math.max(2, Math.round(d * fps)); let t = Z.t;
  const at = (A, B, e) => { const w = Math.pow(A[2], 1 - e) * Math.pow(B[2], e), f = Math.abs(A[2] - B[2]) > 1e-4 ? (A[2] - w) / (A[2] - B[2]) : e; return [100 / w, A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]; };
  for (let l = 0; l + 1 < V.length; l++) { const legN = Math.max(2, Math.round(n * (1 + 0.35 * Math.abs(Math.log(V[l][2] / V[l + 1][2])) / Math.log(4))));   // longer flights for bigger zoom changes
    for (let i = l ? 1 : 0; i <= legN; i++) K.push([t + i / fps, ...at(V[l], V[l + 1], ease(curve, i / legN))]);
    t += legN / fps; if (l + 2 < V.length) { t += hold; K.push([t, ...at(V[l], V[l + 1], 1)]); } }
  return K.filter(k => k[0] < c.e - 0.0005); }
/* sequence frame (0..1) -> the clip's own picture (0..1), through its Motion settings */
function toClip(u, v){ return toClipOf(Z.c, u, v); }
function toClipOf(c, u, v){ const W = c.W, H = c.H, w = c.w || W, h = c.h || H, isN = p => Array.isArray(p) && Math.abs(p[0]) <= 2.5 && Math.abs(p[1]) <= 2.5;
  const pos = c.pos || [0.5, 0.5], an = c.anchor || [0.5, 0.5], px = isN(pos) ? pos[0] * W : pos[0], py = isN(pos) ? pos[1] * H : pos[1], ax = isN(an) ? an[0] * w : an[0], ay = isN(an) ? an[1] * h : an[1];
  const k = (c.scale == null ? 100 : +c.scale) / 100, r = -(+c.rot || 0) * Math.PI / 180, dx = (u * W - px) / k, dy = (v * H - py) / k;
  return [(ax + dx * Math.cos(r) - dy * Math.sin(r)) / w, (ay + dx * Math.sin(r) + dy * Math.cos(r)) / h]; }
/* a zoom on a picture: keys on the clip's own Motion (Scale + Position, from the frame view), so big pictures stay quick in Premiere */
async function zoomPicture(btn){ const c = Z.c, K = zoomKeys(), keys = thin(K.map(([t, s, u, v]) => [t, s, u, v]), c.W, c.H).map(([t, s, u, v]) => [t, s / 100, u, v]);
  const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
  if (zundo && zundo.m && zundo.t === c.t && Math.abs(zundo.s - c.s) < 0.01 && zundo.t0 < t1 && t0 < zundo.t1) { try { await callJ("afq_unmzoom", zundo); } catch (e) {} }
  let r; try { r = await callJ("afq_mzoom", { t: c.t, s: c.s, keys }); }
  catch (e) { if (e.message !== "rotated") throw e; r = null; }
  if (!r) throw new Error("This picture is rotated in Motion; set its Rotation back to 0 to zoom it.");
  if (!r.keys) throw new Error("Premiere didn't take the zoom keyframes" + (r.err ? " (" + r.err + ")" : ""));
  zundo = { m: 1, t: c.t, s: c.s, a: r.a, b: r.b, base: r.base, t0, t1 };
  try { callJ("afq_diag", { t: c.t, s: c.s }).then(d => blog("picture zoom diag " + JSON.stringify(d))).catch(() => {}); } catch (e) {}
  res("afq-zres", "ok", "✓ Zoomed " + (boxes.length > 1 ? "through " + boxes.length + " spots (up to " + Math.max(...boxes.map(q => 1 / (q[2] - q[0]))).toFixed(1) + "×)" : (1 / (box[2] - box[0])).toFixed(1) + "×") + " on <b>" + esc(c.name) + "</b>. On pictures the zoom uses the clip's own Motion (Scale + Position, " + keys.length + " keyframes), which keeps big pictures fast in Premiere; no motion blur on pictures." + '<br><button class="afq-btn" id="afq-zundo">↶ Undo</button>');
  $("afq-zundo").onclick = async () => { try { await callJ("afq_unmzoom", zundo); zundo = null; res("afq-zres", "info", "↶ Zoom taken off."); } catch (e) { res("afq-zres", "err", esc(e.message)); } }; }
/* fewer keyframes, same motion: keep only the keys needed so that straight lines between them stay within one pixel of the
   real curve (on screen). A zoom that was a key on every frame becomes a handful, so Premiere stays fast. K rows: [t, scale %, ax, ay, (px, py, rot)] */
function thin(K, W, H){ if (K.length < 3) return K.slice(); W = W || 1920; H = H || 1080; const keep = new Uint8Array(K.length); keep[0] = keep[K.length - 1] = 1;
  const err = (i, a, b) => { const f = (K[i][0] - K[a][0]) / ((K[b][0] - K[a][0]) || 1), L = c => (K[a][c] || 0) + ((K[b][c] || 0) - (K[a][c] || 0)) * f, s = K[i][1] / 100;
    return Math.max(Math.abs(L(1) - K[i][1]) / Math.max(1, K[i][1]) * W / 2, Math.abs(L(2) - K[i][2]) * W * s, Math.abs(L(3) - K[i][3]) * H * s, Math.abs(L(6) - (K[i][6] || 0)) * Math.PI / 180 * W / 2); };
  const st = [[0, K.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let w = 0, wi = -1; for (let i = a + 1; i < b; i++) { const e = err(i, a, b); if (e > w) { w = e; wi = i; } }
    if (w > 1 && wi > 0) { keep[wi] = 1; st.push([a, wi], [wi, b]); } }
  return K.filter((_, i) => keep[i]); }
let prevRaf = 0;
$("afq-zprev").onclick = () => { if (!Z || !box) return res("afq-zres", "err", "Load a frame and draw a box first."); cancelAnimationFrame(prevRaf); const K = zoomKeys(), img = $("afq-zimg"), t0 = performance.now(), T0 = K[0][0], span = K[K.length - 1][0] - T0 + 0.6;
  const step = now => { const t = T0 + (now - t0) / 1000; let k = K.find(x => x[0] >= t) || K[K.length - 1]; const s = k[1] / 100, W = zv.clientWidth, H = zv.clientHeight;
    img.style.transform = "translate(" + (W / 2 - k[2] * W * s) + "px," + (H / 2 - k[3] * H * s) + "px) scale(" + s + ")"; $("afq-zbox").style.opacity = $("afq-zdim").style.opacity = "0";
    if (t < T0 + span) prevRaf = requestAnimationFrame(step); else { img.style.transform = ""; $("afq-zbox").style.opacity = $("afq-zdim").style.opacity = ""; } }; prevRaf = requestAnimationFrame(step); };
$("afq-zgo").onclick = async () => { if (!Z || !box) return res("afq-zres", "err", "Load a frame and draw a box first."); const b = $("afq-zgo"); b.disabled = true; res("afq-zres", "", "");
  try { const c = Z.c; if (IMG.test(c.path || "")) return await zoomPicture(b);   // pictures: the clip's own Motion (fast, no graphics-memory trouble)
    const K = zoomKeys(), P = toClip(0.5, 0.5);
    const keys = thin(K.map(([t, s, u, v]) => { const q = toClip(u, v); return [t, s, q[0], q[1]]; }), c.w || c.W, c.h || c.H);
    const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
    if (zundo && zundo.t === c.t && Math.abs(zundo.s - c.s) < 0.01 && zundo.t0 < t1 && t0 < zundo.t1) { try { await callJ("afq_unzoom", zundo); } catch (e) {} }   // a new zoom over the last one replaces it (zooms elsewhere on the clip stay)
    const r = await callJ("afq_zoom", { t: c.t, s: c.s, blur: $("afq-zblur").checked, px: P[0], py: P[1], keys });
    if (!r.keys) throw new Error("Premiere didn't take the zoom keyframes" + (r.err ? " (" + r.err + ")" : ""));
    zundo = { t: c.t, s: c.s, a: r.a, b: r.b, t0, t1 };
    try { blog("zoom sent " + JSON.stringify({ c: { w: c.w, h: c.h, W: c.W, H: c.H, pos: c.pos, scale: c.scale, anchor: c.anchor, rot: c.rot, path: c.path }, P, first: keys[0], mid: keys[keys.length >> 1], last: keys[keys.length - 1], n: keys.length, r }));
      callJ("afq_diag", { t: c.t, s: c.s }).then(d => blog("zoom diag " + JSON.stringify(d))).catch(e => blog("zoom diag failed " + e.message)); } catch (e) {}
    res("afq-zres", "ok", "✓ Zoomed " + (boxes.length > 1 ? "through " + boxes.length + " spots (up to " + Math.max(...boxes.map(q => 1 / (q[2] - q[0]))).toFixed(1) + "×)" : (1 / (box[2] - box[0])).toFixed(1) + "×") + " on <b>" + esc(c.name) + "</b>. It's in the clip's one AssetFlow Transform (" + keys.length + " keyframes, motion blur " + ($("afq-zblur").checked ? "on" : "off") + "). Play it in Premiere." + '<br><button class="afq-btn" id="afq-zundo">↶ Undo</button>');
    $("afq-zundo").onclick = async () => { try { await callJ("afq_unzoom", zundo); zundo = null; res("afq-zres", "info", "↶ Zoom taken off."); } catch (e) { res("afq-zres", "err", esc(e.message)); } }; }
  catch (e) { res("afq-zres", "err", esc(e.message)); } finally { b.disabled = false; } };

/* ======================= 🖼 PICTURES ======================= */
let ibusy = false, iundo = null;
async function picture(op){ if (ibusy) return;
  if (!T() || !T().ready || !T().ready()) { res("afq-ires", "info", "This uses AssetFlow's AI engine (the same one as Track). It needs a one-time download first." + (T() && T().setup ? '<br><button class="afq-btn" id="afq-iset">Set it up now</button>' : ""));
    const b = $("afq-iset"); if (b) b.onclick = async () => { b.disabled = true; try { await T().setup((f, m) => { b.textContent = Math.round(f * 100) + "% · " + (m || ""); }); res("afq-ires", "ok", "✓ Ready. Press the button again."); } catch (e) { res("afq-ires", "err", esc(e.message)); } };
    return; }
  ibusy = true; ["afq-cut", "afq-up", "afq-both"].forEach(i => $(i).disabled = true); res("afq-ires", "", ""); const t0 = Date.now(), sub = m => $("afq-isub").textContent = m || "";
  const btn = $(op === "cut" ? "afq-cut" : op === "up" ? "afq-up" : "afq-both");
  try { const r = await callJ("afk_sel"), C = r.clips.filter(c => IMG.test(c.path || "") || VID.test(c.path || ""));
    if (!C.length) throw new Error("Click a picture (or video) clip in the timeline first.");
    const on = C.filter(c => r.ph >= c.s && r.ph < c.e).sort((a, b) => b.t - a.t), c = on[0] || C[0], isImg = IMG.test(c.path), tag = op === "cut" ? "no background" : op === "up" ? "upscaled" : "no background upscaled";
    if (op === "up" && !isImg && upVid() === "clip") return await upscaleClip(c, r, btn, sub, t0);
    const dir = isImg ? path.dirname(c.path) : path.join(path.dirname(c.path), "AssetFlow Pictures"); fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, path.basename(c.path).replace(/\.[^.]+$/, "") + (isImg ? "" : " frame " + stamp()) + " (" + tag + ").png");
    const sp = c.speed > 0 ? c.speed : 1, J = Object.assign(isImg ? { img: c.path } : { file: c.path, t: c.in * sp + (r.ph - c.s) * sp }, { op, out, kind: upKind(), scale: Number(upScale()) || 0 });
    const R = await T().ask("imgai", J, m => { if (m.ev === "prog") { btn.style.setProperty("--p", Math.round(m.f * 100) + "%"); sub("Upscaling… " + Math.round(m.f * 100) + "%"); } else if (m.msg) sub(m.msg); });
    sub("Putting it on the timeline…");
    if (isImg) { const s = await callJ("afq_swap", { t: c.t, s: c.s, path: R.out, factor: R.up > 0 ? R.up : op === "cut" ? 1 : 4 }); iundo = { placed: [{ kind: "v", t: s.t, s: s.s }], hidden: { t: c.t, s: c.s } }; }
    else { const p = await callJ("afq_paste", { items: [{ path: R.out, kind: "v", scale: Math.round(Math.min(r.W / R.w, r.H / R.h) * 10000) / 100 }], at: r.ph, bin: "AssetFlow Pictures" }); iundo = { placed: p.placed.filter(x => !x.error), hidden: null }; }
    res("afq-ires", "ok", "✓ " + (op === "cut" ? "Background removed" : op === "up" ? "Upscaled " + upX(R.up) + " (" + R.w + "×" + R.h + (R.kind ? ", " + (R.kind === "cartoon" ? "cartoon" : "photo") + " model" : "") + ")" : R.up === 1 ? "Background removed (already bigger than 4K, so not upscaled)" : "Background removed and upscaled " + upX(R.up)) + " · <b>" + esc(path.basename(R.out)) + "</b> is on your timeline" + (isImg ? " (the original stays on underneath, so you can compare (turn the eye on the top track off and on))" : " at the playhead") + '. <span style="color:#9a9a9a">' + ((Date.now() - t0) / 1000).toFixed(1) + " s</span>" +
      '<br><button class="afq-btn" id="afq-iundo">↶ Undo</button>');
    $("afq-bai").src = isImg ? fileUrl(c.path) : ""; $("afq-bao").src = fileUrl(R.out); $("afq-ba").style.display = isImg ? "" : "none";
    $("afq-iundo").onclick = async () => { try { await callJ("afq_unplace", { items: iundo.placed }); if (iundo.hidden) await callJ("afs_enable", Object.assign({ on: true }, iundo.hidden)); iundo = null; res("afq-ires", "info", "↶ Back to how it was (the new picture stays in its folder)."); } catch (e) { res("afq-ires", "err", esc(e.message)); } }; }
  catch (e) { res("afq-ires", "err", esc(e.message)); blog("picture " + op + " failed: " + e.message); }
  finally { ibusy = false; ["afq-cut", "afq-up", "afq-both"].forEach(i => { $(i).disabled = false; $(i).style.setProperty("--p", "0%"); }); sub(""); } }
["afq-cut", "afq-up", "afq-both"].forEach(i => $(i).onclick = () => picture($(i).dataset.op));
/* v98: upscale options (Real-ESRGAN: photo / cartoon model, 2x / 4x / auto), whole video clips, and RIFE slow-mo */
const upKind = seg("afq-ukind", "afq_ukind", "auto"), upScale = seg("afq-uscale", "afq_uscale", "0"), upVid = seg("afq-uvid", "afq_uvid", "clip");
const upX = f => (Math.abs(f - Math.round(f)) < 0.05 ? Math.round(f) : Number(f).toFixed(1)) + "×";
["afq-upmore", "afq-slowmore"].forEach(id => { const d = $(id); if (!d) return; d.open = LS.get(id, "0") === "1"; d.addEventListener("toggle", () => LS.set(id, d.open ? "1" : "0")); });
const eta = (m, f) => m.fps > 0 && f > 0.02 ? " · about " + Math.max(1, Math.round((1 - f) / Math.max(1e-6, f) * (Date.now() - m._t0) / 60000)) + " min left" : "";
async function upscaleClip(c, r, btn, sub, t0){
  const sp = c.speed > 0 ? c.speed : 1, dur = (c.e - c.s) * sp, dir = path.join(path.dirname(c.path), "AssetFlow Upscaled"); fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, path.basename(c.path).replace(/\.[^.]+$/, "") + " " + stamp() + " (upscaled).mp4"), st = Date.now();
  const R = await T().ask("vidup", { file: c.path, a: c.in, dur, speed: sp, W: r.W, H: r.H, kind: upKind(), scale: Number(upScale()) || 0, out },
    m => { if (m.ev === "prog") { m._t0 = st; btn.style.setProperty("--p", Math.round(m.f * 100) + "%"); sub("Upscaling the clip… " + Math.round(m.f * 100) + "%" + eta(m, m.f)); } else if (m.msg) sub(m.msg); });
  sub("Putting it on the timeline…");
  const s = await callJ("afq_swap", { t: c.t, s: c.s, path: R.out, factor: R.factor }); iundo = { placed: [{ kind: "v", t: s.t, s: s.s }], hidden: { t: c.t, s: c.s } };
  $("afq-ba").style.display = "none";
  res("afq-ires", "ok", "✓ Upscaled the clip " + upX(R.factor) + " (" + R.W0 + "×" + R.H0 + " → " + R.w + "×" + R.h + ", " + (R.kind === "cartoon" ? "cartoon" : "real footage") + " model) · <b>" + esc(path.basename(R.out)) + '</b> is on the track above; the original stays on underneath, so you can compare (turn the eye on the top track off and on). <span style="color:#9a9a9a">' + ((Date.now() - t0) / 1000).toFixed(1) + " s</span>" +
    '<br><button class="afq-btn" id="afq-iundo">↶ Undo</button>');
  $("afq-iundo").onclick = async () => { try { await callJ("afq_unplace", { items: iundo.placed }); if (iundo.hidden) await callJ("afs_enable", Object.assign({ on: true }, iundo.hidden)); iundo = null; res("afq-ires", "info", "↶ Back to how it was (the new clip stays in its folder)."); } catch (e) { res("afq-ires", "err", esc(e.message)); } }; }
const slowX = seg("afq-sslow", "afq_sslow", "4"), slowQ = seg("afq-squal", "afq_squal", "best");
$("afq-scuts").checked = LS.get("afq_scuts", "1") === "1"; $("afq-scuts").onchange = () => LS.set("afq_scuts", $("afq-scuts").checked ? "1" : "0");
let sbusy = false, sundo = null;
$("afq-slow").onclick = async () => { if (sbusy) return; const b = $("afq-slow"), sub = m => $("afq-ssub").textContent = m || "";
  if (!T() || !T().ready || !T().ready()) { res("afq-sres", "info", "This uses AssetFlow's AI engine (the same one as Track). It needs a one-time download first." + (T() && T().setup ? '<br><button class="afq-btn" id="afq-sset">Set it up now</button>' : ""));
    const q = $("afq-sset"); if (q) q.onclick = async () => { q.disabled = true; try { await T().setup((f, m) => { q.textContent = Math.round(f * 100) + "% · " + (m || ""); }); res("afq-sres", "ok", "✓ Ready. Press Make slow-mo again."); } catch (e) { res("afq-sres", "err", esc(e.message)); } };
    return; }
  sbusy = true; b.disabled = true; res("afq-sres", "", ""); const t0 = Date.now();
  try { const r = await callJ("afk_sel"), C = r.clips.filter(c => VID.test(c.path || ""));
    if (!C.length) throw new Error("Click a video clip in the timeline first.");
    const on = C.filter(c => r.ph >= c.s && r.ph < c.e).sort((a, b) => b.t - a.t), c = on[0] || C[0], sp = c.speed > 0 ? c.speed : 1, slow = Number(slowX()) || 4;
    const dir = path.join(path.dirname(c.path), "AssetFlow Slow-mo"); fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, path.basename(c.path).replace(/\.[^.]+$/, "") + " " + stamp() + " (" + slow + "x slow-mo).mp4");
    const R = await T().ask("slowmo", { file: c.path, a: c.in, dur: (c.e - c.s) * sp, speed: sp, slow, fps: r.fps || 30, quality: slowQ(), cuts: $("afq-scuts").checked, out },
      m => { if (m.ev === "prog") { m._t0 = t0; b.style.setProperty("--p", Math.round(m.f * 100) + "%"); sub("Making smooth frames… " + Math.round(m.f * 100) + "%" + eta(m, m.f)); } else if (m.msg) sub(m.msg); });
    sub("Putting it on the timeline…");
    const s = await callJ("afq_swap", { t: c.t, s: c.s, path: R.out, factor: 1, dur: R.dur }); sundo = { placed: [{ kind: "v", t: s.t, s: s.s }], hidden: { t: c.t, s: c.s } };
    res("afq-sres", "ok", "✓ " + slow + "× slow-mo · <b>" + esc(path.basename(R.out)) + "</b> (" + R.dur.toFixed(1) + " s) is on the track above; the original stays on underneath, so you can compare (turn the eye on the top track off and on). " + '<span style="color:#9a9a9a">' + ((Date.now() - t0) / 1000).toFixed(1) + " s</span>" +
      '<br><button class="afq-btn" id="afq-sundo">↶ Undo</button>');
    $("afq-sundo").onclick = async () => { try { await callJ("afq_unplace", { items: sundo.placed }); await callJ("afs_enable", Object.assign({ on: true }, sundo.hidden)); sundo = null; res("afq-sres", "info", "↶ Back to how it was (the slow-mo clip stays in its folder)."); } catch (e) { res("afq-sres", "err", esc(e.message)); } }; }
  catch (e) { res("afq-sres", "err", esc(e.message)); blog("slow-mo failed: " + e.message); }
  finally { sbusy = false; b.disabled = false; b.style.setProperty("--p", "0%"); sub(""); } };
/* a screenshot as a clean card: rounded corners, soft shadow (and a white border if you like). Same size on screen, original stays on underneath */
$("afq-cardb").checked = LS.get("afq_cardb", "0") === "1"; $("afq-cardb").onchange = () => LS.set("afq_cardb", $("afq-cardb").checked ? "1" : "0");
$("afq-card").onclick = async () => { if (ibusy) return; if (!T() || !T().ready || !T().ready()) return picture("card");
  ibusy = true; const b = $("afq-card"); b.disabled = true; res("afq-ires", "", ""); const t0 = Date.now();
  try { const r = await callJ("afk_sel"), C = r.clips.filter(c => IMG.test(c.path || "")); if (!C.length) throw new Error("Click a picture clip (a screenshot) in the timeline first.");
    const on = C.filter(c => r.ph >= c.s && r.ph < c.e).sort((a, b) => b.t - a.t), c = on[0] || C[0], out = path.join(path.dirname(c.path), path.basename(c.path).replace(/\.[^.]+$/, "") + " (card).png");
    const R = await T().ask("card", { img: c.path, out, radius: 0.05, border: $("afq-cardb").checked ? 6 : 0, shadow: 0.6 });
    const s = await callJ("afq_swap", { t: c.t, s: c.s, path: R.out, factor: 1 });   // same pixels, so the same scale keeps it the same size (the shadow room is extra around it)
    iundo = { placed: [{ kind: "v", t: s.t, s: s.s }], hidden: { t: c.t, s: c.s } };
    $("afq-bai").src = fileUrl(c.path); $("afq-bao").src = fileUrl(R.out); $("afq-ba").style.display = "";
    res("afq-ires", "ok", "✓ Made it a card · <b>" + esc(path.basename(R.out)) + '</b> is on your timeline (the original stays on underneath, so you can compare (turn the eye on the top track off and on)). <span style="color:#9a9a9a">' + ((Date.now() - t0) / 1000).toFixed(1) + " s</span>" + '<br><button class="afq-btn" id="afq-iundo">↶ Undo</button>');
    $("afq-iundo").onclick = async () => { try { await callJ("afq_unplace", { items: iundo.placed }); if (iundo.hidden) await callJ("afs_enable", Object.assign({ on: true }, iundo.hidden)); iundo = null; res("afq-ires", "info", "↶ Back to how it was."); } catch (e) { res("afq-ires", "err", esc(e.message)); } }; }
  catch (e) { res("afq-ires", "err", esc(e.message)); } finally { ibusy = false; b.disabled = false; } };

/* ======================= 🔎 SEARCH EVERYTHING (in the panel, and the Ctrl+Space window) + SHORTCUTS ======================= */
const CMD_LIST = path.join(AF, "cmd_list.json"), FX_CACHE = path.join(AF, "cmd_effects.json");
const FEEL_LIST = [["Smooth", [0.65, 0, 0.35, 1]], ["Soft stop", [0.22, 1, 0.36, 1]], ["Soft start", [0.64, 0, 0.78, 0]], ["Snappy", [0.16, 1, 0.3, 1]], ["Bouncy", [0.34, 1.56, 0.64, 1]], ["Wind-up", [0.36, 0, 0.66, -0.56]], ["Gentle", [0.37, 0, 0.63, 1]], ["Steady", [0, 0, 1, 1]]];
let FX = null, AFX = null;   // Premiere's effect names (asked once, kept a week)
try { const c = JSON.parse(fs.readFileSync(FX_CACHE, "utf8")); if (c.list && c.list.length && Date.now() - c.at < 7 * 864e5) FX = c.list; } catch (e) {}
async function effectsList(){ if (!AFX) { try { const c = JSON.parse(fs.readFileSync(FX_CACHE + ".audio", "utf8")); if (c.list && c.list.length && Date.now() - c.at < 7 * 864e5) AFX = c.list; } catch (e) {}
    if (!AFX) { try { const r = await callJ("afq_aeffects"); if (r.list && r.list.length) { AFX = r.list; fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(FX_CACHE + ".audio", JSON.stringify({ at: Date.now(), list: r.list })); } } catch (e) {} } }
  if (FX) return FX;
  try { const r = await callJ("afq_effects"); if (r.list && r.list.length) { FX = r.list; fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(FX_CACHE, JSON.stringify({ at: Date.now(), list: r.list })); } } catch (e) {} return FX || []; }
/* your project's bins and sequences (asked when the search opens, at most every 20 s) */
let PROJ = { bins: [], seqs: [] }, projAt = 0;
async function loadProj(){ if (Date.now() - projAt < 20000) return false; projAt = Date.now(); try { const r = await callJ("afq_proj"); PROJ = { bins: r.bins || [], seqs: r.seqs || [] }; return true; } catch (e) { return false; } }
/* your files in Ctrl+Space: ★ favorites from the library, then what you use most / lately (memes, sounds, pictures, clips).
   Shown first when the search opens (Alt+1…9 puts one in straight away); typing finds them by name too. Enter = on the timeline at the playhead. */
const MEDIA = f => AUD.test(f) || VID.test(f) || IMG.test(f) || CONV.test(f);
const typeOf = f => AUD.test(f) ? "sound" : /\.gif$/i.test(f) ? "GIF" : VID.test(f) ? "clip" : "picture";
const nice = f => path.basename(f).replace(/\.[^.]+$/, "").replace(/\s+\d{14}$/, "").replace(/^Pasted$/, "Pasted " + typeOf(f));
function fileItems(){ const out = [], seenP = new Set(), U = uses(), ok = f => { if (!f || seenP.has(f) || !MEDIA(f)) return false; try { if (!fs.existsSync(f)) return false; } catch (e) { return false; } seenP.add(f); return true; };
  const score = f => { const u = U[f]; return u ? u.n * 10 + Math.max(0, 30 - (Date.now() - u.t) / 864e5) : 0; };
  let fav = []; try { if (typeof favorites !== "undefined" && Array.isArray(favorites)) fav = favorites.slice(); } catch (e) {}
  fav.sort((a, b) => score(b) - score(a)).forEach(f => { if (ok(f)) out.push({ id: "as:" + f, name: nice(f), group: "★ Favorite " + typeOf(f) }); });
  let rec = recent().map(r => r.path); try { if (typeof recentlyUsed !== "undefined" && Array.isArray(recentlyUsed)) rec = rec.concat(recentlyUsed.slice(0, 30)); } catch (e) {}
  const more = Object.keys(U).concat(rec), order = new Map(rec.map((f, i) => [f, i]));
  more.filter((f, i) => more.indexOf(f) === i).sort((a, b) => score(b) - score(a) || (order.has(a) ? order.get(a) : 99) - (order.has(b) ? order.get(b) : 99))
    .forEach(f => { if (out.length < 40 && ok(f)) out.push({ id: "as:" + f, name: nice(f), group: (U[f] && U[f].n > 1 ? "Used " + U[f].n + "× " : "Recent ") + typeOf(f) }); });
  return out; }
async function placeFile(f){ if (!fs.existsSync(f)) throw new Error("That file isn't there any more: " + path.basename(f));
  const info = await callJ("afq_info"), kind = AUD.test(f) ? "a" : "v", p = kind === "v" && !VID.test(f) ? await toPng(f) : f, it = { path: p, kind };
  if (kind === "v" && !VID.test(f)) { const sz = await imgSize(p); if (sz && (sz[0] > info.W || sz[1] > info.H)) it.scale = Math.round(Math.min(info.W / sz[0], info.H / sz[1]) * 10000) / 100; }
  const r = await callJ("afq_paste", { items: [it], at: info.ph }), okd = r.placed.filter(x => !x.error);
  if (!okd.length) throw new Error((r.placed[0] && r.placed[0].error) || r.error || "Premiere didn't place it");
  pundo = okd; remember([{ path: f, kind }]); return "✓ " + nice(f) + " on " + (kind === "a" ? "A" : "V") + (okd[0].t + 1); }
/* everything you can search: every page in the sidebar, AssetFlow actions, Easing feels, Animate moves + looks + your presets, Premiere's effects */
function items(){ const L = [{ id: "act:paste", name: "Paste from clipboard", group: "Paste", hint: keyOf("paste") }, { id: "act:cut", name: "Remove background", group: "Cut out & upscale" },
    { id: "act:up", name: "Upscale 4×", group: "Cut out & upscale" }, { id: "act:zoom", name: "Zoom into the frame", group: "Zoom" }];
  document.querySelectorAll("#sidebar .cat-item").forEach(n => { const l = n.querySelector(".cat-label"), t = l && l.textContent.trim(); if (!t) return;
    L.push({ id: "nav:" + (n.id || t), name: "Go to " + t, group: "Pages" }); });
  PROJ.seqs.forEach(q => L.push({ id: "seq:" + q.id, name: q.name, group: "Open sequence" }));
  PROJ.bins.forEach(b => L.push({ id: "bin:" + b.id, name: b.path, group: "Show bin" }));
  try { L.push(...fileItems()); } catch (e) {}
  FEEL_LIST.forEach(([n, c]) => L.push({ id: "feel:" + c.join(","), name: "Ease: " + n, group: "Easing" }));
  const own = LS.get("afq_own", "0") === "1";   // AssetFlow's own items are only listed when asked for: then don't even build them (reading the presets froze the panel for 1-2 s a few seconds after start)
  if (own) { try { if (window._afAnim && window._afAnim.items) L.push(...window._afAnim.items()); } catch (e) {}
    try { if (window._afMore && window._afMore.trItems) L.push(...window._afMore.trItems()); } catch (e) {} }
  try { if (window._afEdit && window._afEdit.items) L.push(...window._afEdit.items()); } catch (e) {}   // trims, beats, levels: editing commands, always listed
  (FX || []).forEach(n => L.push({ id: "fx:" + n, name: n, group: "Premiere effect" }));
  (AFX || []).forEach(n => L.push({ id: "afx:" + n, name: n, group: "Premiere audio effect" }));
  /* like Excalibur: only Premiere's own things unless Settings › Custom presets asks for AssetFlow's own effects and presets too */
  if (!own) return L.filter(x => !/^(anim|look|mine|cap|feel|tr:own):/.test(x.id) && !/^tr:own:/.test(x.id));
  return L; }
async function writeCmdList(){ try { await effectsList(); fs.mkdirSync(AF, { recursive: true }); const L = items();
    fs.writeFileSync(CMD_LIST + ".part", JSON.stringify({ at: Date.now(), list: L })); fs.renameSync(CMD_LIST + ".part", CMD_LIST); return L.length; } catch (e) { blog("cmd list: " + e.message); return 0; } }
function openTab(navId){ const n = document.getElementById(navId) || [...document.querySelectorAll("#sidebar .cat-item")].find(x => { const l = x.querySelector(".cat-label"); return l && l.textContent.trim() === navId; }); if (n) n.click(); return !!n; }
async function runCommand(id){ const i = id.indexOf(":"), kind = id.slice(0, i), rest = id.slice(i + 1); blog("cmd " + id);
  try {
    if (kind === "act") { if (rest === "paste") return void (await paste()); if (rest === "cut" || rest === "up") { openTab("afi-nav"); return void (await picture(rest)); } if (rest === "zoom") { openTab("afz-nav"); return void $("afq-zload").click(); } }
    if (kind === "seq" || kind === "bin") { await callJ("afq_goto", { kind, id: rest }); return; }
    if (kind === "as") { const m = await placeFile(rest); toast(m); sentSig = ""; setTimeout(sendItems, 300); return; }
    if (kind === "nav" || kind === "tab") { if (!openTab(rest)) throw new Error("That page isn't there any more"); return; }
    if (kind === "feel") { if (!window._afEase || !window._afEase.quick) throw new Error("Easing isn't loaded"); const m = await window._afEase.quick(rest.split(",").map(Number)); return void toast(m || "✓ Eased", /^⚠/.test(m || "") ? "err" : ""); }
    if (kind === "afx") { const r = await callJ("afq_addafx", { name: rest }); if (r.error) throw new Error(r.error); if (!r.done) throw new Error("Select audio clips in the timeline first."); return void toast("\u2713 " + rest + " on " + r.done + " audio clip" + (r.done === 1 ? "" : "s")); }
    if (kind === "fx") { const r = await callJ("afq_addfx", { name: rest }); if (!r.done) throw new Error("Select clips in the timeline first."); return void toast("✓ " + rest + " on " + r.done + " clip" + (r.done === 1 ? "" : "s")); }
    if (kind === "ed") { if (!window._afEdit) throw new Error("Editing commands didn't load"); const m = await window._afEdit.run(rest); return void toast(m || "\u2713 Done", /^\u26a0/.test(m || "") ? "err" : ""); }
    if (kind === "tr") { if (!window._afMore || !window._afMore.runTr) throw new Error("Transitions aren't loaded"); return void toast(await window._afMore.runTr(id)); }
    if (kind === "anim" || kind === "look" || kind === "mine") { if (!window._afAnim || !window._afAnim.run) throw new Error("Animate isn't loaded"); const m = await window._afAnim.run(id); return void toast(m || "✓ Done", /^⚠/.test(m || "") ? "err" : ""); }
    throw new Error("Unknown command " + id); }
  catch (e) { toast(e.message, "err"); } }
try { cs && cs.addEventListener("com.assetflow.cmd.run", e => { let d = e.data; try { d = typeof d === "string" ? JSON.parse(d) : d; } catch (x) {} if (d && d.id) runCommand(d.id); }); } catch (e) {}
/* Ctrl+Space in Premiere: the search opens in its own little window (it can take the keyboard from Premiere). If that window can't open, the one in this panel does. */
function openBar(){ if (hk && hk.palette) { sendItems(); try { hk.stdin.write("show\n"); return; } catch (e) {} }
  writeCmdList().then(() => { try { if (!cs || !cs.requestOpenExtension) throw new Error("no"); cs.requestOpenExtension("com.assetflow.cmd", ""); }
  catch (e) { if (window._afPalette) window._afPalette.open(); else toast("Restart Premiere once so the search window can open.", "err"); } }); }
/* the Windows helper (one small program that's started once and stays ready):
   - listens for your shortcuts while Premiere is in front, and reads the clipboard the instant you press Paste
   - shows the search as a real window that's already loaded and filled, so Ctrl+Space opens it at once and typing is instant */
let hk = null, hkq = [];
function keysOn(){ if (hk || process.platform !== "win32") return; const ps = path.join(extDir(), "af_hotkeys.ps1"); if (!fs.existsSync(ps)) return;
  try { const kp = keyOf("paste"), kc = keyOf("cmd"), keys = [kp ? "paste=" + kp : "", kc ? "cmd=" + kc : ""].filter(Boolean).join(";");
    hk = cp.spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-File", ps, "-ParentPid", String(process.pid), "-Keys", keys || "none="], { windowsHide: true });
    const me = hk; let buf = ""; hk.stdout.setEncoding && hk.stdout.setEncoding("utf8");
    hk.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (l === "paste") paste();
      else if (l.startsWith("pasteclip ")) { let j = null; try { j = JSON.parse(l.slice(10)); } catch (e) {} paste(j); }
      else if (l.startsWith("run ")) { const id = l.slice(4); rememberCmd(id); viaHelper = Date.now() + 15000; runCommand(id); }
      else if (l === "cmd") openBar();
      else if (l.startsWith("clip ")) { const w = hkq.shift(); if (w) { try { w(JSON.parse(l.slice(5))); } catch (e) { w(null); } } }
      else if (l.startsWith("ok")) { me.ready = true; me.palette = /palette/.test(l); $("afq-ksub").textContent = keys ? "✓ ready" : ""; if (me.palette) { sendItems(); try { if (window._afTheme) me.stdin.write(window._afTheme.helperLine() + "\n"); } catch (e) {} } }
      else if (l === "shown") { sendItems(); loadProj().then(ch => { if (ch) { sentSig = ""; sendItems(); } }); }   // the search just opened: bring in new bins / sequences
      else if (l.startsWith("busy")) $("afq-ksub").textContent = "⚠ " + l.slice(5) + " is taken by another app";
      else if (l.startsWith("log ")) blog("helper: " + l.slice(4)); } });
    hk.on("exit", () => { if (hk === me) hk = null; hkq.splice(0).forEach(w => w(null)); $("afq-ksub").textContent = ""; }); hk.on("error", () => { if (hk === me) hk = null; }); } catch (e) { blog("helper: " + e.message); } }
window._afHelper = { ready: () => !!(hk && hk.ready && hk.palette), send: l => { try { hk.stdin.write(l + "\n"); return true; } catch (e) { return false; } } };
function keysOff(){ if (hk) { try { hk.kill(); } catch (e) {} hk = null; } }
function helperClip(outPng){ return new Promise(ok => { if (!hk || !hk.ready) return ok(null); const t = setTimeout(() => { const i = hkq.indexOf(w); if (i >= 0) hkq.splice(i, 1); ok(null); }, 4000);
  const w = r => { clearTimeout(t); ok(r); }; hkq.push(w); try { hk.stdin.write("clip " + outPng + "\n"); } catch (e) { clearTimeout(t); hkq.pop(); ok(null); } }); }
/* the list for the search window, sent once (and again when it changes): one line per item */
const RECENT = path.join(AF, "cmd_recent.json"); let sentSig = "";
function rememberCmd(id){ try { let r = []; try { r = JSON.parse(fs.readFileSync(RECENT, "utf8")); } catch (e) {} r = [id].concat(r.filter(x => x !== id)).slice(0, 30); fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(RECENT, JSON.stringify(r)); } catch (e) {} }
function sendItems(){ if (!hk || !hk.palette) return; try { const L = items(), clean = v => String(v == null ? "" : v).replace(/[\t\r\n]+/g, " "), sig = L.length + "|" + (FX ? FX.length : 0) + "|" + PROJ.bins.length + "|" + PROJ.seqs.length + "|" + L.filter(x => /^as:/.test(x.id)).map(x => x.id + x.group).join("|");
    if (sig === sentSig) return; sentSig = sig; let r = []; try { r = JSON.parse(fs.readFileSync(RECENT, "utf8")); } catch (e) {}
    hk.stdin.write("items " + L.length + "\n" + L.map(x => [x.id, x.name, x.group, x.hint].map(clean).join("\t")).join("\n") + "\nrecent " + r.map(clean).join("\t") + "\n"); } catch (e) { blog("helper items: " + e.message); } }
function keysChanged(){ const kp = $("afq-kp").value, kc = $("afq-kc").value; LS.set("afq_keymap3", [kp ? "paste=" + kp : "", kc ? "cmd=" + kc : ""].filter(Boolean).join(";") || "none=");
  $("afq-pk").innerHTML = K(kp || "the button"); note(); keysOff(); sentSig = ""; keysOn(); }
function note(){ const v = $("afq-kp").value;
  $("afq-knote").textContent = v === "Ctrl+V" ? "Just paste like anywhere else. Screenshots, pictures, files and GIF links go on the timeline; text and clips you copied inside Premiere paste as usual. For text as a title or a colour card, use the button."
    : v === "Ctrl+Shift+V" ? "Pastes anything, text and colours too. Clips you copied inside Premiere still do Premiere's own Paste Insert." : v ? "Pastes anything, text and colours too." : ""; }
$("afq-kp").onchange = keysChanged; $("afq-kc").onchange = keysChanged; note();

window.addEventListener("beforeunload", keysOff);
setTimeout(keysOn, 800); setTimeout(() => writeCmdList().then(sendItems), 5000); setTimeout(sendItems, 15000);   // the list again once every page (and your presets) has loaded   // after the other pages have loaded; the helper also makes pasting instant

/* ---------- sidebar: three pages, each where you'd look for it (the layout script puts them in their groups) ---------- */
const PAGES = [["afp-nav", "📋", "Paste", PP], ["afz-nav", "🔍", "Zoom", PZ], ["afi-nav", "🖼️", "Cut out & upscale", PI]];
const OTHER = ["freesound-panel", "downloader-panel", "timestamp-panel", "markers-panel", "versioning-panel", "settings-panel", "afx-qc", "afl-panel", "afv-panel", "afk-panel", "aft-panel", "afa-panel", "afe-panel", "afs-panel", "afw-panel", "afr-panel"];
let hidGrid = false;
function setOpen(P, nav){ const gw = document.getElementById("grid-wrap");
  if (P) { OTHER.concat(PAGES.map(x => x[3].id)).forEach(x => { const e = document.getElementById(x); e && e !== P && e.classList.remove("open"); });
    const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
    if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
    document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); P.classList.add("open"); }
  else if (PAGES.some(x => x[3].classList.contains("open"))) { PAGES.forEach(x => x[3].classList.remove("open")); if (hidGrid && gw) { gw.style.display = ""; hidGrid = false; } } }
function install(){
  const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afs-nav") || document.getElementById("afa-nav") || document.getElementById("aft-nav"); if (!side || !gw || !after) return false; if (document.getElementById("afp-nav")) return true;
  let at = after;
  PAGES.forEach(([id, emo, name, P]) => { const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="' + esc(name) + '">' + emo + '</span> <span class="cat-label">' + esc(name) + "</span>"); nav.id = id; nav.dataset.cat = "__" + id + "__"; nav.dataset.tooltip = name;
    at.parentNode.insertBefore(nav, at.nextSibling); at = nav; gw.parentNode.insertBefore(P, gw.nextSibling);
    nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); setOpen(P, nav); }, true); });
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && !PAGES.some(x => x[0] === it.id)) setOpen(null); }, true);
  try { window._afLayout && window._afLayout.arrange(); } catch (e) {}
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
window._afQuick = { lib: { callJ, exportFrame, toast, fileUrl, esc, el, LS, toClipOf, thin, T, AF, WORK, ease, FEELS, stamp, picture: op => picture(op), drawRecent: () => drawRecent(), paste: pre => paste(pre) }, paste, runCommand, writeCmdList, items, openBar, loadFx: effectsList, hasFx: () => !!(FX && FX.length), loadProj, zoomKeys: () => zoomKeys(), toClip: (u, v) => toClip(u, v), _set: (z, b) => { Z = z; box = b; boxes = b ? [b] : []; bi = 0; }, _spots: (L, i) => { boxes = L; bi = i || 0; box = boxes[bi]; } };
})();
