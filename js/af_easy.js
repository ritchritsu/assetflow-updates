/* AssetFlow "easy" pass: every page shows the everyday task first and moves the rarely-used options under one
   "More options" fold. Nothing is removed: the same controls (same ids, same saved settings) are only moved, so all
   page logic keeps working. Each page is one small function below; the fold remembers if you left it open. */
(function(){
"use strict";
const $ = id => document.getElementById(id);
const LSget = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const LSset = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const CSS = [
  ".afez-more{margin:14px 0 4px;border:1px solid var(--border,rgba(255,255,255,.08));border-radius:10px;background:var(--bg2,#1e1e1e)}",
  ".afez-more>summary{list-style:none;cursor:pointer;padding:9px 12px;font-size:11px;font-weight:600;color:var(--text2,#bbb);display:flex;align-items:center;gap:8px;user-select:none;border-radius:10px}",
  ".afez-more>summary::-webkit-details-marker{display:none}",
  ".afez-more>summary::before{content:'';width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);transition:transform .15s;margin:0 2px 0 1px}",
  ".afez-more[open]>summary::before{transform:rotate(45deg)}",
  ".afez-more>summary:hover{color:var(--text,#eee);background:rgba(255,255,255,.03)}",
  ".afez-more>summary .afez-sum{margin-left:auto;font-weight:400;font-size:10px;color:var(--text3,#888)}",
  ".afez-body{padding:4px 12px 12px;display:flex;flex-direction:column;gap:10px}",
  ".afez-h{font-size:12px;font-weight:600;color:var(--text,#eee);margin:2px 0 7px}",
  ".afez-hint{font-size:10px;color:var(--text3,#888);margin-top:5px;line-height:1.5}",
  ".afez-seg{display:flex;gap:4px;padding:3px;background:var(--bg3,#262626);border:1px solid var(--border,rgba(255,255,255,.08));border-radius:10px}",
  ".afez-seg button{flex:1;border:0;background:none;color:var(--text2,#bbb);font:inherit;font-size:11.5px;font-weight:500;padding:8px 6px;border-radius:7px;cursor:pointer;transition:background .12s,color .12s}",
  ".afez-seg button:hover{color:var(--text,#eee)}",
  ".afez-seg button.on{background:var(--accent,#0a84ff);color:#fff;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.3)}",
  ".afez-row{display:flex;align-items:center;gap:8px}",
  ".afez-dest{display:flex;align-items:center;gap:8px;font-size:10px;color:var(--text3,#888)}",
  ".afez-dest>span:first-child{flex:0 0 auto}",
  ".afez-dest #dl-dest-display{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:5px 8px!important}",
  ".afez-dest #dl-dest-choose{flex:0 0 auto;padding:5px 10px!important}",
  ".afez-log>summary{cursor:pointer;font-size:10px;color:var(--text3,#888);padding:4px 0;user-select:none}",
  ".afez-log>summary:hover{color:var(--text2,#bbb)}",
  "#afez-dl .btn-row{margin-top:12px}",
  "#afez-dl #dl-start-btn{padding-top:10px;padding-bottom:10px;font-size:12px}",
  ".afez-hrow{display:flex;align-items:center;gap:8px}.afez-hrow .afez-h{flex:1}",
  ".afez-link{background:none;border:0;padding:0;color:var(--text3,#888);font:inherit;font-size:10.5px;cursor:pointer}.afez-link:hover{color:var(--text,#eee);text-decoration:underline}",
  ".afez-pl{display:none;margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(var(--acc-rgb,10,132,255),.1);border:1px solid rgba(var(--acc-rgb,10,132,255),.28);font-size:10.5px;color:var(--text2,#bbb);line-height:1.45}",
  ".afez-pl.on{display:block}.afez-pl .b{display:flex;gap:6px;margin-top:6px}.afez-pl button{flex:1;border:1px solid var(--border2,rgba(255,255,255,.14));background:var(--bg3,#262626);color:var(--text,#eee);border-radius:7px;padding:5px 6px;font:inherit;font-size:10.5px;cursor:pointer}.afez-pl button:hover{border-color:var(--accent,#0a84ff)}",
  /* page Options toggle: .afez-adv bits stay hidden until it is on */
  ".afez-scope:not(.afez-o) .afez-adv{display:none!important}",
  ".afez-tog{display:flex;align-items:center;gap:6px;width:100%;margin:8px 0 2px;padding:7px 2px;background:none;border:0;border-top:1px solid var(--border,rgba(255,255,255,.08));color:var(--text3,#888);font:inherit;font-size:10.5px;font-weight:600;cursor:pointer;text-align:left}",
  ".afez-tog:hover{color:var(--text,#eee)}",
  ".afez-tog::after{content:'';width:5px;height:5px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin:-3px 0 0 2px;transition:transform .15s}",
  ".afez-o .afez-tog::after,.afez-tog[aria-expanded=true]::after{transform:rotate(-135deg);margin-top:2px}",
  ".afez-tog.sm{width:auto;margin:0;padding:0 9px;border:1px solid rgba(255,255,255,.14);border-radius:8px;min-height:28px;font-weight:500}",
  /* long explanations: two lines, Read more */
  ".afez-clamp:not(.afez-full){display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
  ".afez-rm{display:block;align-self:flex-start;text-align:left;background:none;border:0;padding:0;margin:2px 0 4px;color:var(--accent,#0a84ff);font:inherit;font-size:10px;cursor:pointer}",
  ".afez-rm:hover{text-decoration:underline}",
  /* collapsible card (header click) */
  ".afez-cc>.h{cursor:pointer;display:flex;align-items:center;gap:6px;user-select:none}",
  ".afez-cc>.h::after{content:'';width:5px;height:5px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);margin-left:auto;opacity:.6;transition:transform .15s}",
  ".afez-cc.afez-o>.h::after{transform:rotate(45deg)}",
  ".afez-cc>.h .afez-sub{font-weight:400;font-size:10px;color:var(--text3,#888)}",
  ".afez-cc.afez-o>.h .afez-sub{display:none}",
  /* Reverb: short descriptions, Apply always in reach */
  "#afr-panel .afr-fx i{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
  "#afr-panel .afez-dock{position:sticky;bottom:0;z-index:3;margin:10px -14px -14px;padding:10px 14px 12px;background:linear-gradient(180deg,transparent,var(--bg,#1a1a1a) 18%);display:flex;flex-direction:column;gap:6px}",
  "#afr-panel .afez-dock .afr-go{margin:0!important}"
].join("\n");
function css(){ if ($("afez-css")) return; const s = document.createElement("style"); s.id = "afez-css"; s.textContent = CSS; document.head.appendChild(s); }

/* one "More options" fold; remembers open/closed */
function fold(id, label, sum){
  const d = document.createElement("details"); d.className = "afez-more"; d.id = id;
  d.innerHTML = "<summary>" + label + (sum ? '<span class="afez-sum">' + sum + "</span>" : "") + '</summary><div class="afez-body"></div>';
  d.open = LSget(id) === "1"; d.addEventListener("toggle", () => LSset(id, d.open ? "1" : "0")); return d; }

/* ---------------- Downloads (YouTube) ---------------- */
function easyDownloads(){
  const urls = $("dl-urls"), body = urls && urls.closest(".settings-body"), mp4 = $("dl-toggle-mp4"), bin = $("dl-toggle-bin"), start = $("dl-start-btn");
  if (!body || !mp4 || !bin || !start || body.id === "afez-dl") return !!(body && body.id === "afez-dl");
  body.id = "afez-dl";
  const destSec = $("dl-dest-display").closest(".setting-section"), urlSec = urls.closest(".setting-section"), toggles = mp4.closest("label").parentNode;
  const btnRow = start.closest(".btn-row"), binLab = bin.closest("label"), mp4Lab = mp4.closest("label");

  /* 1. paste links */
  const t1 = urlSec.querySelector(".section-title"); if (t1) t1.style.display = "none";
  const hr = document.createElement("div"); hr.className = "afez-hrow"; hr.innerHTML = '<div class="afez-h">Paste YouTube links</div><button type="button" class="afez-link" id="afez-dl-clear">Clear</button>'; urlSec.insertBefore(hr, urlSec.firstChild);
  /* the links you leave here stay for next time (first run keeps what was there) */
  const saved = LSget("af_dl_urls"); if (saved !== null) urls.value = saved;
  const keepUrls = () => LSset("af_dl_urls", urls.value);
  $("afez-dl-clear").onclick = () => { urls.value = ""; keepUrls(); plCheck(); urls.focus(); };
  /* a video link copied from inside a playlist (watch?v=..&list=..) downloads the whole playlist: say so, one tap to choose */
  const pl = document.createElement("div"); pl.className = "afez-pl"; pl.id = "afez-dl-pl";
  pl.innerHTML = '<span>Some links are a video <b>inside a playlist</b>. Download the whole playlist, or just those videos?</span><div class="b"><button type="button" data-v="all">Whole playlist</button><button type="button" data-v="one">Just the video</button></div>';
  const isMixed = l => /[?&]v=[\w-]{6,}/.test(l) && /[?&]list=/.test(l);
  const plCheck = () => { const lines = urls.value.split("\n"), mixed = lines.some(isMixed); pl.classList.toggle("on", mixed && LSget("afez-dl-plseen-" + lines.filter(isMixed).join("|")) !== "1"); };
  pl.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const lines = urls.value.split("\n");
    if (b.dataset.v === "one") urls.value = lines.map(l => { if (!isMixed(l)) return l; try { const u = new URL(l.trim()); ["list", "index", "start_radio", "pp"].forEach(k => u.searchParams.delete(k)); return u.toString(); } catch (x) { return l.replace(/[&?](list|index|start_radio|pp)=[^&]*/g, ""); } }).join("\n");
    else LSset("afez-dl-plseen-" + lines.filter(isMixed).join("|"), "1");
    keepUrls(); plCheck(); });
  urls.addEventListener("input", () => { keepUrls(); plCheck(); });
  urls.rows = 4; urls.placeholder = "Paste YouTube links here (videos or playlists), one per line";
  const oldHint = urlSec.querySelector(".setting-hint"); if (oldHint) oldHint.style.display = "none";
  const hint = document.createElement("div"); hint.className = "afez-hint"; hint.textContent = "Anything you already downloaded is skipped."; urlSec.appendChild(hint); urlSec.appendChild(pl); plCheck();

  /* 2. audio or video (drives the original MP4 switch, which stays the real setting) */
  const seg = document.createElement("div"); seg.className = "afez-seg"; seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", "Download as");
  seg.innerHTML = '<button type="button" data-v="0" role="radio">🎵 Audio (MP3)</button><button type="button" data-v="1" role="radio">🎬 Video (MP4)</button>';
  /* video-only extras (proxies, Premiere-ready) only show in Video mode */
  const vidOnly = () => ["dl-toggle-proxy", "dl-toggle-edit"].forEach(id => { const x = $(id), l = x && x.closest("label"); if (l) l.style.display = mp4.checked ? "flex" : "none"; });
  const sync = () => { seg.querySelectorAll("button").forEach(b => { const on = (b.dataset.v === "1") === !!mp4.checked; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); }); vidOnly(); };
  seg.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const want = b.dataset.v === "1"; if (mp4.checked !== want) { mp4.checked = want; mp4.dispatchEvent(new Event("change", { bubbles: true })); } sync(); });
  mp4.addEventListener("change", sync); sync(); setTimeout(sync, 1500);
  const segWrap = document.createElement("div"); segWrap.className = "setting-section"; segWrap.innerHTML = '<div class="afez-h">Download as</div>'; segWrap.appendChild(seg);
  urlSec.parentNode.insertBefore(segWrap, urlSec.nextSibling);

  /* 3. add to Premiere + where it saves */
  const bt = binLab.querySelectorAll("div>div"); if (bt.length >= 2) { bt[bt.length - 2].textContent = "Add to my Premiere project"; bt[bt.length - 1].textContent = "Each download is imported into the open project"; }
  binLab.style.flex = "none"; binLab.style.minWidth = "0"; binLab.style.marginTop = "10px";
  segWrap.appendChild(binLab);
  const dest = document.createElement("div"); dest.className = "afez-dest"; dest.innerHTML = "<span>Saves to</span>";
  dest.appendChild($("dl-dest-display")); const choose = $("dl-dest-choose"); choose.textContent = "Change…"; dest.appendChild(choose);
  btnRow.parentNode.insertBefore(dest, btnRow.nextSibling); dest.style.marginTop = "8px";
  start.textContent = start.textContent.replace(/Download All/, "Download");

  /* 4. the log: progress bar stays visible, raw log folds away */
  const logSec = $("dl-log-section"), pre = $("dl-log");
  if (logSec && pre) { const d = document.createElement("details"); d.className = "afez-log"; d.innerHTML = "<summary>Show details</summary>"; d.open = LSget("afez-dl-log") === "1";
    const tt = logSec.querySelector(".section-title"), st = () => { if (tt) tt.style.display = d.open ? "" : "none"; };
    d.addEventListener("toggle", () => { LSset("afez-dl-log", d.open ? "1" : "0"); st(); }); pre.parentNode.insertBefore(d, pre); d.appendChild(pre); st(); }
  const tab = document.querySelector('#downloads-tabs [data-tab="dl-tab-playlist"]'); if (tab) tab.textContent = "📥 YouTube";

  /* 5. everything else, unchanged, under More options */
  const f = fold("afez-dl-more", "More options", "speed limits, folder, proxies, quality"), fb = f.querySelector(".afez-body");
  mp4Lab.style.display = "none"; /* replaced by Audio / Video above; still the real switch */
  fb.appendChild(toggles); toggles.style.margin = "0";
  const keep = $("dl-keep-orig"); if (keep) fb.appendChild(keep.closest("label"));
  const btns = $("dl-dest-reset") && $("dl-dest-reset").parentNode; if (btns) { btns.style.margin = "0"; fb.appendChild(btns); }
  const dh = $("dl-dest-hint"); if (dh) { dh.textContent = "Unless you choose a folder, downloads go to the Music folder of your library. \"Use default\" goes back to that."; fb.appendChild(dh); }
  if (destSec) destSec.style.display = "none";
  logSec ? logSec.parentNode.insertBefore(f, logSec) : body.appendChild(f);

  /* the Premiere-ready switch (af_dledit) lands next to the toggles; keep it inside the fold if it arrives late */
  const keepIn = () => { const ed = $("dl-toggle-edit"); if (ed) { const l = ed.closest("label"); if (l && !fb.contains(l)) fb.appendChild(l); } };
  keepIn(); let n = 0; const iv = setInterval(() => { keepIn(); vidOnly(); if (($("dl-toggle-edit") && $("dl-toggle-proxy")) || ++n > 60) clearInterval(iv); }, 500);
  return true; }


