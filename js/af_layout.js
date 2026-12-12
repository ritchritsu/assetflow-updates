/* AssetFlow layout: groups the sidebar by what you're doing, and keeps the Tools page short (grouped, foldable cards).
   Runs after every page has added its sidebar entry. Only moves existing elements; changes no behaviour. */
(function(){
"use strict";
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const lab = t => { const d = document.createElement("div"); d.className = "cat-section-label"; d.textContent = t; d.dataset.afl = "1"; return d; };
const item = name => [...document.querySelectorAll("#sidebar .cat-item")].find(e => { const l = e.querySelector(".cat-label"); return l && l.textContent.trim() === name; });
const label = name => [...document.querySelectorAll("#sidebar .cat-section-label")].filter(e => e.textContent.trim().toLowerCase() === name.toLowerCase());

/* The sidebar, grouped by what you're doing. This one place decides where every page goes, so each has an obvious home:
   Library + Get assets (as before), then Edit · Motion · Pictures · Sound · Finish. Pages that load late are put in place when they appear. */
const SECTIONS = [["Edit", ["afw-nav", "afp-nav", "afg-nav", "afmm-nav", "afcl-nav", "aft-nav"]], ["Motion", ["afa-nav", "afe-nav", "afz-nav", "aftr-nav", "afk-nav", "afs-nav"]], ["Pictures", ["afi-nav", "afs3-nav"]],
  ["Sound", ["afv-nav", "afr-nav", "afl-nav"]], ["Finish", ["markers-nav-item", "afx-nav-qc"]]];
let arranging = false;
function sidebar(){
  const side = document.getElementById("sidebar"), dl = item("Downloads"); if (!side || !dl) return false;
  arranging = true;
  try {
    if (!side.dataset.aflOnce) { side.dataset.aflOnce = "1";
      const ic = (n, e) => { const it = item(n), x = it && it.querySelector(".cat-emoji"); if (x) x.textContent = e; }; ic("Freesound", "🌐"); ic("Audio levels", "📊");   // one 🔊 is enough (Sound FX)
      label("Utilities").forEach(l => l.textContent = "Library"); label("Setup").forEach(l => l.textContent = "Get assets"); }
    side.dataset.aflDone = "1";
    let at = dl; const after = n => { if (at.nextSibling !== n) at.parentNode.insertBefore(n, at.nextSibling); at = n; };
    for (const [name, ids] of SECTIONS) {
      let L = side.querySelector('[data-afsec="' + name + '"]'); if (!L) { L = lab(name); L.dataset.afsec = name; }
      const els = ids.map(id => document.getElementById(id)).filter(Boolean); L.style.display = els.length ? "" : "none";
      after(L); els.forEach(after); }
    /* tidy: a heading with nothing under it any more is hidden; the asset "Finish" (fonts, presets) is called Templates & presets */
    side.querySelectorAll(".cat-section-label").forEach(l => { if (l.dataset.afsec) return; let n = l.nextElementSibling;
      while (n && !n.classList.contains("cat-item") && !n.classList.contains("cat-section-label")) n = n.nextElementSibling;
      const has = !!(n && n.classList.contains("cat-item")); l.style.display = has ? "" : "none";
      if (has && /^finish$/i.test(l.textContent.trim()) && /Fonts|Presets/i.test(n.textContent)) l.textContent = "Templates & presets"; });
    search(side); }
  finally { arranging = false; }
  return true; }
/* 🔎 at the top of the sidebar: search everything (pages, tools, Premiere effects, your presets, moves). Ctrl+K here, Ctrl+Space anywhere in Premiere. */
function search(side){ if (document.getElementById("afl-search")) return;
  const st = document.createElement("style"); st.textContent = "#afl-search{display:flex;align-items:center;gap:7px;margin:2px 6px 6px;padding:6px 9px;border-radius:8px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:var(--text3,#999);font-size:11px;cursor:pointer;user-select:none}" +
    "#afl-search:hover{background:rgba(255,255,255,.1);color:#ddd}#afl-search span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#afl-search kbd{display:none;font:9.5px ui-monospace,Consolas,monospace;color:#888;border:1px solid rgba(255,255,255,.15);border-radius:4px;padding:0 4px}#sidebar.afl-wide #afl-search kbd{display:inline}#sidebar.collapsed #afl-search{justify-content:center;padding:6px 0;margin:2px 4px 6px}#sidebar.collapsed #afl-search span,#sidebar.collapsed #afl-search kbd{display:none}";
  document.head.appendChild(st);
  const b = document.createElement("div"); b.id = "afl-search"; b.title = "Search everything (Ctrl+K here, Ctrl+Space in Premiere)"; b.innerHTML = "🔎 <span>Search</span><kbd>Ctrl K</kbd>"; side.classList.toggle("afl-wide", side.clientWidth > 170);
  const tog = document.getElementById("afl-tog"); side.insertBefore(b, tog ? tog.nextSibling : side.firstChild);
  b.onclick = e => { e.stopPropagation(); window._afPalette ? window._afPalette.open() : (window._afQuick && window._afQuick.openBar()); }; }
window._afLayout = { arrange: () => sidebar() };
(() => { let t = 0; const side = document.getElementById("sidebar"); if (!side || !window.MutationObserver) return;
  new MutationObserver(() => { if (arranging) return; clearTimeout(t); t = setTimeout(sidebar, 60); }).observe(side, { childList: true }); })();

/* the mouse position inside an element, in that element's own pixels: [x, y, width, height].
   AssetFlow's interface zoom (the size slider) scales the page with CSS zoom; Premiere's built-in browser then reports mouse positions and element
   positions in different units, so anything you drag on was off by the zoom (that's why grabbing the 3D picture missed). This gets it right in old and new versions. */
let XYMODE = 0;   // 1 = element positions are in screen pixels like the mouse (new Chromium), 2 = they're in zoomed-down units (older Chromium, Premiere 2024/2025)
function zoomOf(el){ let z = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const v = parseFloat(getComputedStyle(n).zoom); if (v > 0 && isFinite(v)) z *= v; } return z; }
function xyMode(){ if (XYMODE) return XYMODE; const host = document.getElementById("app-scaler") || document.body, d = document.createElement("div");
  d.style.cssText = "position:absolute;left:0;top:0;width:100px;height:10px;visibility:hidden;pointer-events:none"; host.appendChild(d);
  const z = zoomOf(d), w = d.getBoundingClientRect().width; d.remove(); if (Math.abs(z - 1) < 0.02) return 1;   // no zoom right now: can't tell yet, and it doesn't matter
  XYMODE = Math.abs(w - 100 * z) < Math.abs(w - 100) ? 1 : 2; return XYMODE; }
window._afXY = function(el, e){ const W = el.clientWidth || 1, H = el.clientHeight || 1, r = el.getBoundingClientRect(), z = zoomOf(el), k = Math.abs(z - 1) < 1e-3 || xyMode() === 1 ? 1 : z;
  return [(e.clientX / k - r.left) * W / (r.width || W), (e.clientY / k - r.top) * H / (r.height || H), W, H]; };

const SUM = { "aft-caps": "word-by-word or editable", "aft-sfx": "whooshes lined up on cuts", "aft-loud": "punch in on shouts and hits", "aft-bleep": "silence + bleep bad words", "aft-mus": "song ends exactly on time", "aft-batch": "one setting on many clips", "aft-fitc": "fit or fill the frame", "aft-unnest": "turn a nest back into its clips", "aft-clean": "unused items, tidy bins", "aft-relink": "relink offline media", "aft-export": "many presets in one go", "aft-wc": "edit by transcript" };
const GROUPS = [["On the timeline", ["aft-caps", "aft-sfx", "aft-loud", "aft-bleep", "aft-mus", "aft-batch", "aft-fitc", "aft-unnest"]], ["Project", ["aft-clean", "aft-relink"]], ["Export", ["aft-export"]], ["Apps", ["aft-wc"]]];
function tools(){
  const box = document.getElementById("aft-cards"); if (!box) return false;
  if (!GROUPS.every(([, ids]) => ids.every(id => document.getElementById(id)))) return false;
  if (box.dataset.aflDone) return true; box.dataset.aflDone = "1";
  const st = document.createElement("style");
  st.textContent = ".afl-g{font-size:10px;text-transform:uppercase;letter-spacing:.07em;color:var(--text3,#888);margin:6px 2px 0}" +
    ".aft-card>.aft-t{cursor:pointer;display:flex;align-items:center;gap:8px;margin:0;user-select:none}.aft-card>.aft-t:after{content:'';margin-left:auto;width:6px;height:6px;border-right:1.5px solid #888;border-bottom:1.5px solid #888;transform:rotate(-45deg);transition:transform .15s}" +
    ".aft-card.afl-open>.aft-t:after{transform:rotate(45deg)}.aft-card>.afl-body{display:none;margin-top:8px}.aft-card.afl-open>.afl-body{display:block}.aft-card .afl-sum{font-size:10.5px;color:var(--text3,#888);font-weight:400;margin-left:2px}" +
    ".aft-card:not(.afl-open):hover{background:rgba(255,255,255,.055)}" +
    ".aft-card .aft-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0;font-size:11px;color:var(--text2,#bbb)}.aft-card .aft-row input[type=number]{width:58px;flex:0 0 auto}.aft-card .aft-row select{max-width:100%}.aft-card .aft-out{font-size:11px;color:var(--text2,#aaa);margin-top:6px;line-height:1.45;min-height:14px}";
  document.head.appendChild(st);
  const open = new Set((LS.get("afl_open", "aft-caps") || "").split(",").filter(Boolean));
  for (const [g, ids] of GROUPS) { const h = document.createElement("div"); h.className = "afl-g"; h.textContent = g; box.appendChild(h);
    for (const id of ids) { const c = document.getElementById(id), t = c.querySelector(".aft-t"); if (!t) { box.appendChild(c); continue; }
      const body = document.createElement("div"); body.className = "afl-body"; while (t.nextSibling) body.appendChild(t.nextSibling); c.appendChild(body);
      if (SUM[id]) { const s = document.createElement("span"); s.className = "afl-sum"; s.textContent = SUM[id]; t.appendChild(s); }
      if (open.has(id)) c.classList.add("afl-open");
      t.onclick = () => { c.classList.toggle("afl-open"); if (c.classList.contains("afl-open")) open.add(id); else open.delete(id); LS.set("afl_open", [...open].join(",")); };
      box.appendChild(c); } }
  return true; }

/* A narrow panel (AssetFlow opens 420 px wide): the sidebar shrinks to its icons so the page gets the room. The « button pins it open or closed. */
function narrow(){ const side = document.getElementById("sidebar"); if (!side) return;
  if (!document.getElementById("afl-side-css")) { const st = document.createElement("style"); st.id = "afl-side-css";
    st.textContent = "#afl-tog{display:flex;align-items:center;justify-content:center;height:18px;margin:0 2px 2px;border-radius:7px;color:var(--text3,#888);font-size:11px;cursor:pointer;user-select:none;position:relative;z-index:1}#afl-tog:hover{background:rgba(255,255,255,.07);color:#ddd}" +
      "#afl-tip{display:none;position:fixed;z-index:9999;pointer-events:none;background:rgba(28,28,32,.97);color:#eee;font-size:11px;font-weight:500;padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.14);box-shadow:0 6px 18px rgba(0,0,0,.45);white-space:nowrap}" +
      "#sidebar.collapsed .cat-count{display:none}#sidebar.collapsed .cat-item{min-height:28px}#sidebar.collapsed .cat-section-label[data-afl]{opacity:1;max-height:1px;height:1px;padding:0;margin:5px 9px;background:rgba(255,255,255,.1);overflow:hidden;color:transparent}";
    document.head.appendChild(st); }
  let tog = document.getElementById("afl-tog");
  if (!tog) { tog = document.createElement("div"); tog.id = "afl-tog"; side.insertBefore(tog, side.firstChild);
    tog.onclick = () => { LS.set("afl_side", side.classList.contains("collapsed") ? "open" : "closed"); narrow(); }; }
  const pref = LS.get("afl_side", "auto"), on = pref === "closed" || (pref === "auto" && window.innerWidth < 480);
  if (side.classList.contains("collapsed") !== on) side.classList.toggle("collapsed", on);
  tog.textContent = on ? "»" : "«"; tog.title = on ? "Show the names" : "Icons only (more room for the page)";
  /* icons only: the name pops up beside the icon the moment the pointer is on it (the sidebar clips anything drawn inside it, so this floats above the page) */
  if (!side.dataset.aflTip) { side.dataset.aflTip = "1"; const tip = document.createElement("div"); tip.id = "afl-tip"; document.body.appendChild(tip);
    side.addEventListener("mouseover", e => { const it = e.target.closest && e.target.closest(".cat-item"); if (!it || !side.classList.contains("collapsed")) { tip.style.display = "none"; return; }
      const l = it.querySelector(".cat-label"), t = l && l.textContent.trim(); if (!t) { tip.style.display = "none"; return; } const r = it.getBoundingClientRect(); tip.textContent = t; tip.style.display = "block"; tip.style.left = Math.round(r.right + 8) + "px"; tip.style.top = Math.round(r.top + r.height / 2 - 11) + "px"; });
    side.addEventListener("mouseleave", () => { tip.style.display = "none"; }); side.addEventListener("click", () => { tip.style.display = "none"; }, true); } }
/* Markers: pick a colour by its colour (the page asked for a number from 0 to 7) */
function markers(){ const inp = document.getElementById("mkr-color-filter"); if (!inp) return false; if (inp.dataset.afl) return true; inp.dataset.afl = "1";
  const C = [["green", "#6aa84f"], ["red", "#d9534f"], ["purple", "#9b6bd6"], ["orange", "#e8913a"], ["yellow", "#e2c94a"], ["white", "#e8e8e8"], ["blue", "#4a90d9"], ["cyan", "#4ac6c6"]];
  const st = document.createElement("style"); st.textContent = ".afl-mk{display:flex;gap:5px;align-items:center;flex:0 0 auto}.afl-mk button{width:16px;height:16px;border-radius:50%;border:2px solid transparent;opacity:.7;cursor:pointer;padding:0}.afl-mk button:hover{opacity:1}.afl-mk button.on{border-color:#fff;opacity:1;box-shadow:0 0 0 1px rgba(0,0,0,.6)}.mkr-filter-row{flex-wrap:wrap}"; document.head.appendChild(st);
  const box = document.createElement("div"); box.className = "afl-mk"; box.innerHTML = C.map(([n, c], i) => '<button data-i="' + i + '" title="Only ' + n + ' markers (click again for all)" style="background:' + c + '"></button>').join("");
  inp.style.display = "none"; inp.parentNode.appendChild(box);
  box.querySelectorAll("button").forEach(b => b.onclick = () => { const off = inp.value === b.dataset.i; inp.value = off ? "" : b.dataset.i; box.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b && !off)); inp.dispatchEvent(new Event("input", { bubbles: true })); });
  markers2();
  return true; }
