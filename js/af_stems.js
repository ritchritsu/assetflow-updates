/* AssetFlow — Vocal remover for a FILE (UVR-style), on the Isolate voice page, plus "after download" in Downloads.
   Simple: pick a file (or a recent download), Keep voice / Remove music / Remove voice, Go.
   Advanced: model (BS-RoFormer, MDX-Net, Demucs 4/6 stems, BandIt), stems, format, graphics card, clean-up, 30 s test, where to save.
   Runs af_stems.py in the private Python that the Isolate voice page installs (window._afVoice.setup / ready / P). */
(function(){
"use strict";
let fs, path, cp; try { fs = require("fs"); path = require("path"); cp = require("child_process"); } catch (e) { return; }
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const blog = m => { try { window._afBootLog && _afBootLog("Vocal remover: " + m); } catch (e) {} };
function extDir(){ try { const raw = (window.__adobe_cep__ && window.__adobe_cep__.getSystemPath("extension")) || "";
    if (raw) { const t = decodeURIComponent(String(raw).replace(/^file:\/{2,3}/i, "").replace(/\/$/, "")); return process.platform === "win32" ? path.normalize(t) : "/" + t.replace(/^\/+/, ""); } } catch (e) {}
  try { return path.dirname(decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, "$1")); } catch (e) { return ""; } }
const ffmpeg = () => { for (const p of [path.join(extDir(), "ffmpeg.exe"), path.join(extDir(), "ffmpeg")]) { try { if (fs.existsSync(p)) return p; } catch (e) {} } return "ffmpeg"; };
const V = () => window._afVoice || null;
const MEDIA = /\.(mp4|mov|mkv|webm|m4v|avi|mxf|mp3|wav|flac|m4a|aac|ogg|opus|aif|aiff|wma)$/i, VIDEO = /\.(mp4|mov|mkv|webm|m4v|avi|mxf)$/i;

/* ---------- choices ---------- */
const TASKS = {   // simple mode (Ritsu's words: Voice track only / Music track only / Voice + Music track)
  voice:   { label: "Voice track only", go: "Make the voice track", cap: "Music is taken out.", model: "roformer", want: ["voice"], vstem: "voice" },
  novoice: { label: "Music track only", go: "Make the music track", cap: "Voice is taken out.", model: "roformer", want: ["novoice"], vstem: "novoice" },
  both:    { label: "Voice + Music track", go: "Make both tracks", cap: "Both, as 2 separate files.", model: "roformer", want: ["voice", "novoice"], vstem: "voice" } };
const MODELS = [
  ["auto", "Automatic (best for what you picked)"],
  ["roformer", "Best quality: BS-RoFormer (voice / no voice)"],
  ["mdx", "Faster: MDX-Net Kim Vocal 2 (voice / no voice)"],
  ["demucs4", "Demucs v4: 4 stems (vocals, drums, bass, other)"],
  ["demucs6", "Demucs v4: 6 stems (+ guitar, piano)"],
  ["dnr", "Keep game sounds with the voice: BandIt"] ];
const STEMS_OF = { roformer: ["voice", "novoice"], mdx: ["voice", "novoice"], demucs4: ["voice", "novoice", "drums", "bass", "other"], demucs6: ["voice", "novoice", "drums", "bass", "guitar", "piano", "other"], dnr: ["nomusic", "music"] };
const LABEL = { voice: "Voice", novoice: "Music", nomusic: "No music", music: "Music only", drums: "Drums", bass: "Bass", other: "Other", guitar: "Guitar", piano: "Piano" };
const FILELABEL = { voice: "voice only", novoice: "no voice", nomusic: "no music", music: "music only" };
/* the plan for a task + advanced settings: { model, want[], vstem } */
function plan(task, adv){ const T = TASKS[task] || TASKS.voice; let model = adv.model && adv.model !== "auto" ? adv.model : T.model;
  const avail = STEMS_OF[model] || STEMS_OF.roformer;
  let main = T.want[0]; if (avail.indexOf(main) < 0) main = model === "dnr" ? (task === "novoice" ? "music" : "nomusic") : main;
  const want = adv.stems === "all" ? avail.slice() : task === "both" && model !== "dnr" ? T.want.slice() : [main];
  return { model, want, vstem: main }; }
function advNow(){ return { model: LS.get("afs_model", "auto"), stems: LS.get("afs_stems", "one"), fmt: LS.get("afs_fmt", "wav"), gpu: LS.get("afs_gpu", "1") === "1", clean: LS.get("afs_clean", "0") === "1",
  video: LS.get("afs_video", "1") === "1", sample: LS.get("afs_sample", "0") === "1", out: LS.get("afs_out", "") }; }

/* ---------- running jobs (one at a time) ---------- */
let qTail = Promise.resolve(), cur = null;
function runJob(o, on){ const p = qTail.then(() => runJob1(o, on)); qTail = p.catch(() => {}); return p; }
function runJob1(o, on){ return new Promise((ok, bad) => {
  const v = V(); if (!v || !v.ready || !v.ready()) return bad(new Error("The AI isn't set up yet. Open Isolate voice and click Set up voice isolation (one time)."));
  const P = v.P, pl = plan(o.task, o.adv), a = o.adv;
  const outDir = a.out && fs.existsSync(a.out) ? a.out : path.dirname(o.file);
  const job = { ffmpeg: ffmpeg(), models: P.models, work: P.work, msst: P.msst, dnr_config: P.dnrCfg, dnr_weights: P.dnrW,
    file: o.file, out_dir: outDir, base: path.basename(o.file).replace(/\.[^.]+$/, ""), model: pl.model, want: pl.want, fmt: a.fmt, gpu: a.gpu, clean: a.clean && pl.want.indexOf("voice") >= 0,
    sample: !!a.sample, video_stem: a.video && VIDEO.test(o.file) ? pl.vstem : "", overlap: 2, batch: 4 };
  try { fs.mkdirSync(P.work, { recursive: true }); } catch (e) {}
  const jf = path.join(P.work, "stems_" + Date.now() + ".json"); fs.writeFileSync(jf, JSON.stringify(job));
  blog("job " + JSON.stringify({ file: path.basename(o.file), model: job.model, want: job.want, fmt: job.fmt, gpu: job.gpu, clean: job.clean, sample: job.sample, video: job.video_stem }));
  let p; try { p = cp.spawn(P.py, ["-u", path.join(extDir(), "af_stems.py"), jf], { windowsHide: true, env: Object.assign({}, process.env, { PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" }) }); }
  catch (e) { return bad(e); }
  cur = p; let buf = "", done = null, err = "", tail = [];
  const line = l => { let m; try { m = JSON.parse(l); } catch (e) { tail.push(l); if (tail.length > 8) tail.shift(); return; }
    if (m.ev === "done") done = m; else if (m.ev === "error") { err = m.msg; blog("worker error: " + m.msg + " | " + String(m.tb || "").replace(/\s+/g, " ").slice(-400)); } else on && on(m); };
  const feed = d => { buf += d; let i; while ((i = buf.search(/\r\n|\n|\r/)) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) line(l.trim()); } };
  p.stdout.on("data", feed); p.stderr.on("data", feed);
  p.on("error", e => { cur = null; bad(e); });
  p.on("close", c => { cur = null; if (buf.trim()) line(buf.trim()); try { fs.unlinkSync(jf); } catch (e) {}
    if (p._stopped) return bad(new Error("Stopped."));
    if (done) { blog("done in " + done.secs + " s: " + done.files.map(f => path.basename(f.path)).join(", ") + (done.video ? " + " + path.basename(done.video) : "")); return ok(done); }
    bad(new Error(err || ("The AI stopped unexpectedly. " + tail.slice(-2).join(" ")))); }); }); }
function stopJob(){ if (!cur) return; cur._stopped = true; try { cp.exec("taskkill /pid " + cur.pid + " /T /F"); } catch (e) { try { cur.kill(); } catch (_) {} } }

/* ---------- recent downloads (for the picker) ---------- */
function recent(){ try { return JSON.parse(LS.get("afs_recent", "[]")).filter(f => { try { return fs.existsSync(f); } catch (e) { return false; } }); } catch (e) { return []; } }
function addRecent(f){ const r = recent().filter(x => x !== f); r.unshift(f); LS.set("afs_recent", JSON.stringify(r.slice(0, 8))); try { drawPick && drawPick(); } catch (e) {} }

/* ---------- UI on the Isolate voice page ---------- */
const CSS = "#afv-panel.afs-file #afv-main{display:none!important}#afv-panel:not(.afs-file) #afs-main{display:none!important}" +
  "#afs-where{margin-top:10px}#afs-main{flex-direction:column;gap:14px}" +
  ".afs-drop{border:1px dashed rgba(255,255,255,.18);border-radius:9px;padding:12px;text-align:center;cursor:pointer;font-size:11.5px;color:var(--text2,#bbb);transition:background .15s,border-color .15s}" +
  ".afs-drop:hover,.afs-drop.over{background:rgba(255,255,255,.04);border-color:var(--accent,#0a84ff)}.afs-drop b{color:var(--text,#eee);font-weight:600;word-break:break-all}" +
  ".afs-rec{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.afs-chip{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);border-radius:14px;color:var(--text2,#bbb);font-size:10.5px;padding:4px 10px;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
  ".afs-chip:hover{color:var(--text,#eee);border-color:var(--accent,#0a84ff)}.afs-chip.on{background:var(--accent,#0a84ff);color:#fff;border-color:transparent}" +
  ".afs-adv{margin-top:2px}.afs-adv>summary{cursor:pointer;font-size:11px;color:var(--text3,#888);list-style:none;padding:2px 0}.afs-adv>summary::-webkit-details-marker{display:none}.afs-adv>summary::before{content:'▸ ';}.afs-adv[open]>summary::before{content:'▾ ';}" +
  ".afs-adv .afv-row select{max-width:66%}.afs-files{margin-top:6px;font-size:11px;color:var(--text2,#bbb);word-break:break-all}.afs-files div{margin-top:2px}";
function build(){
  const Pn = document.getElementById("afv-panel"), wrap = Pn && Pn.querySelector(".afv-wrap"), main = Pn && Pn.querySelector("#afv-main"), v = V();
  if (!Pn || !wrap || !main || !v) return false; if (Pn._afs) return true; Pn._afs = 1;
  document.head.appendChild(el("style", null, CSS));
  const head = wrap.firstElementChild;
  const where = el("div", "afv-seg", '<button data-v="seq">Clips in my sequence</button><button data-v="file">A file instead</button>'); where.id = "afs-where"; head.appendChild(where);
  const M = el("div", null,
    '<div class="afv-card"><div class="afv-step"><b>1</b>Pick a video or song</div><div class="afs-drop" id="afs-drop">Click to choose a file, or drop it here</div><div class="afs-rec" id="afs-rec"></div></div>' +
    '<div class="afv-card"><div class="afv-step"><b>2</b>What do you want?</div><div class="afv-seg" id="afs-task"></div><div class="afv-cap" id="afs-taskcap"></div>' +
    '<details class="afs-adv" id="afs-adv"><summary>Advanced</summary>' +
      '<div class="afv-row"><span>Model</span><select id="afs-model"></select></div>' +
      '<div class="afv-row"><span>Stems to save</span><select id="afs-stems"><option value="one">Just what I picked</option><option value="all">All stems</option></select></div>' +
      '<div class="afv-row"><span>Format</span><div class="afv-seg" id="afs-fmt"><button data-v="wav">WAV</button><button data-v="flac">FLAC</button><button data-v="mp3">MP3</button></div></div>' +
      '<div class="afv-row"><span>Save to</span><span><button class="afv-link" id="afs-outb"></button></span></div>' +
      '<div class="afv-tog" style="margin-top:10px" data-k="afs_gpu" data-d="1"><button class="afv-sw"></button><div><span>Use graphics card</span><i>Much faster on NVIDIA cards. Turn off if it runs out of memory.</i></div></div>' +
      '<div class="afv-tog" style="margin-top:8px" data-k="afs_video" data-d="1"><button class="afv-sw"></button><div><span>Make a video copy with the new sound</span><i>For videos: saves "name (voice only).mp4" next to the original. The original is never changed.</i></div></div>' +
      '<div class="afv-tog" style="margin-top:8px" data-k="afs_clean" data-d="0"><button class="afv-sw"></button><div><span>Clean up the voice</span><i>Also removes noise, fans and hum from the voice. Takes longer.</i></div></div>' +
      '<div class="afv-tog" style="margin-top:8px" data-k="afs_sample" data-d="0"><button class="afv-sw"></button><div><span>Test 30 seconds first</span><i>Only does 30 s from the middle, so you can check the result quickly.</i></div></div>' +
      '<div class="afv-cap">Open-source models (UVR / audio-separator, Demucs, BandIt). Each downloads once, the first time you use it.</div>' +
    '</details></div>' +
    '<div><button class="afv-go" id="afs-go">Keep voice only</button><div class="afv-under"><span id="afs-sub"></span><button class="afv-link" id="afs-stop" style="display:none">Stop</button></div></div>' +
    '<div class="afv-res" id="afs-res"></div>');
  M.id = "afs-main"; M.style.display = "flex"; main.parentNode.insertBefore(M, main.nextSibling);
  const $ = id => M.querySelector("#" + id), res = (k, h) => { const r = $("afs-res"); r.className = "afv-res" + (h ? " show " + k : ""); r.innerHTML = h || ""; };
  let file = LS.get("afs_file", ""), task = LS.get("afs_task", "voice"), busy = false; if (!TASKS[task]) task = "voice";
  /* where: sequence or file */
  const desc = head.querySelector(".afv-p"), seqDesc = desc ? desc.innerHTML : "";
  const setWhere = w => { LS.set("afs_where", w); if (desc) desc.innerHTML = w === "file" ? "A vocal remover for any video or song, like Ultimate Vocal Remover: <b>keep the voice</b>, <b>remove the music</b>, or <b>remove the voice</b>. New files are saved next to it; the original is never changed." : seqDesc; Pn.classList.toggle("afs-file", w === "file"); where.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === w)); vis(); };
  where.querySelectorAll("button").forEach(b => b.onclick = () => setWhere(b.dataset.v));
  const vis = () => { const r = v.ready && v.ready(); M.style.display = r ? "flex" : "none"; where.style.display = r ? "" : "none"; };
  /* picker */
  drawPick = () => { const d = $("afs-drop"), ok = file && fs.existsSync(file);
    d.innerHTML = ok ? "<b>" + esc(path.basename(file)) + "</b><br><span style='font-size:10px;color:var(--text3,#888)'>Click to choose another</span>" : "Click to choose a file, or drop it here";
    const R = recent(), rc = $("afs-rec"); rc.innerHTML = "";
    if (R.length) { rc.appendChild(el("span", "afv-cap", "Recent downloads:")).style.margin = "3px 2px 0 0";
      R.slice(0, 4).forEach(f => { const c = el("button", "afs-chip" + (f === file ? " on" : ""), esc(path.basename(f))); c.title = f; c.onclick = () => setFile(f); rc.appendChild(c); }); } };
  const setFile = f => { if (!f || !MEDIA.test(f)) { res("err", '<div class="t">That file type isn\'t supported</div>Pick a video (MP4, MOV, MKV, WEBM) or audio (MP3, WAV, FLAC, M4A).'); return; } file = f; LS.set("afs_file", f); res(); drawPick(); };
  $("afs-drop").onclick = () => { if (busy) return;
    try { const r = window.cep && window.cep.fs && window.cep.fs.showOpenDialogEx ? window.cep.fs.showOpenDialogEx(false, false, "Choose a video or song", file ? path.dirname(file) : "", ["mp4", "mov", "mkv", "webm", "m4v", "avi", "mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "aif", "aiff"]) : null;
      if (r && r.data && r.data[0]) return setFile(decodeURIComponent(String(r.data[0]).replace(/^file:\/{2,3}/i, "")));
      if (r) return; } catch (e) {}
    const inp = el("input"); inp.type = "file"; inp.onchange = () => { const f = inp.files && inp.files[0]; if (f && f.path) setFile(f.path); }; inp.click(); };
  const dz = $("afs-drop");
  dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); }); dz.addEventListener("dragleave", () => dz.classList.remove("over"));
  dz.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f && f.path) setFile(f.path); });
  /* task */
  const tk = $("afs-task"); Object.keys(TASKS).forEach(k => { const b = el("button", null, TASKS[k].label); b.dataset.v = k; b.onclick = () => { task = k; LS.set("afs_task", k); drawTask(); }; tk.appendChild(b); });
  const drawTask = () => { tk.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === task)); const a = advNow(), pl = plan(task, a);
    let cap = TASKS[task].cap; if (a.model !== "auto" || a.stems === "all") cap += " <span style='color:var(--text2,#bbb)'>Saves: " + pl.want.map(s => LABEL[s]).join(", ") + ".</span>";
    $("afs-taskcap").innerHTML = cap; if (!busy) $("afs-go").textContent = TASKS[task].go + (a.sample ? " (30 s test)" : ""); };
  /* advanced */
  const ms = $("afs-model"); MODELS.forEach(([k, n]) => { const o = el("option", null, esc(n)); o.value = k; ms.appendChild(o); }); ms.value = LS.get("afs_model", "auto"); ms.onchange = () => { LS.set("afs_model", ms.value); drawTask(); };
  const st = $("afs-stems"); st.value = LS.get("afs_stems", "one"); st.onchange = () => { LS.set("afs_stems", st.value); drawTask(); };
  const fm = $("afs-fmt"), drawFmt = () => fm.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === LS.get("afs_fmt", "wav")));
  fm.querySelectorAll("button").forEach(b => b.onclick = () => { LS.set("afs_fmt", b.dataset.v); drawFmt(); }); drawFmt();
  M.querySelectorAll(".afv-tog[data-k]").forEach(t => { const k = t.dataset.k, b = t.querySelector(".afv-sw"), get = () => LS.get(k, t.dataset.d) === "1";
    b.classList.toggle("on", get()); t.onclick = () => { LS.set(k, get() ? "0" : "1"); b.classList.toggle("on", get()); drawTask(); }; });
  const ob = $("afs-outb"), drawOut = () => { const o = LS.get("afs_out", ""); ob.textContent = o ? o.length > 34 ? "…" + o.slice(-33) : o : "Next to the file"; ob.title = o ? o + " (click to change; choose nothing to go back to next to the file)" : "Click to pick a folder"; };
  ob.onclick = () => { try { const r = window.cep.fs.showOpenDialogEx(false, true, "Where to save the results (Cancel = next to the file)", LS.get("afs_out", ""));
      LS.set("afs_out", r && r.data && r.data[0] ? decodeURIComponent(String(r.data[0]).replace(/^file:\/{2,3}/i, "")) : ""); } catch (e) { LS.set("afs_out", ""); } drawOut(); }; drawOut();
  const adv = $("afs-adv"); adv.open = LS.get("afs_advopen", "0") === "1"; adv.addEventListener("toggle", () => LS.set("afs_advopen", adv.open ? "1" : "0"));
  /* go */
  $("afs-stop").onclick = () => stopJob();
  $("afs-go").onclick = async () => { if (busy) return; const go = $("afs-go");
    if (!file || !fs.existsSync(file)) { res("err", '<div class="t">Pick a file first</div>Click the box in step 1, or pick a recent download.'); return; }
    busy = true; go.disabled = true; $("afs-stop").style.display = ""; res(); const prog = f => go.style.setProperty("--p", f == null ? "0%" : Math.round(f * 100) + "%"); prog(0.01);
    const t0 = Date.now(), sub = m => $("afs-sub").textContent = m || "", a = advNow();
    try { const r = await runJob({ file, task, adv: a }, m => {
        if (m.ev === "stage") { go.textContent = m.msg.length > 40 ? m.msg.slice(0, 40) + "…" : m.msg; sub(m.msg); }
        else if (m.ev === "prog") { prog(m.f); const s = (Date.now() - t0) / 1000, eta = m.f > 0.03 ? s / m.f - s : 0; go.textContent = "Working… " + Math.round(m.f * 100) + "%"; sub(eta ? "About " + (eta < 90 ? Math.round(eta) + " s" : Math.round(eta / 60) + " min") + " left" : "Working…"); } });
      const all = r.files.map(f => f.path).concat(r.video ? [r.video] : []);
      res("ok", '<div class="t">✓ Done in ' + (r.secs < 90 ? Math.round(r.secs) + " s" : Math.round(r.secs / 60) + " min") + '</div><div class="afs-files">' +
        (r.video ? "<div>🎬 " + esc(path.basename(r.video)) + "</div>" : "") + r.files.map(f => "<div>🎵 " + esc(path.basename(f.path)) + "</div>").join("") + "</div>" +
        '<div class="a"><button class="afv-btn" id="afs-imp">Add to project</button><button class="afv-btn" id="afs-open">Show files</button></div>');
      $("afs-open").onclick = () => { try { cp.exec('explorer /select,"' + all[0] + '"'); } catch (e) {} };
      $("afs-imp").onclick = async () => { const b = $("afs-imp"); b.disabled = true; b.textContent = "Adding…";
        try { await V().callJ("afv_import", { paths: r.video ? [r.video] : all }); b.textContent = "✓ In your project"; } catch (e) { b.textContent = "Couldn't add: " + e.message.slice(0, 60); b.disabled = false; } };
    } catch (e) { res("err", '<div class="t">Couldn\'t do it</div>' + esc(e.message)); }
    finally { busy = false; go.disabled = false; prog(null); $("afs-stop").style.display = "none"; sub(""); drawTask(); } };
  drawPick(); drawTask(); setWhere("seq");   /* always opens on the sequence (the main way); a file is the side option */
  /* the setup card belongs to Isolate voice; show our part once it's ready */
  new MutationObserver(vis).observe(main, { attributes: true, attributeFilter: ["style"] });
  return true; }
