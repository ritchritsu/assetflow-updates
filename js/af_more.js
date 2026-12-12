/* AssetFlow: two more pages, each in its own place in the sidebar
   🔀 Transitions (Motion): AssetFlow's seamless moves (zoom, zoom spin, whip, roll…) as Transform keyframes, plus every transition Premiere has
      (the 90+ Film Impact ones built in since 25.5), sorted by what YouTube editors use most. Live preview on your two clips; one cut or every selected cut.
   🌄 Images & GIFs (Edit): search pictures, GIFs and see-through PNGs and click one onto the timeline. No download / save / import.
   😂 Memes (Edit): trending + search GIFs (Tenor, KLIPY), meme clips with sound, meme sounds (MyInstants), one click onto the timeline. */
(function(){
"use strict";
let fs, path, https, http; try { fs = require("fs"); path = require("path"); https = require("https"); http = require("http"); } catch (e) { return; }
function start(){ const Q = window._afQuick && window._afQuick.lib; if (!Q) return false;
const { callJ, exportFrame, toast, fileUrl, esc, el, LS, toClipOf, thin, T, AF, WORK, stamp } = Q;
const blog = m => { try { window._afBootLog && _afBootLog("More: " + m); } catch (e) {} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VID = /\.(mp4|mov|mkv|avi|mxf|m4v|webm|ts|mts|wmv|flv)$/i;
document.head.appendChild(el("style", null,
  ".afm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px}.afm-tile{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);border-radius:9px;color:#ddd;padding:8px 6px;cursor:pointer;text-align:center;font-size:11px}" +
  ".afm-tile b{display:block;font-size:18px;line-height:1.2;margin-bottom:2px}.afm-tile.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.2)}.afm-tile:hover:not(.on){border-color:rgba(255,255,255,.3)}" +
  ".afm-view{position:relative;width:100%;aspect-ratio:16/9;background:#0b0d12;border-radius:8px;overflow:hidden;user-select:none;touch-action:none}.afm-view>*{pointer-events:none}.afm-view img{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;object-fit:fill}" +
  ".afm-box{position:absolute;border:2px solid #ffb020;box-shadow:0 0 0 9999px rgba(0,0,0,.4);border-radius:2px}.afm-q{display:flex;gap:6px}.afm-q input{flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);border-radius:9px;color:#eee;font-size:13px;padding:8px 10px;outline:none}.afm-q input:focus{border-color:var(--accent,#0a84ff)}" +
  ".afm-res{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:5px}.afm-img{position:relative;aspect-ratio:1;border-radius:7px;overflow:hidden;background:repeating-conic-gradient(#2a2a2a 0 25%,#1d1d1d 0 50%) 0 0/12px 12px;cursor:pointer;border:1px solid transparent}" +
  ".afm-img img{width:100%;height:100%;object-fit:cover}.afm-img.png img{object-fit:contain}.afm-img:hover{border-color:var(--accent,#0a84ff)}.afm-img.busy{opacity:.5}.afm-img.done:after{content:'✓';position:absolute;right:4px;top:2px;color:#5bd17f;font-weight:700;text-shadow:0 1px 2px #000}" +
  ".afm-more{grid-column:1/-1}"));

/* ---------- a page in the sidebar (closes the others, hides the asset grid) ---------- */
const PAGES = [];
function page(id, emo, name, html){ const P = el("div", "afq-page", '<div class="afq-wrap">' + html + "</div>"); P.id = id.replace("-nav", "-panel"); ["keydown", "keyup", "contextmenu"].forEach(t => P.addEventListener(t, e => e.stopPropagation())); PAGES.push([id, emo, name, P]); return P; }
let hidGrid = false;
const OTHER = ["freesound-panel", "downloader-panel", "timestamp-panel", "markers-panel", "versioning-panel", "settings-panel", "afx-qc", "afl-panel", "afv-panel", "afk-panel", "aft-panel", "afa-panel", "afe-panel", "afs-panel", "afw-panel", "afr-panel", "afp-panel", "afz-panel", "afi-panel"];
function setOpen(P, nav){ const gw = document.getElementById("grid-wrap");
  if (P) { OTHER.concat(PAGES.map(x => x[3].id)).forEach(x => { const e = document.getElementById(x); e && e !== P && e.classList.remove("open"); });
    const tb = document.getElementById("tags-browser"); tb && tb.classList.remove("show");
    if (gw && gw.style.display !== "none") { gw.style.display = "none"; hidGrid = true; }
    document.querySelectorAll(".cat-item").forEach(e => e.classList.toggle("active", e === nav)); P.classList.add("open"); }
  else if (PAGES.some(x => x[3].classList.contains("open"))) { PAGES.forEach(x => x[3].classList.remove("open")); if (hidGrid && gw) { gw.style.display = ""; hidGrid = false; } } }
const $ = id => { for (const p of PAGES) { const e = p[3].querySelector("#" + id); if (e) return e; } return null; };
function res(id, kind, html){ const r = $(id); r.className = "afq-res" + (html ? " show " + kind : ""); r.innerHTML = html || ""; }
function seg(id, key, def, on){ const box = $(id); let v = LS.get(key, def); const draw = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  box.querySelectorAll("button").forEach(b => b.onclick = () => { v = b.dataset.v; LS.set(key, v); draw(); on && on(v); }); draw(); return () => v; }
const xy = (v, e) => { if (window._afXY) { const q = window._afXY(v, e); return [q[0] / q[2], q[1] / q[3]]; } const b = v.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };

/* ======================= 🔀 TRANSITIONS ======================= */
/* Two sets, one page:
   ⚡ AssetFlow moves: seamless camera moves (zoom, zoom spin, whip, roll…) made of Transform keyframes on each clip, previewed live on your two frames.
   🎬 Premiere's own: every transition Premiere has, including the 90+ Film Impact ones built in since 25.5 (Zoom Blur, Flash, Light Leak, Glitch…),
      sorted into what YouTube editors use most, searchable, one click at the cut. Any transition packs you've installed show up too. */
const TR = [["zoom", "🔍", "Zoom in"], ["twist", "🌪️", "Zoom spin"], ["push", "🎥", "Camera push"], ["spin", "🌀", "Spin"], ["roll", "🔄", "Roll"],
  ["whipL", "⬅️", "Whip left"], ["whipR", "➡️", "Whip right"], ["whipU", "⬆️", "Whip up"], ["whipD", "⬇️", "Whip down"], ["punch", "💥", "Punch"]];
/* Premiere's own, by what they're for. Names match with or without "FI:", "Impacts" and "(Legacy)", so it works on 25.5 and on 26+ */
const NB = [
  ["yt", "⭐ Most used", ["zoom blur", "pull motion", "blur dissolve", "flash", "light leak", "whip", "spin motion", "glitch", "lens blur", "push", "morph cut", "luma fade", "chroma leaks", "directional blur", "stretch", "dip to white", "film dissolve", "earthquake"]],
  ["fast", "⚡ Fast", ["zoom blur", "pull motion", "spin motion", "travel motion", "whip", "push", "directional blur", "radial blur", "cross zoom", "stretch", "3d spin", "3d spinback", "roll", "3d roll", "slide", "pop motion", "spring motion", "motion camera"]],
  ["smooth", "🌫️ Smooth", ["blur dissolve", "film dissolve", "cross dissolve", "luma fade", "lens blur", "dip to black", "dip to white", "dip to color", "additive dissolve", "shape dissolve", "phosphor"]],
  ["light", "✨ Light", ["flash", "light leak", "chroma leaks", "burn chroma", "flare", "light sweep", "glow", "ray", "stripe", "solarize", "burn alpha", "film roll"]],
  ["glitch", "📺 Glitch", ["glitch", "vhs damage", "tv power", "chaos", "earthquake", "flicker", "grunge", "liquid distortion", "glass", "mosaic", "kaleidoscope"]],
  ["shape", "🧩 Shapes", ["page peel", "wave", "slice", "louver", "mirror", "frame", "fold motion", "flip motion", "block motion", "shape flow", "neon wipe", "soft wipe", "linear wipe", "radial wipe", "panel wipe", "plateau wipe", "star wipe", "stretch wipe", "clock wipe", "split"]],
  ["talk", "🗣️ Talking head", ["morph cut", "blur dissolve", "flash", "dip to white", "zoom blur"]],
  ["fav", "★ Mine", null], ["all", "All", null]];
const NDESC = { "zoom blur": "Warp-speed zoom into the next shot", "pull motion": "Smooth camera pull into the next shot", "blur dissolve": "Soft blur while it fades", "flash": "A bright flash hides the cut",
  "light leak": "Warm film light sweeps across", "whip": "Fast whip pan", "spin motion": "Spins into the next shot", "glitch": "Digital glitch", "lens blur": "Out of focus and back",
  "push": "The next shot pushes this one out", "morph cut": "Hides jump cuts in talking heads", "luma fade": "Glowing fade", "chroma leaks": "Colour light leak", "directional blur": "Motion-blurred slide",
  "stretch": "Stretches across", "dip to white": "Fades through white", "dip to black": "Fades through black", "film dissolve": "Cinematic dissolve", "earthquake": "Shakes into the next shot",
  "travel motion": "Flies into the next shot", "radial blur": "Spinning blur", "cross zoom": "Zooms out of one, into the other", "vhs damage": "Retro tape glitch", "tv power": "Old TV switching off",
  "page peel": "Page turn", "3d spin": "3D flip", "pop motion": "Snappy pop", "flare": "Lens flare", "light sweep": "A sweep of light", "burn chroma": "Colour film burn", "cross dissolve": "Plain fade" };
const norm = n => String(n || "").toLowerCase().replace(/^fi\s*:\s*/, "").replace(/\(legacy\)/g, "").replace(/\bimpacts?\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
page("aftr-nav", "🔀", "Transitions", '<div class="afq-h">🔀 Transitions</div><div class="afq-lead">Click the <b>two clips at a cut</b> (Ctrl+click), or one of them with the playhead near the cut. Select a whole row of clips to do <b>every cut</b> at once.</div>' +
  '<div class="afq-card"><div class="afq-row"><button class="afq-btn" id="aftr-use">Use this cut</button><span class="afq-sub" id="aftr-info"></span></div>' +
  '<div class="afm-view" id="aftr-view"><img id="aftr-a" alt="" draggable="false"><img id="aftr-b" alt="" draggable="false" style="display:none"><div class="afm-ov" id="aftr-ov"></div><div class="afq-empty" id="aftr-empty">Pick a cut to preview on your own shots</div></div>' +
  '<div class="afq-seg afm-tabs" id="aftr-set"><button data-v="own">⚡ AssetFlow moves</button><button data-v="pr">🎬 Premiere\'s own <span id="aftr-n"></span></button></div>' +
  '<div id="aftr-own"><div class="afm-grid" id="aftr-grid">' + TR.map(([k, i, n]) => '<button class="afm-tile" data-k="' + k + '"><b>' + i + "</b>" + n + "</button>").join("") + "</div>" +
  '<div class="afq-sub">Camera moves made with keyframes. They work on any clip, and you can change them later in Effect Controls.</div></div>' +
  '<div id="aftr-pr" style="display:none"><div class="afm-q"><input id="aftr-q" placeholder="Search Premiere\'s transitions…" autocomplete="off" spellcheck="false"></div>' +
  '<div class="afm-chips" id="aftr-cat">' + NB.map(([k, n]) => '<button data-v="' + k + '">' + n + "</button>").join("") + "</div>" +
  '<div class="afm-list" id="aftr-list"></div></div></div>' +
  '<div class="afq-card"><div class="afq-row"><span class="afq-lbl">Length</span><div class="afq-seg" id="aftr-len"><button data-v="0.3">Quick</button><button data-v="0.5">Normal</button><button data-v="0.8">Slow</button></div></div>' +
  '<div id="aftr-ownopt"><div class="afq-row"><span class="afq-lbl">Feel</span><div class="afq-seg" id="aftr-feel"><button data-v="3">Smooth</button><button data-v="5">Snappy</button></div></div>' +
  '<label class="afq-opt"><input type="checkbox" id="aftr-blur"> Motion blur</label></div>' +
  '<div class="afq-row"><button class="afq-btn" id="aftr-prev">▶ Preview</button><button class="afq-go" id="aftr-go">🔀 Put it on</button></div>' +
  '<button class="afq-btn afm-wide" id="aftr-all">Put it on every selected cut</button><div class="afq-res" id="aftr-res"></div></div>');
document.head.appendChild(el("style", null,
  ".afm-ov{position:absolute;inset:0;opacity:0}.afm-tabs{margin-top:8px}.afm-tabs button{flex:1}.afm-wide{width:100%;margin-top:6px}" +
  ".afm-chips{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.afm-chips button{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#ccc;border-radius:999px;padding:4px 9px;font-size:11px;cursor:pointer}" +
  ".afm-chips button.on{background:var(--accent,#0a84ff);border-color:var(--accent,#0a84ff);color:#fff}" +
  ".afm-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:5px;max-height:330px;overflow:auto}" +
  ".afm-tr{position:relative;text-align:left;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);border-radius:9px;color:#ddd;padding:7px 24px 7px 8px;cursor:pointer;font-size:12px;line-height:1.25}" +
  ".afm-tr small{display:block;color:#8a8f98;font-size:10px;margin-top:2px}.afm-tr.on{border-color:var(--accent,#0a84ff);background:rgba(10,132,255,.2)}.afm-tr:hover:not(.on){border-color:rgba(255,255,255,.3)}" +
  ".afm-star{position:absolute;right:5px;top:5px;color:#666;font-size:13px;line-height:1}.afm-star.on{color:#ffc83d}.afm-star:hover{color:#ffc83d}"));
let TC = null, tkind = LS.get("aftr_kind", "zoom"), tundo = null, tundoAt = "", tset = LS.get("aftr_set", "own");
let NAT = null, ncat = LS.get("aftr_cat", "yt"), npick = LS.get("aftr_pick", ""), nfav = (() => { try { return JSON.parse(LS.get("aftr_fav", "[]")) || []; } catch (e) { return []; } })();
const tlen = seg("aftr-len", "aftr_len", "0.5"), tfeel = seg("aftr-feel", "aftr_feel", "3");
const NLEN = { "0.3": 0.4, "0.5": 0.7, "0.8": 1.2 }, nlen = () => NLEN[tlen()] || 0.7;   // Premiere's own look best a little longer
$("aftr-blur").checked = LS.get("aftr_blur", "1") === "1"; $("aftr-blur").onchange = () => LS.set("aftr_blur", $("aftr-blur").checked ? "1" : "0");
function drawTiles(){ $("aftr-grid").querySelectorAll(".afm-tile").forEach(b => b.classList.toggle("on", b.dataset.k === tkind)); }
$("aftr-grid").querySelectorAll(".afm-tile").forEach(b => b.onclick = () => { tkind = b.dataset.k; LS.set("aftr_kind", tkind); drawTiles(); if (TC) tplay(); }); drawTiles();
seg("aftr-set", "aftr_set", tset, v => { tset = v; showSet(); });
function showSet(){ const pr = tset === "pr"; res("aftr-res", "", ""); $("aftr-own").style.display = pr ? "none" : ""; $("aftr-pr").style.display = pr ? "" : "none"; $("aftr-ownopt").style.display = pr ? "none" : ""; if (pr) loadNat(); }
/* ---------- AssetFlow moves ---------- */
/* the view at intensity e (0 = as it is, 1 = the middle of the transition): [scale, centre u, centre v, rotation°]. side: 1 = the clip before the cut, -1 = after */
const ARof = c => { c = c || TC || {}; return Math.max((c.W || 16) / (c.H || 9), (c.H || 9) / (c.W || 16)); };
const cover = (th, ar) => { const r = th * Math.PI / 180; return Math.max(1, (Math.abs(Math.cos(r)) + ar * Math.abs(Math.sin(r))) * 1.02); };   // the smallest scale that still fills the frame at that angle
function tview(k, e, side, ar){ ar = ar || ARof();
  if (k === "zoom") return [Math.pow(3, e), 0.5, 0.5, 0];
  if (k === "push") return [1 + 0.45 * e, 0.5, 0.5, 0];
  if (k === "spin") { const th = 180 * e * side; return [cover(th, ar) * (1 + 0.25 * e), 0.5, 0.5, th]; }
  if (k === "twist") { const th = 180 * e * side; return [cover(th, ar) * Math.pow(2.4, e), 0.5, 0.5, th]; }
  if (k === "roll") { const th = 90 * e * side; return [cover(th, ar) * (1 + 0.12 * e), 0.5, 0.5, th]; }
  if (k === "punch") return [1 + 0.32 * e, 0.5 + 0.012 * e * Math.sin(e * 41), 0.5 + 0.012 * e * Math.cos(e * 33), 2.2 * e * Math.sin(e * 27)];
  const s = Math.pow(2.6, e), d = (1 - 1 / s) / 2 * 0.98, dx = k === "whipL" ? 1 : k === "whipR" ? -1 : 0, dy = k === "whipU" ? 1 : k === "whipD" ? -1 : 0;
  return [s, 0.5 + dx * d * side, 0.5 + dy * d * side, 0]; }
/* per frame, both sides: [{t, v:[s,cu,cv,rot]}]. Before the cut it speeds up into the middle, after it slows back to rest */
function tframes(c, kind){ c = c || TC; kind = kind || tkind; const fps = c.fps || 30, half = +tlen() / 2, pw = +tfeel(), A = [], B = [], ar = ARof(c);
  const na = Math.max(2, Math.min(Math.round(half * fps), Math.floor((c.a.e - c.a.s) * fps) - 1)), nb = Math.max(2, Math.min(Math.round(half * fps), Math.floor((c.b.e - c.b.s) * fps) - 1));
  for (let i = 0; i <= na; i++) { const p = i / na; A.push({ t: c.cut - (na - i + 1) / fps, v: tview(kind, Math.pow(p, pw), 1, ar) }); }
  for (let j = 0; j <= nb; j++) { const p = 1 - j / nb; B.push({ t: c.cut + j / fps, v: tview(kind, Math.pow(p, pw), -1, ar) }); }
  return { A, B, fps }; }
const SHUT = k => /^whip|roll|twist/.test(k) ? 300 : 220;
/* both clips' keyframes go into each clip's one AssetFlow Transform (only the transition's own stretch of time is replaced) */
async function ownOn(c, kind){ const F = tframes(c, kind), blur = $("aftr-blur").checked, U = [];
  for (const [x, L] of [[c.a, F.A], [c.b, F.B]]) { const G = Object.assign({ W: c.W, H: c.H }, x), P = toClipOf(G, 0.5, 0.5);
    const keys = thin(L.map(({ t, v: [s, cu, cv, rot] }) => { const A = toClipOf(G, cu, cv); return [t, s * 100, A[0], A[1], P[0], P[1], rot]; }), x.w || c.W, x.h || c.H);
    const r = await callJ("afq_tkeys", { t: x.t, s: x.s, blur, shutter: SHUT(kind), keys }); if (!r.keys) throw new Error("Premiere didn't take the keyframes" + (r.err ? " (" + r.err + ")" : ""));
    U.push({ t: x.t, s: x.s, a: r.a, b: r.b }); }
  return U; }
/* ---------- Premiere's own ---------- */
const NCACHE = "aftr_native";
function setNat(list){ const best = {};   // one entry per transition (the modern one wins over "(Legacy)" and VR versions)
  (list || []).forEach(n => { const k = norm(n); if (!k || /^vr /.test(k)) return; /* VR ones are for 360° video */ const bad = x => (/legacy/i.test(x) ? 4 : 0) + (/^vr /i.test(x) ? 2 : 0) + (/^fi\s*:|impacts/i.test(x) ? 1 : 0); if (!best[k] || bad(n) < bad(best[k])) best[k] = n; });
  NAT = best; $("aftr-n").textContent = Object.keys(best).length ? "(" + Object.keys(best).length + ")" : ""; drawNat(); }
let natBusy = null;
function loadNat(force){ if (NAT && !force) return drawNat();
  try { const c = JSON.parse(LS.get(NCACHE, "null")); if (c && c.list && c.list.length) setNat(c.list); } catch (e) {}   // instant from last time, refreshed in the background
  if (natBusy) return natBusy;
  natBusy = callJ("afq_trlist").then(r => { if (r.list && r.list.length) { LS.set(NCACHE, JSON.stringify({ at: Date.now(), list: r.list })); setNat(r.list); } else if (!NAT) { NAT = {}; drawNat(); } })
    .catch(() => { if (!NAT) { NAT = {}; drawNat(); } }).finally(() => { natBusy = null; });
  return natBusy; }
function natShown(){ if (!NAT) return []; const q = norm($("aftr-q").value), all = Object.keys(NAT);
  if (q) return all.filter(k => q.split(" ").every(w => k.includes(w))).sort((a, b) => (b.startsWith(q) - a.startsWith(q)) || a.localeCompare(b)).map(k => NAT[k]);
  if (ncat === "all") return all.sort().map(k => NAT[k]);
  if (ncat === "fav") return nfav.filter(n => NAT[norm(n)]).map(n => NAT[norm(n)]);
  const g = NB.find(x => x[0] === ncat); return g && g[2] ? g[2].filter(k => NAT[k]).map(k => NAT[k]) : []; }
function drawNat(){ const box = $("aftr-list"); $("aftr-cat").querySelectorAll("button").forEach(b => b.classList.toggle("on", !$("aftr-q").value.trim() && b.dataset.v === ncat));
  if (!NAT) { box.innerHTML = '<div class="afq-sub">Reading Premiere\'s transitions…</div>'; return; }
  if (!Object.keys(NAT).length) { box.innerHTML = '<div class="afq-sub">Couldn\'t read Premiere\'s transitions. Open a project, then click 🎬 again.</div>'; return; }
  const L = natShown();
  box.innerHTML = L.length ? L.map(n => { const k = norm(n), f = nfav.some(x => norm(x) === k), d = NDESC[k];
      return '<button class="afm-tr' + (norm(npick) === k ? " on" : "") + '" data-n="' + esc(n) + '">' + esc(n.replace(/^FI:\s*/i, "")) + (d ? "<small>" + esc(d) + "</small>" : "") + '<span class="afm-star' + (f ? " on" : "") + '" title="Keep in ★ Mine">' + (f ? "★" : "☆") + "</span></button>"; }).join("")
    : '<div class="afq-sub">' + (ncat === "fav" ? "Click ☆ on any transition to keep it here." : "None of these are in your Premiere. Try All.") + "</div>";
  box.querySelectorAll(".afm-tr").forEach(b => b.onclick = e => { const n = b.dataset.n;
    if (e.target.classList.contains("afm-star")) { const k = norm(n); nfav = nfav.some(x => norm(x) === k) ? nfav.filter(x => norm(x) !== k) : nfav.concat([n]); LS.set("aftr_fav", JSON.stringify(nfav)); return drawNat(); }
    npick = n; LS.set("aftr_pick", n); box.querySelectorAll(".afm-tr").forEach(x => x.classList.toggle("on", x === b)); if (TC) tplay(); }); }
$("aftr-cat").querySelectorAll("button").forEach(b => b.onclick = () => { ncat = b.dataset.v; LS.set("aftr_cat", ncat); $("aftr-q").value = ""; drawNat(); });
$("aftr-q").addEventListener("input", drawNat);
$("aftr-q").addEventListener("keydown", e => { if (e.key === "Enter") { const L = natShown(); if (L[0]) { npick = L[0]; LS.set("aftr_pick", npick); drawNat(); $("aftr-go").click(); } } });
/* a rough look of Premiere's transition on your frames (the real one renders in Premiere) */
function nkind(n){ const k = norm(n);
  if (/dip to black|dip to color/.test(k)) return "dipk"; if (/dip to white|flash|glow|solarize|phosphor/.test(k)) return "dipw";
  if (/lens blur|blur dissolve/.test(k)) return "fadeblur"; if (/dissolve|luma|morph|mosaic|burn alpha|shape/.test(k)) return "fade";
  if (/leak|flare|ray|sweep|chroma|burn|stripe|light/.test(k)) return "leak"; if (/zoom|pull|radial/.test(k)) return "zoom";
  if (/spin|roll|flip|fold/.test(k)) return "spin"; if (/glitch|vhs|tv|chaos|earthquake|flicker|grunge|liquid|glass|kaleido/.test(k)) return "glitch";
  if (/whip|push|slide|directional|stretch|travel|split|wipe|page|wave|slice|louver|motion/.test(k)) return "slide"; return "fade"; }
function npaint(kind, p, W, H){ const S = (x, y) => Math.max(0, Math.min(1, (p - x) / (y - x))), bell = Math.sin(Math.PI * p), A = { op: 1, tf: "", fl: "" }, B = { op: 0, tf: "", fl: "" }, O = { bg: "", op: 0 };
  if (kind === "fade" || kind === "fadeblur") { B.op = S(0.1, 0.9); if (kind === "fadeblur") A.fl = B.fl = "blur(" + (7 * bell).toFixed(1) + "px)"; }
  else if (kind === "dipk" || kind === "dipw") { B.op = p >= 0.5 ? 1 : 0; A.op = 1 - B.op; O.bg = kind === "dipk" ? "#000" : "#fff"; O.op = kind === "dipw" ? Math.pow(bell, 1.6) : bell; if (kind === "dipw") A.fl = B.fl = "brightness(" + (1 + 1.4 * bell).toFixed(2) + ")"; }
  else if (kind === "leak") { B.op = S(0.4, 0.6); O.bg = "radial-gradient(circle at " + (20 + 70 * p) + "% 40%,rgba(255,236,190,.95),rgba(255,140,40,.75) 35%,rgba(200,40,20,.35) 65%,transparent 85%)"; O.op = bell; A.fl = B.fl = "brightness(" + (1 + 0.7 * bell).toFixed(2) + ")"; }
  else if (kind === "zoom") { const a = p < 0.5, e = a ? p * 2 : (1 - p) * 2, s = 1 + 2.2 * e * e; A.op = a ? 1 : 0; B.op = a ? 0 : 1; (a ? A : B).tf = "scale(" + s.toFixed(3) + ")"; A.fl = B.fl = "blur(" + (9 * e * e).toFixed(1) + "px)"; }
  else if (kind === "slide") { const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p); A.tf = "translateX(" + (-e * W).toFixed(1) + "px)"; B.tf = "translateX(" + ((1 - e) * W).toFixed(1) + "px)"; B.op = 1; A.fl = B.fl = "blur(" + (8 * bell).toFixed(1) + "px)"; }
  else if (kind === "spin") { const a = p < 0.5, e = a ? p * 2 : (1 - p) * 2, th = 180 * e * e * (a ? 1 : -1); A.op = a ? 1 : 0; B.op = a ? 0 : 1; (a ? A : B).tf = "rotate(" + th.toFixed(1) + "deg) scale(" + (cover(th, W / H) * (1 + 0.2 * e)).toFixed(3) + ")"; A.fl = B.fl = "blur(" + (6 * e * e).toFixed(1) + "px)"; }
  else if (kind === "glitch") { const on = p > 0.25 && p < 0.75, j = () => ((Math.random() - 0.5) * W * 0.06).toFixed(1); B.op = p < 0.5 ? (on && Math.random() < 0.35 ? 1 : 0) : (on && Math.random() < 0.35 ? 0 : 1); A.op = 1;
    if (on) { A.tf = B.tf = "translateX(" + j() + "px)"; A.fl = B.fl = "hue-rotate(" + Math.round(Math.random() * 180) + "deg) contrast(1.6) saturate(2)"; } }
  return { A, B, O }; }
/* ---------- the cut ---------- */
$("aftr-use").onclick = async () => { res("aftr-res", "", ""); try { $("aftr-empty").style.display = ""; $("aftr-empty").textContent = "Getting the two frames…";
    const r = await callJ("afq_cutpair"); TC = r; const fps = r.fps || 30;
    const fa = await exportFrame(Math.round((r.cut - 1 / fps) * fps) / fps), fb = await exportFrame(Math.round(r.cut * fps) / fps);
    if (fa) $("aftr-a").src = fileUrl(fa); if (fb) $("aftr-b").src = fileUrl(fb); $("aftr-empty").style.display = "none"; $("aftr-b").style.display = "none";
    $("aftr-info").innerHTML = "✓ <b>" + esc(r.a.name) + "</b> → <b>" + esc(r.b.name) + "</b>"; tplay(); }
  catch (e) { TC = null; $("aftr-empty").style.display = ""; $("aftr-empty").textContent = "Pick a cut to preview on your own shots"; res("aftr-res", "err", esc(e.message)); } };
let traf = 0;
function treset(){ const IA = $("aftr-a"), IB = $("aftr-b"), O = $("aftr-ov"); IA.style.transform = IB.style.transform = ""; IA.style.filter = IB.style.filter = ""; IA.style.opacity = IB.style.opacity = ""; IA.style.display = ""; IB.style.display = "none"; O.style.opacity = 0; }
function tplay(){ if (!TC) return; cancelAnimationFrame(traf); treset(); if (tset === "pr") return nplay();
  const F = tframes(), seq = F.A.concat(F.B.map(x => Object.assign({ b: 1 }, x))), t0 = performance.now(), T0 = seq[0].t, span = seq[seq.length - 1].t - T0 + 0.35, v = $("aftr-view");
  const IA = $("aftr-a"), IB = $("aftr-b"); let last = null;
  const step = now => { const t = T0 + (now - t0) / 1000 * (span > 1.2 ? 1 : 0.6), k = seq.find(x => x.t >= t) || seq[seq.length - 1], W = v.clientWidth, H = v.clientHeight, [s, cu, cv, rot] = k.v;
    const img = k.b ? IB : IA; IA.style.display = k.b ? "none" : ""; IB.style.display = k.b ? "" : "none";
    img.style.transform = "translate(" + W / 2 + "px," + H / 2 + "px) rotate(" + rot + "deg) scale(" + s + ") translate(" + (-cu * W) + "px," + (-cv * H) + "px)";
    const sp = last ? Math.abs(s - last[0]) * W * 0.5 + (Math.abs(cu - last[1]) + Math.abs(cv - last[2])) * W * s + Math.abs(rot - last[3]) * 3 : 0; last = k.v;
    img.style.filter = $("aftr-blur").checked && sp > 1 ? "blur(" + Math.min(10, sp * 0.18).toFixed(1) + "px)" : "";
    if (t < T0 + span) traf = requestAnimationFrame(step); else treset(); };
  traf = requestAnimationFrame(step); }
function nplay(){ if (!npick) return; const kind = nkind(npick), dur = nlen() * 1000 * 1.3, v = $("aftr-view"), IA = $("aftr-a"), IB = $("aftr-b"), O = $("aftr-ov"), t0 = performance.now() + 150;
  IB.style.display = ""; IB.style.opacity = 0;
  const step = now => { const p = Math.max(0, Math.min(1, (now - t0) / dur)), r = npaint(kind, p, v.clientWidth, v.clientHeight);
    const C = (x) => "translate(0,0) " + (x || "");   // scale/rotate around the middle of the frame
    IA.style.transformOrigin = IB.style.transformOrigin = "50% 50%"; IA.style.transform = C(r.A.tf); IB.style.transform = C(r.B.tf); IA.style.opacity = r.A.op; IB.style.opacity = r.B.op; IA.style.filter = r.A.fl; IB.style.filter = r.B.fl;
    O.style.background = r.O.bg; O.style.opacity = r.O.op;
    if (now - t0 < dur + 450) traf = requestAnimationFrame(step); else { treset(); IA.style.transformOrigin = IB.style.transformOrigin = ""; } };
  traf = requestAnimationFrame(step); }
$("aftr-prev").onclick = () => { if (!TC) return res("aftr-res", "err", "Click <b>Use this cut</b> first to preview on your shots."); if (tset === "pr" && !npick) return res("aftr-res", "err", "Pick a transition first."); tplay(); };
/* the cut to use right now: what's selected in Premiere (so you can just select another cut and click again), or the one you picked */
async function curCut(){ try { const r = await callJ("afq_cutpair"); if (TC && (r.a.t !== TC.a.t || Math.abs(r.a.s - TC.a.s) > 0.01)) { $("aftr-info").innerHTML = "✓ <b>" + esc(r.a.name) + "</b> → <b>" + esc(r.b.name) + "</b> <span class=\"afq-sub\">(no preview)</span>"; } return r; }
  catch (e) { if (TC) return TC; throw e; } }
const cutKey = c => c.a.t + "@" + c.a.s.toFixed(3);
async function natOn(cuts, fps){ if (!npick) throw new Error("Pick one of Premiere's transitions first.");
  const r = await callJ("afq_addtr", { name: npick, dur: nlen(), fps: fps || 30, cuts: cuts.map(c => ({ t: c.a.t, s: c.a.s })) });
  if (r.error) throw new Error(r.error);
  if (!r.done) throw new Error("Premiere didn't add it" + (r.err ? " (" + r.err + ")" : "") + ".");
  return r; }
const pretty = n => String(n).replace(/^FI:\s*/i, "");
$("aftr-go").onclick = async () => { const b = $("aftr-go"); b.disabled = true; res("aftr-res", "", "");
  try { const c = await curCut();
    if (tset === "pr") { const r = await natOn([c], c.fps); res("aftr-res", "ok", "✓ <b>" + esc(pretty(npick)) + "</b> on the cut (" + nlen() + " s)." + (r.shifted ? " One clip has no extra footage past the cut, so Premiere put it just before or after the cut instead of centred." : "") + " Click it on the timeline to change it in Effect Controls · Ctrl+Z in Premiere to take it off."); blog("native transition " + npick + " " + r.done); return; }
    if (tundo && tundoAt === cutKey(c)) { try { for (const u of tundo) await callJ("afq_unzoom", u); } catch (e) {} }   // one move per cut: the new one replaces the last
    tundo = await ownOn(c, tkind); tundoAt = cutKey(c); const name = (TR.find(x => x[0] === tkind) || [, , tkind])[2];
    res("aftr-res", "ok", "✓ <b>" + esc(name) + "</b> on the cut (" + tlen() + " s). It's a Transform effect on each clip, so you can tweak it in Effect Controls." + '<br><button class="afq-btn" id="aftr-undo">↶ Undo</button>');
    $("aftr-undo").onclick = async () => { try { for (const u of tundo || []) await callJ("afq_unzoom", u); tundo = null; tundoAt = ""; res("aftr-res", "info", "↶ Transition taken off."); } catch (e) { res("aftr-res", "err", esc(e.message)); } };
    blog("transition " + tkind); }
  catch (e) { res("aftr-res", "err", esc(e.message)); } finally { b.disabled = false; } };
$("aftr-all").onclick = async () => { const b = $("aftr-all"); b.disabled = true; res("aftr-res", "", "");
  try { const r = await callJ("afq_cuts"); if (r.error) throw new Error(r.error); const C = r.cuts.map(x => Object.assign({ W: r.W, H: r.H, fps: r.fps }, x));
    if (tset === "pr") { const q = await natOn(C, r.fps); res("aftr-res", "ok", "✓ <b>" + esc(pretty(npick)) + "</b> on " + q.done + " of " + C.length + " cuts." + (q.shifted ? " " + q.shifted + " sit just before or after their cut (no extra footage there)." : "") + " Ctrl+Z in Premiere takes them off."); return; }
    let n = 0, err = ""; for (const c of C) { res("aftr-res", "info", "Cut " + (n + 1) + " of " + C.length + "…"); try { await ownOn(c, tkind); n++; } catch (e) { err = e.message; } }
    tundo = null; const name = (TR.find(x => x[0] === tkind) || [, , tkind])[2];
    res("aftr-res", n ? "ok" : "err", n ? "✓ <b>" + esc(name) + "</b> on " + n + " of " + C.length + " cuts." + (err ? " (" + esc(err) + ")" : "") : esc(err || "Nothing done.")); }
  catch (e) { res("aftr-res", "err", esc(e.message)); } finally { b.disabled = false; } };
/* for the search (Ctrl+Space): every AssetFlow move and every Premiere transition, Enter puts it on the selected cut(s) */
function trItems(){ const L = TR.map(([k, , n]) => ({ id: "tr:own:" + k, name: "Transition: " + n, group: "AssetFlow transition" }));
  if (!NAT) { try { const c = JSON.parse(LS.get(NCACHE, "null")); if (c && c.list) setNat(c.list); } catch (e) {} }
  if (!NAT && !natBusy) loadNat();   // first time: ask Premiere in the background, the next list has them
  Object.keys(NAT || {}).sort().forEach(k => L.push({ id: "tr:pr:" + NAT[k], name: "Transition: " + pretty(NAT[k]), group: "Premiere transition" })); return L; }
async function runTr(id){ const m = /^tr:(own|pr):(.+)$/.exec(id); if (!m) throw new Error("Unknown transition");
  let cuts, fps = 30; try { const r = await callJ("afq_cuts"); if (r.error) throw new Error(r.error); cuts = r.cuts.map(x => Object.assign({ W: r.W, H: r.H, fps: r.fps }, x)); fps = r.fps; }
  catch (e) { const c = await callJ("afq_cutpair"); cuts = [c]; fps = c.fps; }
  if (m[1] === "pr") { const keep = npick; npick = m[2]; try { const r = await natOn(cuts, fps); return "✓ " + pretty(m[2]) + " on " + r.done + " cut" + (r.done === 1 ? "" : "s"); } finally { npick = keep; } }
  let n = 0; for (const c of cuts) { await ownOn(c, m[2]); n++; } return "✓ " + ((TR.find(x => x[0] === m[2]) || [, , m[2]])[2]) + " on " + n + " cut" + (n === 1 ? "" : "s"); }
showSet();

/* ======================= 🌄 IMAGES & GIFS ======================= */
page("afg-nav", "🌄", "Images & GIFs", '<div class="afq-h">🌄 Images &amp; GIFs</div><div class="afq-lead">Search, then <b>click one</b>: it goes on the timeline at the playhead, above your clips.</div>' +
  '<div class="afq-card"><div class="afm-q"><input id="afg-q" placeholder="e.g. shocked cat, warhammer dwarf, explosion png" autocomplete="off" spellcheck="false"><button class="afq-go" id="afg-go" style="flex:none;padding:8px 14px">Search</button></div>' +
  '<div class="afq-seg" id="afg-kind"><button data-v="img">Pictures</button><button data-v="gif">GIFs</button><button data-v="png">See-through PNG</button></div><div class="afq-sub" id="afg-sub"></div>' +
  '<div class="afm-res" id="afg-res"></div><div class="afq-res" id="afg-msg"></div></div>');
const FILT = { img: "", gif: "+filterui:photo-animatedgif", png: "+filterui:photo-transparent" };
let gq = "", gfirst = 0, gbusy = false, gall = [];
const gkind = seg("afg-kind", "afg_kind", "img", () => { if (gq) search(true); });
function get(url, hops){ return new Promise((ok, bad) => { if (window.__afFakeBing) return window.__afFakeBing(url).then(ok, bad);
  const lib = /^https:/i.test(url) ? https : http, req = lib.get(url, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" }, timeout: 15000 }, r => {
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && (hops || 0) < 4) { r.resume(); return get(new URL(r.headers.location, url).href, (hops || 0) + 1).then(ok, bad); }
    if (r.statusCode !== 200) { r.resume(); return bad(new Error("search answered " + r.statusCode)); }
    let b = ""; r.setEncoding("utf8"); r.on("data", d => b += d); r.on("end", () => ok(b)); });
  req.on("timeout", () => req.destroy(new Error("the search took too long"))); req.on("error", bad); }); }
/* Bing's image results: each one carries its full picture (murl), a small preview (turl) and a title */
function parse(html){ const out = [], re = /\bm="(\{[^"]+\})"/g; let m;
  while ((m = re.exec(html))) { try { const o = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")); if (o.murl) out.push({ full: o.murl, thumb: o.turl || o.murl, title: o.t || "" }); } catch (e) {} }
  return out; }
async function search(fresh){ if (gbusy) return; const q = $("afg-q").value.trim(); if (!q) return; if (fresh || q !== gq) { gq = q; gfirst = 0; gall = []; $("afg-res").innerHTML = ""; }
  gbusy = true; $("afg-sub").textContent = "Searching…"; res("afg-msg", "", "");
  try { const k = gkind(), url = "https://www.bing.com/images/async?q=" + encodeURIComponent(q) + "&first=" + gfirst + "&count=48&mmasync=1" + (FILT[k] ? "&qft=" + encodeURIComponent(FILT[k]) : "");
    const L = parse(await get(url)).filter(x => !gall.some(y => y.full === x.full)); gfirst += 48; gall = gall.concat(L);
    const box = $("afg-res"); box.querySelector(".afm-more") && box.querySelector(".afm-more").remove();
    L.forEach(it => { const d = el("div", "afm-img" + (k === "png" ? " png" : ""), '<img alt="" loading="lazy" draggable="false">'); d.title = it.title; const im = d.firstChild; im.src = it.thumb;
      if (k === "gif") { d.onmouseenter = () => { im.src = it.full; }; d.onmouseleave = () => { im.src = it.thumb; }; }
      d.onclick = () => place(it, d); box.appendChild(d); });
    if (L.length) { const more = el("button", "afq-btn afm-more", "More"); more.onclick = () => search(false); box.appendChild(more); }
    $("afg-sub").textContent = gall.length ? gall.length + " results · click one to put it on the timeline" + (k === "gif" ? " (hover to play)" : "") : "Nothing found. Try other words."; }
  catch (e) { $("afg-sub").textContent = ""; res("afg-msg", "err", "Couldn't search: " + esc(e.message)); } finally { gbusy = false; } }
$("afg-go").onclick = () => search(true); $("afg-q").addEventListener("keydown", e => { if (e.key === "Enter") search(true); });
async function place(it, d){ if (d.classList.contains("busy")) return; d.classList.add("busy");
  try { const info = await callJ("afq_info"), dir = path.join(info.proj && /\.prproj$/i.test(info.proj) ? path.dirname(info.proj) : path.join(AF, "pasted"), "AssetFlow Pasted"); fs.mkdirSync(dir, { recursive: true });
    const name = (it.title || "image").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "image";
    const ok = await Q.paste({ kind: "html", src: it.full, text: "", name });   // the same way as Paste: downloads it, converts odd formats, fits it to the frame
    if (ok === false) throw new Error("couldn't place it");
    d.classList.add("done"); }
  catch (e) { toast("Couldn't use that one: " + e.message + ". Try another.", "err"); }
  finally { d.classList.remove("busy"); } }

/* ======================= 😂 MEMES & SOUNDS ======================= */
/* What's trending right now, and search, from where memes live:
   GIFs: Tenor (the GIFs in Discord) + KLIPY.  Clips with sound: KLIPY's trending clips, Tenor GIFs that have sound.  Sounds: MyInstants (Vine boom, bruh, fahhh…).
   Click one: it goes on the timeline at the playhead (sounds on an audio track). Read straight from their pages, no account needed. */
const ent = s => String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
/* Tenor: the page carries its results in a data block (id="store-cache") */
function tenorParse(html){ const m = /<script[^>]*id="store-cache"[^>]*>([\s\S]*?)<\/script>/.exec(html); if (!m) return []; let j; try { j = JSON.parse(m[1]); } catch (e) { return []; }
  const out = [], seen = new Set(), walk = o => { if (!o || typeof o !== "object") return; if (o.media_formats && o.id) { if (!seen.has(o.id)) { seen.add(o.id); out.push(o); } return; } for (const k in o) walk(o[k]); }; walk(j);
  return out.map(o => { const f = o.media_formats, u = k => f[k] && f[k].url, see = !!(f.webp_transparent || f.tinywebp_transparent), audio = !!(o.hasaudio || (o.flags || []).includes("audio"));
    return { src: "Tenor", id: "t" + o.id, title: o.content_description || o.title || "gif", thumb: u("tinygif") || u("gif"), still: u("gifpreview") || u("tinygif"), full: see ? (u("gif") || u("mp4")) : (u("mp4") || u("gif")), audio, clipPrev: audio ? u("tinymp4") || u("mp4") : "" }; })
    .filter(x => x.full && x.thumb); }
/* KLIPY: a Next.js page; its data is in self.__next_f.push(...) pieces, with "$id" references between them */
function klipyParse(html){ let s = ""; const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g; let m; while ((m = re.exec(html))) { try { s += JSON.parse('"' + m[1] + '"'); } catch (e) {} }
  const refs = {}, roots = [], out = [], seen = new Set();
  s.split("\n").forEach(line => { const q = /^([0-9a-f]+):(.*)$/.exec(line); if (!q) return; const p = q[2]; if (p[0] === "[" || p[0] === "{") { try { const v = JSON.parse(p); refs[q[1]] = v; roots.push(v); } catch (e) {} } });
  const res = (v, d) => { d = d || 0; if (d > 6) return v; if (typeof v === "string" && /^\$[0-9a-f]+$/.test(v) && refs[v.slice(1)] !== undefined) return res(refs[v.slice(1)], d + 1);   // "$15d" -> that piece, all the way down
    if (v && typeof v === "object") { const o = Array.isArray(v) ? [] : {}; for (const k in v) o[k] = res(v[k], d + 1); return o; } return v; };
  const walk = o => { if (!o || typeof o !== "object") return; if (o.slug && o.file !== undefined && o.title !== undefined) { const f = res(o.file); if (f && typeof f === "object" && !seen.has(o.slug)) { seen.add(o.slug); out.push(Object.assign({}, o, { file: f })); } return; } for (const k in o) walk(o[k]); };
  roots.forEach(walk);
  /* search results sit inside a bigger piece ("initialItems":[...]): cut those lists out on their own */
  const arrAt = i => { let d = 0, j = i, str = false; for (; j < s.length; j++) { const c = s[j]; if (str) { if (c === "\\") j++; else if (c === '"') str = false; continue; } if (c === '"') str = true; else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") { d--; if (!d) break; } } return s.slice(i, j + 1); };
  for (const key of ['"initialItems":', '"items":']) { let i = 0; while ((i = s.indexOf(key, i)) >= 0) { i += key.length; if (s[i] !== "[") continue; try { walk(JSON.parse(arrAt(i))); } catch (e) {} } }
  return out.map(o => { const f = o.file, g = (sz, k) => f[sz] && f[sz][k] && f[sz][k].url;
    if (o.type === "clip") return { src: "KLIPY", id: "k" + o.slug, title: o.title || "clip", thumb: f.thumbnail_url_webp || f.thumbnail_url, still: f.thumbnail_url || f.thumbnail_url_webp, full: f.url, audio: true, clip: true, clipPrev: f.url };
    return { src: "KLIPY", id: "k" + o.slug, title: o.title || "gif", thumb: g("sm", "webp") || g("sm", "gif") || g("md", "gif"), still: g("sm", "jpg") || g("sm", "webp"), full: o.type === "sticker" ? (g("hd", "gif") || g("md", "gif")) : (g("hd", "mp4") || g("md", "mp4") || g("hd", "gif")), audio: false }; })
    .filter(x => x.full && x.thumb); }
/* MyInstants: each sound button has its mp3 and name */
function instantsParse(html){ const out = [], re = /onclick="play\('([^']+\.mp3)'[^"]*"\s+title="Play ([^"]*?) sound"/g; let m;
  while ((m = re.exec(html))) out.push({ src: "MyInstants", id: "m" + m[1], title: ent(m[2]).trim() || "sound", full: "https://www.myinstants.com" + m[1], sound: true });
  return { items: out, more: /[?&](amp;)?page=\d+/.test(html) }; }
const slug = q => q.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
page("afmm-nav", "😂", "Memes", '<div class="afq-h">😂 Memes &amp; sounds</div><div class="afq-lead">What\'s trending right now, or search. <b>Click one</b> and it goes on the timeline at the playhead (sounds on an audio track).</div>' +
  '<div class="afq-card"><div class="afq-seg afm-tabs" id="afmm-kind"><button data-v="gif">🔥 GIFs</button><button data-v="clip">🎬 Clips with sound</button><button data-v="snd">🔊 Sounds</button></div>' +
  '<div class="afm-q"><input id="afmm-q" placeholder="Search, or leave empty for trending" autocomplete="off" spellcheck="false"><button class="afq-go" id="afmm-go" style="flex:none;padding:8px 14px">Go</button></div>' +
  '<div class="afm-chips" id="afmm-tags"></div><div class="afq-sub" id="afmm-sub"></div><div id="afmm-res"></div><div class="afq-res" id="afmm-msg"></div></div>');
document.head.appendChild(el("style", null,
  ".afmm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:5px}.afmm-it{position:relative;aspect-ratio:1;border-radius:7px;overflow:hidden;background:#15181f;cursor:pointer;border:1px solid transparent}" +
  ".afmm-it img,.afmm-it video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.afmm-it:hover{border-color:var(--accent,#0a84ff)}.afmm-it.busy{opacity:.5}.afmm-it.done:after{content:'✓';position:absolute;right:5px;top:3px;color:#5bd17f;font-weight:700;text-shadow:0 1px 2px #000}" +
  ".afmm-badge{position:absolute;left:4px;top:4px;font-size:9px;background:rgba(0,0,0,.65);color:#fff;border-radius:6px;padding:1px 5px}.afmm-snd{position:absolute;right:4px;bottom:4px;font-size:11px;background:rgba(0,0,0,.65);border-radius:6px;padding:0 4px}" +
  ".afmm-list{display:flex;flex-direction:column;gap:4px}.afmm-row{display:flex;align-items:center;gap:8px;padding:5px 7px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid transparent}.afmm-row:hover{border-color:rgba(255,255,255,.18)}" +
  ".afmm-row .pl{flex:none;width:28px;height:28px;border-radius:50%;border:0;background:var(--accent,#0a84ff);color:#fff;cursor:pointer;font-size:11px}.afmm-row .pl.on{background:#ff453a}.afmm-row .nm{flex:1;min-width:0;font-size:12px;color:#ddd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
  ".afmm-row .add{flex:none}.afmm-row.done .nm:after{content:' ✓';color:#5bd17f}.afmm-more{width:100%;margin-top:6px}"));
const MTAGS = { gif: ["bruh", "reaction", "shocked", "laughing", "sigma", "skull", "crying", "wow", "facepalm", "cat", "dog", "side eye", "confused", "awkward", "nope", "yes", "dance", "clapping", "mind blown", "rage", "sad", "cringe", "thumbs up", "eye roll", "monkey", "spongebob", "anime", "rizz", "brainrot", "hello"],
  clip: ["bruh", "laugh", "fail", "wow", "anime", "cat", "dog", "scream", "dance", "sad", "angry", "shocked", "spongebob", "movie", "meme"],
  snd: ["vine boom", "bruh", "fahhh", "metal pipe", "rizz", "sad violin", "airhorn", "anime wow", "emotional damage", "windows error", "oh no", "sus", "bonk", "fart", "wow", "laugh track", "dramatic", "whoosh", "ding", "boing", "taco bell", "john cena", "mlg", "error", "spongebob", "among us", "cricket", "suspense", "nope", "yeet"] };
let mq = "", mpage = 1, mbusy = false, mlist = [], maudio = null;
const mkind = seg("afmm-kind", "afmm_kind", "gif", () => { $("afmm-q").value = ""; drawTags(); msearch(true); });
function drawTags(){ $("afmm-tags").innerHTML = MTAGS[mkind()].map(t => "<button>" + esc(t) + "</button>").join("");
  $("afmm-tags").querySelectorAll("button").forEach(b => b.onclick = () => { $("afmm-q").value = b.textContent; msearch(true); }); }
const ok = p => p.status === "fulfilled" ? p.value : [];
/* No cap: every "More" (or scrolling to the bottom) loads the next set. GIFs and clips go through more and more related
   searches on Tenor (GIFs + stickers) and KLIPY, so the list keeps going; sounds page through MyInstants. */
const GVAR = ["%", "% meme", "% reaction", "% funny", "%", "% face", "% cartoon", "% anime", "% cat", "% dog", "% movie", "% tiktok"];
const GTREND = ["", "meme", "reaction", "funny", "trending", "brainrot", "skull", "laughing", "shocked", "cringe", "dance", "cat", "dog", "anime", "sad", "wow", "awkward", "sigma", "fail", "hype"];
async function fetchKind(kind, q, pg){ const T = "https://tenor.com/", K = "https://klipy.com/", M = "https://www.myinstants.com/en/";
  if (kind === "snd") { const r = instantsParse(await get(q ? M + "search/?name=" + encodeURIComponent(q) + (pg > 1 ? "&page=" + pg : "") : pg > 1 ? M + "index/us/?page=" + pg : M + "trending/")); return { items: r.items, more: r.items.length >= 20 || r.more }; }
  const words = q ? GVAR.map(v => v.replace("%", q)) : GTREND, i = pg - 1; if (i >= words.length) return { items: [], more: false };
  const w = words[i], tq = w ? T + "search/" + slug(w) : "", more = pg < words.length;
  if (kind === "clip") { const L = [w ? get(K + "search/" + encodeURIComponent(w)).then(klipyParse) : get(K + "clips").then(klipyParse), w ? get(tq + "-gifs").then(tenorParse) : get(T + "search/meme-gifs").then(tenorParse)];
    if (i === 0 && q) L.push(get(tq + "-meme-gifs").then(tenorParse));
    const R = await Promise.allSettled(L); return { items: [].concat(...R.map(ok)).filter(x => x.audio || x.clip), more }; }
  const L = [w ? get(tq + "-gifs").then(tenorParse) : get(T).then(tenorParse), get(w ? K + "search/" + encodeURIComponent(w) : K + "gifs").then(klipyParse)];
  if (w && i % 2 === 0) L.push(get(tq + "-stickers").then(tenorParse));
  const R = await Promise.allSettled(L); if (R.every(r => r.status === "rejected")) throw R[0].reason;
  const lists = R.map(ok), mix = []; for (let j = 0; j < Math.max(...lists.map(l => l.length)); j++) lists.forEach(l => { if (l[j]) mix.push(l[j]); });   // all sources, mixed
  return { items: mix, more }; }
let mgen = 0;
async function msearch(fresh){ if (mbusy && !fresh) return; const q = $("afmm-q").value.trim(), kind = mkind(); if (fresh) { mgen++; mq = q; mpage = 1; mlist = []; $("afmm-res").innerHTML = ""; } const my = mgen;
  mbusy = true; $("afmm-sub").textContent = q ? "Searching…" : "Getting what's trending…"; res("afmm-msg", "", "");
  try { let r, L = [], tries = 0; const seen = new Set(mlist.map(x => x.id));
    for (;;) { r = await fetchKind(kind, mq, mpage); if (my !== mgen) return; L = L.concat(r.items.filter(x => !seen.has(x.id) && seen.add(x.id))); if (L.length >= 6 || !r.more || ++tries > 3) break; mpage++; }
    mlist = mlist.concat(L); mdraw(L, r.more, L.length >= 6);
    $("afmm-sub").textContent = mlist.length ? (mq ? mlist.length + " results" + (r.more ? " so far" : "") : "Trending now") + " · " + (kind === "snd" ? "▶ to hear, click the name to put it on the timeline" : "hover to play, click to put it on the timeline") : (kind === "clip" && mq ? "No clips with sound for that. Try the GIFs tab." : "Nothing found. Try other words."); }
  catch (e) { if (my === mgen) { $("afmm-sub").textContent = ""; res("afmm-msg", "err", "Couldn't reach the meme sites: " + esc(e.message)); } } finally { if (my === mgen) mbusy = false; } }
function mdraw(L, more, auto){ const box = $("afmm-res"), kind = mkind(); box.querySelector(".afmm-more") && box.querySelector(".afmm-more").remove();
  let wrap = box.firstElementChild; if (!wrap || wrap.classList.contains("afmm-more")) { wrap = el("div", kind === "snd" ? "afmm-list" : "afmm-grid"); box.prepend(wrap); }
  L.forEach(it => {
    if (it.sound) { const r = el("div", "afmm-row", '<button class="pl" title="Hear it">▶</button><span class="nm" title="Put it on the timeline"></span><button class="afq-btn add">+ Timeline</button>'); r.querySelector(".nm").textContent = it.title;
      const pl = r.querySelector(".pl"); pl.onclick = () => mplay(it.full, pl); r.querySelector(".nm").onclick = r.querySelector(".add").onclick = () => mplace(it, r); wrap.appendChild(r); return; }
    const d = el("div", "afmm-it", '<img alt="" loading="lazy" draggable="false">' + (it.clip ? '<span class="afmm-badge">clip</span>' : "") + (it.audio ? '<span class="afmm-snd" title="Has sound">🔊</span>' : "")); d.title = it.title + " · " + it.src;
    const im = d.firstChild; im.src = it.still || it.thumb; let v = null;
    d.onmouseenter = () => { if (it.clipPrev) { if (v) return; const x = v = document.createElement("video"); x.src = it.clipPrev; x.muted = false; x.volume = 0.6; x.loop = true; x.playsInline = true; d.appendChild(x);
        x.play().catch(() => { if (v !== x) return; x.muted = true; x.play().catch(() => {}); }); } else im.src = it.thumb; };   /* the mouse may leave before play() answers */
    d.onmouseleave = () => { if (v) { v.pause(); v.remove(); v = null; } im.src = it.still || it.thumb; };
    d.onclick = () => mplace(it, d); wrap.appendChild(d); });
  if (more) { const b = el("button", "afq-btn afmm-more", "Load more"); b.onclick = () => { if (mbusy) return; mpage++; msearch(false); }; box.appendChild(b);
    try { if (auto && window.IntersectionObserver) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && b.isConnected && !mbusy) { io.disconnect(); b.click(); } }, { rootMargin: "300px" }); io.observe(b); } } catch (e) {} } }
