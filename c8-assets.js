// Cycle 8 preview, part 3: vault activity (Storage), the Assets tab (everything you own, searchable, ships with
// their fits), and the price chart the Market and Auction tabs share.
// Chain path when a pilot is connected: c8Pilot(wallet) -> c8Owned(pilot) -> c8Entity + c8Items per slot, c8Fit for
// modules; c8Moves(unit) for activity. Everything falls back to demo data (DEMO tag) until there's something to read.
// Usage: mountC8Activity(el, { prefix, unit, slots, auditor }) · mountC8Assets(el, { prefix, wallet }) · priceChart(sales, opts)

import { DEMO, emptyPanel } from "./demo.js?v=71821630";
import * as LL from "./longlist.js?v=71821630";
import { C8 } from "./c8-config.js?v=71821630";
import { c8Pilot, c8Owned, c8Entity, c8Items, c8Fit, c8Moves } from "./c8-read.js?v=71821630";
import { seg, segs } from "./seg.js?v=71821630";
import { allPrices, unitPrice } from "./prices.js?v=71821630";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${Number(n).toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
const H = 3600e3, DAY = 24 * H;
let NAMES = {}, ICONS = new Set();
export const assets = Promise.all([fetch("data/items.json?v=71821630").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=71821630").then((r) => r.json()).catch(() => [])])
  .then(([n, i]) => { NAMES = n; ICONS = new Set(i); });
export const itemName = (t) => NAMES[String(t)] || `Item ${t}`;
const icon = (t) => (ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`);
const head = (demo, text) => `<div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${demo ? `<span class="aa-demo">DEMO</span> ` : ""}${text}</div>`;
const when = (ts) => new Date(ts).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

// ---------- Vault activity (the standalone Armory had it; the hubs lost it in the merge) ----------

// Demo moves for the Armory slots in c8-panels.js (81 Shared, 82 Vault, 83 Nyra Vale, 84 Ash Corvin).
function demoMoves() {
  const now = Date.now(), m = [];
  const who = ["Nyra Vale", "Ash Corvin", "Mira Sol", "Tal Reyes", "Juno Pike"];
  const rows = [[81, 84182, 400, 1], [81, 84210, 120, 0], [82, 88561, 60, 0], [83, 72244, 12, 1], [81, 78516, 1000, 1], [84, 84210, 200, 1], [81, 84182, 250, 0],
    [82, 83818, 4, 1], [81, 88764, 95, 1], [83, 83818, 14, 1], [81, 84210, 300, 1], [82, 78437, 40, 0], [81, 84182, 90, 0], [84, 84210, 50, 0]];
  rows.forEach(([slot, t, q, dep], i) => m.push({ ts: now - (i * 11 + 3) * H, deposit: !!dep, slot, typeId: t, qty: q,
    pilot: slot === 83 ? "Nyra Vale" : slot === 84 ? "Ash Corvin" : who[(i * 3) % who.length] }));
  return m;
}

/** slots: [{ inv, name, who: "shared"|"vault"|"personal", mine }]; auditor: sees every slot (else shared + own). */
export async function mountC8Activity(el, { prefix: p, unit = "", slots = [], auditor = true } = {}) {
  await assets;
  let moves = [], demo = !unit;
  if (unit) {
    try { moves = (await c8Moves(unit)).map((x) => ({ ...x, pilot: null })); } catch { moves = []; }
    for (const x of moves) x.pilot = (await c8Pilot(x.wallet).catch(() => null))?.name || `${x.wallet?.slice(0, 6)}…`;
  }
  if (!moves.length) { if (!DEMO) return emptyPanel(el); moves = demoMoves(); demo = true; }
  const seen = (s) => auditor || s.who === "shared" || s.mine;
  const visible = slots.filter(seen), slotOf = (n) => slots.find((s) => s.inv === n);
  moves = moves.filter((x) => { const s = slotOf(x.slot); return !s || seen(s); });
  el.innerHTML = `<div class="c8 c8-act">${head(demo, `Every item put in or taken out of this unit, newest first. ${auditor ? "You're an auditor: you see every slot." : "You see the shared slot and your own; auditors see all of them."}`)}
    <div class="aa-bar">${seg(`c8act-slot`, [["all", "All slots"], ...visible.map((s) => [String(s.inv), s.name])], "all")}
      ${seg(`c8act-dir`, [["all", "In and out"], ["in", "Put in"], ["out", "Taken"]], "all")}
      <input class="aa-q c8act-q" placeholder="search item or pilot"></div>
    <div class="c8act-body"></div></div>`;
  segs(el);
  const $ = (s) => el.querySelector(s);
  function render() {
    const slot = $(".c8act-slot").value, dir = $(".c8act-dir").value, q = $(".c8act-q").value.trim().toLowerCase();
    const list = moves.filter((x) => (slot === "all" || String(x.slot) === slot) && (dir === "all" || x.deposit === (dir === "in"))
      && (!q || itemName(x.typeId).toLowerCase().includes(q) || String(x.pilot).toLowerCase().includes(q)));
    const sum = (d) => list.filter((x) => x.deposit === d).reduce((n, x) => n + x.qty, 0);
    const stats = [[list.length, "Transfers"], [sum(false), "Items taken"], [sum(true), "Items put in"], [new Set(list.filter((x) => x.deposit).map((x) => x.pilot)).size, "Contributors"]];
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const start = day0.getTime() - (6 - i) * DAY;
      return { label: new Date(start + DAY / 2).toLocaleDateString(undefined, { weekday: "short" }), n: list.filter((x) => x.ts >= start && x.ts < start + DAY).length };
    });
    const peak = Math.max(1, ...days.map((d) => d.n));
    $(".c8act-body").innerHTML = `<div class="c8-stats">${stats.map(([n, l]) => `<div><b>${n.toLocaleString()}</b><span>${l}</span></div>`).join("")}</div>
      <div class="c8-week">${days.map((d) => `<div title="${plural(d.n, "transfer")}"><div class="c8-wbar"><i style="height:${(d.n / peak) * 100}%"></i></div><span>${d.label}</span></div>`).join("")}</div>
      <div class="c8-log">${list.map((x) => `<div class="c8-logrow"><time>${when(x.ts)}</time>
        <span class="${x.deposit ? "in" : "out"}">${x.deposit ? "Put in" : "Took"} ${x.qty.toLocaleString()} × ${esc(itemName(x.typeId))}<small>${esc(slotOf(x.slot)?.name || `slot ${x.slot}`)}</small></span>
        <b>${esc(x.pilot)}</b></div>`).join("") || `<div class="aa-dim">Nothing matches.</div>`}</div>`;
  }
  el.addEventListener("input", render);
  render();
}

// ---------- Price chart (Market + Auction) ----------

/** One series, so no legend: the caption names it. sales: [{ ts, qty, price (bigint base units) }]. Line of the
 *  per-unit price, a dot per sale, crosshair tooltip on hover, and the last few sales as a table under it. */
export function priceChart(sales, { name = "", days = 30 } = {}) {
  const E = 1e9, all = days >= 3650;
  const since = all ? Math.min(...sales.map((s) => s.ts), Date.now() - DAY) : Date.now() - days * DAY;
  const span = all ? "" : ` in the last ${days} days`;
  const pts = sales.filter((s) => s.ts >= since).map((s) => ({ ts: s.ts, unit: Number(s.price) / E / s.qty, qty: s.qty, via: s.via }));
  if (!pts.length) return `<div class="aa-dim">No sales of ${esc(name)}${span}.</div>`;
  const W = 520, Hh = 150, L = 46, R = 10, T = 10, B = 22;
  const lo = Math.min(...pts.map((x) => x.unit)), hi = Math.max(...pts.map((x) => x.unit)), pad = (hi - lo) * 0.15 || hi * 0.1 || 1;
  const y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = (t) => L + ((t - since) / (Date.now() - since)) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (Hh - T - B);
  const fmt = (v) => v >= 100 ? Math.round(v).toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const ticks = [y0, (y0 + y1) / 2, y1];
  const total = pts.reduce((n, x) => n + x.qty, 0), avg = pts.reduce((n, x) => n + x.unit * x.qty, 0) / total;
  const last = pts[pts.length - 1];
  return `<div class="c8-chart">
    <div class="c8-stats"><div><b>${fmt(last.unit)}</b><span>last sale, EVE each</span></div><div><b>${fmt(avg)}</b><span>${all ? "average" : `${days}-day average`}</span></div>
      <div><b>${fmt(lo)} – ${fmt(hi)}</b><span>low – high</span></div><div><b>${total.toLocaleString()}</b><span>units sold</span></div></div>
    <svg viewBox="0 0 ${W} ${Hh}" class="c8-svg" role="img" aria-label="${esc(name)}: price per unit${span}">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join("")}
      <text x="${L}" y="${Hh - 6}">${all ? new Date(since).toLocaleDateString([], { day: "numeric", month: "short" }) : `${days} days ago`}</text><text x="${W - R}" y="${Hh - 6}" text-anchor="end">now</text>
      <polyline points="${pts.map((x) => `${X(x.ts).toFixed(1)},${Y(x.unit).toFixed(1)}`).join(" ")}" class="line"/>
      ${pts.map((x) => `<circle cx="${X(x.ts).toFixed(1)}" cy="${Y(x.unit).toFixed(1)}" r="4" class="dot"/>`).join("")}
      <line class="cross" y1="${T}" y2="${Hh - B}" x1="-10" x2="-10"/>
      <rect x="${L}" y="0" width="${W - L - R}" height="${Hh}" fill="transparent" class="hit" data-pts='${JSON.stringify(pts.map((x) => [Math.round(X(x.ts)), x.ts, fmt(x.unit), x.qty, x.via]))}'/>
    </svg><div class="c8-tip" hidden></div>
    <table class="c8-sales"><thead><tr><th>When</th><th>Lot</th><th>EVE each</th><th>Via</th></tr></thead><tbody>
      ${pts.slice(-6).reverse().map((x) => `<tr><td>${when(x.ts)}</td><td>${x.qty.toLocaleString()}</td><td>${fmt(x.unit)}</td><td>${x.via || ""}</td></tr>`).join("")}</tbody></table></div>`;
}
/** Wire the crosshair + tooltip for every chart under root (once per root). */
export function chartHover(root) {
  root.addEventListener("pointermove", (e) => {
    const hit = e.target.closest?.(".c8-svg .hit");
    root.querySelectorAll(".c8-tip").forEach((t) => { if (!hit || !t.closest(".c8-chart").contains(hit)) t.hidden = true; });
    if (!hit) return;
    const svg = hit.ownerSVGElement, box = svg.getBoundingClientRect(), vx = ((e.clientX - box.left) / box.width) * svg.viewBox.baseVal.width;
    const pts = JSON.parse(hit.dataset.pts), near = pts.reduce((a, b) => (Math.abs(b[0] - vx) < Math.abs(a[0] - vx) ? b : a));
    const cross = svg.querySelector(".cross"); cross.setAttribute("x1", near[0]); cross.setAttribute("x2", near[0]);
    const tip = svg.parentElement.querySelector(".c8-tip");
    tip.hidden = false; tip.innerHTML = `<b>${near[2]} EVE each</b><br>${near[3].toLocaleString()} units · ${when(near[1])}${near[4] ? ` · ${near[4]}` : ""}`;
    tip.style.left = `${(near[0] / svg.viewBox.baseVal.width) * box.width}px`;
  });
  root.addEventListener("pointerleave", () => root.querySelectorAll(".c8-tip").forEach((t) => (t.hidden = true)), true);
}

// Demo sales: a gentle walk per item, deterministic so the page doesn't jump on reload.
export function demoSales() {
  const out = [], base = { 84210: 13.5, 84182: 8.8, 88561: 16.2, 78516: 0.42, 78437: 1.3, 83818: 9.5, 98308: 140 };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [t, p0] of Object.entries(base)) {
    let p = p0;
    for (let i = 0; i < 14; i++) {
      p *= 0.94 + rnd() * 0.12;
      const qty = [25, 50, 100, 200, 250][Math.floor(rnd() * 5)];
      out.push({ ts: Date.now() - (29 - i * 2 - rnd()) * DAY, typeId: Number(t), qty, price: BigInt(Math.round(p * qty * 1e9)), via: rnd() < 0.3 ? "auction" : "shop" });
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}

// ---------- Assets: everything you own ----------

// Ship or structure: in C8 they're the same kind of Creation; what makes a ship is putting thrusters on it.
// So: any module named like propulsion (CCP's own tests name it "thruster"), or whose item type is an engine/thruster.
const PROPULSION = /thrust|engine|propul/i;
export const hasThrusters = (mods = []) => mods.some((m) => PROPULSION.test(m.name || "") || PROPULSION.test(itemName(m.typeId)));

const FIT_REIVER = [95323, 95320, 95326, 95325, 95303, 95317, 95315, 95486, 95302];
function demoPlaces() {
  return [
    { id: "d1", kind: "structure", name: "QX4|707 · Trade Post", where: "QX4|707", sys: "30000101", slots: [{ name: "Main storage", items: [[84210, 640], [84182, 1200], [78516, 3000]] }, { name: "Shop stock", items: [[88561, 25]] }] },
    { id: "d2", kind: "structure", name: "Home Repository", where: "TJ2|909", sys: "30000141", slots: [{ name: "Storage", items: [[84182, 1240], [88561, 412], [83818, 14], [72244, 37]] }] },
    { id: "d3", kind: "ship", name: "Nyra Vale's Reiver", hull: 96050, where: "docked at QX4|707", sys: "30000101", slots: [{ name: "Cargo hold", items: [[84210, 40], [78437, 120]] }],
      fit: FIT_REIVER.map((t, i) => ({ typeId: t, on: i !== 4 })), grid: { maxMw: 4, needMw: 3.2 } },
    { id: "d4", kind: "ship", name: "Hauler LAI", hull: 97511, where: "TJ2|909", sys: "30000104", slots: [{ name: "Cargo hold", items: [[98308, 2], [88764, 95]] }],
      fit: [95323, 95320, 95325, 95315, 95315, 95302].map((t) => ({ typeId: t, on: true })), grid: { maxMw: 2.5, needMw: 1.9 } },
    { id: "d5", kind: "structure", name: "Armory · your slot", where: "QX4|707", sys: "30000101", shared: true, slots: [{ name: "Nyra Vale (personal)", items: [[72244, 37], [83818, 14]] }] },
  ];
}
const DEMO_TIED = [
  { what: "Shop listing", typeId: 84210, qty: 100, note: "QX4|707 · Trade Post · 1,400 EVE a lot" },
  { what: "Auction lot", typeId: 84182, qty: 500, note: "QX4|707 · Trade Post · ends in 2 h" },
  { what: "Buy order", eve: 4200, note: "for 280 more Thermal Composites at Home Repository, 15 EVE each" },
  { what: "Open bid", eve: 1180, note: "on 3,000 EU-40 Fuel at Fuel Exchange: won, claim by Friday" },
];

// Where things are: C8 keeps no location for structures or ships on chain (only killmails name a system), so the
// hub uses a system you set once per place (saved in this browser); demo places come with one.
const LOC = "hub:c8loc";
const locs = () => { try { return JSON.parse(localStorage.getItem(LOC) || "{}"); } catch { return {}; } };
const sysOf = (pl) => locs()[pl.id] || pl.sys || "";
let lastPlaces = null;
/** Pins for the Map tab: every place you own that has a system. */
export function myPins() {
  return (lastPlaces || (DEMO ? demoPlaces() : [])).filter((pl) => sysOf(pl)).map((pl) => ({ sys: sysOf(pl), label: pl.name, kind: pl.kind, note: pl.kind === "ship" ? "ship" : "" }));
}

async function readPlaces(wallet) {
  const pilot = await c8Pilot(wallet);
  if (!pilot) return null;
  const owned = await c8Owned(pilot.id);
  const ents = (await Promise.all(owned.map((o) => c8Entity(o.id)))).filter(Boolean);
  return Promise.all(ents.map(async (e) => {
    const fit = await c8Fit(e.id), isShip = hasThrusters(fit?.modules);
    return { id: e.id, kind: isShip ? "ship" : "structure", name: e.name || `creation ${e.key}`, where: "",
      slots: await Promise.all(e.inventories.map(async (i, k) => ({ name: i.name || `slot ${k + 1}`, items: (await c8Items(i)).map((s) => [Number(s.typeId), s.qty]) }))),
      fit: fit?.modules || [], grid: fit?.grid };
  }));
}

export async function mountC8Assets(el, { prefix: p, wallet = "", onMap } = {}) {
  await assets;
  el.innerHTML = `<div class="c8">${head(false, "Everything you own on the new modular chain: your structures, your ships and their fits, and what's in each hold.")}<div class="aa-dim">reading the chain…</div></div>`;
  let places = null;
  let failed = "";
  try { if (wallet) places = await readPlaces(wallet); } catch (e) { places = null; failed = e.message || String(e); }
  const demo = !places?.length;
  if (demo && !DEMO) return emptyPanel(el, failed ? `Couldn't read the chain just now (${failed.replace(/[<>&]/g, "")}). Open the tab again in a minute.` : wallet ? "Nothing found for this wallet on the Cycle 8 chain yet." : new URLSearchParams(location.search).has("itemId") ? "Connecting doesn't work inside the game yet, so this list needs a normal browser with EVE Vault. The ship you opened this from is shown below." : "Connect your wallet (top right) to see what you own.");
  if (demo) places = demoPlaces();
  lastPlaces = places;
  // Net worth: each item at its recent price on any market (median of its last 5 sales); sample prices only where
  // no market has sold it yet, and those are marked "sample".
  const real = await allPrices().catch(() => []), sample = demoSales();
  const price = new Map();
  const priceOf = (t) => {
    if (!price.has(t)) { const r = unitPrice(real, t); price.set(t, r != null ? { v: r, real: true } : demo && unitPrice(sample, t) != null ? { v: unitPrice(sample, t), real: false } : null); }
    return price.get(t);
  };
  const fmtEve = (v) => v >= 100 ? Math.round(v).toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const worth = (items) => items.reduce((a, [t, n]) => { const p = priceOf(t); if (p) { a.v += p.v * n; if (!p.real) a.sample = true; } else a.unpriced += 1; return a; }, { v: 0, unpriced: 0, sample: false });
  const worthTxt = (w) => `${fmtEve(w.v)} EVE${w.sample ? " <span class=\"aa-dim\">(incl. sample prices)</span>" : ""}${w.unpriced ? ` <span class="aa-dim">· ${plural(w.unpriced, "item")} with no price yet</span>` : ""}`;
  const store = `hub:c8assets:${p}`;
  const saved = JSON.parse(localStorage.getItem(store) || "{}");
  el.innerHTML = `<div class="c8">${head(demo, demo ? "No Cycle 8 pilot connected, so these are sample holdings. Everything you own: structures, ships and their fits, and what's in each hold." : "Everything you own: structures, ships and their fits, and what's in each hold.")}
    <div class="aa-bar"><input class="aa-q c8as-q" placeholder="search item, ship, structure or module" value="${esc(saved.q || "")}">
      ${seg("c8as-kind", [["all", "All"], ["structure", "Structures"], ["ship", "Ships"]], saved.kind || "all")}
      ${seg("c8as-view", [["place", "By place"], ["item", "By item"]], saved.view || "place")}
      <span class="aa-dim aa-count"></span></div>
    <div class="c8-stats c8as-worth"></div>
    <div class="c8as-body"></div>
    <div class="c8-sell"><div class="aa-dim">Tied up in the market (still yours until it sells or settles)</div>
      ${DEMO_TIED.map((x) => `<div class="c8-item">${x.typeId ? icon(x.typeId) : "<span></span>"}<span><b>${esc(x.what)}</b> · ${x.typeId ? `${x.qty.toLocaleString()} × ${esc(itemName(x.typeId))}` : `${x.eve.toLocaleString()} EVE`}</span><span class="aa-dim">${esc(x.note)}</span><span></span><span></span></div>`).join("")}</div></div>`;
  segs(el);
  const $ = (s) => el.querySelector(s);
  const fitHtml = (pl) => pl.fit?.length ? `<div class="c8-fit"><div class="aa-dim">Fit · ${plural(pl.fit.length, "module")}${pl.grid ? ` · needs ${pl.grid.needMw} of ${pl.grid.maxMw} MW` : ""}</div>
    ${pl.fit.map((m) => `<span class="c8-mod ${m.on === false ? "off" : ""}" title="${m.on === false ? "set offline" : "set online"}">${icon(m.typeId)}${esc(itemName(m.typeId))}</span>`).join("")}</div>` : "";
  function render() {
    const q = $(".c8as-q").value.trim().toLowerCase(), kind = $(".c8as-kind").value, view = $(".c8as-view").value;
    localStorage.setItem(store, JSON.stringify({ q, kind, view }));
    const has = (s) => String(s).toLowerCase().includes(q);
    const pool = places.filter((pl) => kind === "all" || pl.kind === kind);
    const allItems = pool.flatMap((pl) => pl.slots.flatMap((s) => s.items)), w = worth(allItems);
    const placeVals = pool.map((pl) => [pl.name, worth(pl.slots.flatMap((s) => s.items)).v]).sort((a, b) => b[1] - a[1]);
    const priced = new Set(allItems.filter(([t]) => priceOf(t)).map(([t]) => t)).size, kinds = new Set(allItems.map(([t]) => t)).size;
    $(".c8as-worth").innerHTML = `<div><b>${fmtEve(w.v)}</b><span>EVE, est. worth${w.sample ? " (some sample prices)" : ""}</span></div>
      <div><b>${priced} of ${kinds}</b><span>item types with a market price</span></div>
      <div><b>${esc(placeVals[0]?.[0] || "–")}</b><span>most valuable place${placeVals[0] ? `, ${fmtEve(placeVals[0][1])} EVE` : ""}</span></div>
      <div><b>${plural(pool.filter((pl) => pl.kind === "ship").length, "ship")}</b><span>ships aren't sold on markets, so not counted</span></div>`;
    const units = pool.reduce((n, pl) => n + pl.slots.reduce((m, s) => m + s.items.reduce((k, [, x]) => k + x, 0), 0), 0);
    if (view === "place") {
      const shown = pool.map((pl) => {
        const hit = !q || has(pl.name) || has(pl.where) || (pl.hull && has(itemName(pl.hull))) || pl.fit?.some((m) => has(itemName(m.typeId)));
        const slots = pl.slots.map((s) => ({ ...s, items: hit ? s.items : s.items.filter(([t]) => has(itemName(t))) })).filter((s) => s.items.length || hit);
        return slots.length || hit ? { ...pl, slots } : null;
      }).filter(Boolean);
      $(".aa-count").textContent = `${plural(shown.length, "place")} · ${units.toLocaleString()} units in all`;
      const pg = LL.page(`assets:${p}:place:${q}:${kind}`, shown, 10);
      $(".c8as-body").innerHTML = `<div class="c8-slots">${pg.items.map((pl) => `<div class="c8-card">
        <div class="c8-row">${pl.hull ? `<span class="c8-hull">${icon(pl.hull)}</span>` : ""}<b>${esc(pl.name)}</b><span class="tk-tag">${pl.kind === "ship" ? `SHIP${pl.hull ? ` · ${esc(itemName(pl.hull))}` : ""}` : pl.shared ? "SHARED UNIT" : "STRUCTURE"}</span><span class="aa-dim">${esc(pl.where)}</span></div>
        <div class="aa-dim">worth ${worthTxt(worth(pl.slots.flatMap((s) => s.items)))}</div>
        <div class="c8-row c8-loc">${editing === pl.id ? `<input class="c8-q c8-locin" value="${esc(sysOf(pl))}" placeholder="system name or id" size="16"><button data-locsave="${esc(pl.id)}">Save</button><button data-loccancel="1">Cancel</button>`
          : `<span class="aa-dim">System: ${sysOf(pl) ? `<b>${esc(sysOf(pl))}</b>` : "not set"}</span><button data-locedit="${esc(pl.id)}">${sysOf(pl) ? "Change" : "Set"}</button>${sysOf(pl) && onMap ? `<button data-map="${esc(pl.id)}">Show on map</button>` : ""}`}</div>
        ${pl.slots.map((s) => { const h = `<div class="c8-items">${s.items.map(([t, n]) => `<div class="c8-item">${icon(t)}<span>${esc(itemName(t))}</span><b>${n.toLocaleString()}</b><span></span><span></span></div>`).join("") || `<div class="aa-dim">empty</div>`}</div>`;
          return `<div class="aa-dim">${esc(s.name)}${s.items.length > 12 ? ` · ${s.items.length} stacks` : ""}</div>${s.items.length > 12 ? LL.box(h) : h}`; }).join("")}
        ${fitHtml(pl)}</div>`).join("") || `<div class="aa-dim">Nothing you own matches.</div>`}</div>${pg.more}`;
    } else {
      const by = new Map();
      for (const pl of pool) for (const s of pl.slots) for (const [t, n] of s.items) {
        const r = by.get(t) || { t, n: 0, at: [] };
        r.n += n; r.at.push(`${pl.name}${pl.slots.length > 1 ? ` (${s.name})` : ""} ${n.toLocaleString()}`); by.set(t, r);
      }
      const rows = [...by.values()].filter((r) => !q || has(itemName(r.t)) || r.at.some(has)).sort((a, b) => ((priceOf(b.t)?.v || 0) * b.n) - ((priceOf(a.t)?.v || 0) * a.n) || itemName(a.t).localeCompare(itemName(b.t)));
      $(".aa-count").textContent = `${plural(rows.length, "item type")} · ${units.toLocaleString()} units in all`;
      const pg = LL.page(`assets:${p}:item:${q}:${kind}`, rows, 30);
      $(".c8as-body").innerHTML = LL.box(`<div class="c8-items c8-byitem">${pg.items.map((r) => `<div class="c8-item">${icon(r.t)}<span>${esc(itemName(r.t))}</span><b>${r.n.toLocaleString()}</b><span class="aa-dim">${esc(r.at.join(" · "))}</span><span class="c8-val">${priceOf(r.t) ? `${fmtEve(priceOf(r.t).v * r.n)} EVE${priceOf(r.t).real ? "" : " <i>sample</i>"}<br><small>${fmtEve(priceOf(r.t).v)} each</small>` : `<small>no price yet</small>`}</span></div>`).join("") || `<div class="aa-dim">Nothing you own matches.</div>`}</div>`) + pg.more;
    }
  }
  let editing = null;
  LL.bind(el, render);
  el.addEventListener("input", (e) => { if (!e.target.closest(".c8-loc")) render(); });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.locedit) { editing = d.locedit; render(); el.querySelector(".c8-locin")?.focus(); }
    else if (d.loccancel) { editing = null; render(); }
    else if (d.locsave) {
      const v = el.querySelector(".c8-locin").value.trim().toUpperCase(), all = locs();
      if (v) all[d.locsave] = v; else delete all[d.locsave];
      localStorage.setItem(LOC, JSON.stringify(all)); editing = null; render();
    } else if (d.map) onMap?.(sysOf(places.find((x) => x.id === d.map)));
  });
  render();
}