let drawPick = null;

/* ---------- Downloads: "After download" choice ---------- */
const DLK = "afs_dl";   // "" | voice | nomusic | novoice
function addDlChoice(){ try { if (document.getElementById("afs-dl")) return true;
  const anchor = document.getElementById("dl-toggle-edit") || document.getElementById("dl-toggle-mp4"); if (!anchor) return false;
  let row = anchor; for (let i = 0; i < 4 && row.parentNode && row.parentNode.parentNode; i++) { row = row.parentNode; if (row.tagName === "LABEL" || /row|toggle/i.test(row.className || "")) break; }
  if (!row.parentNode) return true;
  const d = el("label"); d.style.cssText = "display:flex;align-items:center;gap:8px;margin:6px 0 2px;font-size:11px;color:var(--text2,#bbb)";
  d.innerHTML = '<span>After download</span><select id="afs-dl" style="background:rgba(0,0,0,.3);color:var(--text,#eee);border:1px solid rgba(255,255,255,.12);border-radius:6px;font-size:11px;padding:3px 6px">' +
    '<option value="">Keep the sound as is</option><option value="voice">Voice track only</option><option value="novoice">Music track only</option></select>';
  row.parentNode.insertBefore(d, row.nextSibling); const s = d.querySelector("select"); s.value = LS.get(DLK, "") === "nomusic" ? "voice" : LS.get(DLK, "");
  s.onchange = () => { LS.set(DLK, s.value); if (s.value && !(V() && V().ready && V().ready())) dsay("Set up voice isolation once on the Isolate voice page, then downloads can have their music taken out."); }; return true; } catch (e) { return true; } }