function mplay(url, btn){ if (maudio) { maudio.pause(); const was = maudio._b; maudio = null; if (was) { was.textContent = "▶"; was.classList.remove("on"); } if (was === btn) return; }
  const a = new Audio(url); a._b = btn; a.volume = 0.8; maudio = a; btn.textContent = "■"; btn.classList.add("on"); a.onended = () => { btn.textContent = "▶"; btn.classList.remove("on"); if (maudio === a) maudio = null; }; a.play().catch(() => { btn.textContent = "▶"; btn.classList.remove("on"); }); }
async function mplace(it, d){ if (d.classList.contains("busy")) return; d.classList.add("busy");
  try { const name = (it.title || "meme").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "meme";
    const ok2 = await Q.paste({ kind: "html", src: it.full, text: "", name }); if (ok2 === false) throw new Error("couldn't place it");
    d.classList.add("done"); blog("meme " + it.src + " " + (it.sound ? "sound" : it.clip ? "clip" : "gif")); }
  catch (e) { toast("Couldn't use that one: " + e.message + ". Try another.", "err"); } finally { d.classList.remove("busy"); } }
$("afmm-go").onclick = () => msearch(true); $("afmm-q").addEventListener("keydown", e => { if (e.key === "Enter") msearch(true); });
drawTags();
let mfirst = false; const mopen = () => { if (!mfirst) { mfirst = true; msearch(true); } };

