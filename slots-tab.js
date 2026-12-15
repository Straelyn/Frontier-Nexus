// The personal hub's hidden slots tab (opened by typing "slots"). Everyone plays on ONE table: the hub's own
// EVE-only table (slots v5: stake EVE, win EVE from the table's bank straight to the player's wallet), so it works
// from any unit's dApp link: nothing lands in a storage unit.
// This mockup reads the table live from the public chain (bank, stake range, odds, recent spins with character
// names) and practises a spin on the same odds in the page. The real hub signs play_eve with the EVE wallet.
// The reel art is the casino set (app/src/Symbols.tsx), drawn the same way.
// Usage: mountSlots(el, { house: "0x…" | "", v5: "<v5 package id once published>" })

const GQL = "https://graphql.testnet.sui.io/graphql";
const EVE_DEC = 9n;
const DEMO = { demo: true, enabled: true, bank: 20000n * 10n ** EVE_DEC, min: 50n * 10n ** EVE_DEC, max: 500n * 10n ** EVE_DEC,
  weights: [7780, 1500, 500, 150, 50, 20], mults: [0, 1, 9, 13, 17, 21] };   // the EVE table v4 used: returns ~92%

// ---------- the casino reel symbols (same drawing as app/src/Symbols.tsx) ----------
const SYMBOLS = ["BAR", "ASTEROID", "LUX", "EVE", "RIFT"];
const WIN_SYMBOLS = ["RIFT", "EVE", "LUX", "ASTEROID"];   // win tiers, best first; the push gets Feral Bar
const SYMBOL_NAMES = { RIFT: "Rift - Wild", EVE: "EVE Core", LUX: "LUX Split", ASTEROID: "Asteroid", BAR: "Feral Bar" };
const GOLD = "#e5a93b", STEEL = "#b0b8c4", INK = "#0c0e12", CREAM = "#ffffff";
function nestedTriangle(ctx, [a, b, c], outer) {
  const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
  for (const [k, colour] of [[0.96, outer], [0.7, INK], [0.5, CREAM], [0.26, INK]]) {
    ctx.fillStyle = colour; ctx.beginPath();
    [a, b, c].forEach(([x, y], i) => { const px = cx + (x - cx) * k, py = cy + (y - cy) * k; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.closePath(); ctx.fill();
  }
}
function drawGlyph(ctx, symbol, lit, gold = GOLD) {
  const ring = lit ? gold : STEEL;
  if (symbol === "RIFT") {
    ctx.strokeStyle = lit ? gold : CREAM; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 15.2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = INK;
    for (const dir of [-Math.PI / 2, Math.PI / 2]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 12.4, dir - 0.72, dir + 0.72); ctx.closePath(); ctx.fill(); }
  } else if (symbol === "ASTEROID") {
    ctx.strokeStyle = ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-15, -15, 30, 30);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-15, 15); ctx.lineTo(15, 15); ctx.lineTo(15, -15); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (symbol === "EVE") {
    ctx.fillStyle = lit ? gold : CREAM;
    ctx.fillRect(-13, -11, 26, 5); ctx.fillRect(-13, 6, 26, 5); ctx.fillRect(-13, -2.5, 24, 5); ctx.fillRect(-13, -6, 4, 2); ctx.fillRect(-13, 4, 4, 2);
  } else if (symbol === "LUX") {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-2, -16, 4, 32);
    for (const y of [-2, 4]) { ctx.save(); ctx.translate(-2, y); ctx.rotate(-0.35); ctx.fillRect(-7, -2, 18, 4); ctx.restore(); }
  } else nestedTriangle(ctx, [[0, -15], [-16.5, 13], [16.5, 13]], lit ? gold : CREAM);
}
/** Paint one symbol into a canvas filling its box (crisp at the screen's pixel density). */
function paint(cv, symbol, lit = false) {
  const r = cv.getBoundingClientRect(), w = r.width || 40, h = r.height || 40, dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  ctx.save(); ctx.translate(w / 2, h / 2); const s = Math.min(w, h) / 40; ctx.scale(s, s); drawGlyph(ctx, symbol, lit); ctx.restore();
  cv.setAttribute("aria-label", SYMBOL_NAMES[symbol]); cv.dataset.sym = symbol;
}

// ---------- chain reads ----------
const gql = (query, variables) => fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) })
  .then((r) => r.json()).then((r) => { if (r.errors?.length) throw new Error(r.errors[0].message); return r.data; });