function dsay(t){ const pre = document.getElementById("dl-log"); if (!pre) return; pre.textContent += "🎙 " + t + "\n"; pre.scrollTop = pre.scrollHeight; }
/* finished files, read off the download log (same lines Premiere-ready uses) */
const finals = new Set(), PART = /\.f\d+\.[a-z0-9]+$/i; let seen = 0;
function scan(t){ if (t.length < seen) seen = 0; const nw = t.slice(seen); seen = t.length; if (!nw) return;
  nw.split("\n").forEach(l => { let m; if (/^(🎞|🎙)/.test(l)) return;
    if ((m = /\[Merger\] Merging formats into "(.+)"/.exec(l))) finals.add(m[1].trim());
    else if ((m = /\[MoveFiles\] Moving file "(.+)" to "(.+)"/.exec(l))) { finals.delete(m[1].trim()); if (MEDIA.test(m[2])) finals.add(m[2].trim()); }
    else if ((m = /\[ExtractAudio\] Destination: (.+)$/.exec(l))) finals.add(m[1].trim());
    else if ((m = /\[download\] Destination: (.+)$/.exec(l))) { const f = m[1].trim(); if (MEDIA.test(f) && !PART.test(f)) finals.add(f); }
    else if ((m = /\[download\] (.+) has already been downloaded/.exec(l))) { const f = m[1].trim(); if (MEDIA.test(f) && !PART.test(f)) finals.add(f); }
    if (/^Done! \d+ playlist|Download complete|Playlist \d+ (done|failed)/i.test(l.trim()) && finals.size) { const L = [...finals]; finals.clear(); setTimeout(() => after(L), 3000); } }); }