/* ---------- sidebar ---------- */
function install(){
  const side = document.getElementById("sidebar"), gw = document.getElementById("grid-wrap"), after = document.getElementById("afz-nav") || document.getElementById("afp-nav"); if (!side || !gw || !after) return false; if (document.getElementById(PAGES[0][0])) return true;
  let at = after;
  PAGES.forEach(([id, emo, name, P]) => { const nav = el("div", "cat-item", '<span class="cat-emoji" data-tip="' + esc(name) + '">' + emo + '</span> <span class="cat-label">' + esc(name) + "</span>"); nav.id = id; nav.dataset.cat = "__" + id + "__"; nav.dataset.tooltip = name;
    at.parentNode.insertBefore(nav, at.nextSibling); at = nav; gw.parentNode.insertBefore(P, gw.nextSibling);
    nav.addEventListener("click", e => { e.stopPropagation(); e.preventDefault(); setOpen(P, nav); if (id === "afmm-nav") mopen(); }, true); });
  side.addEventListener("click", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (it && !PAGES.some(x => x[0] === it.id)) setOpen(null); }, true);
  try { window._afLayout && window._afLayout.arrange(); } catch (e) {}
  return true; }
if (!install()) { let n = 0; const iv = setInterval(() => { if (install() || ++n > 240) clearInterval(iv); }, 300); }
window._afMore = { tenorParse, klipyParse, instantsParse, mopen, tview, tframes: (c, k) => tframes(c, k), parse, trItems, runTr, nkind, npaint, norm, loadNat, _setT: c => { TC = c; } };
return true; }
if (!start()) { let n = 0; const iv = setInterval(() => { if (start() || ++n > 100) clearInterval(iv); }, 200); }
})();
