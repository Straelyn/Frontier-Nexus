// The personal >_ header (vanilla port of JoveHeader.tsx): title + terminal line on the left, wallet on the right,
// the ring's hub on the top-right corner, a violet glow behind the title that also lights the panels (--jh-light).
// Easter eggs (page-only: no wallet, no chain, no gas), each toggles RGB mode (body.rgb):
//  - 5 quick clicks on the blinking cursor (each within half a second of the last);
//  - typing "rgb" anywhere outside a text box, which types into the title like a terminal (opts.words adds more
//    typed words, e.g. { slots: openSlots } for the hidden slots tab);
// The ring (not with ring: false):
//  - every click on the hub spins the rings up for a few seconds;
//  - gyroscope: grab the ring anywhere it shows (not over a button) and fling it; it keeps spinning and slows down.
//    Fling it hard enough and it overloads: the page glitches for a moment in hard steps (no fades), then settles;
//  - 5 quick clicks on the hub turn pulse mode on/off: a radar sweep, and a blip on the ring for every new chain event
//    at a random spot as it arrives (kills, jumps, rifts, the rest), with a small readout (last kill, jumps in the last 10 minutes,
//    last rift); the last 10 minutes show as dim dots. Needs opts.pulse = { on(fn), read(kinds, ms), recent(ms) }
//    (chain-ticker.js: onTicker, tickerPulse, tickerRecent).
// Sub line: `sub` = fixed text, or `lines` = [..] typed out one after another like a terminal (hold, erase, next;
// no fades; paused while the tab is hidden; reduced motion = swap whole lines).
// Usage: mountNeonHeader(el, { name: "HUB", eyebrow: "EVE Frontier", sub: "...", lines: [...], wallet: "<button>Connect</button>" })

export function toggleRgb() { document.body.classList.toggle("rgb"); }

function streakOf(s, then = toggleRgb) {
  const now = Date.now();
  s.n = now - s.last < 500 ? s.n + 1 : 1;
  s.last = now;
  if (s.n === 5) { then(); s.n = 0; }
}

const RING = (() => {
  const struts = [0, 45, 90, 135, 180, 225, 270, 315].map((s) => `<line x1="165" y1="58" x2="165" y2="15" transform="rotate(${s} 165 165)"/>`).join("");
  return `<svg viewBox="0 0 330 330"><g fill="none">
    <g class="o"><circle cx="165" cy="165" r="150" style="stroke:var(--violet)" stroke-opacity=".55" stroke-width="10" stroke-dasharray="64 14"/>
      <circle cx="165" cy="165" r="150" style="stroke:var(--title)" stroke-opacity=".35" stroke-width="2" stroke-dasharray="64 14" stroke-dashoffset="-2"/>
      <circle cx="165" cy="165" r="138" style="stroke:var(--ring-warm,var(--line-c,#c9b07a))" stroke-opacity=".3" stroke-width="1"/></g>
    <g class="i"><circle cx="165" cy="165" r="112" style="stroke:var(--violet)" stroke-opacity=".35" stroke-width="1.5"/>
      <circle cx="165" cy="165" r="104" style="stroke:var(--ring-ember,var(--title))" stroke-opacity=".25" stroke-width="6" stroke-dasharray="2 10"/></g>
    <g style="stroke:var(--ring-warm,var(--line-c,#c9b07a))" stroke-opacity=".28" stroke-width="2">${struts}</g>
    <circle cx="165" cy="165" r="46" style="stroke:var(--ring-hot,var(--violet))" stroke-opacity=".5" stroke-width="2"/>
    <circle cx="165" cy="165" r="30" style="stroke:var(--ring-ember,var(--title))" stroke-opacity=".4" stroke-width="1"/>
    <circle class="jh-core" cx="165" cy="165" r="14" style="fill:var(--ring-hot,var(--violet));stroke:var(--ring-hot,var(--violet))" fill-opacity=".25" stroke-opacity=".7"/></g>
    <g class="jh-radar"><line class="jh-sweep" x1="165" y1="165" x2="165" y2="330"/><g class="jh-blips"></g></g></svg>`;
})();