function watchLog(){ const pre = document.getElementById("dl-log"); if (!pre || pre._afs) return !!pre; pre._afs = 1;
  new MutationObserver(() => scan(pre.textContent)).observe(pre, { childList: true, characterData: true, subtree: true }); return true; }
/* wait until Premiere-ready (af_dledit.js) is finished with the file: it re-encodes and may rename .webm/.mkv to .mp4 */
const tagged = f => new Promise(r => { let e = ""; try { const p = cp.spawn(ffmpeg(), ["-hide_banner", "-i", f], { windowsHide: true }); p.stderr.on("data", d => e += d); p.on("close", () => r(/comment\s*:\s*AssetFlow-edit/i.test(e))); p.on("error", () => r(false)); } catch (x) { r(false); } });
async function settled(f){ const editOn = (() => { try { return localStorage.getItem("af_dl_edit") !== "0"; } catch (e) { return true; } })();
  const mp4 = f.replace(/\.(mkv|webm|mov)$/i, ".mp4"), tmp = mp4.replace(/\.mp4$/i, ".premiere-tmp.mp4"), t0 = Date.now();
  if (!VIDEO.test(f) || !editOn) return fs.existsSync(f) ? f : null;
  while (Date.now() - t0 < 20 * 60000) {
    const now = fs.existsSync(f) ? f : fs.existsSync(mp4) ? mp4 : null;
    if (now && !fs.existsSync(tmp)) { if (await tagged(now)) return now;
      const log = (document.getElementById("dl-log") || {}).textContent || "", b = path.basename(f);
      if (log.indexOf("Couldn't re-encode " + b) >= 0 || log.indexOf("Couldn't read " + b) >= 0) return now; }
    await new Promise(r => setTimeout(r, 2000)); }
  return fs.existsSync(mp4) ? mp4 : fs.existsSync(f) ? f : null; }
