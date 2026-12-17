// Look particles: rising embers, sparks, drifting KEEP-script runes and words, glyph rings
// around the emblem. One canvas, no DOM churn, pauses when hidden, off under reduced motion.
// Egg: RGB mode hue-rotates the canvas in CSS.
// Usage: import { startFx } from "./fx.js?v=806e9521";
//        const fx = startFx({ anchor: document.querySelector(".sf2-emblem") });  fx.stop();
// Options: palette ([main, second, rare] rgb arrays), dots (same shape: only for the floating dots, sparks and click bursts), rings (false = no glyph rings), ringWords ([inner, outer] letter strings),
//          ringY (ring centre as a fraction of the anchor's height, default 0.33), ringSize (radius factor, default 0.62), ringAlpha (brightness factor, default 1), embers (count), sparks (count), runes (count), words (array), wordEvery (every Nth rune lane is a word, default 3), runeAlpha (rune brightness factor, default 1), anchor (element for the rings),
//          fps (cap, default 60; use 30 inside the game panel), clickBurst (default true).

// Palette: "gold" is the main light, "ruby" the second, "cyan" the rare one. The neon kit passes its own.
let GOLD = [242, 207, 128], RUBY = [194, 58, 72], CYAN = [88, 196, 220];

// KEEP script: the game's KEEP Monitor alphabet, traced from a redrawn letter sheet. Each letter is traced on a
// unit box: l = strokes (polylines), d = square dots. K is still open (in I.SKC it looks like G), Q and Z are unseen:
// those fall back to the nearest-looking known letter (K -> G) or are left blank.
const KEEP = {
  A: { l: [[[0.18, 0.92], [0.18, 0.32], [0.36, 0.12], [0.86, 0.12]]], d: [[0.84, 0.86]] },
  B: { l: [[[0.16, 0.1], [0.16, 0.9]], [[0.5, 0.12], [0.84, 0.5]], [[0.84, 0.56], [0.52, 0.9]]] },
  C: { l: [[[0.82, 0.12], [0.82, 0.86], [0.24, 0.86]]], d: [[0.3, 0.18]] },
  D: { l: [[[0.14, 0.12], [0.62, 0.12], [0.84, 0.36], [0.84, 0.94]]] },
  E: { l: [[[0.86, 0.12], [0.36, 0.12], [0.14, 0.5], [0.36, 0.88], [0.86, 0.88]]] },
  F: { l: [[[0.14, 0.12], [0.84, 0.12], [0.84, 0.92]]], d: [[0.18, 0.66]] },
  G: { l: [[[0.44, 0.1], [0.14, 0.5], [0.44, 0.9]]], d: [[0.8, 0.18], [0.8, 0.82]] },   // < + dots top-right, bottom-right
  K: { l: [[[0.44, 0.1], [0.14, 0.5], [0.44, 0.9]]], d: [[0.8, 0.18], [0.8, 0.52]] },   // < + dots top-right, middle-right (settled 2026-12-04)
  H: { l: [[[0.12, 0.16], [0.88, 0.16]], [[0.12, 0.86], [0.88, 0.86]]], d: [[0.16, 0.52], [0.84, 0.52]] },
  I: { l: [[[0.28, 0.1], [0.28, 0.9]], [[0.72, 0.1], [0.72, 0.9]]] },
  J: { l: [[[0.5, 0.1], [0.5, 0.9]]] },
  L: { l: [[[0.2, 0.1], [0.2, 0.9]], [[0.8, 0.1], [0.8, 0.62], [0.56, 0.9]]] },
  M: { l: [[[0.14, 0.82], [0.86, 0.82]]], d: [[0.2, 0.22], [0.8, 0.22]] },
  N: { l: [[[0.14, 0.12], [0.6, 0.12], [0.84, 0.36], [0.84, 0.92]]], d: [[0.18, 0.86]] },
  O: { d: [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] },
  P: { l: [[[0.2, 0.1], [0.2, 0.92]], [[0.56, 0.1], [0.82, 0.36], [0.82, 0.92]]] },
  R: { l: [[[0.12, 0.22], [0.88, 0.22]], [[0.12, 0.78], [0.88, 0.78]]] },
  S: { l: [[[0.14, 0.46], [0.34, 0.2], [0.86, 0.2]], [[0.14, 0.76], [0.86, 0.76]]] },
  T: { l: [[[0.5, 0.1], [0.5, 0.92]]], d: [[0.24, 0.14], [0.84, 0.88]] },
  U: { l: [[[0.46, 0.1], [0.16, 0.5], [0.46, 0.9]]], d: [[0.8, 0.5]] },
  V: { l: [[[0.14, 0.12], [0.62, 0.12], [0.88, 0.5], [0.62, 0.88], [0.14, 0.88]]] },
  W: { l: [[[0.16, 0.1], [0.16, 0.9]], [[0.84, 0.1], [0.84, 0.9]]], d: [[0.5, 0.86]] },
  X: { l: [[[0.14, 0.12], [0.44, 0.5], [0.14, 0.88]]], d: [[0.8, 0.22], [0.8, 0.7]] },
  Y: { l: [[[0.14, 0.5], [0.5, 0.86], [0.86, 0.5]]], d: [[0.5, 0.14]] },
  0: { l: [[[0.72, 0.1], [0.72, 0.9]]], d: [[0.24, 0.26], [0.24, 0.72]] },
  1: { l: [[[0.5, 0.1], [0.5, 0.9]]], d: [[0.14, 0.88], [0.86, 0.88]] },
  2: { l: [[[0.84, 0.1], [0.16, 0.9]]], d: [[0.2, 0.14], [0.84, 0.88]] },
  6: { l: [[[0.2, 0.1], [0.2, 0.9]], [[0.84, 0.46], [0.84, 0.68], [0.6, 0.92]]], d: [[0.54, 0.48]] },
};
export { KEEP };
const KEEP_LETTERS = Object.keys(KEEP).filter((k) => /[A-Z]/.test(k));
const glyph = (ch) => KEEP[String(ch).toUpperCase()] || null;