export function mountNeonHeader(el, { name, eyebrow = "EVE Frontier", sub = "", lines = [], wallet = "", words = {}, ring = true, pulse = null }) {
  const WORDS = { rgb: toggleRgb, ...words };
  el.classList.add("jh");
  el.innerHTML = `${ring ? `<div class="jh-ring" aria-hidden="true">${RING}</div><span class="jh-hub-hit"></span><div class="jh-pulse-read" hidden></div>` : ""}
    <div class="jh-row"><div class="jh-brand"><div class="jh-eyebrow">${eyebrow}</div>
      <h1 class="jh-title"><span class="jh-glow" aria-hidden="true"></span>&gt;_<span class="jh-name"></span><span class="jh-cur-hit"><span class="jh-cur" aria-hidden="true"></span></span></h1>
      <div class="jh-sub">${sub}</div></div><div class="jh-wallet">${wallet}</div></div>`;
  const nameEl = el.querySelector(".jh-name"), title = el.querySelector(".jh-title");
  if (String(name).length > 10) title.classList.add("long");   // e.g. FRONTIER//NEXUS
  const show = (typed) => { nameEl.className = typed ? "jh-name jh-typed" : "jh-name"; nameEl.textContent = typed || name; };
  show("");

  // the light source is the glow behind the title: --jh-light = the title's middle as a % of the header width
  const place = () => {
    const r = el.getBoundingClientRect(), t = title.getBoundingClientRect();
    if (r.width) document.documentElement.style.setProperty("--jh-light", `${(((t.left + t.width / 2 - r.left) / r.width) * 100).toFixed(1)}%`);
  };
  new ResizeObserver(place).observe(el);
  document.fonts?.ready.then(place);

  if (lines.length) typeLines(el.querySelector(".jh-sub"), lines);
  const cur = { n: 0, last: 0 }, hub = { n: 0, last: 0 };
  el.querySelector(".jh-cur-hit").addEventListener("click", () => streakOf(cur));

  // typing a known word ("rgb", "slots", …) outside a text box types into the title
  let buf = "", timer;
  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
    const next = buf + e.key.toLowerCase();
    clearTimeout(timer);
    if (!Object.keys(WORDS).some((w) => w.startsWith(next))) { buf = ""; show(""); return; }
    buf = next; show(next);
    if (WORDS[next]) { const run = WORDS[next]; buf = ""; timer = setTimeout(() => { run(); show(""); }, 600); }
    else timer = setTimeout(() => { buf = ""; show(""); }, 2000);
  });

  // the rings turn slowly in opposite directions; clicking the hub spins them up
  if (!ring) return;   // ring: false = no ring (and no hub-click egg)
  const ringEl = el.querySelector(".jh-ring"), outer = ringEl.querySelector(".o"), inner = ringEl.querySelector(".i");
  const sweep = ringEl.querySelector(".jh-sweep"), blipsEl = ringEl.querySelector(".jh-blips"), read = el.querySelector(".jh-pulse-read");
  const still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let a = 0, b = 0, boost = 0, spin = 0, sw = 90, grab = null, prev = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    const speed = (still ? 0 : 1) + boost;
    if (!grab) { a = (a + (4 * speed + spin) * dt) % 360; b = (b - (2.6 * speed + spin * 0.65) * dt) % 360; }
    boost *= Math.pow(0.35, dt);
    spin *= Math.pow(0.6, dt);   // friction: a hard fling runs for several seconds
    if (Math.abs(spin) < 2) spin = 0;
    outer.setAttribute("transform", `rotate(${a} 165 165)`);
    inner.setAttribute("transform", `rotate(${b} 165 165)`);
    if (pulseOn) { sw = (sw + 90 * dt) % 360; sweep.setAttribute("transform", `rotate(${sw - 90} 165 165)`); }
    if (window.__stereoIdle) { setTimeout(() => requestAnimationFrame(tick), 500); return; }   // idle window: barely tick
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  el.querySelector(".jh-hub-hit").addEventListener("click", () => { boost = Math.min(boost + 25, 150); streakOf(hub, togglePulse); });

  // ---- gyroscope: grab the ring and fling it ----
  const OVERLOAD = 1100;   // degrees per second at release
  const centre = () => { const r = ringEl.getBoundingClientRect(); return [r.right, r.top]; };
  const angleAt = (x, y) => { const [cx, cy] = centre(); return (Math.atan2(y - cy, x - cx) * 180) / Math.PI; };
  const onRing = (e) => {
    if (e.target.closest("button, a, input, textarea, .jh-wallet > *, .jh-cur-hit, .jh-hub-hit")) return false;
    const [cx, cy] = centre(), d = Math.hypot(e.clientX - cx, e.clientY - cy);
    return d > 20 && d < 215;   // the rings, not the hub (that's the click egg)
  };
  el.addEventListener("mousemove", (e) => { if (!grab) el.style.cursor = onRing(e) ? "grab" : ""; });
  el.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || !onRing(e)) return;
    e.preventDefault();
    let last = angleAt(e.clientX, e.clientY), samples = [];
    grab = true; spin = 0;
    document.body.classList.add("jh-grabbing");
    const move = (m) => {
      const ang = angleAt(m.clientX, m.clientY);
      let d = ang - last;
      if (d > 180) d -= 360; else if (d < -180) d += 360;
      last = ang;
      a = (a + d) % 360; b = (b - d * 0.65) % 360;
      const now = performance.now();
      samples.push([now, d]);
      samples = samples.filter(([t]) => now - t < 90);
    };
    const up = () => {
      removeEventListener("mousemove", move); removeEventListener("mouseup", up);
      document.body.classList.remove("jh-grabbing");
      grab = null;
      const now = performance.now(), recent = samples.filter(([t]) => now - t < 90);
      const span = recent.length > 1 ? (now - recent[0][0]) / 1000 : 0;
      spin = span > 0 ? Math.max(-2400, Math.min(2400, recent.reduce((n, [, d]) => n + d, 0) / Math.max(span, 0.03))) : 0;
      if (Math.abs(spin) >= OVERLOAD) overload();
    };
    addEventListener("mousemove", move); addEventListener("mouseup", up);
  });
  function overload() {
    if (document.body.classList.contains("jh-overload")) return;
    spin *= 0.35;   // it vents
    if (still) return;
    document.body.classList.add("jh-overload");
    setTimeout(() => document.body.classList.remove("jh-overload"), 900);
  }

  // ---- pulse mode: the ring shows live chain events ----
  const LANES = [["kill", ["kill"]], ["jump", ["jump", "permit"]], ["rift", ["rift"]], ["other", null]];   // blip colour per kind
  const laneOf = (kind) => LANES.find(([, ks]) => !ks || ks.includes(kind));
  let pulseOn = false, off = null, readTimer = 0, histTimer = 0;
  const historyEl = document.createElementNS("http://www.w3.org/2000/svg", "g");
  blipsEl.before(historyEl);
  const history = () => { historyEl.replaceChildren(); (pulse.recent?.(10 * 60e3) || []).forEach((e) => blip(e, true)); };
  const ago = (ts) => { if (!ts) return "—"; const m = Math.round((Date.now() - ts) / 6e4); return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
  function readout() {
    const k = pulse.read(["kill"], 0), j = pulse.read(["jump", "permit"], 10 * 60e3), r = pulse.read(["rift"], 0);
    read.innerHTML = !k.started ? "listening…" : k.error ? `<span class="bad">${k.error}</span>`
      : `<span><i class="kill">●</i> kill ${ago(k.last)}</span><span><i class="jump">●</i> ${j.recent} jump${j.recent === 1 ? "" : "s"} / 10m</span><span><i class="rift">●</i> rift ${ago(r.last)}</span>`;
  }
  // A random spot on the ring's face (any distance from the hub) that is inside the header and not under a button,
  // the wallet or the readout.
  const BLOCK = "button, a, input, textarea, .jh-wallet, .jh-pulse-read, .jh-cur-hit, .jh-hub-hit";
  function clearSpot() {
    const box = ringEl.getBoundingClientRect(), head = el.getBoundingClientRect(), k = (box.width * 2) / 330;   // svg is twice the box
    for (let i = 0; i < 14; i++) {
      const r = 30 + Math.sqrt(Math.random()) * 125;   // sqrt: spread evenly over the area, not bunched at the hub
      const ang = ((92 + Math.random() * 86) * Math.PI) / 180, sx = 165 + r * Math.cos(ang), sy = 165 + r * Math.sin(ang);
      const x = box.right + (sx - 165) * k, y = box.top + (sy - 165) * k, pad = 9;
      if (x < head.left + pad || x > head.right - pad || y < head.top + pad || y > head.bottom - pad) continue;
      const near = [[x, y], [x - pad, y], [x + pad, y], [x, y - pad], [x, y + pad]];
      if (near.some(([px, py]) => document.elementsFromPoint(px, py).some((n) => n.matches?.(BLOCK)))) continue;
      return [sx, sy];
    }
    return null;
  }
  function blip(e, old = false) {
    const lane = laneOf(e.kind);
    if (!lane || e.kind === "tick" || !pulseOn) return;
    const spot = clearSpot();
    if (!spot) return;   // nowhere clear right now
    const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("cx", spot[0].toFixed(1)); c.setAttribute("cy", spot[1].toFixed(1));
    c.setAttribute("r", lane[0] === "kill" ? 7 : lane[0] === "other" ? 3 : 5);   // other events: small, so the named ones stand out
    c.setAttribute("class", `jh-blip ${lane[0]}${old ? " old" : ""}`);
    if (old) { (historyEl.childNodes.length < 60) && historyEl.append(c); return; }
    blipsEl.append(c);
    while (blipsEl.childNodes.length > 60) blipsEl.firstChild.remove();
    setTimeout(() => c.classList.add("dim"), 1200);    // hard step down, no fade
    setTimeout(() => c.remove(), 6000);
  }
  function togglePulse() {
    if (!pulse) return toggleRgb();   // no feed on this page: the old egg
    pulseOn = !pulseOn;
    ringEl.classList.toggle("pulse", pulseOn);
    read.hidden = !pulseOn;
    clearInterval(readTimer); clearInterval(histTimer); off?.(); off = null;
    blipsEl.replaceChildren(); historyEl.replaceChildren();
    if (!pulseOn) return;
    readout(); readTimer = setInterval(readout, 1000);
    history(); histTimer = setInterval(history, 60e3);
    // a poll brings a batch every few seconds: let them trickle in across the gap instead of all at once
    off = pulse.on((events) => { const list = events.filter((e) => e.kind !== "tick").slice(0, 40); list.forEach((e, i) => setTimeout(() => blip(e), (i * 7000) / list.length)); });
  }
}

// Types each line out, holds it, erases it, then the next (random order, never the same line twice in a row).
function typeLines(box, lines) {
  const still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  box.innerHTML = `<span class="jh-line"></span><span class="jh-caret" aria-hidden="true">_</span>`;
  const out = box.firstChild;
  let i = Math.floor(Math.random() * lines.length);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const awake = async () => { while (document.hidden) await wait(500); };
  (async () => {
    for (;;) {
      const line = typeof lines[i] === "function" ? lines[i]() : lines[i];
      if (!line) { i = (i + 1) % lines.length; await wait(50); continue; }   // a readout with nothing to say yet is skipped
      const text = `> ${line}`;
      if (still) { out.textContent = text; await wait(7000); }
      else {
        for (let k = 1; k <= text.length; k++) { await awake(); out.textContent = text.slice(0, k); await wait(38 + Math.random() * 40); }
        await wait(6000);
        for (let k = text.length; k >= 2; k--) { await awake(); out.textContent = text.slice(0, k); await wait(14); }
        await wait(400);
      }
      let n = i;
      while (lines.length > 1 && n === i) n = Math.floor(Math.random() * lines.length);
      i = n;
    }
  })();
}