/* page Options toggle: mark the rarely-used bits with .afez-adv; one button shows/hides them (remembered) */
function optToggle(scope, key, label, sm){
  scope.classList.add("afez-scope"); if (LSget(key) === "1") scope.classList.add("afez-o");
  const b = document.createElement("button"); b.type = "button"; b.className = "afez-tog" + (sm ? " sm" : ""); b.dataset.k = key;
  const set = () => { const o = scope.classList.contains("afez-o"); b.textContent = o ? "Fewer options" : (label || "More options"); b.setAttribute("aria-expanded", o ? "true" : "false"); };
  b.onclick = () => { scope.classList.toggle("afez-o"); LSset(key, scope.classList.contains("afez-o") ? "1" : "0"); scope.querySelectorAll('.afez-tog[data-k="' + key + '"]').forEach(x => x._set && x._set()); };
  b._set = set; set(); return b; }
const adv = (...els) => els.forEach(e => e && e.classList && e.classList.add("afez-adv"));
const rowOf = (id, sel) => { const e = $(id); return e && e.closest(sel || ".afq-row,.afs-row,.afl-card,.afl-pk"); };

/* long explanation: two lines + Read more */
function clamp(el, min){ if (!el || el._afezC || (el.textContent || "").trim().length < (min || 130)) return; el._afezC = 1; el.classList.add("afez-clamp");
  const b = document.createElement("button"); b.type = "button"; b.className = "afez-rm"; b.textContent = "Read more";
  b.onclick = () => { const f = el.classList.toggle("afez-full"); b.textContent = f ? "Show less" : "Read more"; };
  el.parentNode.insertBefore(b, el.nextSibling); }