/* Markers page: a real page header, click a timecode to jump the playhead there, an empty state that says how to add one,
   and export buttons that only light up when there is something to export */
function markers2(){ const pnl = document.getElementById("markers-panel"), list = document.getElementById("mkr-list"); if (!pnl || !list || pnl.dataset.afl2) return; pnl.dataset.afl2 = "1";
  const st = document.createElement("style"); st.textContent = "#markers-panel .cap-section+.cap-section{margin-top:10px}#markers-panel .afl-mk-h{font-size:14px;font-weight:600;color:var(--text);margin:0 0 2px;text-transform:none;letter-spacing:0}#markers-panel .afl-mk-hint{font-size:10.5px;color:var(--text3);line-height:1.5;margin-bottom:8px}#mkr-seq-card{padding:5px 10px!important}#markers-panel .mkr-tc{cursor:pointer;border-radius:4px;padding:1px 3px}#markers-panel .mkr-tc:hover{background:rgba(10,132,255,.18);color:var(--accent)}#markers-panel .mkr-export-btn:disabled{opacity:.35;cursor:default}#markers-panel .mkr-export-row{flex-wrap:wrap}#markers-panel .mkr-export-btn{min-width:90px}";
  document.head.appendChild(st);
  const ts = pnl.querySelectorAll(".cap-section-title");
  if (ts[0]) { ts[0].textContent = "Markers"; ts[0].classList.add("afl-mk-h"); const h = document.createElement("div"); h.className = "afl-mk-hint"; h.textContent = "Every marker on the open sequence. Click a timecode to jump there. Tick markers to export them or copy them as YouTube chapters."; ts[0].after(h); }
  const sc = document.getElementById("mkr-seq-card"), rb = document.getElementById("mkr-refresh-btn");
  if (sc && rb) { const w = document.createElement("div"); w.style.cssText = "display:flex;gap:6px;align-items:stretch"; sc.before(w); w.appendChild(sc); w.appendChild(rb); sc.style.flex = "1"; sc.style.minWidth = "0"; rb.style.marginLeft = "0"; if (ts[1]) ts[1].parentNode.style.display = "none"; }
  else if (ts[1]) ts[1].style.display = "none";
  list.addEventListener("click", e => { const tc = e.target.closest(".mkr-tc"); if (!tc) return; e.stopPropagation(); const row = tc.closest(".mkr-item"), i = row ? +row.dataset.idx : NaN; if (!(i >= 0) || typeof evalScript !== "function") return;
    evalScript('(function(i){var s=app.project.activeSequence;if(!s)return"0";var a=[],m=s.markers.getFirstMarker();while(m){a.push(m);m=s.markers.getNextMarker(m);}a.sort(function(x,y){return x.start.seconds-y.start.seconds});if(!a[i])return"0";s.setPlayerPosition(a[i].start.ticks);return"1"})(' + i + ')', () => {}); }, true);
  const sync = () => { const has = !!list.querySelector(".mkr-item"); pnl.querySelectorAll(".mkr-export-btn").forEach(b => { b.disabled = !has; b.title = has ? "" : "Load markers first (\u21ba Refresh)"; });
    list.querySelectorAll(".mkr-tc").forEach(t => { if (!t.title) t.title = "Jump the playhead here"; });
    const em = list.querySelector(".mkr-empty"); if (em && /^No markers on this sequence yet\.$/.test(em.textContent)) em.innerHTML = "No markers on this sequence yet.<br><span style=\"font-size:10px\">Press <b>M</b> in Premiere's timeline to add one, then \u21ba Refresh.</span>"; };
  new MutationObserver(sync).observe(list, { childList: true }); const row = pnl.querySelector(".mkr-export-row"); if (row) new MutationObserver(sync).observe(row, { childList: true }); sync(); }
