/* AssetFlow search: find anything and run it with Enter.
   Two homes, same search: inside the AssetFlow panel (🔎 at the top of the sidebar, or Ctrl+K) it opens instantly over the page;
   in Premiere, Ctrl+Space opens it in its own small window (cmd.html) so you can type without clicking the panel first.
   Lists: every page, AssetFlow actions, Easing feels, Animate moves, looks and your presets, every Premiere video effect. */
(function(){
"use strict";
let fs = null, path = null, os = null; try { fs = require("fs"); path = require("path"); os = require("os"); } catch (e) {}
const cs = (() => { try { return new CSInterface(); } catch (e) { return null; } })();
const INPANEL = !!document.getElementById("sidebar");
const AF = path ? path.join((typeof process !== "undefined" && process.env.LOCALAPPDATA) || path.join(os.homedir(), "AppData", "Local"), "AssetFlow") : "";
const LIST = AF && path.join(AF, "cmd_list.json"), RECENT = AF && path.join(AF, "cmd_recent.json"), FXC = AF && path.join(AF, "cmd_effects.json");
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return d; } };
const ICON = { fx: "✨", anim: "🎬", look: "🎨", mine: "⭐", feel: "〰️", act: "⚡", nav: "📂", tab: "📂", seq: "🎞️", bin: "🗂️", tr: "🔀" };
let recent = readJ(RECENT, []) || [];

/* fuzzy match: every typed word must be found (start of a word scores best, then anywhere, then letters in order) */
function score(it, words){ const name = it.name.toLowerCase(), hay = name + " " + String(it.group || "").toLowerCase(); let s = 0;
  for (const w of words) { const i = name.indexOf(w);
    if (i === 0) s += 100; else if (i > 0 && /[\s\-_:(·]/.test(name[i - 1])) s += 80; else if (i > 0) s += 55; else if (hay.indexOf(w) >= 0) s += 30;
    else { let j = 0; for (const ch of name) { if (ch === w[j]) { j++; if (j === w.length) break; } } if (j < w.length) return -1; s += 12; } }
  const r = recent.indexOf(it.id); if (r >= 0) s += 40 - r * 2; return s - name.length * 0.05; }
function hilite(name, words){ for (const w of words) { const i = name.toLowerCase().indexOf(w); if (w && i >= 0) return esc(name.slice(0, i)) + "<b>" + esc(name.slice(i, i + w.length)) + "</b>" + esc(name.slice(i + w.length)); } return esc(name); }
function remember(id){ recent = [id].concat(recent.filter(x => x !== id)).slice(0, 30); try { fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(RECENT, JSON.stringify(recent)); } catch (e) {} }

/* the search box + list. root: where it lives; getItems(): the list; run(it): do it (returns a promise; a thrown error is shown and the box stays open) */
function Palette(root, getItems, run, close){
  root.innerHTML = '<input class="afc-q" placeholder="Search pages, tools, effects, presets, moves…" autocomplete="off" spellcheck="false"><div class="afc-l"></div>' +
    '<div class="afc-f"><span><b>↑↓</b> pick</span><span><b>Enter</b> do it</span><span><b>Esc</b> close</span><span class="afc-msg"></span></div>';
  const q = root.querySelector(".afc-q"), L = root.querySelector(".afc-l"), msg = root.querySelector(".afc-msg"); let ALL = [], shown = [], sel = 0;
  function draw(){ const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { shown = recent.map(id => ALL.find(x => x.id === id)).filter(Boolean).slice(0, 8); ALL.filter(x => /^act:|^nav:/.test(x.id)).forEach(x => { if (shown.length < 14 && shown.indexOf(x) < 0) shown.push(x); }); }
    else shown = ALL.map(it => [score(it, words), it]).filter(x => x[0] >= 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    L.innerHTML = shown.length ? shown.map((it, i) => '<div class="afc-it' + (i === sel ? " on" : "") + '" data-i="' + i + '"><span class="afc-ic">' + (ICON[it.id.split(":")[0]] || "•") + '</span><span class="afc-nm">' + hilite(it.name, words) + '</span><span class="afc-gr">' + esc(it.group || "") + (it.hint ? " · " + esc(it.hint) : "") + "</span></div>").join("")
      : '<div class="afc-em">' + (ALL.length ? "Nothing called that. Try fewer letters." : "Loading the list…") + "</div>";
    const on = L.children[sel]; on && on.scrollIntoView && on.scrollIntoView({ block: "nearest" }); }
  async function go(it){ if (!it) return; remember(it.id); msg.textContent = "";
    try { msg.textContent = "…"; await run(it); msg.textContent = ""; close(); } catch (e) { msg.textContent = "⚠ " + e.message; } }
  q.addEventListener("input", () => { sel = 0; draw(); });
  root.addEventListener("keydown", e => { e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); return close(); }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "a" || e.key === "A" || e.code === "KeyA")) { e.preventDefault(); q.focus(); q.select(); return; }   // Ctrl+A = select all the text
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
    else if (e.key === "Enter") { e.preventDefault(); go(shown[sel]); } });
  L.addEventListener("mousemove", e => { const d = e.target.closest(".afc-it"); if (d && +d.dataset.i !== sel) { sel = +d.dataset.i; [...L.children].forEach((c, i) => c.classList.toggle("on", i === sel)); } });
  L.addEventListener("click", e => { const d = e.target.closest(".afc-it"); if (d) go(shown[+d.dataset.i]); });
  return { show(){ ALL = getItems() || []; q.value = ""; sel = 0; msg.textContent = ""; draw(); setTimeout(() => { try { window.focus(); q.focus(); } catch (e) {} }, 0); },
    refresh(list){ ALL = list; draw(); }, all: () => ALL, shown: () => shown, score }; }