/* card that folds to its header (.h); closed by default unless left open */
function collapse(card, key, sub, hsel){ if (!card || card.classList.contains("afez-cc")) return; const h = card.querySelector(":scope > " + (hsel || ".h")); if (!h) return; h.classList.add("h");
  card.classList.add("afez-cc", "afez-scope"); [...card.children].forEach(c => { if (c !== h) c.classList.add("afez-adv"); });
  if (sub) { const sp = document.createElement("span"); sp.className = "afez-sub"; sp.textContent = sub; h.appendChild(sp); }
  if (LSget(key) === "1") card.classList.add("afez-o");
  h.setAttribute("role", "button"); h.tabIndex = 0; const t = () => { card.classList.toggle("afez-o"); LSset(key, card.classList.contains("afez-o") ? "1" : "0"); h.setAttribute("aria-expanded", card.classList.contains("afez-o")); };
  h.onclick = t; h.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t(); } }; h.setAttribute("aria-expanded", card.classList.contains("afez-o")); }

/* ---------------- Animate ---------------- */
function easyAnimate(){
  const P = $("afa-panel"), W = P && P.querySelector(".afa-wrap"); if (!W) return false; if (W._afez) return true; W._afez = 1;
  clamp($("afa-p"), 110);
  const fix = () => { adv(P.querySelector(".afa-pvrow"), $("afa-mdir"), $("afa-mprobe")); P.querySelectorAll("label.afa-exact").forEach(l => adv(l));
    const top = P.querySelector(".afa-mtop"); if (top && !top.querySelector(".afez-tog")) top.appendChild(optToggle(P, "afez-anim", "Options", true)); };
  fix(); new MutationObserver(fix).observe(W, { childList: true }); return true; }