async function after(L){
  for (const f0 of L) { const f = await settled(f0); if (!f) continue; addRecent(f);
    let t = LS.get(DLK, ""); if (t === "nomusic") t = "voice"; if (!t || !TASKS[t]) continue;
    if (!(V() && V().ready && V().ready())) { dsay("Music wasn't removed from " + path.basename(f) + ": set up voice isolation once on the Isolate voice page."); continue; }
    const a = Object.assign(advNow(), { sample: false, video: true, stems: "one", model: "auto" });
    dsay(TASKS[t].go + ": " + path.basename(f) + "…"); const card = document.getElementById("afdl-card"), rate = document.getElementById("afdl-rate"), nm = document.getElementById("afdl-name");
    try { const r = await runJob({ file: f, task: t, adv: a }, m => { if (m.ev === "prog" && card && rate) { card.style.display = ""; rate.textContent = Math.round(m.f * 100) + "%  ·  " + path.basename(f); if (nm) nm.textContent = TASKS[t].go + "…"; } });
      const out = r.video || (r.files[0] && r.files[0].path); dsay("✓ " + path.basename(out) + " (" + Math.round(r.secs) + " s). The original is kept.");
      const bin = document.getElementById("dl-toggle-bin"), imp = window._afImportFileToBin && (window._afImportFileToBin._orig || window._afImportFileToBin);
      if (bin && bin.checked && typeof imp === "function" && out) { try { imp(out); } catch (e) {} } }
    catch (e) { dsay("✗ Couldn't " + TASKS[t].go.toLowerCase() + " for " + path.basename(f) + ": " + e.message); }
    finally { if (card) card.style.display = "none"; } } }

window._afStems = { plan, runJob, stopJob, TASKS, MODELS, STEMS_OF, scan, after, addRecent };
let n = 0; (function boot(){ const a = build(), b = addDlChoice(), c = watchLog(); if (!(a && b && c) && n++ < 120) setTimeout(boot, 500); })();
})();
