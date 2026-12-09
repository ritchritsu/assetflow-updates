/* YouTube chapters from your sequence markers (📍 Markers page).
   One click: the markers become a chapter list in YouTube's format (0:00 Intro, 1:23 The battle…), copied, ready to paste
   into the video description. YouTube's rules are applied for you: the list starts at 0:00, chapters are at least
   10 seconds long, and you need at least 3. Selected markers only, if you ticked some; otherwise all (after the filters). */
(function(){
"use strict";
const T = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(x).padStart(2, "0"); };
/* markers [{seconds, name}] -> {text, n, notes[]} */
function build(list, firstName){
  const notes = []; let rows = list.filter(m => m && isFinite(m.seconds)).map(m => ({ s: Math.max(0, m.seconds), name: String(m.name || "").replace(/\s+/g, " ").trim() }))
    .sort((a, b) => a.s - b.s);
  let unnamed = 0; rows.forEach((r, i) => { if (!r.name) { unnamed++; r.name = "Chapter " + (i + 1); } });
  if (unnamed) notes.push(unnamed + " marker" + (unnamed > 1 ? "s had" : " had") + " no name, so " + (unnamed > 1 ? "they're" : "it's") + " called \"Chapter N\". Rename them in Premiere for better chapters.");
  if (!rows.length || rows[0].s >= 10) rows.unshift({ s: 0, name: firstName || "Intro" }); else rows[0].s = 0;   // a first marker in the first 10 s becomes the 0:00 chapter
  const out = [rows[0]]; let dropped = 0;
  for (let i = 1; i < rows.length; i++) { if (rows[i].s - out[out.length - 1].s < 10) { dropped++; continue; } out.push(rows[i]); }
  if (dropped) notes.push(dropped + " marker" + (dropped > 1 ? "s were" : " was") + " left out: YouTube chapters must be at least 10 seconds apart.");
  if (out.length < 3) notes.push("YouTube needs at least 3 chapters to show them. Add more markers.");
  return { text: out.map(r => T(r.s) + " " + r.name).join("\n"), n: out.length, notes };
}
window._afChapters = { build, fmt: T };

function copy(text){ try { const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok; } catch (e) { return false; } }
function toast(m, k){ try { if (typeof showToast === "function") return showToast(m, k); } catch (e) {} }

function wire(){
  const csv = document.getElementById("mkr-export-csv-btn"); if (!csv) return void setTimeout(wire, 600);
  if (document.getElementById("mkr-yt-btn")) return;
  const b = document.createElement("button"); b.id = "mkr-yt-btn"; b.className = "mkr-export-btn primary"; b.textContent = "📺 Copy YouTube chapters";
  b.title = "Turns the markers into YouTube chapters (0:00 Intro, 1:23 …) and copies them for the video description";
  const box = document.createElement("div"); box.id = "mkr-yt-out"; box.style.cssText = "display:none;margin-top:8px;font-size:10.5px;line-height:1.5";
  csv.parentNode.insertBefore(b, csv); (csv.parentNode.parentNode || csv.parentNode).appendChild(box);
  b.onclick = () => {
    if (!(typeof IS_CEP === "function" && IS_CEP()) || typeof evalScript !== "function") { toast("Open this inside Premiere Pro", "warn"); return; }
    b.disabled = true;
    evalScript("AssetFlowHost.getSequenceMarkers()", raw => { b.disabled = false; let r; try { r = JSON.parse(raw || "{}"); } catch (e) { r = { success: false, error: "Couldn't read the markers" }; }
      if (!r.success) { toast(r.error || "Couldn't read the markers", "error"); return; }
      let list = r.markers || [];
      const ticked = [...document.querySelectorAll("#mkr-list .mkr-cb:checked")].map(c => list[+c.dataset.idx]).filter(Boolean);
      if (ticked.length) list = ticked;
      if (!list.length) { toast("No markers on this sequence. Add markers (M) where each chapter starts.", "warn"); return; }
      const C = build(list), ok = copy(C.text); try { window._afBootLog && _afBootLog("chapters: " + list.length + " markers -> " + C.n + " chapters, copied " + ok + (C.notes.length ? " | " + C.notes.join(" | ") : "")); } catch (e) {}
      box.style.display = "";
      box.innerHTML = '<div style="color:var(--text2);margin-bottom:4px">' + (ok ? "✓ Copied " + C.n + " chapters. Paste them into your YouTube description." : "Select and copy these into your YouTube description:") + "</div>" +
        '<textarea readonly style="width:100%;box-sizing:border-box;min-height:' + Math.min(220, 26 + C.n * 17) + 'px;background:rgba(255,255,255,.05);color:var(--text1,#eee);border:1px solid rgba(255,255,255,.12);border-radius:6px;font:11px/1.4 var(--mono,monospace);padding:6px"></textarea>' +
        C.notes.map(n => '<div style="color:#ffd60a;margin-top:3px">⚠ ' + n.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</div>").join("");
      box.querySelector("textarea").value = C.text;
      toast(ok ? "✓ " + C.n + " YouTube chapters copied" : "Chapters ready below", ok ? "success" : "info"); });
  };
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();

/* ---- What's new: shown once after an update that added things, then never again for that version ---- */
const NEWS_V = 60, NEWS = [
  ["🔎", "Ctrl+A works in the search window", "Selects all the text (Ctrl+Backspace deletes a word).", null],
  ["✨", "Your presets apply properly", "Zooms land, Lumetri/colour/shadow presets go to the right settings. Shows as “Transform”: Premiere won't let plugins add a preset by name (its name is copied for the Effects search).", "afa-nav"],
  ["📺", "YouTube chapters from markers", "Markers page → Copy YouTube chapters.", "markers-nav-item"],
  ["💥", "Zoom on loud moments", "Tools → punches in on shouts, hits and explosions.", "aft-nav"],
  ["🤬", "Bleep swears", "Tools → silences each swear and drops a bleep (or your meme sound).", "aft-nav"],
  ["⚡", "Faster", "Library redraws, song lengths and sorting (1, 2, 10 — not 1, 10, 2)." , null]];
function news(){ let seen = 0; try { seen = +localStorage.getItem("af_news_seen") || 0; } catch (e) {} if (seen >= NEWS_V) return;
  if (!document.getElementById("sidebar")) return void setTimeout(news, 800);
  const ov = document.createElement("div"); ov.id = "af-news";
  ov.style.cssText = "position:fixed;inset:0;z-index:99980;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:7vh 12px 12px";
  ov.innerHTML = '<div style="width:min(440px,100%);max-height:84vh;overflow:auto;background:#1d1d1f;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:14px 14px 12px;box-shadow:0 18px 50px rgba(0,0,0,.6);font-size:12px;color:#ddd">' +
    '<div style="font-size:14px;font-weight:600;color:#fff;margin-bottom:10px">What’s new in AssetFlow</div>' +
    NEWS.map((n, i) => '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:' + (i ? "1px solid rgba(255,255,255,.07)" : "0") + '"><span style="font-size:16px;width:22px;text-align:center">' + n[0] + '</span><div style="flex:1"><div style="font-weight:600;color:#eee">' + n[1] + '</div><div style="color:#9a9a9f;font-size:11px;line-height:1.45">' + n[2] + "</div></div>" +
      (n[3] ? '<button data-go="' + n[3] + '" style="flex:none;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#ddd;border-radius:7px;font-size:11px;padding:4px 9px;cursor:pointer">Open</button>' : "") + "</div>").join("") +
    '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button id="af-news-ok" style="background:var(--accent,#0a84ff);border:0;color:#fff;border-radius:8px;font-weight:600;font-size:12px;padding:7px 16px;cursor:pointer">Got it</button></div></div>';
  const close = () => { try { localStorage.setItem("af_news_seen", String(NEWS_V)); } catch (e) {} ov.remove(); };
  ov.addEventListener("click", e => { const g = e.target.closest && e.target.closest("[data-go]"); if (g) { close(); const n = document.getElementById(g.dataset.go); n && n.click(); return; } if (e.target === ov || e.target.id === "af-news-ok") close(); });
  document.addEventListener("keydown", function k(e){ if (e.key === "Escape" && document.getElementById("af-news")) { close(); document.removeEventListener("keydown", k, true); } }, true);
  document.body.appendChild(ov); try { window._afBootLog && _afBootLog("whats new shown v" + NEWS_V); } catch (e) {} }
setTimeout(news, 2500);   // after the library has drawn
})();