/* ---------------- Markers (Beats folds away) ---------------- */
function easyMarkers(){ const B = $("afd-beats"); clamp(document.querySelector("#markers-panel .afl-mk-hint"), 110); if (!B) return false;
  collapse(B, "afez-beats", "beat markers, snap cuts to the beat"); return true; }

/* ---------------- Audio levels ---------------- */
function easyLevels(){ const P = $("afl-panel"), go = $("afl-go"); if (!P || !go || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".afl-p"));
  adv(rowOf("afl-meas", ".afl-card"), rowOf("afl-mode", ".afl-card"), P.querySelector("details.afl-more"));
  const tip = [...P.querySelectorAll(".afl-cap")].find(c => /^Tip:/.test(c.textContent.trim())); adv(tip);
  const more = P.querySelector("details.afl-more"), t = optToggle(P, "afez-levels", "How loud, and spike control");
  more ? more.parentNode.insertBefore(t, more) : go.parentNode.appendChild(t); return true; }

/* ---------------- Stick it ---------------- */
function easyStick(){ const P = $("afs-panel"), face = $("afs-face"); if (!P || !face || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp($("afs-lead"));
  adv($("afs-sl"), rowOf("afs-reset", ".afs-row"), rowOf("afs-sm", ".afs-row"));
  const r = face.closest(".afs-row"); r.parentNode.insertBefore(optToggle($("afs-stick") || P, "afez-stick", "Fine-tune (size, angle, steadiness)"), r.nextSibling); return true; }

/* ---------------- Zoom ---------------- */
function easyZoom(){ const P = $("afz-panel"), prev = $("afq-zprev"); if (!P || !prev || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".afq-lead"));
  const card = prev.closest(".afq-card"); adv($("afq-zholdrow"), rowOf("afq-zspd"), rowOf("afq-zfeel"), card && card.querySelector("label.afq-opt"));
  const r = prev.closest(".afq-row"); r.parentNode.insertBefore(optToggle(P, "afez-zoom", "More options (hold, speed, feel)"), r); return true; }