const eve = (base, dp = 2) => { const s = BigInt(base).toString().padStart(10, "0"); const w = s.slice(0, -9), f = s.slice(-9, -9 + dp).replace(/0+$/, ""); return f ? `${w}.${f}` : w; };
const toBase = (t) => { const m = /^(\d+)(?:\.(\d+))?$/.exec(String(t).trim()); if (!m) return null; return BigInt(m[1]) * 10n ** EVE_DEC + BigInt(((m[2] || "") + "000000000").slice(0, 9)); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function readTable(id) {
  const d = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}
    dynamicFields(first:10){nodes{name{type{repr}} value{... on MoveValue{json}}}}}}`, { id });
  const j = d.object?.asMoveObject?.contents.json;
  if (!j) return null;
  const t = (d.object.dynamicFields?.nodes || []).find((f) => f.name.type.repr.endsWith("::slots::EveTableKey"))?.value?.json;
  return { admin: j.admin, paused: !!j.paused, table: t && { enabled: !!t.enabled, bank: BigInt(t.bank?.value ?? t.bank ?? 0),
    min: BigInt(t.min_stake), max: BigInt(t.max_stake), weights: t.weights.map(Number), mults: t.mults.map(Number) } };
}
const nameCache = new Map();
async function walletName(addr) {   // character names over wallets, always (wallet -> PlayerProfile -> Character)
  if (!nameCache.has(addr)) nameCache.set(addr, (async () => {
    const d = await gql(`query($o:SuiAddress!){address(address:$o){objects(first:20){nodes{contents{type{repr} json}}}}}`, { o: addr });
    const prof = d.address?.objects.nodes.find((n) => n.contents?.type.repr.endsWith("::character::PlayerProfile"));
    const cid = prof?.contents.json.character_id;
    if (!cid) return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
    const c = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}}}`, { id: cid });
    return c.object?.asMoveObject?.contents.json?.metadata?.name || `${addr.slice(0, 6)}…`;
  })().catch(() => `${addr.slice(0, 6)}…`));
  return nameCache.get(addr);
}
async function recentSpins(v5, houseId) {
  if (!v5) return [];
  const d = await gql(`query($t:String!){events(last:50,filter:{type:$t}){nodes{contents{json}}}}`, { t: `${v5}::slots::EveSpinResult` });
  const own = d.events.nodes.map((n) => n.contents.json).filter((j) => j.house_id === houseId).reverse().slice(0, 12);
  return Promise.all(own.map(async (j) => ({ ...j, who: await walletName(j.player) })));
}