const CSS = ".afc-q{width:100%;box-sizing:border-box;background:#2a2a2d;border:1px solid #3a3a3e;border-radius:10px;color:#fff;font-size:15px;padding:10px 12px;outline:none}.afc-q:focus{border-color:var(--accent,#0a84ff)}" +
  ".afc-l{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:2px;min-height:0}.afc-it{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:8px;cursor:pointer}.afc-it.on{background:var(--accent,#0a84ff)}.afc-it:hover:not(.on){background:#2c2c30}" +
  ".afc-ic{width:22px;text-align:center;font-size:14px;flex:none}.afc-nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#eee;font-size:12.5px}.afc-nm b{color:#ffd60a;font-weight:600}.afc-it.on .afc-nm b{color:#fff;text-decoration:underline}" +
  ".afc-gr{font-size:10.5px;color:#8e8e93;flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.afc-it.on .afc-gr{color:#dce9ff}" +
  ".afc-f{font-size:10.5px;color:#8e8e93;display:flex;gap:12px;flex-wrap:wrap}.afc-f b{color:#ccc;font-weight:500}.afc-msg{margin-left:auto;color:#ffd60a}.afc-em{color:#8e8e93;padding:16px;text-align:center;font-size:12px}";

if (INPANEL) {
  /* ---- inside the AssetFlow panel: opens over the page at once ---- */
  const st = document.createElement("style"); st.textContent = CSS + "#afc-ov{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.5);display:none;align-items:flex-start;justify-content:center;padding:8vh 10px 10px}" +
    "#afc-ov.open{display:flex}#afc-box{width:min(560px,100%);max-height:80vh;display:flex;flex-direction:column;gap:8px;background:#1d1d1f;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:10px;box-shadow:0 18px 50px rgba(0,0,0,.6);font-family:inherit}";
  document.head.appendChild(st);
  const ov = document.createElement("div"); ov.id = "afc-ov"; ov.innerHTML = '<div id="afc-box"></div>'; document.body.appendChild(ov);
  const close = () => ov.classList.remove("open");
  ov.addEventListener("mousedown", e => { if (e.target === ov) close(); });
  const P = Palette(ov.querySelector("#afc-box"), () => window._afQuick ? window._afQuick.items() : [], async it => { if (!window._afQuick) throw new Error("Still loading"); close(); await window._afQuick.runCommand(it.id); }, close);
  window._afPalette = { open(){ ov.classList.add("open"); P.show();
      const Q = window._afQuick, again = () => { if (ov.classList.contains("open")) P.refresh(Q.items()); };
      if (Q && Q.loadFx && !Q.hasFx()) Q.loadFx().then(again); if (Q && Q.loadProj) Q.loadProj().then(ch => { if (ch) again(); }); }, close, p: P };
  document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || e.code === "Space") && !e.altKey) { e.preventDefault(); e.stopPropagation(); window._afPalette.open(); } }, true);
} else {
  /* ---- its own window (Ctrl+Space in Premiere) ---- */
  const st = document.createElement("style"); st.textContent = CSS + "html,body{margin:0;height:100%;background:#1d1d1f;overflow:hidden;font-family:'Segoe UI',Inter,system-ui,sans-serif}#w{display:flex;flex-direction:column;height:100%;padding:10px;box-sizing:border-box;gap:8px}";
  document.head.appendChild(st);
  const root = document.getElementById("w") || (() => { const d = document.createElement("div"); d.id = "w"; document.body.appendChild(d); return d; })();
  const close = () => { try { cs.closeExtension(); } catch (e) { window.close(); } };
  const jsx = code => new Promise(r => { if (!cs) return r(""); const t = setTimeout(() => r("EvalScript error. timeout"), 60000); cs.evalScript(code, v => { clearTimeout(t); r(v); }); });
  let ready = null;
  const host = () => { if (!ready) { let dir = ""; try { dir = cs.getSystemPath("extension"); } catch (e) {} const f = n => JSON.stringify((String(dir).replace(/\\/g, "/") + "/js/" + n));
      ready = jsx("$.evalFile(" + f("af_track.jsx") + "); $.evalFile(" + f("af_anim.jsx") + "); $.evalFile(" + f("af_stick.jsx") + "); $.evalFile(" + f("af_quick.jsx") + ")").then(r => { if (!/afq ok/.test(r || "")) ready = null; return r; }); } return ready; };
  const callJ = async (fn, arg) => { const h = await host(); if (!/afq ok/.test(h || "")) throw new Error("Couldn't load the Premiere helper");
    const r = await jsx(fn + "(" + (arg === undefined ? "" : JSON.stringify(JSON.stringify(arg))) + ")"); let o; try { o = JSON.parse(r); } catch (e) { throw new Error(String(r).slice(0, 120)); } if (o && o.error) throw new Error(o.error); return o; };
  const L = readJ(LIST, null), ALL = L && L.list ? L.list.slice() : [];
  if (!ALL.some(x => /^fx:/.test(x.id))) { const c = readJ(FXC, null); if (c && c.list) c.list.forEach(n => ALL.push({ id: "fx:" + n, name: n, group: "Premiere effect" })); }
  const P = Palette(root, () => ALL, async it => {
    if (/^fx:/.test(it.id)) { const r = await callJ("afq_addfx", { name: it.name }); if (!r.done) throw new Error("Select clips in the timeline first."); return; }   // effects go on right here (works even with the panel closed)
    const ev = new CSEvent("com.assetflow.cmd.run", "APPLICATION"); ev.data = JSON.stringify({ id: it.id }); cs.dispatchEvent(ev); await new Promise(r => setTimeout(r, 120)); }, close);
  try { if (cs && /^win/i.test(navigator.platform || "")) cs.registerKeyEventsInterest(JSON.stringify([{ keyCode: 65, ctrlKey: true }])); } catch (e) {}   // Ctrl+A stays in this window (select all), Premiere doesn't take it
  P.show();
  if (!ALL.some(x => /^fx:/.test(x.id))) callJ("afq_effects").then(r => { if (r.list && r.list.length) { try { fs.mkdirSync(AF, { recursive: true }); fs.writeFileSync(FXC, JSON.stringify({ at: Date.now(), list: r.list })); } catch (e) {} r.list.forEach(n => ALL.push({ id: "fx:" + n, name: n, group: "Premiere effect" })); P.refresh(ALL); } }).catch(() => {});
  window.addEventListener("focus", () => { try { root.querySelector(".afc-q").focus(); } catch (e) {} });
  window._afCmd = { score, all: () => ALL, shown: () => P.shown() };
}
})();