/* ---------------- Reverb & FX ---------------- */
function easyReverb(){ const P = $("afr-panel"), go = $("afr-go"), amt = $("afr-amt-row"); if (!P || !go || !amt || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".afr-p"), 110);
  const tip = () => P.querySelectorAll(".afr-fx").forEach(b => { const i = b.querySelector("i"); if (i && !b.title) b.title = i.textContent.trim(); }); tip();
  const st = $("afr-st"), dock = document.createElement("div"); dock.className = "afez-dock"; go.parentNode.insertBefore(dock, amt); dock.appendChild(amt); dock.appendChild(go); if (st) dock.appendChild(st);
  return true; }

/* ---------------- Quality check / Transitions: shorter explanations ---------------- */
function easyText(){ const q = $("afx-qc"), t = $("aftr-panel"); if (!q || !t) return false; q.querySelectorAll(".afx-hint").forEach(h => clamp(h)); clamp(t.querySelector(".afq-lead"), 110); return true; }


/* ---------------- Paste: shortcut settings fold away ---------------- */
function easyPaste(){ const k = $("afq-kp"), card = k && k.closest(".afq-card"); if (!card) return false; collapse(card, "afez-pkeys", "Ctrl+V and Ctrl+Space", ".afq-t"); return true; }

/* ---------------- Cut out & upscale ---------------- */
function easyCutout(){ const P = $("afi-panel"), c = $("afq-card"); if (!P || !c || P._afez) return !!(P && P._afez); P._afez = 1;
  const row = c.closest(".afq-row"); adv(row); row.parentNode.insertBefore(optToggle(P, "afez-cutout", "More: make it a card"), row);
  P.querySelectorAll(".afq-card .afq-p").forEach(x => { if (!row.contains(x)) clamp(x, 120); }); clamp(P.querySelector(".afq-lead")); return true; }