/* Every page title starts with the same icon as its sidebar button, so the page you land on matches the one you clicked */
const HEADS = [["aft-nav", "#aft-panel .aft-h"], ["afa-nav", "#afa-panel .afa-h"], ["afe-nav", "#afe-panel .afe-h"], ["afk-nav", "#afk-panel .afk-h"], ["afv-nav", "#afv-panel .afv-h"],
  ["afr-nav", "#afr-panel .afr-h"], ["afl-nav", "#afl-panel .afl-h"], ["afx-nav-qc", "#afx-qc .afx-sec h3"], ["markers-nav-item", "#markers-panel .afl-mk-h"]];
function heads(){ let all = true; for (const [nav, sel] of HEADS) { const n = document.getElementById(nav), h = document.querySelector(sel); if (!n || !h) { all = false; continue; } if (h.dataset.aflIco) continue;
    const e = n.querySelector(".cat-emoji"), ico = e ? e.textContent.trim() : ""; h.dataset.aflIco = "1"; if (!ico || /^\p{Extended_Pictographic}/u.test(h.textContent.trim())) continue;
    h.insertBefore(document.createTextNode(ico + " "), h.firstChild); if (sel.indexOf("h3") > 0) h.style.fontSize = "14px"; } return all; }
/* Empty pages say what to do next, instead of the same "Nothing here yet" everywhere */
(function(){ const se = window.showEmpty; if (typeof se !== "function" || se._afl) return;
  const W = function(kind){ const r = se.apply(this, arguments); try { if (kind === "category") { const c = typeof currentCat !== "undefined" ? currentCat : "";
      const T = { favorites: ["\u2b50", "No favorites yet", "Click the \u2606 on any card (or right-click \u203a Add to / remove from Favorites) to keep it here."],
        recent: ["\ud83d\udd52", "Nothing used yet", "Assets you put into Premiere show up here, newest first."] }[c] || ["\ud83d\udced", "Nothing here yet", "No files of this kind in your library folders yet. Add some, then press R (or \u21bb at the top) to rescan."];
      const i = document.getElementById("empty-icon"), t = document.getElementById("empty-title"), d = document.getElementById("empty-desc"); if (i) i.textContent = T[0]; if (t) t.textContent = T[1]; if (d) d.textContent = T[2]; } } catch (e) {} return r; };
  W._afl = 1; window.showEmpty = W; })();