function sprite(rgb, size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d"), r = size / 2;
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, `rgba(255,248,230,1)`);
  g.addColorStop(0.18, `rgba(${rgb},0.95)`);
  g.addColorStop(0.45, `rgba(${rgb},0.28)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

export function startFx(opts = {}) {
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return { stop() {} };
  const o = { ringWords: ["THEKEEPERWATCHES", "THELIGHTKEEPSWATCH"], ringY: 0.33, ringSize: 0.62, ringAlpha: 1, wordEvery: 3, runeAlpha: 1, embers: 64, sparks: 26, runes: 10, words: ["KEEPER", "NODE", "AWAKE", "FORGE", "OATH"], fps: 60, clickBurst: true, ...opts };
  if (o.palette) [GOLD, RUBY, CYAN] = o.palette;
  if (o.rings === false) o.anchor = null;
  const cv = document.createElement("canvas");
  cv.id = "sf2-fx";
  cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");
  const [DG, DR, DC] = o.dots || [GOLD, RUBY, CYAN];   // the dots may carry their own colours (NEXUS: black-hole reds)
  const SPR = { gold: sprite(DG.join(","), 64), ruby: sprite(DR.join(","), 64), cyan: sprite(DC.join(","), 64) };
  const rgbOf = { gold: GOLD, ruby: RUBY, cyan: CYAN };
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, t0 = performance.now();
  const mouse = { x: 0.5, y: 0.4, tx: 0.5, ty: 0.4 };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  const pick = () => { const k = Math.random(); return k > 0.36 ? "gold" : k > 0.05 ? "ruby" : "cyan"; };
  const embers = Array.from({ length: o.embers }, (_, i) => {
    const depth = [0.6, 1, 1.5][i % 3];
    return { x: Math.random() * w, y: Math.random() * h, depth, r: (1 + Math.random() * 1.8) * depth,
      vy: -(0.12 + Math.random() * 0.3) * depth, vx: (Math.random() - 0.5) * 0.12 * depth,
      sway: 0.3 + Math.random() * 0.9, ph: Math.random() * 6.28, a: 0.4 + Math.random() * 0.5, c: pick(), bokeh: i % 9 === 0 };
  });
  const sparks = Array.from({ length: o.sparks }, () => ({ x: Math.random() * w, y: Math.random() * h,
    vy: -(0.4 + Math.random() * 0.8), vx: (Math.random() - 0.5) * 0.3, len: 4 + Math.random() * 9, a: 0.2 + Math.random() * 0.4, ruby: Math.random() < 0.25 }));
  // Runes drift in lanes: each lane holds one rune (or word), all lanes rise at the same speed, so nothing overlaps.
  const LANE = 150;
  let runes = [];
  function layRunes() {
    const lanes = Math.max(3, Math.min(o.runes, Math.floor(w / LANE)));
    const lw = w / lanes;
    runes = Array.from({ length: lanes }, (_, i) => {
      const word = i % o.wordEvery === 1 % o.wordEvery && o.words.length ? o.words[(i / o.wordEvery | 0) % o.words.length] : null;
      const sz = word ? 11 : 12 + Math.random() * 8;
      const span = word ? word.length * sz * 1.5 : sz;
      return { lane: i, cx: lw * i + lw / 2, span: Math.min(span, lw - 16), sz, text: word || KEEP_LETTERS[Math.floor(Math.random() * KEEP_LETTERS.length)],
        y: ((i * 0.618) % 1) * h, ph: Math.random() * 6.28, a: (0.12 + Math.random() * 0.12) * o.runeAlpha, ruby: i % 4 === 0 };
    });
  }
  layRunes();
  addEventListener("resize", layRunes, { passive: true });
  const bursts = [];

  function drawGlyph(ch, x, y, s, alpha, ruby) {
    const g = glyph(ch);
    if (!g) return;   // a letter KEEP script hasn't shown yet (Q, Z): left blank
    ctx.strokeStyle = ruby ? `rgba(${RUBY},${alpha})` : `rgba(${GOLD},${alpha})`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = Math.max(1, s * 0.13);
    ctx.lineJoin = "miter"; ctx.lineCap = "butt";
    for (const ln of g.l || []) {
      ctx.beginPath();
      ln.forEach(([px, py], k) => (k ? ctx.lineTo(x + px * s, y + py * s) : ctx.moveTo(x + px * s, y + py * s)));
      ctx.stroke();
    }
    const d = Math.max(1.5, s * 0.15);
    for (const [px, py] of g.d || []) ctx.fillRect(x + px * s - d / 2, y + py * s - d / 2, d, d);
  }
  // Words are written in KEEP script too, one glyph per letter with a clear gap between (user 2026-12-03).
  function drawWord(text, x, y, s, alpha, ruby) {
    let cx = x - (text.length * s * 1.45) / 2;
    for (const ch of text) { if (ch !== " ") drawGlyph(ch, cx, y, s, alpha, ruby); cx += s * 1.45; }
  }

  // Angle at a given fraction of the way round an ellipse squashed to 0.34 height (equal arc length steps).
  const ARC = (() => {
    const N = 720, cum = [0];
    for (let i = 1; i <= N; i++) {
      const a0 = ((i - 1) / N) * 6.283, a1 = (i / N) * 6.283;
      cum.push(cum[i - 1] + Math.hypot(Math.cos(a1) - Math.cos(a0), 0.34 * (Math.sin(a1) - Math.sin(a0))));
    }
    return cum.map((c) => c / cum[N]);
  })();
  function arcAngle(f) {
    let lo = 0, hi = ARC.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ARC[m] < f) lo = m; else hi = m; }
    return (hi / (ARC.length - 1)) * 6.283;
  }

  function rings(t) {
    if (!o.anchor || !o.anchor.isConnected) return;
    const b = o.anchor.getBoundingClientRect();
    if (b.bottom < -200 || b.top > h + 200) return;
    const cx = b.left + b.width / 2, cy = b.top + b.height * o.ringY, R = Math.max(b.width, 160) * o.ringSize;
    const px = (mouse.x - 0.5) * 10, py = (mouse.y - 0.5) * 8;
    [[R, 0.035, 0.22 * o.ringAlpha, o.ringWords[0]], [R * 1.22, -0.022, 0.12 * o.ringAlpha, o.ringWords[1]]].forEach(([rr, spd, al, seq], ri) => {
      ctx.save();
      ctx.translate(cx + px * (ri + 1), cy + py * (ri + 1));
      ctx.scale(1, 0.34);
      ctx.strokeStyle = `rgba(${GOLD},${al * 0.6})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
      ctx.restore();
      const n = seq.length, rot = t * spd;
      for (let k = 0; k < n; k++) {
        const ang = arcAngle(((k / n + rot / 6.283) % 1 + 1) % 1);
        const gx = cx + px * (ri + 1) + Math.cos(ang) * rr, gy = cy + py * (ri + 1) + Math.sin(ang) * rr * 0.34;
        const front = Math.sin(ang) > 0;
        const s = 9 + (front ? 3 : 0);
        drawGlyph(seq[k], gx - s / 2, gy - s / 2, s, al * (front ? 1 : 0.45), k % 7 === 0);
      }
    });
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / o.fps - 1) return;
    const dt = Math.min(3, (now - (last || now)) / 16.67);
    last = now;
    const t = (now - t0) / 1000;
    const spr = (c) => SPR[c];
    mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
    ctx.clearRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    for (const e of embers) {
      e.y += e.vy * dt; e.x += (e.vx + Math.sin(t * e.sway + e.ph) * 0.12 * e.depth) * dt;
      e.x += (mouse.x - 0.5) * -0.04 * e.depth * dt;
      if (e.y < -10) { e.y = h + 10; e.x = Math.random() * w; }
      if (e.x < -10) e.x = w + 10; else if (e.x > w + 10) e.x = -10;
      const tw = 0.7 + 0.3 * Math.sin(t * 2.3 + e.ph);
      const s = e.bokeh ? e.r * 26 : e.r * 11;
      ctx.globalAlpha = e.bokeh ? e.a * tw * 0.35 : Math.min(1, e.a * tw);
      ctx.drawImage(spr(e.c), e.x - s / 2, e.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) {
      s.y += s.vy * dt; s.x += s.vx * dt;
      if (s.y < -20) { s.y = h + 20; s.x = Math.random() * w; }
      ctx.strokeStyle = s.ruby ? `rgba(${DR},${s.a})` : `rgba(${DG},${s.a})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * s.len, s.y - s.vy * s.len); ctx.stroke();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.03 * dt; b.life -= 0.02 * dt;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      const s = 10 * b.life + 4;
      ctx.globalAlpha = b.life;
      ctx.drawImage(spr(b.c), b.x - s / 2, b.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    for (const r of runes) {
      r.y -= 0.14 * dt;
      if (r.y < -40) r.y = h + 40;
      const x = r.cx + Math.sin(t * 0.3 + r.ph) * Math.max(0, (w / runes.length - r.span) / 2 - 8);
      const a = r.a * (0.6 + 0.4 * Math.sin(t * 0.8 + r.ph));
      if (r.text.length > 1) drawWord(r.text, x, r.y, r.sz, a, r.ruby);
      else drawGlyph(r.text, x - r.sz / 2, r.y, r.sz, a, r.ruby);
    }
    rings(t);
  }

  const onMove = (e) => { mouse.tx = e.clientX / w; mouse.ty = e.clientY / h; };
  const onDown = (e) => {
    if (!o.clickBurst) return;
    for (let i = 0; i < 8 && bursts.length < 40; i++) {
      const a = (i / 8) * 6.283 + Math.random() * 0.5, sp = 1.2 + Math.random() * 1.8;
      bursts.push({ x: e.clientX, y: e.clientY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8, life: 1, c: i % 3 ? "gold" : "ruby" });
    }
  };
  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  addEventListener("resize", resize, { passive: true });
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize); removeEventListener("pointermove", onMove); removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVis);
      cv.remove();
    },
  };
}