/* ---------------- Transitions: feel + motion blur tucked ---------------- */
function easyTrans(){ const P = $("aftr-panel"), o = $("aftr-ownopt"), prev = $("aftr-prev"); if (!P || !o || !prev || P._afez) return !!(P && P._afez); P._afez = 1;
  adv(o); const r = prev.closest(".afq-row"); r.parentNode.insertBefore(optToggle(P, "afez-trans", "More options (feel, motion blur)"), r); return true; }

/* ---------------- Versioning ---------------- */
function easyVersions(){ const P = $("versioning-panel"), inp = $("ver-custom-input"), rs = $("ver-reset-btn"); if (!P || !inp || !rs || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".cap-model-hint"), 100); const a = inp.closest(".cap-section"), b = rs.closest(".cap-section"); adv(a, b);
  const t = optToggle(P, "afez-ver", "Edit the steps (add your own, reset)"); t.style.margin = "4px 12px"; t.style.width = "auto"; a.parentNode.insertBefore(t, a); return true; }

/* ---------------- Settings: the basics first, the rest under Advanced ---------------- */
const SET_KEEP = /^(look|layout|assets root folder)$/i;
function easySettings(){ const P = $("settings-panel"), B = P && P.querySelector(".settings-body"), save = $("save-settings-btn"); if (!B || !save) return false;
  const mark = () => { B.querySelectorAll(":scope > .setting-section").forEach(sec => { const t = sec.querySelector(":scope > .section-title"); if (t && !SET_KEEP.test(t.textContent.trim())) sec.classList.add("afez-adv"); });
    ["clear-recent-settings-btn", "clear-all-btn"].forEach(id => { const e = $(id); if (e) adv(e.closest(".btn-row")); });
    const ex = $("extra-paths"); if (ex && ex.parentNode && ex.parentNode.querySelectorAll("input,textarea,select").length === 1) adv(ex.parentNode);
    if (!B.querySelector(":scope > .afez-tog")) { const t = optToggle(B, "afez-settings", "More settings (folders, presets, sound tags, Freesound, clean-up)");
      const root = [...B.querySelectorAll(":scope > .setting-section")].find(x => /assets root folder/i.test((x.querySelector(".section-title") || {}).textContent || ""));
      B.insertBefore(t, root ? root.nextSibling : save.closest(".btn-row")); } };
  mark(); new MutationObserver(() => { if (!B._afezBusy) { B._afezBusy = 1; requestAnimationFrame(() => { B._afezBusy = 0; mark(); }); } }).observe(B, { childList: true }); return true; }


