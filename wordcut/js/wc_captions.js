/* WordCut captions built for reading, not just for timing.
   Rules (adjustable in the panel):
   - at most `maxChars` characters per line (default 30) and `maxLines` lines on screen (default 2)   [caption best-practice guide]
   - lines and captions break at natural places: sentence ends, then commas/clauses, never right after
     "the / a / to / of / and / my / I ..." (a line never ends on a word that needs the next one)
   - every caption stays up at least `minDur` seconds and, where there is room, long enough to read at `maxCps` characters/second
   - a caption never runs longer than `maxDur` seconds and never spans a long pause or a change of clip
   Works in the panel (window.wcCaptions) and in node (module.exports) for the release tests. */
(function (root) {
  "use strict";
  const DEF = { maxChars: 30, maxLines: 2, minDur: 1.0, maxDur: 6.0, maxCps: 17, pause: 0.6, caps: false, maxWords: 0, hold: 0.3, gap: 0.04 };
  // a line or caption should never END on one of these: they lean on the word after them
  const GLUE = new Set(("a an the to of in on at for with from by into onto over under about as than " +
    "and but or nor so yet if because that which who whose whom when where while " +
    "my your his her its our their this these those some any no every each " +
    "i i'm i'll i've i'd you're we're they're he's she's it's there's " +
    "is are was were be been am do does did can could will would should shall may might must " +
    "not very more most such").split(/\s+/));
  const SOFTGLUE = new Set("more most very such not".split(" "));
  // a caption that STARTS on these reads fine (good place to break before them)
  const LEAD = new Set("and but or so because which who when where while if then although though however".split(" "));
  const bare = w => String(w).toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
  const strongEnd = w => /[.?!…]["')\]]*$/.test(w), softEnd = w => /[,;:—–-]["')\]]*$/.test(w);

  // cost of breaking AFTER word i (lower = more natural)
  function breakCost(K, i){
    const w = K[i].w, n = K[i + 1];
    if (!n) return 0;
    if (strongEnd(w)) return 0;
    if (softEnd(w)) return n.s - K[i].e > 0.25 ? 0.5 : 2;   /* a comma the speaker also pauses on is as good as a full stop */
    let c = 8;
    const gap = n.s - K[i].e;   /* where the speaker actually pauses is the best place to break: the longer the pause, the cheaper */
    if (gap > 0.06) c -= 2; if (gap > 0.15) c -= 2; if (gap > 0.3) c -= 2; if (gap > 0.5) c -= 2;
    if (LEAD.has(bare(n.w))) c -= 3;
    if (GLUE.has(bare(w))) c += SOFTGLUE.has(bare(w)) ? 9 : 30;   /* "the most / beloved" is ugly but fine; "the / dwarf" never */
    if (/^(me|you|him|her|us|them|it)[,.!?]*$/i.test(n.w) && !softEnd(w) && !strongEnd(w)) c += 6;   /* "told / you", "carried / me" */
    if (/^\d/.test(n.w) && !/[.,!?;:]$/.test(w)) c += 12;
    if (/^(of|'s|n't)$/.test(bare(n.w))) c += 7;   /* "one of", "most of", "all of the": the "of" belongs to the word before */
    if (/^(up|out|off|down|in|on|over|back|away|around)$/.test(bare(n.w)) && /^[a-z]+(ed|ing|s)?$/.test(bare(w)) && !softEnd(w)) c += 3;   /* "carried me through", "pick up": phrasal verbs */   /* keep "tier 2", "turn 20" together */
    if (/^\d/.test(w) && /^[a-z]/i.test(n.w) && !/[.,!?;:]$/.test(w)) c += 6;   /* and "3 End times" */
    return Math.max(1, c);
  }
  const text = (K, a, b, caps) => { let s = ""; for (let k = a; k <= b; k++) s += (k > a ? " " : "") + (caps ? K[k].w.toUpperCase() : K[k].w); return s; };

  // best way to lay words a..b out in up to L lines of ≤ M chars; returns {cost, lines} or null if it can't fit
  function layout(K, a, b, o){
    const M = o.maxChars, L = o.maxLines, n = b - a + 1;
    const len = []; for (let k = a; k <= b; k++) len.push(K[k].w.length);
    const lineLen = (x, y) => { let s = y - x; for (let k = x; k <= y; k++) s += len[k - a]; return s; };   // x..y absolute
    if (o.maxWords && n > o.maxWords * L) return null;
    if (L === 1 || n === 1) { const t = lineLen(a, b); if (t > M && n > 1) return null; if (o.maxWords && n > o.maxWords) return null; return { cost: 0, lines: [[a, b]] }; }
    // 2 (or more) lines: DP over line breaks
    const best = new Array(n + 1).fill(null); best[0] = { cost: 0, lines: [] };
    for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) {
      if (!best[i] || best[i].lines.length >= L) continue;
      const x = a + i, y = a + j - 1, t = lineLen(x, y);
      if (t > M && y > x) continue; if (o.maxWords && y - x + 1 > o.maxWords) continue;
      const c = best[i].cost + (j < n ? breakCost(K, y) : 0);
      if (!best[j] || c < best[j].cost) best[j] = { cost: c, lines: best[i].lines.concat([[x, y]]) };
    }
    const r = best[n]; if (!r) return null;
    if (r.lines.length === 2) {           // prefer balanced lines (bottom line a bit longer reads best)
      const t1 = lineLen(r.lines[0][0], r.lines[0][1]), t2 = lineLen(r.lines[1][0], r.lines[1][1]);
      r.cost += Math.abs(t1 - t2) / 6 + (t1 > t2 + 6 ? 1 : 0);
    }
    return r;
  }

  function build(words, opt){
    const o = Object.assign({}, DEF, opt || {});
    o.maxChars = Math.max(8, +o.maxChars || 30); o.maxLines = Math.max(1, Math.min(3, +o.maxLines || 2));
    const K = (words || []).filter(w => w && String(w.w || "").trim()).map(w => ({ w: String(w.w).trim(), s: +w.s, e: Math.max(+w.e, +w.s), c: w.c }));
    const out = [];
    // hard sections: a long pause or a different clip always ends a caption
    let st = 0;
    for (let i = 0; i < K.length; i++) {
      const n = K[i + 1];
      const gap = n ? n.s - K[i].e : 0, w = K[i].w;
      // a pause ends the caption, except a short one right after a word that needs the next one ("this is ... the ultimate")
      const leans = GLUE.has(bare(w)) && !strongEnd(w) && !softEnd(w) && gap < 2.0;
      if (!n || n.c !== K[i].c || (gap > o.pause && !leans)) { section(K, st, i, o, out); st = i + 1; }
    }
    // timing: hold a little after speech, at least minDur, and long enough to read when there is room
    for (let i = 0; i < out.length; i++) {
      const c = out[i], nx = out[i + 1], lim = nx ? nx.s - o.gap : Infinity;
      const chars = c.t.replace(/\n/g, " ").length, want = Math.max(c.e + o.hold, c.s + o.minDur, c.s + chars / o.maxCps);
      c.e = Math.min(Math.max(c.e, Math.min(want, c.s + Math.max(o.maxDur, c.e - c.s))), lim);   // never runs into the next caption
      if (c.e <= c.s) c.e = Math.min(c.s + 0.05, nx ? nx.s : c.s + 0.05);
    }
    return out;
  }

  /* Punchy style (how Ritch captions Enticity videos by hand): 1-5 word chunks, lowercase, no punctuation, back to back.
     Learned from 191 of his hand-made captions (Malakai intro x2, Dawn of War 4 intro): a small model scores every gap between
     two words (pause length, the pause compared to how fast he's talking there, and what kind of words sit on each side:
     "...the game | at the..." breaks before "a / the / at / of" after a real word even without a pause), then the best set of
     breaks is chosen. On videos it never saw: 81 percent of his breaks reproduced (the older rules: 77). */
  const PW = [-1.2844,0.269,0.1109,-0.3397,0.8214,0.7346,0.7157,0.5699,0.1233,0.3836,0.2237,-0.2014,-0.1624,-0.1262,-0.0109,0.1386,-0.036,0.1289,0.0215,0.1502,0.3754,-0.0184,-0.1511,-0.1104,-0.0172,-0.2958,0.2701,-0.124,-0.1046,-0.1635,0.2014,0.0092,-0.0402,0.0051,-0.0998,-0.0439,0.1147,-0.0601,0.1037];
  const P_DET = new Set("a an the this that these those my your his her its our their some every each no any".split(" "));
  const P_PREP = new Set("to at in on of for with from by into over up out against about through like as than".split(" "));
  const P_CONJ = new Set("and but or so because if when which while then though although".split(" "));
  const P_PRON = new Set("i i'm i've i'll i'd you we they he she it you're we're they're it's that's there's let's".split(" "));
  const P_AUX = new Set("is are was were be been am do does did can could will would should have has had gonna wanna gotta".split(" "));
  const pBare = w => String(w).toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
  const pFn = w => P_DET.has(w) || P_PREP.has(w) || P_CONJ.has(w) || P_PRON.has(w) || P_AUX.has(w) || /^(that|who|what|how|why|just|not|very|more|most|really|so|too|also|then|there|here)$/.test(w);
  const pCls = w => P_DET.has(w) ? 0 : P_PREP.has(w) ? 1 : P_CONJ.has(w) ? 2 : P_PRON.has(w) ? 3 : P_AUX.has(w) ? 4 : pFn(w) ? 5 : /^\d/.test(w) ? 6 : 7;
  function pMed(K){ const G = []; for (let k = 0; k + 1 < K.length; k++) G.push(Math.max(0, K[k + 1].s - K[k].e));
    return K.map((_, k) => { const a = G.slice(Math.max(0, k - 15), Math.min(G.length, k + 15)).sort((x, y) => x - y); return Math.max(0.03, a.length ? a[a.length >> 1] : 0.06); }); }
  function pBreak(K, k, M){   // probability that he puts a break after word k
    const L = K[k], N = K[k + 1], g = Math.max(0, N.s - L.e), lw = pBare(L.w), nw = pBare(N.w), f = [];
    f.push(1, Math.min(g, 0.8), Math.min(g, 0.8) ** 2, g < 0.05 ? 1 : 0, g > 0.12 ? 1 : 0, g > 0.25 ? 1 : 0, Math.min(g / M[k], 8) / 4, g / M[k] > 2.5 ? 1 : 0);
    f.push(/[.!?]["')]*$/.test(L.w) ? 1 : 0, /[,;:]["')]*$/.test(L.w) ? 1 : 0);
    const cl = pCls(lw), cn = pCls(nw); for (let c = 0; c < 8; c++) f.push(cl === c ? 1 : 0); for (let c = 0; c < 8; c++) f.push(cn === c ? 1 : 0);
    f.push(cl === 7 && cn < 6 ? 1 : 0, cl === 7 && cn === 7 ? 1 : 0, cl < 6 && cn === 7 ? 1 : 0);
    f.push(/^[A-Z]/.test(N.w) && /^[A-Z0-9]/.test(L.w) && k > 0 && !/[.!?,]$/.test(L.w) ? 1 : 0);
    f.push(Math.min(3, (L.e - L.s) / (0.08 + 0.05 * (lw.length || 1))));
    f.push(nw === "of" ? 1 : 0, lw === "of" ? 1 : 0, nw === "to" ? 1 : 0, lw === "to" ? 1 : 0, nw === "that" ? 1 : 0, nw === "and" ? 1 : 0, lw === "and" ? 1 : 0, lw === "a" || lw === "an" || lw === "the" ? 1 : 0);
    let z = 0; for (let q = 0; q < f.length; q++) z += PW[q] * f[q]; return 1 / (1 + Math.exp(-z)); }
  function punchy(words, opt){
    const o = Object.assign({ maxWords: 5, caps: false, lower: true, hold: 0.35, link: 1.0 }, opt || {});
    const maxW = Math.max(1, Math.min(8, Math.round(+o.maxWords) || 5));
    const K = (words || []).filter(w => w && String(w.w || "").trim() && isFinite(+w.s)).map(w => ({ w: String(w.w).trim(), s: +w.s, e: Math.max(+w.e || +w.s, +w.s), c: w.c }));
    const out = [], n = K.length; if (!n) return out;
    const M = pMed(K), P = []; for (let k = 0; k + 1 < n; k++) P.push(K[k + 1].c !== K[k].c || K[k + 1].s - K[k].e > 1.2 ? 1 : pBreak(K, k, M));   // a new clip or a long silence always breaks
    const lb = P.map(p => -Math.log(Math.max(1e-9, p))), lk = P.map(p => p >= 1 ? 1e6 : -Math.log(Math.max(1e-9, 1 - p)));
    const best = new Float64Array(n + 1).fill(Infinity), cut = new Int32Array(n + 1).fill(-1); best[0] = 0;
    for (let j = 1; j <= n; j++) { let inside = 0;
      for (let i = j - 1; i >= Math.max(0, j - maxW); i--) { if (i < j - 1) inside += lk[i]; if (best[i] === Infinity) continue;
        const c = best[i] + inside + (j < n ? lb[j - 1] : 0); if (c < best[j]) { best[j] = c; cut[j] = i; } } }
    const cuts = []; for (let j = n; j > 0; j = cut[j]) cuts.unshift([cut[j], j - 1]);
    for (const [x, y] of cuts) { let t = K.slice(x, y + 1).map(w => w.w).join(" ");
      t = t.replace(/[.,;:?]+(?=\s|$)/g, "");   /* like the hand-made ones: no punctuation but "!" */
      if (o.lower) t = t.toLowerCase(); if (o.caps) t = t.toUpperCase(); out.push({ s: K[x].s, e: K[y].e, t }); }
    for (let i = 0; i < out.length; i++) { const nx = out[i + 1];   /* back to back: each one stays until the next starts (unless there's a long silence) */
      out[i].e = nx && nx.s - out[i].e < o.link ? nx.s : out[i].e + o.hold; }
    return out; }

  // split one section (words a..b) into captions with DP: each caption fits the layout and maxDur, total break cost minimal
  function section(K, a, b, o, out){
    const n = b - a + 1, best = new Array(n + 1).fill(null); best[0] = { cost: 0, cuts: [] };
    for (let j = 1; j <= n; j++) {
      for (let i = j - 1; i >= 0; i--) {
        const x = a + i, y = a + j - 1;
        const dur = K[y].e - K[x].s; if (dur > o.maxDur && y > x) break;
        const lay = layout(K, x, y, o); if (!lay) { if (y > x) break; else continue; }
        if (!best[i]) continue;
        const chars = text(K, x, y).length, rd = chars / Math.max(0.5, dur);
        let c = best[i].cost + (j < n ? breakCost(K, y) * 1.5 : 0) + lay.cost + 4;            // +4 per caption: fewer, fuller captions
        if (rd > o.maxCps) c += (rd - o.maxCps) * 0.6;                                          // too much text for the time it is spoken
        if (y - x === 0 && n > 1) c += 6;                                                       // avoid lonely one-word captions
        for (let k = x; k < y; k++) { const g = K[k + 1].s - K[k].e; if (g > 0.3) c += Math.min(12, (g - 0.15) * 30); }   // a caption shouldn't sit on screen across a pause: split there instead
        for (let k = x; k < y; k++) if (strongEnd(K[k].w) && y - k >= 2) {   /* two sentences in one caption read as two thoughts glued together */
          const whole = x === a || strongEnd(K[x - 1].w);   /* a complete short sentence ("Yeah." "Oh my.") may share; the tail of a sentence may not */
          if (!(whole && k - x <= 2)) c += 14; }   // two real sentences in one caption read as two thoughts glued together (a short "Yeah." or "Oh my." may share)
        if (y - x === 1 && n > 3 && !strongEnd(K[y].w) && !(y < b && K[y + 1].s - K[y].e > 0.3)) c += 3;   /* fine when the speaker pauses after it */                                      // two-word scraps only where the sentence really ends
        if (!best[j] || c < best[j].cost) best[j] = { cost: c, cuts: best[i].cuts.concat([[x, y, lay.lines]]) };
      }
      if (!best[j]) best[j] = { cost: (best[j - 1] ? best[j - 1].cost : 0) + 50, cuts: (best[j - 1] ? best[j - 1].cuts : []).concat([[a + j - 1, a + j - 1, [[a + j - 1, a + j - 1]]]]) };   // a word longer than a line: alone
    }
    for (const [x, y, lines] of best[n].cuts) {
      let t = lines.map(([p, q]) => text(K, p, q, o.caps)).join("\n");
      if (o.caps) t = t.replace(/[.,!?;:]+(?=\n|$)/g, "");
      out.push({ s: K[x].s, e: K[y].e, t });
    }
  }

  function check(caps, opt){   // problems a human reader would hit (used by tests and by the quality check)
    const o = Object.assign({}, DEF, opt || {}), P = [];
    caps.forEach((c, i) => {
      const ls = c.t.split("\n");
      if (ls.length > o.maxLines) P.push(i + ": " + ls.length + " lines");
      ls.forEach(l => { if (l.length > o.maxChars && /\s/.test(l)) P.push(i + ": line " + l.length + " chars"); const lw = l.split(" ").pop(), last = bare(lw); if (GLUE.has(last) && !strongEnd(lw) && !softEnd(lw) && i !== caps.length - 1) P.push(i + ": line ends on '" + last + "'"); });
      if (c.e <= c.s) P.push(i + ": zero length");
      if (caps[i + 1] && c.e > caps[i + 1].s + 1e-6) P.push(i + ": overlaps next");
    });
    return P;
  }
  const api = { build, punchy, check, DEF, GLUE };
  if (root) root.wcCaptions = api;                                     // the panel (CEP also defines `module`, so always set the global)
  if (typeof module !== "undefined" && module && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