export async function mountSlots(el, { house, v5 = "" }) {
  el.innerHTML = `<div class="sl"><div class="sl-head"><h2>SLOTS.exe <span class="n">EVE in · EVE out</span></h2><div class="sl-table"></div></div>
    <div class="sl-body"><div class="sl-machine">
      <div class="sl-reels"><canvas class="sl-reel"></canvas><canvas class="sl-reel"></canvas><canvas class="sl-reel"></canvas></div>
      <div class="sl-out">&gt; insert EVE_</div>
      <div class="sl-row"><label>Stake <span class="sl-unit"><input class="sl-stake" inputmode="decimal"> EVE</span></label><div class="sl-quick"></div></div>
      <div class="sl-row"><button class="primary sl-spin">Spin</button><span class="sl-dim sl-win"></span></div>
      <div class="sl-dim sl-note"></div>
    </div>
    <div class="sl-side"><div class="sl-label">Paytable</div><table class="sl-pay"></table>
      <div class="sl-label">Recent spins</div><ol class="sl-recent"><li class="sl-dim">reading the chain…</li></ol></div></div></div>`;
  const $ = (s) => el.querySelector(s);
  const reels = [...el.querySelectorAll(".sl-reel")];
  reels.forEach((cv) => paint(cv, "RIFT"));
  new ResizeObserver(() => reels.forEach((cv) => paint(cv, cv.dataset.sym || "RIFT", cv.classList.contains("lit")))).observe($(".sl-reels"));

  // the table: the hub's live EVE table, or a demo table on the same odds while there is none
  let T = DEMO, why = "no table yet: demo odds";
  if (house) {
    try {
      const H = await readTable(house);
      if (!H) why = "that table is gone from the chain: demo odds";
      else if (!H.table) why = "that House has no EVE table yet: demo odds";
      else { T = H.table; why = H.paused ? "PAUSED" : !T.enabled ? "CLOSED" : T.bank + T.max < T.max * BigInt(Math.max(...T.mults)) ? "BANK LOW" : ""; }
    } catch (e) { why = `the chain did not answer: demo odds`; }
  }
  const live = !T.demo && !why;
  $(".sl-table").innerHTML = `<span class="nx-chip ${live ? "good" : T.demo ? "info" : "bad"}">${live ? "OPEN" : T.demo ? "DEMO" : why}</span>
    <span class="sl-dim">${T.demo ? esc(why) + " · " : `bank ${eve(T.bank, 0)} EVE · `}stake ${eve(T.min)}–${eve(T.max)} EVE</span>`;

  // paytable: casino symbols per win tier (best first), the push, odds
  const tiers = T.mults.map((m, i) => ({ m, w: T.weights[i] }));
  const wins = [...new Set(tiers.filter((t) => t.m > 1).map((t) => t.m))].sort((a, b) => b - a);
  const symOf = (m) => (m === 1 ? "BAR" : WIN_SYMBOLS[Math.min(wins.indexOf(m), WIN_SYMBOLS.length - 1)]);
  const rtp = tiers.reduce((a, t) => a + t.w * t.m, 0) / 100;
  $(".sl-pay").innerHTML = tiers.filter((t) => t.m > 0).sort((a, b) => b.m - a.m).map((t) =>
    `<tr><td class="sl-sym">${[0, 1, 2].map(() => `<canvas class="sl-mini" data-s="${symOf(t.m)}"></canvas>`).join("")}</td>
      <td>${t.m === 1 ? "stake back" : `${t.m}× stake`}<div class="sl-dim">${SYMBOL_NAMES[symOf(t.m)]}</div></td><td class="num">${+(t.w / 100).toFixed(2)}%</td></tr>`).join("")
    + `<tr><td colspan="3" class="sl-dim">Wins are paid in EVE from the table's bank straight to your wallet. Returns about ${rtp.toFixed(1)}% of stakes over time.</td></tr>`;
  el.querySelectorAll(".sl-mini").forEach((cv) => paint(cv, cv.dataset.s, true));

  const stake = $(".sl-stake");
  stake.value = eve(T.min);
  const step = 10n ** EVE_DEC;
  $(".sl-quick").innerHTML = [T.min, 100n * step, 250n * step, T.max].filter((v, i, a) => v >= T.min && v <= T.max && a.indexOf(v) === i)
    .map((v) => `<button data-v="${v}">${eve(v)}</button>`).join("");
  $(".sl-quick").addEventListener("click", (e) => { const v = e.target.closest("button")?.dataset.v; if (v) stake.value = eve(BigInt(v)); });

  const rnd = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
  function face(mult) {
    if (mult > 0) { const s = symOf(mult); return [s, s, s]; }
    let r; do r = [rnd(), rnd(), rnd()]; while (r[0] === r[1] && r[1] === r[2]);   // never show a fake win
    return r;
  }
  $(".sl-note").textContent = "Mockup: spins here are practice rolls on the table's odds. The hub's real spin signs with your EVE wallet.";
  $(".sl-spin").addEventListener("click", () => {
    const amt = toBase(stake.value);
    if (amt == null || amt < T.min || amt > T.max) { $(".sl-out").textContent = `> stake must be ${eve(T.min)}–${eve(T.max)} EVE`; return; }
    const btn = $(".sl-spin"); btn.disabled = true; $(".sl-win").textContent = "";
    $(".sl-out").textContent = "> spinning_";
    const roll = Math.floor(Math.random() * 10000);
    let acc = 0, hit = tiers[tiers.length - 1];
    for (const t of tiers) { acc += t.w; if (roll < acc) { hit = t; break; } }
    const end = face(hit.m);
    reels.forEach((cv) => cv.classList.remove("lit"));
    let n = 0;
    const iv = setInterval(() => {
      n++;
      reels.forEach((cv, i) => paint(cv, n < 10 + i * 5 ? rnd() : end[i], false));
      if (n >= 22) {
        clearInterval(iv); btn.disabled = false;
        if (hit.m > 1) reels.forEach((cv, i) => { cv.classList.add("lit"); paint(cv, end[i], true); });
        $(".sl-out").textContent = hit.m > 1 ? `> WIN ${hit.m}× · ${eve(amt * BigInt(hit.m))} EVE to your wallet` : hit.m === 1 ? "> push · stake handed back" : "> no match · the house keeps the EVE";
        $(".sl-win").textContent = `practice roll ${roll}`;
      }
    }, 70);
  });

  const listEl = $(".sl-recent");
  if (!house || T.demo) { listEl.innerHTML = `<li class="sl-dim">Spins show here once the table is live.</li>`; return; }
  recentSpins(v5, house).then((list) => {
    listEl.innerHTML = list.length ? list.map((s) => `<li><b>${esc(s.who)}</b> <span class="sl-dim">${eve(s.stake)} EVE ·
      ${+s.multiplier > 1 ? `won ${eve(s.payout)} EVE` : +s.multiplier === 1 ? "push" : "no win"}</span></li>`).join("") : `<li class="sl-dim">No spins on this table yet.</li>`;
  }).catch(() => { listEl.innerHTML = `<li class="sl-dim">Could not read recent spins.</li>`; });
}