/* ---------------- Track ---------------- */
function easyTrack(){ const P = $("afk-panel"), go = $("afk-go"), pin = $("afk-pin"), main = $("afk-main"); if (!P || !go || !pin || !main || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".afk-p"));
  const stick = pin.previousElementSibling; adv(stick && /Stick to/.test(stick.textContent) ? stick : null, pin, $("afk-pincap"), $("afk-chkrow"), rowOf("afk-sm", ".afk-row"));
  const hint = [...P.querySelectorAll(".afk-cap")].find(c => /zoom in where you point/i.test(c.textContent)); adv(hint);
  const card = pin.closest(".afk-card"); card.appendChild(optToggle(main, "afez-track", "More options (what it sticks to, smoothing)")); return true; }

/* ---------------- Isolate voice ---------------- */
function easyVoice(){ const P = $("afv-panel"), go = $("afv-go"), out = $("afv-out"), main = $("afv-main"); if (!P || !go || !out || !main || P._afez) return !!(P && P._afez); P._afez = 1;
  clamp(P.querySelector(".afv-p"));
  adv(out.closest(".afv-card"), $("afv-mute") && $("afv-mute").closest(".afv-card"), $("afv-linkall") && $("afv-linkall").closest(".afv-card"));
  const g = go.parentNode; g.parentNode.insertBefore(optToggle(main, "afez-voice", "More options (how it's added, extras, link clips)"), g); return true; }

/* ---------------- Tools: per-card extras ---------------- */
function easyTools(){ const cap = $("aft-caps"), sfx = $("aft-sfx"); if (!cap || !sfx || !cap.querySelector(".afl-body") || !sfx.querySelector(".afl-body") || cap._afez) return !!(cap && cap._afez); cap._afez = 1;
  clamp(document.querySelector("#aft-panel .aft-wrap > div > .aft-p"), 110);
  const card = (c, key, label, ids, before) => { const B = c.querySelector(".afl-body"), bf = $(before); if (!B || !bf) return; adv(...ids.map(i => rowOf(i, ".aft-row"))); const r = bf.closest(".aft-row"); r.parentNode.insertBefore(optToggle(B, key, label), r); };
  card(cap, "afez-tcap", "More options (colour, size, height)", ["aft-chi", "aft-cy"], "aft-canim");
  card(sfx, "afez-tsfx", "More options (spacing, volume)", ["aft-sfxmin"], "aft-sfxgo");
  const ld = $("aft-loud"); if (ld) card(ld, "afez-tloud", "More options (zoom size, spacing)", ["aft-ldz"], "aft-ldgo");
  return true; }

/* ---------------- run ---------------- */
const PAGES = [easyDownloads, easyAnimate, easyMarkers, easyLevels, easyStick, easyZoom, easyReverb, easyText, easyPaste, easyCutout, easyTrans, easyVersions, easySettings, easyTrack, easyVoice, easyTools];
function run(){ css(); let left = PAGES.slice(), n = 0;
  const go = () => { left = left.filter(fn => { try { return !fn(); } catch (e) { try { console.warn("[afez]", e); } catch (x) {} return false; } }); if (left.length && ++n < 120) setTimeout(go, n < 20 ? 250 : 1000); };
  go(); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
window._afEasy = { fold };
})();