/* On a tool page the library's search box, card-size and sort bars do nothing: they step aside so the page gets their room (about a third more on a small panel) */
const TOOLP = ["afx-qc", "afl-panel", "afv-panel", "afk-panel", "aft-panel", "afa-panel", "afw-panel", "afe-panel", "afs-panel", "afp-panel", "afz-panel", "afi-panel", "afr-panel", "aftr-panel", "afg-panel", "afmm-panel", "markers-panel", "freesound-panel", "downloader-panel", "versioning-panel"], seen = new Set();
function chrome(){ const app = document.getElementById("app") || document.body, on = TOOLP.some(id => { const e = document.getElementById(id); return e && e.classList.contains("open"); }); if (app.classList.contains("afl-tool") !== on) app.classList.toggle("afl-tool", on); }
function watchPages(){ if (!document.getElementById("afl-tool-css")) { const st = document.createElement("style"); st.id = "afl-tool-css"; st.textContent = ".afl-tool #search-wrap,.afl-tool #sort-bar{display:none!important}#freesound-search-btn{flex:0 0 auto!important}#afx-qc-stop:disabled{display:none}"; document.head.appendChild(st); }
  TOOLP.forEach(id => { if (seen.has(id)) return; const e = document.getElementById(id); if (!e) return; seen.add(id); new MutationObserver(chrome).observe(e, { attributes: true, attributeFilter: ["class"] }); }); chrome(); return seen.size === TOOLP.length; }
let rz = 0; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(narrow, 80); });

let n = 0; const iv = setInterval(() => { const a = sidebar(), b = tools(), c = markers(), d = watchPages(), e = heads(); narrow(); if ((a && b && c && d && e && n > 40) || ++n > 200) clearInterval(iv); }, 250);
})();
