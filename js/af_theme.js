/* AssetFlow themes (Settings › Look). Each theme is only CSS variables on <html data-theme="...">, set here before the
   first paint, so switching costs nothing while you work. Classic = no attribute, no extra CSS: exactly the old look.
   Ctrl+Space (the native window) gets the same colours through the helper's "theme" line. */
(function(){
"use strict";
const KEY = "af_theme";
const SANS_APPLE = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
const SANS_GOOGLE = "'Google Sans Text','Google Sans',Roboto,'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
const SANS_SF = "'SF Pro Text','SF Pro','SF Pro Display',-apple-system,BlinkMacSystemFont,'AF Inter','Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
const SANS_INTER = "Inter,'Inter Variable','Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
/* h = Ctrl+Space window colours: background, search field, item text, dim text, selected row, border */
const T = {
  classic: { name: "Classic", sub: "The original AssetFlow look", sw: ["#181818", "#262626", "#0a84ff", "#e0e0e0"], h: ["1d1d1f", "2a2a2d", "ebebeb", "8e8e93", "0a84ff", "46464b"] },
  classicpro: { name: "Classic Pro", sub: "Classic colours with refined type and controls", sw: ["#181818", "#262626", "#0a84ff", "#e0e0e0"], h: ["1d1d1f", "2a2a2d", "ebebeb", "8e8e93", "0a84ff", "46464b"], font: "sf", keep: 1,
    v: { r: "12px", font: SANS_SF, mono: "'SF Mono',ui-monospace,'Cascadia Mono',Menlo,Consolas,monospace", "acc-rgb": "10,132,255", acc0: "#0a84ff", "acc-h": "#2094ff" } },
  glass: { name: "Glass", sub: "Frosted panels, soft colour glow", sw: ["radial-gradient(circle at 0 0,rgba(10,124,240,.6),transparent 62%),radial-gradient(circle at 100% 70%,rgba(175,82,222,.5),transparent 60%),#0e0e13", "rgba(255,255,255,.1)", "#0a7cf0", "#f5f5f7"], h: ["1a1a20", "2a2a32", "f5f5f7", "aeaeb6", "0a7cf0", "3c3c46"],
    v: { bg: "#16161c", bg2: "#1c1c23", bg3: "#24242c", bg4: "#2e2e37", bg5: "#3a3a44", border: "rgba(255,255,255,.09)", border2: "rgba(255,255,255,.14)", border3: "rgba(255,255,255,.2)",
      accent: "#0a7cf0", "accent-glow": "rgba(10,124,240,.35)", accent2: "#30d158", accent3: "#ff9f0a", accent4: "#ff453a", text: "#f5f5f7", text2: "#aeaeb6", text3: "#86868e", text4: "#4a4a52", r: "14px", font: SANS_APPLE,
      "acc-rgb": "10,124,240", acc0: "#0a7cf0", "acc-h": "#2a8ff7",
      "t-app": "radial-gradient(900px 520px at 0% -8%,rgba(10,124,240,.32),transparent 62%),radial-gradient(760px 620px at 108% 34%,rgba(175,82,222,.24),transparent 60%),radial-gradient(700px 520px at 24% 112%,rgba(48,209,88,.14),transparent 62%),#0e0e13",
      "t-head": "rgba(22,22,28,.52)", "t-blur": "saturate(170%) blur(22px)", "t-side": "linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.04))", "t-panel": "linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.028))",
      "t-card": "linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.045))", "t-card-b": "rgba(255,255,255,.11)", "t-line": "rgba(255,255,255,.12)", "t-shadow": "0 12px 32px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.1)",
      "t-field": "rgba(255,255,255,.07)", "t-field-b": "rgba(255,255,255,.13)", "t-field-r": "12px", "t-act": "rgba(10,124,240,.26)", "t-act-b": "rgba(64,156,255,.55)", "t-act-sh": "0 0 0 3px rgba(10,124,240,.18),0 6px 16px rgba(10,124,240,.22)", "t-thumb": "linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,.3))", "t-btn-r": "10px" } },
  studio: { name: "Studio", sub: "Premium dark: crisp type, system blue, hairlines", sw: ["#161617", "#1d1d1f", "#0a84ff", "#f5f5f7"], h: ["1e1e20", "2c2c2e", "f5f5f7", "98989d", "0a84ff", "3a3a3c"], font: "sf",
    v: { bg: "#1c1c1e", bg2: "#232325", bg3: "#2c2c2e", bg4: "#3a3a3c", bg5: "#48484a", border: "rgba(84,84,88,.34)", border2: "rgba(84,84,88,.5)", border3: "rgba(84,84,88,.68)",
      accent: "#0a84ff", "accent-glow": "rgba(10,132,255,.35)", accent2: "#30d158", accent3: "#ff9f0a", accent4: "#ff453a", text: "#f5f5f7", text2: "#a1a1a6", text3: "#8e8e93", text4: "#48484a", r: "12px", font: SANS_SF,
      mono: "'SF Mono',ui-monospace,'Cascadia Mono',Menlo,Consolas,monospace", "acc-rgb": "10,132,255", acc0: "#0a84ff", "acc-h": "#409cff",
      "t-app": "#141415", "t-head": "#1d1d1f", "t-blur": "none", "t-side": "linear-gradient(180deg,#262628,#202022)", "t-panel": "#1c1c1e", "t-card": "#2c2c2e", "t-card-b": "rgba(255,255,255,.07)", "t-line": "rgba(255,255,255,.08)",
      "t-shadow": "0 0 0 .5px rgba(0,0,0,.6),0 10px 30px rgba(0,0,0,.38),inset 0 .5px 0 rgba(255,255,255,.07)", "t-field": "rgba(118,118,128,.22)", "t-field-b": "transparent", "t-field-r": "9px",
      "t-act": "linear-gradient(180deg,#2b93ff,#0a84ff)", "t-act-b": "transparent", "t-act-sh": "0 2px 8px rgba(10,132,255,.38),inset 0 .5px 0 rgba(255,255,255,.3)", "t-thumb": "#232325", "t-btn-r": "8px" } },
  tonal: { name: "Tonal", sub: "Soft tonal surfaces, rounded and calm", sw: ["#141218", "#211f26", "#8466d0", "#e6e0e9"], h: ["211f26", "36343b", "e6e0e9", "cac4d0", "8466d0", "49454f"],
    v: { bg: "#141218", bg2: "#1d1b20", bg3: "#2b2930", bg4: "#36343b", bg5: "#49454f", border: "rgba(202,196,208,.10)", border2: "rgba(202,196,208,.16)", border3: "rgba(202,196,208,.24)",
      accent: "#8466d0", "accent-glow": "rgba(132,102,208,.35)", accent2: "#6fcf97", accent3: "#efb8c8", accent4: "#f2b8b5", text: "#e6e0e9", text2: "#cac4d0", text3: "#948f99", text4: "#49454f", r: "18px", font: SANS_GOOGLE,
      "acc-rgb": "132,102,208", acc0: "#8466d0", "acc-h": "#9479dc",
      "t-app": "#141218", "t-head": "#141218", "t-blur": "none", "t-side": "#1d1b20", "t-panel": "#1d1b20", "t-card": "#2b2930", "t-card-b": "transparent", "t-line": "transparent", "t-shadow": "none",
      "t-field": "#2b2930", "t-field-b": "transparent", "t-field-r": "999px", "t-act": "#4a4458", "t-act-b": "transparent", "t-act-sh": "none", "t-thumb": "#36343b", "t-btn-r": "999px" } },
  minimal: { name: "Minimal", sub: "Near-black, hairlines, nothing extra", sw: ["#08090a", "#0f1011", "#6470d8", "#f7f8f8"], h: ["0f1011", "18191b", "f7f8f8", "9ca0a8", "6470d8", "26272a"],
    v: { bg: "#0b0c0d", bg2: "#0f1011", bg3: "#161718", bg4: "#1d1e20", bg5: "#2a2b2e", border: "rgba(255,255,255,.06)", border2: "rgba(255,255,255,.09)", border3: "rgba(255,255,255,.13)",
      accent: "#6470d8", "accent-glow": "rgba(100,112,216,.3)", accent2: "#4cb782", accent3: "#f2994a", accent4: "#eb5757", text: "#f7f8f8", text2: "#9ca0a8", text3: "#7a7f88", text4: "#34363a", r: "8px", font: SANS_INTER,
      "acc-rgb": "100,112,216", acc0: "#6470d8", "acc-h": "#7480e2",
      "t-app": "#08090a", "t-head": "#08090a", "t-blur": "none", "t-side": "#0f1011", "t-panel": "#0f1011", "t-card": "#141516", "t-card-b": "rgba(255,255,255,.06)", "t-line": "rgba(255,255,255,.07)", "t-shadow": "none",
      "t-field": "#111213", "t-field-b": "rgba(255,255,255,.08)", "t-field-r": "8px", "t-act": "rgba(255,255,255,.07)", "t-act-b": "rgba(255,255,255,.14)", "t-act-sh": "none", "t-thumb": "#0c0d0e", "t-btn-r": "6px" } },
  nord: { name: "Nord", sub: "Arctic blue-grey, easy on the eyes", sw: ["#242933", "#2e3440", "#6a8cb5", "#eceff4"], h: ["2e3440", "3b4252", "eceff4", "a3acbd", "6a8cb5", "4c566a"],
    v: { bg: "#2a303b", bg2: "#2e3440", bg3: "#3b4252", bg4: "#434c5e", bg5: "#4c566a", border: "rgba(216,222,233,.08)", border2: "rgba(216,222,233,.13)", border3: "rgba(216,222,233,.2)",
      accent: "#6a8cb5", "accent-glow": "rgba(136,192,208,.3)", accent2: "#a3be8c", accent3: "#ebcb8b", accent4: "#bf616a", text: "#eceff4", text2: "#d8dee9", text3: "#a3acbd", text4: "#4c566a", r: "10px", font: "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif",
      "acc-rgb": "106,140,181", acc0: "#6a8cb5", "acc-h": "#7c9bc2",
      "t-app": "#242933", "t-head": "#2e3440", "t-blur": "none", "t-side": "#2e3440", "t-panel": "#2e3440", "t-card": "#3b4252", "t-card-b": "rgba(216,222,233,.06)", "t-line": "rgba(216,222,233,.08)", "t-shadow": "0 6px 18px rgba(0,0,0,.22)",
      "t-field": "#3b4252", "t-field-b": "rgba(216,222,233,.08)", "t-field-r": "10px", "t-act": "rgba(136,192,208,.2)", "t-act-b": "rgba(136,192,208,.55)", "t-act-sh": "none", "t-thumb": "#434c5e", "t-btn-r": "8px" } },
  mocha: { name: "Mocha", sub: "Cosy pastel dark", sw: ["#11111b", "#1e1e2e", "#9064de", "#cdd6f4"], h: ["1e1e2e", "313244", "cdd6f4", "9399b2", "9064de", "45475a"],
    v: { bg: "#181825", bg2: "#1e1e2e", bg3: "#313244", bg4: "#45475a", bg5: "#585b70", border: "rgba(205,214,244,.08)", border2: "rgba(205,214,244,.13)", border3: "rgba(205,214,244,.2)",
      accent: "#9064de", "accent-glow": "rgba(203,166,247,.3)", accent2: "#a6e3a1", accent3: "#fab387", accent4: "#f38ba8", text: "#cdd6f4", text2: "#bac2de", text3: "#9399b2", text4: "#45475a", r: "12px", font: "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif",
      "acc-rgb": "144,100,222", acc0: "#9064de", "acc-h": "#a07ae6",
      "t-app": "#11111b", "t-head": "#181825", "t-blur": "none", "t-side": "#181825", "t-panel": "#1e1e2e", "t-card": "#262637", "t-card-b": "rgba(205,214,244,.06)", "t-line": "rgba(205,214,244,.07)", "t-shadow": "0 8px 22px rgba(0,0,0,.3)",
      "t-field": "#262637", "t-field-b": "rgba(205,214,244,.08)", "t-field-r": "999px", "t-act": "rgba(203,166,247,.18)", "t-act-b": "rgba(203,166,247,.5)", "t-act-sh": "none", "t-thumb": "#313244", "t-btn-r": "10px" } },
  rose: { name: "Ros\u00e9", sub: "Soft blush pink on warm plum, calm and easy to read", sw: ["#171215", "#221a1f", "#c45c86", "#f7ecf0"], h: ["211a1e", "2e252a", "f7ecf0", "b9a5ae", "c45c86", "45383e"], font: "sf",
    v: { bg: "#1b1519", bg2: "#211a1e", bg3: "#2b2227", bg4: "#372c32", bg5: "#47393f", border: "rgba(255,214,228,.08)", border2: "rgba(255,214,228,.13)", border3: "rgba(255,214,228,.2)",
      accent: "#c45c86", "accent-glow": "rgba(232,140,176,.32)", accent2: "#7fd1a8", accent3: "#f2b880", accent4: "#ff6b81", text: "#f7ecf0", text2: "#d7c3cb", text3: "#a8939c", text4: "#4d3f45", r: "14px", font: SANS_SF,
      "acc-rgb": "196,92,134", acc0: "#c45c86", "acc-h": "#d06d95",
      "t-app": "radial-gradient(900px 560px at 0% -10%,rgba(232,140,176,.10),transparent 60%),#151013", "t-head": "#1b1519", "t-blur": "none", "t-side": "linear-gradient(180deg,#241c21,#1e171b)", "t-panel": "#1d161a", "t-card": "#271f24", "t-card-b": "rgba(255,214,228,.07)", "t-line": "rgba(255,214,228,.08)",
      "t-shadow": "0 0 0 .5px rgba(0,0,0,.55),0 10px 28px rgba(0,0,0,.34),inset 0 .5px 0 rgba(255,230,238,.06)", "t-field": "rgba(255,214,228,.07)", "t-field-b": "transparent", "t-field-r": "10px",
      "t-act": "rgba(232,140,176,.16)", "t-act-b": "transparent", "t-act-sh": "none", "t-thumb": "#1f181c", "t-btn-r": "9px" } },
  aurora: { name: "Aurora", sub: "Northern lights: night-sky blue, green and violet glow", sw: ["radial-gradient(circle at 15% 0,rgba(45,212,170,.55),transparent 60%),radial-gradient(circle at 95% 20%,rgba(139,92,246,.45),transparent 58%),#0b1120", "#151c2e", "#12917f", "#e8f1f5"], h: ["131a2b", "1d2538", "e8f1f5", "8fa1b3", "12917f", "2c3650"], font: "sf",
    v: { bg: "#111827", bg2: "#131a2b", bg3: "#1b2336", bg4: "#252e44", bg5: "#333d56", border: "rgba(186,230,253,.08)", border2: "rgba(186,230,253,.13)", border3: "rgba(186,230,253,.2)",
      accent: "#12917f", "accent-glow": "rgba(45,212,170,.32)", accent2: "#4ade80", accent3: "#fbbf6a", accent4: "#fb7185", text: "#e8f1f5", text2: "#b4c4d0", text3: "#8597a6", text4: "#3a4660", r: "14px", font: SANS_SF,
      "acc-rgb": "18,145,127", acc0: "#12917f", "acc-h": "#18a08c",
      "t-app": "radial-gradient(1000px 420px at 10% -12%,rgba(45,212,170,.30),transparent 62%),radial-gradient(820px 460px at 100% -10%,rgba(139,92,246,.26),transparent 60%),radial-gradient(700px 420px at 50% 118%,rgba(56,189,248,.07),transparent 62%),#0b1120",
      "t-head": "rgba(11,17,32,.42)", "t-blur": "none", "t-side": "linear-gradient(180deg,rgba(24,34,54,.88),rgba(17,24,39,.9))", "t-panel": "rgba(17,24,39,.84)", "t-card": "#182033", "t-card-b": "rgba(186,230,253,.07)", "t-line": "rgba(186,230,253,.08)",
      "t-shadow": "0 0 0 .5px rgba(0,0,0,.55),0 10px 28px rgba(0,0,0,.36),inset 0 .5px 0 rgba(200,255,240,.06)", "t-field": "rgba(186,230,253,.07)", "t-field-b": "transparent", "t-field-r": "10px",
      "t-act": "linear-gradient(90deg,rgba(45,212,170,.16),rgba(139,92,246,.12))", "t-act-b": "transparent", "t-act-sh": "none", "t-thumb": "#141b2c", "t-btn-r": "9px" } },
  contrast: { name: "High contrast", sub: "Pure black, bright text, strong edges", sw: ["#000000", "#000000", "#1a73e8", "#ffffff"], h: ["000000", "141414", "ffffff", "d0d0d0", "1a73e8", "ffffff"],
    v: { bg: "#000", bg2: "#000", bg3: "#111", bg4: "#1c1c1c", bg5: "#333", border: "rgba(255,255,255,.45)", border2: "rgba(255,255,255,.6)", border3: "rgba(255,255,255,.75)",
      accent: "#1a73e8", "accent-glow": "rgba(26,115,232,.45)", accent2: "#3ddc84", accent3: "#ffb300", accent4: "#ff5252", text: "#fff", text2: "#f0f0f0", text3: "#c8c8c8", text4: "#8a8a8a", r: "8px", font: "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif",
      "acc-rgb": "26,115,232", acc0: "#1a73e8", "acc-h": "#3b88f0",
      "t-app": "#000", "t-head": "#000", "t-blur": "none", "t-side": "#000", "t-panel": "#000", "t-card": "#0a0a0a", "t-card-b": "rgba(255,255,255,.45)", "t-line": "rgba(255,255,255,.55)", "t-shadow": "none",
      "t-field": "#000", "t-field-b": "rgba(255,255,255,.7)", "t-field-r": "8px", "t-act": "#000", "t-act-b": "#ffd60a", "t-act-sh": "0 0 0 1px #ffd60a", "t-thumb": "#000", "t-btn-r": "6px" } }
};
const PANELS = "#grid-wrap,#downloader-panel,#timestamp-panel,#markers-panel,#versioning-panel,#freesound-panel,#afa-panel,#afe-panel,#aff-panel,#afx-qc,#afl-panel,.afq-page,#afr-panel,#afs-panel,#aft-panel,#afk-panel,#afv-panel";
const P = s => PANELS.split(",").map(x => "html[data-theme]:not([data-theme=classicpro]) " + x + s).join(",");
const SURF = [
  "html[data-theme]:not([data-theme=classicpro]),html[data-theme]:not([data-theme=classicpro]) body{background:var(--t-app)!important;font-family:var(--font)}",
  "html[data-theme]:not([data-theme=classicpro]) #header{background:var(--t-head)!important;-webkit-backdrop-filter:var(--t-blur);backdrop-filter:var(--t-blur);border-bottom-color:var(--t-line)!important;box-shadow:none!important}",
  "html[data-theme]:not([data-theme=classicpro]) #search-wrap,html[data-theme]:not([data-theme=classicpro]) #sort-bar{background:var(--t-head)!important;border-bottom-color:var(--t-line)!important}",
  "html[data-theme]:not([data-theme=classicpro]) #search{background:var(--t-field)!important;border-color:var(--t-field-b)!important;border-radius:var(--t-field-r)!important;box-shadow:none!important}",
  "html[data-theme]:not([data-theme=classicpro]) #search:focus{border-color:var(--accent)!important;box-shadow:0 0 0 3px rgba(var(--acc-rgb),.22)!important}",
  "html[data-theme]:not([data-theme=classicpro]) #sidebar{background:var(--t-side)!important;border-color:var(--t-line)!important;box-shadow:var(--t-shadow)!important;border-radius:var(--r)!important}",
  P("{background:var(--t-panel)!important;border-color:var(--t-line)!important;box-shadow:var(--t-shadow)!important;border-radius:var(--r)!important}"),
  "html[data-theme]:not([data-theme=classicpro]) .asset-card{background:var(--t-card)!important;border-color:var(--t-card-b)!important;border-radius:calc(var(--r) - 2px)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .card-thumb{background:var(--t-thumb)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .zoom-toggle{background:var(--t-field)!important;border-color:var(--t-field-b)!important;border-radius:var(--t-field-r)!important}",
  "html[data-theme=contrast] .card-thumb{border-bottom:1px solid rgba(255,255,255,.35)}",
  "html[data-theme]:not([data-theme=classicpro]) .cat-item.active .cat-emoji{background:var(--t-act)!important;border-color:var(--t-act-b)!important;box-shadow:var(--t-act-sh)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .cat-item.active::before{background:var(--accent)!important;box-shadow:none!important}",
  "html[data-theme]:not([data-theme=classicpro]) #footer,html[data-theme]:not([data-theme=classicpro]) .settings-header{background:var(--t-head)!important;border-color:var(--t-line)!important}",
  "html[data-theme]:not([data-theme=classicpro]) #settings-panel{background:var(--bg)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .btn-primary{border-radius:var(--t-btn-r)!important;box-shadow:none!important}",
  "html[data-theme]:not([data-theme=classicpro]) .btn-ghost,html[data-theme]:not([data-theme=classicpro]) .btn-browse{border-radius:var(--t-btn-r)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .hdr-btn{background:var(--t-field)!important;border-color:var(--t-field-b)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .setting-input{background:var(--t-field)!important;border-color:var(--t-field-b)!important}",
  "html[data-theme]:not([data-theme=classicpro]) .setting-input:focus{border-color:var(--accent)!important}",
  /* High contrast: visible keyboard focus and real edges everywhere */
  "html[data-theme=contrast] :focus-visible{outline:2px solid #ffd60a!important;outline-offset:1px}",
  "html[data-theme=contrast] .cat-emoji{border-color:rgba(255,255,255,.5)!important;background:#000!important}",
  "html[data-theme=contrast] .asset-card:hover{border-color:#fff!important}",
  "html[data-theme=contrast] .section-title{color:#fff!important;border-bottom-color:rgba(255,255,255,.5)!important}",
  /* Ros\u00e9: blush accent, soft pink selection, pink switches, smooth type */
  "html[data-theme=rose] body{letter-spacing:-.003em;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}",
  "html[data-theme=rose] .btn-primary{background:linear-gradient(180deg,#d06d95,#bb527d)!important;box-shadow:inset 0 .5px 0 rgba(255,255,255,.28),0 1px 2px rgba(0,0,0,.35)!important;font-weight:600}",
  "html[data-theme=rose] .btn-primary:hover{background:linear-gradient(180deg,#da7ca2,#c45c86)!important}",
  "html[data-theme=rose] .toggle{background:rgba(255,214,228,.16)!important;border-color:transparent!important}",
  "html[data-theme=rose] .toggle.on{background:#c45c86!important}",
  "html[data-theme=rose] .cat-item.active .cat-label{color:#ffd9e6!important}",
  "html[data-theme=rose] #search::placeholder{color:#a8939c!important}",
  "html[data-theme=rose] :focus-visible{outline:3px solid rgba(232,140,176,.55)!important;outline-offset:0}",
  "html[data-theme=rose] ::selection{background:rgba(232,140,176,.4)}",
  "html[data-theme=rose] ::-webkit-scrollbar-thumb{background:rgba(255,214,228,.18)!important;border-radius:8px!important}",
  "html[data-theme=rose] .asset-card:hover{border-color:rgba(255,214,228,.16)!important;box-shadow:0 10px 24px rgba(0,0,0,.42)!important}",
  "html[data-theme=rose] .setting-input:focus,html[data-theme=rose] #search:focus{box-shadow:0 0 0 3px rgba(232,140,176,.4)!important;border-color:transparent!important}",
  /* Aurora: night sky with a faint green/violet glow, aurora-teal controls, smooth type */
  "html[data-theme=aurora] body{letter-spacing:-.003em;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}",
  "html[data-theme=aurora] .btn-primary{background:linear-gradient(180deg,#17a08b,#0f8a78)!important;box-shadow:inset 0 .5px 0 rgba(255,255,255,.26),0 1px 2px rgba(0,0,0,.4)!important;font-weight:600}",
  "html[data-theme=aurora] .btn-primary:hover{background:linear-gradient(180deg,#1cab95,#12917f)!important}",
  "html[data-theme=aurora] .toggle{background:rgba(186,230,253,.15)!important;border-color:transparent!important}",
  "html[data-theme=aurora] .toggle.on{background:linear-gradient(90deg,#12917f,#7c5ce0)!important}",
  "html[data-theme=aurora] .cat-item.active .cat-label{color:#a7f3e4!important}",
  "html[data-theme=aurora] #sidebar .cat-item.active::before{background:linear-gradient(180deg,#2dd4aa,#8b5cf6)!important}",
  "html[data-theme=aurora] #search::placeholder{color:#8597a6!important}",
  "html[data-theme=aurora] :focus-visible{outline:3px solid rgba(45,212,170,.5)!important;outline-offset:0}",
  "html[data-theme=aurora] ::selection{background:rgba(139,92,246,.42)}",
  "html[data-theme=aurora] ::-webkit-scrollbar-thumb{background:rgba(186,230,253,.18)!important;border-radius:8px!important}",
  "html[data-theme=aurora] .asset-card:hover{border-color:rgba(94,234,212,.22)!important;box-shadow:0 10px 26px rgba(0,0,0,.45),0 0 0 .5px rgba(94,234,212,.12)!important}",
  "html[data-theme=aurora] .setting-input:focus,html[data-theme=aurora] #search:focus{box-shadow:0 0 0 3px rgba(45,212,170,.35)!important;border-color:transparent!important}",
  /* Icons stay bare in every theme, like Classic: no tile/circle behind the page icons (collapsed sidebar keeps Classic's own tiles) */
  "html[data-theme] #sidebar:not(.collapsed) .cat-emoji,html[data-theme] #sidebar:not(.collapsed) .cat-item.active .cat-emoji,html[data-theme] #sidebar:not(.collapsed) .cat-item:hover .cat-emoji{background:none!important;border-color:transparent!important;box-shadow:none!important}",
  /* Studio: premium desktop feel, no blur anywhere (nothing to slow scrolling) */
  "html[data-theme=studio] body,html[data-theme=classicpro] body{letter-spacing:-.003em;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}",
  "html[data-theme=studio] .section-title,html[data-theme=classicpro] .section-title{font-family:var(--font)!important;font-size:10.5px!important;font-weight:600!important;letter-spacing:.03em!important;color:var(--text3)!important;border-bottom:0!important;padding-bottom:0!important}",
  "html[data-theme=studio] .afl-h,html[data-theme=studio] .aft-h,html[data-theme=studio] .afa-h,html[data-theme=studio] .afe-h,html[data-theme=studio] .afk-h,html[data-theme=studio] .afv-h,html[data-theme=studio] .afr-h,html[data-theme=studio] .afl-mk-h,html[data-theme=studio] #afx-qc h3,html[data-theme=studio] .settings-header h2,html[data-theme=classicpro] .afl-h,html[data-theme=classicpro] .aft-h,html[data-theme=classicpro] .afa-h,html[data-theme=classicpro] .afe-h,html[data-theme=classicpro] .afk-h,html[data-theme=classicpro] .afv-h,html[data-theme=classicpro] .afr-h,html[data-theme=classicpro] .afl-mk-h,html[data-theme=classicpro] #afx-qc h3,html[data-theme=classicpro] .settings-header h2{letter-spacing:-.022em!important;font-weight:650!important}",
  "html[data-theme=studio] .btn-primary{background:linear-gradient(180deg,#2b93ff,#0a84ff)!important;box-shadow:inset 0 .5px 0 rgba(255,255,255,.3),0 1px 2px rgba(0,0,0,.35)!important;font-weight:600}",
  "html[data-theme=studio] .btn-primary:hover,html[data-theme=classicpro] .btn-primary:hover{background:linear-gradient(180deg,#4aa3ff,#1a8cff)!important}",
  "html[data-theme=studio] .btn-ghost,html[data-theme=studio] .btn-browse,html[data-theme=studio] .hdr-btn,html[data-theme=classicpro] .btn-ghost,html[data-theme=classicpro] .btn-browse,html[data-theme=classicpro] .hdr-btn{background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,.08))!important;border-color:rgba(255,255,255,.04)!important;box-shadow:inset 0 .5px 0 rgba(255,255,255,.12),0 .5px 1.5px rgba(0,0,0,.4)!important;color:var(--text)!important}",
  "html[data-theme=studio] .toggle,html[data-theme=classicpro] .toggle{background:rgba(120,120,128,.32)!important;border-color:transparent!important}",
  "html[data-theme=studio] .toggle.on,html[data-theme=classicpro] .toggle.on{background:#30d158!important}",
  "html[data-theme=studio] .toggle::after,html[data-theme=classicpro] .toggle::after{box-shadow:0 2px 4px rgba(0,0,0,.25),0 0 0 .5px rgba(0,0,0,.06)!important}",
  "html[data-theme=studio] .cat-emoji,html[data-theme=classicpro] .cat-emoji{background:rgba(255,255,255,.06)!important;border-color:rgba(255,255,255,.05)!important;border-radius:9px!important}",
  "html[data-theme=studio] .cat-item.active .cat-emoji,html[data-theme=classicpro] .cat-item.active .cat-emoji{filter:none!important}",
  "html[data-theme=studio] #search::placeholder,html[data-theme=classicpro] #search::placeholder{color:#8e8e93!important}",
  "html[data-theme=studio] :focus-visible,html[data-theme=classicpro] :focus-visible{outline:3px solid rgba(10,132,255,.55)!important;outline-offset:0}",
  "html[data-theme=studio] ::selection,html[data-theme=classicpro] ::selection{background:rgba(10,132,255,.45)}",
  "html[data-theme=studio] ::-webkit-scrollbar-thumb,html[data-theme=classicpro] ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.2)!important;border-radius:8px!important}",
  "html[data-theme=studio] .asset-card:hover,html[data-theme=classicpro] .asset-card:hover{border-color:rgba(255,255,255,.14)!important;box-shadow:0 10px 24px rgba(0,0,0,.45)!important}",
  "html[data-theme=studio] .setting-input:focus,html[data-theme=studio] #search:focus,html[data-theme=classicpro] .setting-input:focus,html[data-theme=classicpro] #search:focus{box-shadow:0 0 0 3px rgba(10,132,255,.45)!important;border-color:transparent!important}",
  /* Classic Pro: Classic's colours and surfaces, with the refined type, rounding and controls */
  "html[data-theme=classicpro] .btn-primary{background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,0)),var(--accent)!important;box-shadow:inset 0 .5px 0 rgba(255,255,255,.3),0 1px 2px rgba(0,0,0,.35)!important;border-radius:8px!important}",
  "html[data-theme=classicpro] .btn-primary:hover{background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,.04)),var(--accent)!important}",
  "html[data-theme=classicpro] .cat-item.active .cat-emoji{background:linear-gradient(180deg,#2b93ff,#0a84ff)!important;border-color:transparent!important;box-shadow:0 2px 8px rgba(10,132,255,.38),inset 0 .5px 0 rgba(255,255,255,.3)!important}",
  "html[data-theme=classicpro] #search{border-radius:10px!important}",
  "html[data-theme=classicpro] .btn-ghost,html[data-theme=classicpro] .btn-browse,html[data-theme=classicpro] .hdr-btn{border-radius:8px!important}",
  /* Glass: lighter frosted feel on the floating bits */
  "html[data-theme=glass] .asset-card:hover{border-color:rgba(255,255,255,.22)!important}",
  /* the Look picker */
  ".afth-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px}",
  ".afth-card{position:relative;border:1px solid var(--border2);border-radius:12px;padding:6px;cursor:pointer;background:var(--bg2);transition:border-color .12s,transform .12s;text-align:left;color:var(--text);font-family:var(--font)}",
  ".afth-card:hover{border-color:var(--border3);transform:translateY(-1px)}",
  ".afth-card.on{border-color:var(--accent);box-shadow:0 0 0 2px rgba(var(--acc-rgb,10,132,255),.35)}",
  ".afth-card.on::after{content:'\\2713';position:absolute;top:10px;right:10px;width:16px;height:16px;border-radius:50%;background:var(--accent);color:#fff;font-size:10px;line-height:16px;text-align:center;font-weight:700}",
  ".afth-pv{height:58px;border-radius:8px;display:flex;gap:4px;padding:5px;overflow:hidden}",
  ".afth-pv i{display:block;border-radius:4px}",
  ".afth-n{font-size:11.5px;font-weight:600;margin:6px 2px 1px}",
  ".afth-s{font-size:9.5px;color:var(--text2);margin:0 2px 2px;line-height:1.35}"
].join("\n");

let cur = "classic";
try { cur = localStorage.getItem(KEY) || "classic"; } catch (e) {}
if (!T[cur]) cur = "classic";

function varsCss(){ let s = ""; for (const k in T) { const v = T[k].v; if (!v) continue; s += 'html[data-theme="' + k + '"]{'; for (const n in v) s += "--" + n + ":" + v[n] + ";"; s += "}\n"; } return s; }
let styleEl = null;
function ensureStyle(){ if (styleEl) return; styleEl = document.createElement("style"); styleEl.id = "af-theme-css"; styleEl.textContent = varsCss() + SURF; (document.head || document.documentElement).appendChild(styleEl); }

/* the old CSS has the classic blue written in by hand in many places: point those at the theme's accent (only once a theme is picked) */
const RW = [[/rgba\(\s*10\s*,\s*132\s*,\s*255\s*,/gi, "rgba(var(--acc-rgb,10,132,255),"], [/#0a84ff\b/gi, "var(--acc0,#0a84ff)"], [/#2094ff\b/gi, "var(--acc-h,#2094ff)"], [/rgba\(\s*77\s*,\s*158\s*,\s*255\s*,/gi, "rgba(var(--acc-rgb,77,158,255),"]];
const HAS = /10\s*,\s*132\s*,\s*255|#0a84ff|#2094ff|77\s*,\s*158\s*,\s*255/i;
function rewrite(st){ if (!st || st.__afth || st === styleEl) return; st.__afth = 1; const s = st.textContent; if (!s || !HAS.test(s)) return;
  let n = s; for (const r of RW) n = n.replace(r[0], r[1]); if (n !== s) st.textContent = n; }
let watching = false, mo = null;
function rewriteAll(){ const L = document.getElementsByTagName("style"); for (let i = 0; i < L.length; i++) rewrite(L[i]); }
function watch(){ if (watching) return; watching = true; rewriteAll();
  try { mo = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeName === "STYLE") rewrite(n); });
    mo.observe(document.head, { childList: true }); if (document.body) mo.observe(document.body, { childList: true }); else document.addEventListener("DOMContentLoaded", () => { try { mo.observe(document.body, { childList: true }); rewriteAll(); } catch (e) {} }, { once: true }); } catch (e) {} }

function helperLine(){ return "theme " + T[cur].h.join(" ") + " " + (T[cur].font || "segoe"); }
function tellHelper(){ try { if (window._afHelper && window._afHelper.ready()) window._afHelper.send(helperLine()); } catch (e) {} }

function apply(name){ if (!T[name]) name = "classic"; cur = name; const H = document.documentElement;
  if (name === "classic") { H.removeAttribute("data-theme"); }
  else { if (T[name].font === "sf") { try { window._afInterLoad && window._afInterLoad(); } catch (e) {} } ensureStyle(); if (!T[name].keep) watch(); H.setAttribute("data-theme", name); } }
function set(name){ apply(name); try { localStorage.setItem(KEY, cur); } catch (e) {} tellHelper(); paintPicker();
  try { window._afBootLog && window._afBootLog("theme " + cur); } catch (e) {} }

apply(cur);


/* ---------- Layouts (separate from colours): where the page list sits, and how dense everything is ---------- */
const LKEY = "af_layout", DKEY = "af_density";
const LAYOUTS = {
  sidebar: { name: "Sidebar", sub: "Page icons down the left (the original)" },
  tabs: { name: "Top tabs", sub: "Pages as a row of tabs: the full width for your files" },
  dock: { name: "Bottom dock", sub: "Pages in a dock under your files, like a phone" },
  home: { name: "Home screen", sub: "One search and big tiles for every page; Home button to come back" },
  focus: { name: "Focus", sub: "No sidebar at all: one page menu at the top, type to jump" } };
const TAB = (k, x) => x.split("|").map(y => 'html[data-layout="' + k + '"] ' + y).join(",");
const TABS = k => [
  TAB(k, "#body") + "{flex-direction:column!important;gap:8px!important}",
  TAB(k, "#sidebar") + "{width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;flex:0 0 auto!important;display:flex!important;flex-direction:row!important;align-items:stretch!important;overflow-x:auto!important;overflow-y:hidden!important;padding:4px 6px!important;gap:1px;transition:none!important;scrollbar-width:none}",
  TAB(k, "#sidebar::-webkit-scrollbar") + "{display:none!important;height:0!important}",
  TAB(k, "#sidebar .cat-section-label") + "{display:none!important}",
  TAB(k, "#sidebar .cat-section-label[data-afl]") + "{display:block!important;flex:0 0 1px!important;width:1px!important;height:auto!important;max-height:none!important;margin:8px 4px!important;padding:0!important;opacity:1!important;background:rgba(255,255,255,.12)!important;color:transparent!important;overflow:hidden!important}",
  TAB(k, "#sidebar .cat-item") + "{flex:0 0 auto!important;flex-direction:column!important;justify-content:flex-start!important;align-items:center!important;width:60px!important;padding:3px 2px 4px!important;margin:0!important;min-height:0!important;gap:3px!important;transform:none!important}",
  TAB(k, "#sidebar .cat-emoji") + "{width:30px!important;height:30px!important;font-size:14px!important;flex:0 0 auto!important}",
  TAB(k, "#sidebar .cat-label") + "{display:block!important;opacity:1!important;max-width:58px!important;width:auto!important;padding:0!important;font-size:9px!important;line-height:1.15!important;text-align:center!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;flex:0 0 auto!important;color:var(--text2)}",
  TAB(k, "#sidebar .cat-item.active .cat-label") + "{color:var(--text)!important;font-weight:600}",
  TAB(k, "#sidebar .cat-count|#afl-tog") + "{display:none!important}",
  TAB(k, "#afl-search") + "{flex:0 0 auto!important;align-self:center!important;margin:0 4px 0 2px!important;padding:0 9px!important;height:30px!important;justify-content:center!important}",
  TAB(k, "#afl-search span|#afl-search kbd") + "{display:none!important}",
  TAB(k, "#sidebar .cat-item.active::before") + "{left:20%!important;right:20%!important;width:auto!important;height:2px!important;top:auto!important;bottom:0!important;border-radius:2px!important}"
].join("\n");
const LCSS = [TABS("tabs"), TABS("dock"),
  'html[data-layout="dock"] #sidebar{order:9!important}',
  'html[data-layout="dock"] #sidebar .cat-item.active::before{top:0!important;bottom:auto!important}',
  /* compact: less padding everywhere, controls on fewer rows, smaller page icons - more files on screen */
  'html[data-density="compact"] #header{padding:5px 10px!important;gap:6px!important}',
  'html[data-density="compact"] .hdr-btn{width:24px!important;height:24px!important}',
  'html[data-density="compact"] #search-wrap{padding:6px 10px 5px!important;gap:5px!important}',
  'html[data-density="compact"] #search{padding:5px 26px 5px 30px!important;font-size:11.5px!important}',
  'html[data-density="compact"] .zoom-toggle{height:26px!important;padding-top:0!important;padding-bottom:0!important}',
  'html[data-density="compact"] .zoom-toggle-label{display:none!important}',
  'html[data-density="compact"] #sort-bar{padding:3px 10px!important}',
  'html[data-density="compact"] #body{padding:6px 6px 5px!important;gap:6px!important}',
  'html[data-density="compact"] #footer{padding:3px 10px!important}',
  'html[data-density="compact"] #sidebar .cat-emoji{width:30px!important;height:30px!important;font-size:13px!important}',
  'html[data-density="compact"] #sidebar.collapsed .cat-item{min-height:0!important;padding:2px 0!important}',
  'html[data-density="compact"][data-layout="tabs"] #sidebar .cat-item,html[data-density="compact"][data-layout="dock"] #sidebar .cat-item{width:52px!important;padding:2px 1px 3px!important}',
  'html[data-density="compact"][data-layout="tabs"] #sidebar .cat-emoji,html[data-density="compact"][data-layout="dock"] #sidebar .cat-emoji{width:26px!important;height:26px!important}',
  'html[data-density="compact"] #grid-wrap{padding:5px!important}',

  /* Home screen + Focus: the page list leaves the screen; one button in the header shows where you are */
  'html[data-layout="home"] #sidebar,html[data-layout="focus"] #sidebar{display:none!important}',
  '#afnav{display:none}',
  'html[data-layout="home"] #afnav,html[data-layout="focus"] #afnav{display:flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 6px;border-radius:8px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);color:var(--text);font:600 12px var(--font);cursor:pointer;min-width:0;max-width:62%;flex:0 1 auto}',
  '#afnav:hover{background:rgba(255,255,255,.1)}',
  '#afnav .afnav-ic{width:20px;height:20px;flex:0 0 20px;display:flex;align-items:center;justify-content:center;font-size:13px;line-height:1}',
  '#afnav .afnav-ic svg{width:14px;height:14px}',
  '#afnav .afnav-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '#afnav .afnav-k{opacity:.55;font-size:10px;flex:0 0 auto}',
  'html.afh-on #search-wrap,html.afh-on #sort-bar{display:none!important}',
  'html.afh-on #body>:not(#afh-home){display:none!important}',
  '#afh-home{display:none}',
  'html.afh-on #afh-home{display:block;flex:1 1 auto;min-height:0;overflow-y:auto;padding:4px 2px 24px}',
  '.afh-qw{position:relative;margin:2px 2px 4px}',
  '.afh-qw svg{position:absolute;left:13px;top:12px;width:16px;height:16px;opacity:.55;pointer-events:none}',
  '#afh-q{width:100%;height:40px;border-radius:12px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.11);color:var(--text);font:400 13.5px var(--font);padding:0 12px 0 38px;outline:0;box-sizing:border-box}',
  '#afh-q:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(var(--acc-rgb,10,132,255),.3)}',
  '.afh-hint{font:400 10.5px var(--font);color:var(--text3);margin:6px 6px 0}',
  '.afh-sec h4{font:600 10.5px var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--text3);margin:16px 6px 8px}',
  '.afh-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:8px;padding:0 2px}',
  '.afh-tile{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:10px;border-radius:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07);color:var(--text);cursor:pointer;text-align:left;min-height:80px;min-width:0;transition:background .12s,border-color .12s,transform .12s;font-family:var(--font)}',
  '.afh-tile:hover{background:rgba(255,255,255,.085);border-color:rgba(255,255,255,.15);transform:translateY(-1px)}',
  '.afh-tile.sel{border-color:var(--accent);box-shadow:0 0 0 2px rgba(var(--acc-rgb,10,132,255),.45)}',
  '.afh-tile .ic{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1}',
  '.afh-tile .ic svg{width:16px;height:16px}',
  '.afh-tile .nm{font:600 11.5px/1.25 var(--font);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.afh-tile .ct{font:500 9.5px var(--font);color:var(--text3);margin-top:-6px}',
  '.afh-none{font:400 12px var(--font);color:var(--text2);padding:30px 10px;text-align:center}',
  '#afnav-menu{position:absolute;z-index:950;left:10px;width:min(330px,calc(100% - 20px));max-height:72%;display:flex;flex-direction:column;background:var(--bg2,#222);border:1px solid rgba(255,255,255,.13);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.55);overflow:hidden}',
  '#afnav-menu input{margin:8px;height:32px;border-radius:8px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);color:var(--text);font:400 12.5px var(--font);padding:0 10px;outline:0;flex:0 0 auto}',
  '#afnav-menu input:focus{border-color:var(--accent)}',
  '.afnm-list{overflow-y:auto;padding:0 6px 6px;min-height:0}',
  '.afnm-g{font:600 10px var(--font);letter-spacing:.06em;text-transform:uppercase;color:var(--text3);padding:9px 8px 4px}',
  '.afnm-it{display:flex;align-items:center;gap:9px;height:30px;padding:0 8px;border-radius:7px;cursor:pointer;font:500 12px var(--font);color:var(--text)}',
  '.afnm-it:hover{background:rgba(255,255,255,.07)}',
  '.afnm-it.sel{background:var(--accent);color:#fff}',
  '.afnm-it .ic{width:20px;flex:0 0 20px;display:flex;align-items:center;justify-content:center;font-size:13px}',
  '.afnm-it .ic svg{width:14px;height:14px}',
  '.afnm-it .ct{margin-left:auto;font-size:10px;opacity:.6}',
  '.afnm-it.cur .nm::after{content:" \\2713";opacity:.7}',
  /* picker */
  ".afly-pv{height:46px;border-radius:7px;background:#151515;display:flex;gap:3px;padding:4px;overflow:hidden}",
  ".afly-pv i{display:block;border-radius:3px;background:#2a2a2a}",
  ".afly-pv b{display:block;border-radius:3px;background:var(--accent,#0a84ff);opacity:.85}"
].join("\n");
let lay = "sidebar", dens = "normal";
try { lay = localStorage.getItem(LKEY) || "sidebar"; dens = localStorage.getItem(DKEY) || "normal"; } catch (e) {}
if (!LAYOUTS[lay]) lay = "sidebar";
let lStyle = null;
function ensureL(){ if (lStyle) return; lStyle = document.createElement("style"); lStyle.id = "af-layout-css"; lStyle.textContent = LCSS; (document.head || document.documentElement).appendChild(lStyle); }
/* tabs/dock: the mouse wheel scrolls the row sideways, and the open page is kept in view */
let wired = false;
function wire(){ if (wired) return; const sb = document.getElementById("sidebar"); if (!sb) return; wired = true;
  sb.addEventListener("wheel", e => { if ((lay !== "tabs" && lay !== "dock") || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; sb.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
  const show = () => { if (lay !== "tabs" && lay !== "dock") return; const a = sb.querySelector(".cat-item.active"); if (!a) return;
    const l = a.offsetLeft, r = l + a.offsetWidth; if (l < sb.scrollLeft + 8) sb.scrollLeft = l - 8; else if (r > sb.scrollLeft + sb.clientWidth - 8) sb.scrollLeft = r - sb.clientWidth + 8; };
  try { new MutationObserver(() => { if (lay !== "sidebar") requestAnimationFrame(show); }).observe(sb, { subtree: true, attributes: true, attributeFilter: ["class"] }); } catch (e) {}
  setTimeout(show, 50); }

/* ---------- Home screen and Focus layouts ---------- */
const FILES = ["Library", "Visuals", "Audio", "Color", "Templates & presets"];
function pages(){ const sb = document.getElementById("sidebar"); if (!sb) return []; const G = []; let g = null;
  for (const e of sb.children) {
    if (e.classList.contains("cat-section-label")) { const t = e.textContent.trim(); if (!t) continue; g = G.find(x => x.label === t); if (!g) G.push(g = { label: t, items: [] }); continue; }
    if (!e.classList.contains("cat-item") || e.style.display === "none") continue;
    if (!g) G.push(g = { label: "", items: [] });
    const lab = e.querySelector(".cat-label"), em = e.querySelector(".cat-emoji"), ct = e.querySelector(".cat-count");
    const name = lab ? lab.textContent.trim() : ""; if (!name) continue;
    g.items.push({ el: e, name, icon: em ? em.innerHTML : "", count: ct ? ct.textContent.trim() : "", on: e.classList.contains("active") }); }
  const files = { label: "Your files", items: [] }, rest = [];
  for (const x of G) { if (FILES.includes(x.label)) files.items.push(...x.items); else if (x.items.length) rest.push(x); }
  return (files.items.length ? [files] : []).concat(rest); }
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SRCH = '<svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const GRID = '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.6"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.6"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.6"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.6"/></svg>';
let navOn = false, atHome = false, homeActive = null, homeAt = 0, menu = null;
function activeItem(){ const sb = document.getElementById("sidebar"); return sb && sb.querySelector(".cat-item.active"); }
function navLabel(){ const b = document.getElementById("afnav"); if (!b) return; const a = activeItem();
  const icon = a && a.querySelector(".cat-emoji") ? a.querySelector(".cat-emoji").innerHTML : "", name = a && a.querySelector(".cat-label") ? a.querySelector(".cat-label").textContent.trim() : "AssetFlow";
  if (lay === "home") b.innerHTML = atHome ? '<span class="afnav-ic">' + GRID + '</span><span class="afnav-t">Home</span>' : '<span class="afnav-k">‹</span><span class="afnav-ic">' + GRID + '</span><span class="afnav-t">Home</span><span class="afnav-k">/</span><span class="afnav-ic">' + icon + '</span><span class="afnav-t">' + esc(name) + "</span>";
  else b.innerHTML = '<span class="afnav-ic">' + icon + '</span><span class="afnav-t">' + esc(name) + '</span><span class="afnav-k">▾</span>';
  b.title = lay === "home" ? (atHome ? "All pages" : "Back to all pages") : "Switch page (type to jump)"; }
function open(it){ closeMenu(); setHome(false); try { it.el.click(); } catch (e) {} }
/* home screen */
let sel = 0, shown = [];
function renderHome(q){ const box = document.getElementById("afh-list"); if (!box) return; q = (q || "").trim().toLowerCase(); shown = []; let h = "";
  for (const g of pages()) { const L = g.items.filter(x => !q || x.name.toLowerCase().includes(q)); if (!L.length) continue;
    h += '<div class="afh-sec"><h4>' + esc(g.label) + '</h4><div class="afh-tiles">';
    for (const x of L) { h += '<button type="button" class="afh-tile" data-i="' + shown.length + '"><span class="ic">' + x.icon + '</span><span class="nm">' + esc(x.name) + "</span>" + (x.count && x.count !== "0" ? '<span class="ct">' + esc(x.count) + " files</span>" : "") + "</button>"; shown.push(x); }
    h += "</div></div>"; }
  if (!shown.length) h = '<div class="afh-none">No page called that. Press Enter to search your files for “' + esc(q) + '”.</div>';
  box.innerHTML = h; sel = q && shown.length ? 0 : -1; paintSel(); }
function paintSel(){ const box = document.getElementById("afh-list"); if (!box) return; box.querySelectorAll(".afh-tile").forEach(t => t.classList.toggle("sel", +t.dataset.i === sel));
  const t = box.querySelector(".afh-tile.sel"); if (t && t.scrollIntoView) t.scrollIntoView({ block: "nearest" }); }
function searchFiles(q){ setHome(false); const all = document.querySelector('#sidebar .cat-item[data-cat="all"]'); if (all) all.click();
  const s = document.getElementById("search"); if (s) { s.value = q; s.dispatchEvent(new Event("input", { bubbles: true })); try { s.focus(); } catch (e) {} } }
function buildHome(){ if (document.getElementById("afh-home")) return; const body = document.getElementById("body"); if (!body) return;
  const d = document.createElement("div"); d.id = "afh-home";
  d.innerHTML = '<div class="afh-qw">' + SRCH + '<input id="afh-q" type="text" placeholder="Search pages, or press Enter to search files" autocomplete="off" spellcheck="false"></div><div class="afh-hint">Arrow keys to pick, Enter to open. The Home button at the top brings you back.</div><div id="afh-list"></div>';
  body.appendChild(d);
  const q = d.querySelector("#afh-q");
  q.addEventListener("input", () => renderHome(q.value));
  q.addEventListener("keydown", e => { const cols = Math.max(1, Math.round(((d.querySelector(".afh-tiles") || d).clientWidth + 8) / 102));
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp") { if (!shown.length) return; e.preventDefault();
      const st = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? cols : -cols; sel = sel < 0 ? 0 : Math.max(0, Math.min(shown.length - 1, sel + st)); paintSel(); }
    else if (e.key === "Enter") { e.preventDefault(); if (sel >= 0 && shown[sel]) open(shown[sel]); else if (q.value.trim()) searchFiles(q.value.trim()); }
    else if (e.key === "Escape") { if (q.value) { q.value = ""; renderHome(""); } else if (homeActive) setHome(false); } });
  d.addEventListener("click", e => { const t = e.target.closest(".afh-tile"); if (t && shown[+t.dataset.i]) open(shown[+t.dataset.i]); }); }
function setHome(on, focus){ const H = document.documentElement; on = !!on && lay === "home"; atHome = on; H.classList.toggle("afh-on", on);
  if (on) { buildHome(); homeActive = activeItem(); homeAt = Date.now(); const q = document.getElementById("afh-q"); if (q) { q.value = ""; renderHome(""); if (focus) try { q.focus(); } catch (e) {} } }
  navLabel(); }
/* focus: page menu */
function closeMenu(){ if (menu) { menu.remove(); menu = null; document.removeEventListener("mousedown", outside, true); } }
function outside(e){ if (menu && !menu.contains(e.target) && !(e.target.closest && e.target.closest("#afnav"))) closeMenu(); }
function openMenu(){ if (menu) return closeMenu(); const app = document.getElementById("app") || document.body, hd = document.getElementById("header");
  menu = document.createElement("div"); menu.id = "afnav-menu"; menu.style.top = ((hd ? hd.offsetTop + hd.offsetHeight : 48) + 4) + "px";
  menu.innerHTML = '<input type="text" placeholder="Jump to a page…" autocomplete="off" spellcheck="false"><div class="afnm-list"></div>'; app.appendChild(menu);
  const inp = menu.querySelector("input"), list = menu.querySelector(".afnm-list"); let L = [], k = 0;
  const draw = () => { const q = inp.value.trim().toLowerCase(); L = []; let h = "";
    for (const g of pages()) { const it = g.items.filter(x => !q || x.name.toLowerCase().includes(q)); if (!it.length) continue; h += '<div class="afnm-g">' + esc(g.label) + "</div>";
      for (const x of it) { h += '<div class="afnm-it' + (x.on ? " cur" : "") + '" data-i="' + L.length + '"><span class="ic">' + x.icon + '</span><span class="nm">' + esc(x.name) + "</span>" + (x.count && x.count !== "0" ? '<span class="ct">' + esc(x.count) + "</span>" : "") + "</div>"; L.push(x); } }
    list.innerHTML = h || '<div class="afh-none">No page called that. Enter searches your files.</div>'; k = q ? 0 : Math.max(0, L.findIndex(x => x.on)); paint(); };
  const paint = () => { list.querySelectorAll(".afnm-it").forEach(n => n.classList.toggle("sel", +n.dataset.i === k)); const n = list.querySelector(".afnm-it.sel"); if (n && n.scrollIntoView) n.scrollIntoView({ block: "nearest" }); };
  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (L.length) { k = (k + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length; paint(); } }
    else if (e.key === "Enter") { e.preventDefault(); if (L[k]) open(L[k]); else if (inp.value.trim()) { const v = inp.value.trim(); closeMenu(); searchFiles(v); } }
    else if (e.key === "Escape") { e.preventDefault(); closeMenu(); } });
  list.addEventListener("mousemove", e => { const n = e.target.closest(".afnm-it"); if (n && +n.dataset.i !== k) { k = +n.dataset.i; paint(); } });
  list.addEventListener("click", e => { const n = e.target.closest(".afnm-it"); if (n && L[+n.dataset.i]) open(L[+n.dataset.i]); });
  draw(); setTimeout(() => { try { inp.focus(); } catch (e) {} }, 0); document.addEventListener("mousedown", outside, true); }
function initNav(){ const hd = document.getElementById("header"), sb = document.getElementById("sidebar"); if (!hd || !sb) return;
  let b = document.getElementById("afnav");
  if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "afnav"; hd.insertBefore(b, hd.firstChild);
    b.addEventListener("click", () => { if (lay === "home") setHome(!atHome || !homeActive ? true : false, true); else if (lay === "focus") openMenu(); }); }
  if (!navOn) { navOn = true;
    /* the page changed some other way (Ctrl+Space, a link): leave the home screen and show it */
    try { new MutationObserver(() => { const a = activeItem();
      if (atHome && a && a !== homeActive) { if (Date.now() - homeAt < 2500) homeActive = a; else return setHome(false); }   /* start-up restores the last page: stay home */
      navLabel(); }).observe(sb, { subtree: true, attributes: true, attributeFilter: ["class"] }); } catch (e) {} }
  if (lay === "home") setHome(true); else { setHome(false); closeMenu(); }
  navLabel(); }
function navLayout(){ if (lay === "home" || lay === "focus") { if (document.getElementById("header")) initNav(); else document.addEventListener("DOMContentLoaded", initNav, { once: true }); }
  else if (navOn) { setHome(false); closeMenu(); } }
function applyLayout(){ const H = document.documentElement;
  if (lay === "sidebar") H.removeAttribute("data-layout"); else { ensureL(); H.setAttribute("data-layout", lay); }
  if (dens === "compact") { ensureL(); H.setAttribute("data-density", "compact"); } else H.removeAttribute("data-density");
  if (lay === "tabs" || lay === "dock") { if (document.getElementById("sidebar")) wire(); else document.addEventListener("DOMContentLoaded", wire, { once: true }); }
  navLayout(); }
function setLayout(k){ if (!LAYOUTS[k]) k = "sidebar"; lay = k; try { localStorage.setItem(LKEY, k); } catch (e) {} applyLayout(); paintPicker(); try { window._afBootLog && window._afBootLog("layout " + k); } catch (e) {} }
function setDensity(d){ dens = d === "compact" ? "compact" : "normal"; try { localStorage.setItem(DKEY, dens); } catch (e) {} applyLayout(); paintPicker(); }
applyLayout();
function lpreview(k){ if (k === "sidebar") return '<div class="afly-pv"><i style="width:14%"></i><i style="flex:1"></i></div>';
  if (k === "home") return '<div class="afly-pv" style="flex-direction:column"><i style="height:9px;border-radius:5px"></i><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px;flex:1"><b></b><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>';
  if (k === "focus") return '<div class="afly-pv" style="flex-direction:column"><div style="display:flex;gap:3px;height:9px"><b style="width:30%"></b></div><i style="flex:1"></i></div>';
  const row = '<div style="display:flex;gap:2px;height:9px">' + '<b style="width:12%"></b>' + '<i style="width:10%"></i>'.repeat(5) + "</div>";
  return '<div class="afly-pv" style="flex-direction:column">' + (k === "tabs" ? row + '<i style="flex:1"></i>' : '<i style="flex:1"></i>' + row) + "</div>"; }

/* Settings › Look */
function preview(t){ const s = t.sw;
  return '<div class="afth-pv" style="background:' + s[0] + '"><i style="width:16%;background:' + s[1] + ';border:1px solid rgba(255,255,255,.08)"></i>' +
    '<i style="flex:1;background:' + s[1] + ';border:1px solid rgba(255,255,255,.08);position:relative;padding:5px;display:flex;flex-direction:column;gap:4px">' +
    '<b style="display:block;height:5px;width:60%;border-radius:3px;background:' + s[3] + ';opacity:.85"></b><b style="display:block;height:4px;width:40%;border-radius:3px;background:' + s[3] + ';opacity:.4"></b>' +
    '<b style="display:block;margin-top:auto;height:10px;width:44%;border-radius:5px;background:' + s[2] + '"></b></i></div>'; }
function paintPicker(){ const g = document.getElementById("afth-grid"); if (g) for (const c of g.children) c.classList.toggle("on", c.dataset.t === cur);
  const l = document.getElementById("afly-grid"); if (l) for (const c of l.children) c.classList.toggle("on", c.dataset.l === lay);
  const d = document.getElementById("afly-dense"); if (d) d.classList.toggle("on", dens === "compact"); }
function picker(){ const body = document.querySelector("#settings-panel .settings-body"); if (!body) return false; if (document.getElementById("afth-grid")) return true;
  ensureStyle(); ensureL();
  const sec = document.createElement("div"); sec.className = "setting-section"; sec.id = "afth-sec";
  let h = '<div class="section-title">Look</div><div class="afth-grid" id="afth-grid">';
  for (const k in T) h += '<button type="button" class="afth-card" data-t="' + k + '">' + preview(T[k]) + '<div class="afth-n">' + T[k].name + '</div><div class="afth-s">' + T[k].sub + "</div></button>";
  h += '</div><span class="setting-hint">Colours change the whole panel and the Ctrl+Space window right away.</span><div class="section-title" style="margin-top:6px">Layout</div><div class="afth-grid" id="afly-grid">';
  for (const k in LAYOUTS) h += '<button type="button" class="afth-card" data-l="' + k + '">' + lpreview(k) + '<div class="afth-n">' + LAYOUTS[k].name + '</div><div class="afth-s">' + LAYOUTS[k].sub + "</div></button>";
  h += '</div><div class="toggle-row"><span class="toggle-label">Compact (less padding, more files on screen)</span><div class="toggle" id="afly-dense"></div></div>';
  sec.innerHTML = h;
  body.insertBefore(sec, body.firstChild);
  sec.querySelector("#afth-grid").addEventListener("click", e => { const c = e.target.closest(".afth-card"); if (c) set(c.dataset.t); });
  sec.querySelector("#afly-grid").addEventListener("click", e => { const c = e.target.closest(".afth-card"); if (c) setLayout(c.dataset.l); });
  sec.querySelector("#afly-dense").addEventListener("click", () => setDensity(dens === "compact" ? "normal" : "compact"));
  paintPicker(); return true; }
function boot(){ let n = 0; const t = setInterval(() => { if (picker() || ++n > 60) clearInterval(t); }, 500); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true }); else boot();

window._afTheme = { list: () => Object.keys(T), get: () => cur, set, helperLine, themes: T, layouts: () => Object.keys(LAYOUTS), layout: () => lay, setLayout, density: () => dens, setDensity };
})();
