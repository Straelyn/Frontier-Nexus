// Market and Auction tabs, Cycle 8 preview: our our market package (our market package) on CCP's new modular world.
// Shop: listings live on each seller's own structure (an owner action + a "Paid" rule); stock never leaves their
// storage until someone buys. Auctions: same, with a "Won" rule; only the bids sit in our Auction object.
// Buying and claiming both need the buyer's ship DOCKED at the seller's structure: the items go straight from the
// seller's storage into the ship in the same transaction.
// Reads: c8-read.js (events + live objects + live stock). Until our package is published (C8.ours.market empty)
// both panels show demo data with a DEMO tag. Buttons are dry runs: they say what the real hub would sign.
// Buy orders: the buyer's EVE waits in escrow; a seller docks at the buyer's structure, the items go straight into the
// buyer's storage and the seller is paid in the same step.
// Usage: mountC8Shops(el, { prefix }) · mountC8Auctions(el, { prefix }) · mountC8BuyOrders(el, { prefix, unit })

import { DEMO, emptyPanel } from "./demo.js?v=ef736e09";
import { C8 } from "./c8-config.js?v=ef736e09";
import { c8Listings, c8Auctions, c8Stock, c8EntityName, c8Online, c8Pilot, c8Sales, c8ShipAuctions, c8Fit, c8MyBids, c8BuyOrders } from "./c8-read.js?v=ef736e09";
import { buyOrderCreate, buyOrderFill, buyOrderCancel, TxRecorder } from "./c8-tx.js?v=ef736e09";
import { priceChart, chartHover, demoSales, hasThrusters } from "./c8-assets.js?v=ef736e09";
import { allPrices } from "./prices.js?v=ef736e09";
import { seg, segs } from "./seg.js?v=ef736e09";
import { setCount } from "./tab-counts.js?v=ef736e09";
import * as LL from "./longlist.js?v=ef736e09";

const E = 10n ** 9n, H = 3600e3, DAY = 24 * H;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const eve = (base, dp = 2) => { const s = BigInt(base).toString().padStart(10, "0"); const w = s.slice(0, -9), f = s.slice(-9, -9 + dp).replace(/0+$/, ""); return `${Number(w).toLocaleString()}${f ? `.${f}` : ""}`; };
const parseEve = (v) => { const m = /^(\d+)(?:\.(\d+))?$/.exec(String(v).trim()); return m ? BigInt(m[1]) * E + BigInt(((m[2] || "") + "000000000").slice(0, 9)) : -1n; };
const minBid = (a) => (a.topBidder ? a.top + ((a.top * 500n) / 10000n || 1n) : a.reserve > 0n ? a.reserve : 1n);   // auction::min_bid
function left(ms) {
  const s = Math.max(0, Math.floor((ms - Date.now()) / 1000));
  if (!s) return "ended";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}
let NAMES = {}, ICONS = new Set();
const assets = Promise.all([fetch("data/items.json?v=ef736e09").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=ef736e09").then((r) => r.json()).catch(() => [])])
  .then(([n, i]) => { NAMES = n; ICONS = new Set(i); });
const itemName = (t) => NAMES[String(t)] || `Item ${t}`;
const img = (t, qty) => `<div class="aa-img">${ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`}${qty ? `<span class="qty">${Number(qty).toLocaleString()}</span>` : ""}</div>`;
const pilotNames = new Map();
const pilotName = (addr) => { if (!pilotNames.has(addr)) pilotNames.set(addr, c8Pilot(addr).then((p) => p?.name || `${addr.slice(0, 6)}…${addr.slice(-4)}`).catch(() => `${addr.slice(0, 6)}…`)); return pilotNames.get(addr); };
const head = (demo, text) => `<div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${demo ? `<span class="aa-demo">DEMO</span> our market package isn't published yet; ` : ""}${text}</div>`;

// What a seller can put up (demo: the hub's mock storage). The real hub reads it from c8Entity + c8Items.
const MY_STOCK = [[84182, 1240], [84210, 860], [88561, 412], [78516, 3000], [78437, 120]];

function demoListings() {
  return [
    { entity: "demo1", where: "QX4|707 · Trade Post", seller: "Demo Pilot A", typeId: 84210, qty: 100, price: 1400n * E, stock: 640, online: true, sold: 3 },
    { entity: "demo2", where: "WY6|L40 Market", seller: "Demo Pilot B", typeId: 78437, qty: 50, price: 1550n * E, stock: 50, online: true, sold: 0 },
    { entity: "demo3", where: "Home Repository", seller: "Demo Pilot C", typeId: 88561, qty: 25, price: 410n * E, stock: 0, online: true, sold: 9 },
    { entity: "demo1", where: "QX4|707 · Trade Post", seller: "Demo Pilot A", typeId: 84182, qty: 200, price: 1800n * E, stock: 1200, online: false, sold: 1 },
  ].map((l, i) => ({ ...l, name: `buy:demo${i}`, demo: true })).flatMap((l) => LL.many([l], 15, (x, i) => ({ ...x, name: `${x.name}-${i}`, seller: i ? `${x.seller} ${i}` : x.seller })));
}
function demoAuctions() {
  const now = Date.now();
  return [
    { entity: "demo1", where: "QX4|707 · Trade Post", seller: "Demo Pilot A", typeId: 84182, qty: 500, reserve: 400n * E, buyNow: 900n * E, ends: now + 2.4 * H, bids: 3, top: 520n * E, topName: "Demo Bidder", stock: 500, myBid: 480n * E },
    { entity: "demo2", where: "WY6|L40 Market", seller: "Demo Pilot B", typeId: 98308, qty: 2, reserve: 250n * E, buyNow: 0n, ends: now + 0.07 * H, bids: 1, top: 260n * E, topName: "you", stock: 2, myBid: 260n * E, lead: true },
    { entity: "demo3", where: "Home Repository", seller: "Demo Pilot C", typeId: 83818, qty: 14, reserve: 120n * E, buyNow: 0n, ends: now + 26 * H, bids: 0, top: 0n, topName: "", stock: 14 },
    { entity: "demo1", where: "QX4|707 · Trade Post", seller: "you", typeId: 84210, qty: 250, reserve: 600n * E, buyNow: 0n, ends: now + 9 * H, bids: 0, top: 0n, topName: "", stock: 250, myLot: true },
    { entity: "demo4", where: "Fuel Exchange", seller: "Demo Pilot E", typeId: 78516, qty: 3000, reserve: 900n * E, buyNow: 1500n * E, ends: now - 2 * H, bids: 5, top: 1180n * E, topName: "you", mine: true, stock: 3000, myBid: 1180n * E },
    { entity: "demo5", where: "Old depot", seller: "Demo Pilot D", typeId: 84210, qty: 80, reserve: 300n * E, buyNow: 0n, ends: now - 8 * DAY, bids: 2, top: 330n * E, topName: "you", mine: true, stock: 0, myBid: 330n * E },
    { ship: true, entity: "ship1", where: "Krait-7", hull: 96050, at: "docked at WY6|L40 Market", seller: "Demo Pilot B", reserve: 9000n * E, buyNow: 15000n * E, ends: now + 30 * H, bids: 2, top: 9800n * E, topName: "Demo Bidder", myBid: 9400n * E,
      fit: [95323, 95320, 95326, 95325, 95303, 95303, 95317, 95315, 95486].map((t, i) => ({ typeId: t, on: i !== 5 })), grid: { maxMw: 4, needMw: 3.6 }, holds: [{ name: "Cargo hold", count: 0 }] },
    { ship: true, entity: "ship2", where: "Ore Mule", hull: 97511, at: "TJ2|909", seller: "Demo Pilot C", reserve: 4000n * E, buyNow: 0n, ends: now + 3 * DAY, bids: 0, top: 0n, topName: "",
      fit: [95323, 97359, 95325, 95317, 95317, 95315, 95302].map((t) => ({ typeId: t, on: true })), grid: { maxMw: 2.5, needMw: 2.2 }, holds: [{ name: "Cargo hold", count: 2 }] },
  ].map((a, i) => ({ ...a, id: `demo${i}`, topBidder: a.bids ? "demo" : null, demo: true, online: true }));
}

// Fill names, live stock and power for chain rows.
async function enrich(rows) {
  await Promise.all(rows.map(async (r) => {
    if (r.ship) {
      const f = await c8Fit(r.creation);
      Object.assign(r, { entity: r.creation, where: f?.name || "ship", fit: f?.modules || [], grid: f?.grid, holds: f?.holds || [], seller: await pilotName(r.payee), stock: 1, qty: 1 });
      if (r.topBidder) r.topName = await pilotName(r.topBidder);
      return;
    }
    [r.where, r.stock, r.online, r.seller] = await Promise.all([c8EntityName(r.entity), c8Stock(r.entity, r.inventory, r.typeId, r.variant), c8Online(r.entity, r.inventory), pilotName(r.payee)]);
    if (r.topBidder) r.topName = await pilotName(r.topBidder);
  }));
  return rows;
}

const sellForm = (p, kind) => `<div class="c8-sell">
  <div class="aa-dim">${kind === "shop" ? "Sell from your storage: one listing = one fixed lot at one price. Stock stays in your storage until someone buys." : "Auction from your storage: the lot stays in your storage; the winner docks and claims it, and their bid reaches you in that same step."}</div>
  ${seg(`c8-${kind}-item`, MY_STOCK.map(([t, n]) => [String(t), `${itemName(t)} · ${n.toLocaleString()}`]), String(MY_STOCK[0][0]))}
  <div class="c8-row"><label>Lot <input class="c8-${kind}-qty" value="100" inputmode="numeric" size="7"></label>
    ${kind === "shop" ? `<label>Price <input class="c8-shop-price" value="1400" inputmode="decimal" size="9"> EVE</label>`
      : `<label>Reserve <input class="c8-auc-reserve" value="400" inputmode="decimal" size="9"> EVE</label><label>Buy now <input class="c8-auc-buynow" placeholder="none" inputmode="decimal" size="9"> EVE</label>`}
    ${kind === "auc" ? seg("c8-auc-dur", [["1", "1 h"], ["6", "6 h"], ["24", "24 h"], ["72", "3 d"], ["168", "7 d"]], "24") : ""}
    <button class="primary" data-sell="${kind}">${kind === "shop" ? "List it" : "Start auction"}</button></div>
  <div class="aa-dim c8-sell-note"></div></div>`;

export async function mountC8Shops(el, { prefix: p } = {}) {
  el.innerHTML = `<div class="c8">${head(!C8.ours.market, "Shops on the new modular chain. Buying needs your ship docked at the seller's structure: the lot goes straight into your ship.")}
    <div class="aa-bar"><input class="aa-q" placeholder="search item, structure or seller"><span class="aa-dim aa-count">reading the chain…</span></div>
    <div class="aa-list"></div>
    <div class="c8-sell"><div class="c8-row"><b>Price history</b><span class="aa-dim c8-hsrc">EVE per unit, every market we can read</span>${seg("c8-hdays", [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["3650", "All"]], localStorage.getItem("hub:c8hdays") || "90")}</div>
      <div class="c8-hpick"></div><div class="c8-hist"></div></div>${sellForm(p, "shop")}</div>`;
  const $ = (s) => el.querySelector(s);
  segs(el);
  chartHover(el);
  await assets;
  let rows = [], demo = !C8.ours.market, sales = [];
  try { if (!demo) rows = await enrich(await c8Listings(C8.ours.market)); } catch { demo = true; }
  sales = await allPrices().catch(() => []);
  if (!rows.length) { if (!DEMO) return emptyPanel(el, "No shops on chain yet. Shops live in structures, and Cycle 8 has no player structures so far."); rows = demoListings(); demo = true; }
  const orders = await buyOrders();
  const bestBid = (t) => orders.filter((o) => o.typeId === Number(t)).reduce((m, o) => (o.priceEach > m ? o.priceEach : m), 0n);
  const demoHist = !sales.length;
  if (demoHist) sales = demoSales();
  const markets = [...new Set(sales.map((x) => x.via).filter(Boolean))];
  $(".c8-hsrc").innerHTML = demoHist ? `<span class="aa-demo">DEMO</span> no sales on any market yet` : `EVE per unit · ${sales.length} sales from ${esc(markets.join(", "))}`;
  const salesOf = (t) => sales.filter((x) => String(x.typeId) === String(t));
  const lastEach = (t) => { const l = salesOf(t).at(-1); return l ? Number(l.price) / 1e9 / l.qty : null; };
  const top = [...new Set(sales.map((x) => String(x.typeId)))].sort((a, b) => salesOf(b).length - salesOf(a).length).slice(0, 8);
  let hist = top[0];
  function renderHist() {
    const picks = [...new Set([...top, hist])];
    $(".c8-hpick").innerHTML = seg("c8-hitem", picks.map((t) => [t, itemName(t)]), hist);
    $(".c8-hist").innerHTML = priceChart(salesOf(hist), { name: itemName(hist), days: +$(".c8-hdays").value });
  }
  $(".c8-hpick").addEventListener("input", () => { hist = $(".c8-hitem").value; renderHist(); });
  $(".c8-hdays").addEventListener("input", () => { localStorage.setItem("hub:c8hdays", $(".c8-hdays").value); renderHist(); });
  let shown = [];
  function render() {
    setCount("Market", "shops", inStock(rows));
    const q = $(".aa-q").value.trim().toLowerCase();
    shown = rows.filter((r) => !q || [itemName(r.typeId), r.where, r.seller].some((s) => String(s).toLowerCase().includes(q)))
      .sort((a, b) => itemName(a.typeId).localeCompare(itemName(b.typeId)) || (a.price < b.price ? -1 : 1));
    $(".aa-count").textContent = `${shown.length} of ${rows.length} listings`;
    const pg = LL.page(`shops:${q}`, shown);
    $(".aa-list").innerHTML = pg.items.map((r, k) => {
      const lots = Math.floor(r.stock / r.qty), out = lots < 1;
      return `<div class="aa-card" data-k="${k}">${img(r.typeId, r.qty)}
        <div class="aa-main"><div class="aa-name">${esc(itemName(r.typeId))} <span class="aa-dim">× ${r.qty.toLocaleString()} per lot</span></div>
          <div class="aa-dim">${esc(r.where)} · by <b>${esc(r.seller)}</b>${r.sold ? ` · sold ${r.sold}×` : ""}</div>
          <div class="aa-dim">${out ? `<b>Out of stock</b>` : `${lots.toLocaleString()} lot${lots === 1 ? "" : "s"} in stock`}${r.online ? "" : " · <b>storage unpowered</b>: can't sell until it's back on"}</div></div>
        <div class="aa-num"><div class="aa-price">${eve(r.price)} EVE</div><div class="aa-dim">${eve(r.price / BigInt(r.qty), 4)} each</div>
          ${lastEach(r.typeId) != null ? `<div class="aa-dim">last sold ${lastEach(r.typeId).toLocaleString(undefined, { maximumFractionDigits: 2 })} each</div>` : ""}
          ${bestBid(r.typeId) ? `<div class="aa-dim">buyers pay up to ${eve(bestBid(r.typeId), 4)} each</div>` : ""}</div>
        <div class="aa-act"><div class="aa-btns"><button class="primary" data-buy="${k}" ${out || !r.online ? "disabled" : ""}>Buy 1 lot</button><button data-hist="${r.typeId}">History</button></div><div class="aa-dim aa-note"></div></div></div>`;
    }).join("") + pg.more || `<div class="aa-dim">No listings match.</div>`;
  }
  $(".aa-q").addEventListener("input", render);
  LL.bind(el, render);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    if (b.dataset.hist) { hist = b.dataset.hist; renderHist(); el.querySelector(".c8-hist").scrollIntoView({ block: "nearest" }); return; }
    if (b.dataset.buy) {
      const r = shown[+b.dataset.buy], note = b.closest(".aa-card").querySelector(".aa-note");
      note.innerHTML = `Mockup: dock at <b>${esc(r.where)}</b>, then the hub signs one transaction: <code>shop::buy</code> (pays ${eve(r.price)} EVE to the seller) and deposits the ${r.qty.toLocaleString()} ${esc(itemName(r.typeId))} into your docked ship.`;
    } else if (b.dataset.sell === "shop") {
      const t = $(".c8-shop-item").value, qty = parseInt($(".c8-shop-qty").value, 10), price = parseEve($(".c8-shop-price").value);
      const have = MY_STOCK.find(([x]) => String(x) === t)?.[1] || 0, note = $(".c8-sell-note");
      if (!(qty > 0) || price < 0n) { note.textContent = "Lot needs a whole number above 0 and the price a number of EVE."; return; }
      note.innerHTML = `Mockup: signs <code>shop::list</code> on your structure: ${qty.toLocaleString()} ${esc(itemName(t))} for ${eve(price)} EVE per lot, paid to your wallet. That's ${Math.floor(have / qty).toLocaleString()} lot${Math.floor(have / qty) === 1 ? "" : "s"} from what you hold now.${/^7/.test(t) ? "" : ""}`;
    }
  });
  render();
  renderHist();
}

// unit: the structure this hub was opened at (chain id; ?unit= in the URL). In demo mode it's "demo1".
export async function mountC8Auctions(el, { prefix: p, unit = "", wallet = "" } = {}) {
  const store = `hub:c8auc:${p}:where`;
  el.innerHTML = `<div class="c8">${head(!C8.ours.market, "Auctions on the new modular chain. Bid from anywhere; to collect, dock at the seller's structure and claim.")}
    <div class="aa-bar"><input class="aa-q" placeholder="search item, structure or seller">
      ${seg("c8a-where", [["all", "All structures"], ["here", "This structure"]], localStorage.getItem(`hub:c8auc:${p}:where`) || "all")}
      ${seg("c8a-mine", [["all", "Everything"], ["bids", "My bids"], ["lots", "My lots"], ["ships", "Ships &amp; structures"]], localStorage.getItem(`hub:c8auc:${p}:mine`) || "all")}
      ${seg("c8a-sort", [["end", "Ending soonest"], ["low", "Price: low to high"], ["high", "Price: high to low"]], "end")}
      <span class="aa-dim aa-count">reading the chain…</span></div>
    <div class="aa-list"></div>${sellForm(p, "auc")}</div>`;
  const $ = (s) => el.querySelector(s);
  segs(el);
  chartHover(el);
  await assets;
  let rows = [], demo = !C8.ours.market, sales = [];
  try {
    if (!demo) {
      const pkg = C8.ours.market;
      const [items, ships, mine, me] = await Promise.all([c8Auctions(pkg), c8ShipAuctions(pkg), wallet ? c8MyBids(pkg, wallet) : new Map(), wallet ? c8Pilot(wallet) : null]);
      rows = await enrich([...items, ...ships]);
      for (const r of rows) {
        const b = mine.get(r.id);
        if (b) Object.assign(r, { myBid: b.amount, lead: r.topBidder === wallet });
        if (r.topBidder === wallet) Object.assign(r, { mine: true, topName: "you" });
        if (wallet && r.payee === wallet) Object.assign(r, { myLot: true, seller: "you" });
        if (me && r.ship && r.seller === me.name) r.myLot = true;
      }
    }
  } catch { demo = true; }
  if (!rows.length) { if (!DEMO) return emptyPanel(el, "No auctions on chain yet."); rows = demoAuctions(); demo = true; }
  sales = await allPrices().catch(() => []);
  if (!sales.length) sales = demoSales();
  const here = demo ? "demo1" : unit;
  if (!here) { el.querySelector('.seg[data-for="c8a-where"]').hidden = true; $(".c8a-where").value = "all"; }
  let shown = [];
  const price = (a) => (a.topBidder ? a.top : a.reserve);
  // Where my bid stands: winning, outbid, won (claim), lost.
  function status(a) {
    const ended = Date.now() >= a.ends;
    if (a.myLot) return `<span class="c8-st mine">YOUR LOT</span>`;
    if (a.myBid == null) return "";
    const lead = a.lead || a.mine;
    if (!ended) return lead ? `<span class="c8-st good">WINNING · ${eve(a.myBid)}</span>` : `<span class="c8-st bad">OUTBID · yours ${eve(a.myBid)} (refunded)</span>`;
    return lead ? `<span class="c8-st good">WON${a.ship ? "" : " · CLAIM IT"}</span>` : `<span class="c8-st">LOST · refunded</span>`;
  }
  const fitHtml = (a) => `<div class="c8-fit" hidden data-fit="${a.id}"><div class="aa-dim">Fit · ${a.fit.length} module${a.fit.length === 1 ? "" : "s"}${a.grid ? ` · needs ${a.grid.needMw} of ${a.grid.maxMw} MW` : ""}${a.holds?.length ? ` · ${a.holds.map((h) => `${esc(h.name)}: ${h.count ? `${h.count} stack${h.count === 1 ? "" : "s"} (cargo isn't part of the sale; the seller empties it)` : "empty"}`).join(", ")}` : ""}</div>
    ${a.fit.map((m) => `<span class="c8-mod ${m.on === false ? "off" : ""}" title="${m.on === false ? "set offline" : "set online"}">${ICONS.has(Number(m.typeId)) ? `<img src="icons/${m.typeId}.png" alt="">` : ""}${esc(itemName(m.typeId))}</span>`).join("")}</div>`;
  function shipCard(a, k) {
    const ended = Date.now() >= a.ends;
    const act = !ended ? `<div class="aa-bid"><input class="aa-amt" value="${eve(minBid(a), 9).replace(/,/g, "")}" inputmode="decimal"><span>EVE</span><button class="primary" data-bid="${k}">Bid</button></div>`
      : `<div class="aa-btns"><button class="primary" data-settle="${k}">Settle</button></div><div class="aa-dim">${a.topBidder ? "Anyone can settle: the ship's key goes to the winner, the EVE to the seller." : "No bids: settling hands the key back to the seller."}</div>`;
    return `<div class="aa-card c8-shiplot" data-k="${k}">${a.hull ? img(a.hull) : `<div class="aa-img"><span class="aa-noimg">⛭</span></div>`}
      <div class="aa-main"><div class="aa-name">${esc(a.where)} <span class="tk-tag">${hasThrusters(a.fit) ? "SHIP" : "STRUCTURE"}${a.hull ? ` · ${esc(itemName(a.hull))}` : ""}</span> ${status(a)}</div>
        <div class="aa-dim">${a.at ? `${esc(a.at)} · ` : ""}by <b>${esc(a.seller)}</b> · the owner key is held by the auction, so nobody can fly it until it settles</div>
        <div class="aa-dim">${a.fit.length} module${a.fit.length === 1 ? "" : "s"} fitted <button class="c8-link" data-showfit="${a.id}">Show fit</button></div>${fitHtml(a)}</div>
      <div class="aa-num"><div class="aa-price">${eve(price(a))} EVE</div>
        <div class="aa-dim">${a.bids ? `${a.bids} bid${a.bids === 1 ? "" : "s"} · top: <b>${esc(a.topName)}</b>` : "reserve, no bids yet"}</div>
        ${a.buyNow > 0n ? `<div class="aa-dim">buy now ${eve(a.buyNow)} EVE</div>` : ""}
        <div class="aa-left" data-ends="${a.ends}">${left(a.ends)}</div></div>
      <div class="aa-act">${act}<div class="aa-dim aa-note"></div></div></div>`;
  }
  function card(a, k) {
    if (a.ship) return shipCard(a, k);
    const ended = Date.now() >= a.ends, short = a.stock < a.qty;
    const refundAt = a.ends + 7 * DAY, canRefund = ended && a.topBidder && Date.now() >= refundAt;
    let act;
    if (!ended) act = `<div class="aa-bid"><input class="aa-amt" value="${eve(minBid(a), 9).replace(/,/g, "")}" inputmode="decimal"><span>EVE</span><button class="primary" data-bid="${k}">Bid</button></div>`;
    else if (!a.topBidder) act = `<div class="aa-dim">Ended unsold. The seller can tidy it away.</div>`;
    else act = `<div class="aa-btns">${a.mine ? `<button class="primary" data-claim="${k}" ${short ? "disabled" : ""}>Claim</button>` : ""}${canRefund ? `<button data-refund="${k}">Refund winner</button>` : ""}</div>
      <div class="aa-dim">${canRefund ? "Unclaimed for 7 days: the winning bid can go back to the winner." : `Claim by ${new Date(refundAt).toLocaleDateString([], { day: "numeric", month: "short" })}, or the bid goes back to the winner.`}</div>`;
    return `<div class="aa-card" data-k="${k}">${img(a.typeId, a.qty)}
      <div class="aa-main"><div class="aa-name">${esc(itemName(a.typeId))} <span class="aa-dim">× ${a.qty.toLocaleString()}</span> ${status(a)}</div>
        <div class="aa-dim">${esc(a.where)} · by <b>${esc(a.seller)}</b></div>
        <div class="aa-dim">${short ? `<b>Stock missing</b> (${a.stock.toLocaleString()} of ${a.qty.toLocaleString()} there): if it isn't put back, the winner gets their EVE back after 7 days.` : "Lot is in the seller's storage now."}</div></div>
      <div class="aa-num"><div class="aa-price">${eve(price(a))} EVE</div>
        <div class="aa-dim">${a.bids ? `${a.bids} bid${a.bids === 1 ? "" : "s"} · top: <b>${esc(a.topName)}</b>` : "reserve, no bids yet"}</div>
        ${a.buyNow > 0n ? `<div class="aa-dim">buy now ${eve(a.buyNow)} EVE</div>` : ""}
        <div class="aa-left" data-ends="${a.ends}">${left(a.ends)}</div></div>
      <div class="aa-act">${act}<div class="aa-btns"><button data-hist="${k}">Price history</button></div><div class="aa-dim aa-note"></div></div>
      <div class="c8-hist" data-histout="${k}" hidden></div></div>`;
  }
  function render() {
    setCount("Auction", "auctions", live(rows));
    const q = $(".aa-q").value.trim().toLowerCase(), sort = $(".c8a-sort").value, only = $(".c8a-where").value === "here", mine = $(".c8a-mine").value;
    const keep = (a) => mine === "all" || (mine === "bids" && a.myBid != null) || (mine === "lots" && a.myLot) || (mine === "ships" && a.ship);
    const words = (a) => a.ship ? [a.where, a.seller, a.hull && itemName(a.hull), ...a.fit.map((m) => itemName(m.typeId))] : [itemName(a.typeId), a.where, a.seller];
    shown = rows.filter((a) => !only || a.entity === here).filter(keep).filter((a) => !q || words(a).some((s) => String(s || "").toLowerCase().includes(q)))
      .sort((a, b) => sort === "end" ? (Date.now() >= a.ends) - (Date.now() >= b.ends) || a.ends - b.ends : sort === "low" ? (price(a) < price(b) ? -1 : 1) : (price(a) > price(b) ? -1 : 1));
    const hereName = rows.find((a) => a.entity === here)?.where || "this structure";
    const nb = rows.filter((a) => a.myBid != null), winning = nb.filter((a) => (a.lead || a.mine)).length;
    $(".aa-count").textContent = (only ? `${shown.length} at ${hereName}` : `${shown.length} of ${rows.length} auctions`) + (mine === "bids" ? ` · ahead or won on ${winning} of ${nb.length}` : "");
    const pg = LL.page(`auc:${q}:${sort}:${only}:${mine}`, shown);
    $(".aa-list").innerHTML = pg.items.map(card).join("") + pg.more || `<div class="aa-dim">${only ? `No auctions at ${esc(hereName)}.` : "No auctions match."}</div>`;
  }
  for (const s of [".aa-q", ".c8a-sort"]) $(s).addEventListener("input", render);
  LL.bind(el, render);
  $(".c8a-mine").addEventListener("input", () => { localStorage.setItem(`hub:c8auc:${p}:mine`, $(".c8a-mine").value); render(); });
  $(".c8a-where").addEventListener("input", () => { localStorage.setItem(store, $(".c8a-where").value); render(); });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    if (b.dataset.showfit) { const f = el.querySelector(`[data-fit="${b.dataset.showfit}"]`); f.hidden = !f.hidden; b.textContent = f.hidden ? "Show fit" : "Hide fit"; return; }
    if (b.dataset.hist) {
      const out = el.querySelector(`[data-histout="${b.dataset.hist}"]`), t = shown[+b.dataset.hist].typeId;
      out.hidden = !out.hidden; b.textContent = out.hidden ? "Price history" : "Hide history";
      if (!out.hidden) out.innerHTML = priceChart(sales.filter((x) => String(x.typeId) === String(t)), { name: itemName(t), days: 90 });
      return;
    }
    const a = shown[+(b.dataset.bid ?? b.dataset.claim ?? b.dataset.refund ?? b.dataset.settle)], note = b.closest(".aa-card")?.querySelector(".aa-note");
    if (b.dataset.settle) { note.innerHTML = `Mockup: signs <code>ship_auction::settle</code>: ${a.topBidder ? `the key moves onto <b>${esc(a.topName)}</b>'s pilot and ${eve(a.top)} EVE goes to the seller` : "the key goes back onto the seller's pilot"}. Anyone can send it.`; return; }
    if (b.dataset.bid && a.ship) {
      const amt = parseEve(b.closest(".aa-card").querySelector(".aa-amt").value);
      if (amt < minBid(a) && !(a.buyNow > 0n && amt >= a.buyNow)) { note.textContent = `The lowest bid now is ${eve(minBid(a))} EVE (reserve, or +5% on the top bid).`; return; }
      note.innerHTML = `Mockup: signs <code>ship_auction::bid</code> with ${eve(amt)} EVE, naming your pilot as the one who gets the key. Outbid = your EVE comes straight back.`;
      return;
    }
    if (b.dataset.bid) {
      const amt = parseEve(b.closest(".aa-card").querySelector(".aa-amt").value), bn = a.buyNow > 0n && amt >= a.buyNow;
      if (amt < minBid(a) && !bn) { note.textContent = `The lowest bid now is ${eve(minBid(a))} EVE (reserve, or +5% on the top bid).`; return; }
      note.innerHTML = `Mockup: signs <code>auction::bid</code> with ${eve(amt)} EVE${bn ? " (buy now: it ends the auction and you can claim at once)" : ""}. If someone outbids you, your EVE comes straight back.${Date.now() > a.ends - 5 * 60e3 ? " A bid in the last 5 minutes moves the end to 5 minutes from now." : ""}`;
    } else if (b.dataset.claim) {
      note.innerHTML = `Mockup: dock at <b>${esc(a.where)}</b>, then one transaction: <code>auction::claim</code> moves the lot into your docked ship and pays your ${eve(a.top)} EVE to the seller.`;
    } else if (b.dataset.refund) {
      note.innerHTML = `Mockup: signs <code>auction::refund</code>: ${eve(a.top)} EVE goes back to <b>${esc(a.topName)}</b>. Anyone can send it; the EVE only goes to the winner.`;
    } else if (b.dataset.sell === "auc") {
      const t = $(".c8-auc-item").value, qty = parseInt($(".c8-auc-qty").value, 10), reserve = parseEve($(".c8-auc-reserve").value);
      const bnTxt = $(".c8-auc-buynow").value.trim(), bn = bnTxt ? parseEve(bnTxt) : 0n, hours = +$(".c8-auc-dur").value, sn = $(".c8-sell-note");
      if (!(qty > 0) || reserve < 0n || bn < 0n) { sn.textContent = "Lot needs a whole number above 0; reserve and buy now need numbers of EVE."; return; }
      if (bn > 0n && bn < reserve) { sn.textContent = "Buy now has to be at least the reserve."; return; }
      sn.innerHTML = `Mockup: signs <code>auction::create</code> on your structure: ${qty.toLocaleString()} ${esc(itemName(t))}, reserve ${eve(reserve)} EVE${bn ? `, buy now ${eve(bn)} EVE` : ""}, ${hours >= 24 ? `${hours / 24} day${hours === 24 ? "" : "s"}` : `${hours} h`}. Keep the lot in that storage and the storage powered until the winner claims.`;
    }
  });
  render();
  const tick = setInterval(() => {
    if (!el.isConnected) { clearInterval(tick); return; }
    el.querySelectorAll(".aa-left").forEach((x) => { x.textContent = left(+x.dataset.ends); });
  }, 1000);
}

// ---------- Buy orders ----------

function demoBuyOrders() {
  const now = Date.now();
  return [
    { id: "bo1", entity: "demo1", where: "QX4|707 · Trade Post", buyer: "Demo Pilot A", typeId: 84182, priceEach: 9n * E, wanted: 2000, filled: 650, ends: now + 3 * DAY },
    { id: "bo2", entity: "demo2", where: "WY6|L40 Market", buyer: "Demo Pilot B", typeId: 78516, priceEach: E / 2n, wanted: 20000, filled: 4000, ends: null },
    { id: "bo3", entity: "demo3", where: "Home Repository", buyer: "you", mine: true, typeId: 88561, priceEach: 15n * E, wanted: 400, filled: 120, ends: now + 6 * DAY },
    { id: "bo4", entity: "demo4", where: "Fuel Exchange", buyer: "Demo Pilot E", typeId: 84210, priceEach: 12n * E, wanted: 500, filled: 0, ends: now + 20 * H },
    { id: "bo5", entity: "demo1", where: "QX4|707 · Trade Post", buyer: "Demo Pilot A", typeId: 84182, priceEach: 85n * E / 10n, wanted: 1000, filled: 0, ends: null },
  ].map((o) => ({ ...o, demo: true })).flatMap((o) => LL.many([o], 12, (x, i) => ({ ...x, id: `${x.id}-${i}`, buyer: i && !x.mine ? `${x.buyer} ${i}` : x.buyer, mine: x.mine && !i })));
}
let ordersP = null;
/** Open buy orders, chain or demo; shared by the Buy orders panel and the shop cards ("buyers pay up to"). */
function buyOrders() {
  if (!ordersP) ordersP = (async () => {
    if (!C8.ours.market) return DEMO ? demoBuyOrders() : [];
    try {
      const rows = await c8BuyOrders(C8.ours.market);
      await Promise.all(rows.map(async (o) => { [o.where, o.buyer] = await Promise.all([c8EntityName(o.entity), pilotName(o.buyer)]); }));
      return rows.length || !DEMO ? rows : demoBuyOrders();
    } catch { return DEMO ? demoBuyOrders() : []; }
  })();
  return ordersP;
}
const DEMO_KEY = { character: "0x1", characterCap: "0x2", keyRef: { objectId: "0x3", version: "1", digest: "1" } };
function steps(build) {
  const r = new TxRecorder();
  build(r);
  const st = r.steps().map((x) => x.split("::").pop());
  return `one transaction, ${st.length} step${st.length === 1 ? "" : "s"} (${st.filter((x, i) => x !== st[i - 1]).join(" → ")})`;
}

/** Tab counts: shop listings with stock, open buy orders, live (not yet ended) auctions. */
const inStock = (rows) => rows.filter((l) => l.stock == null || l.stock > 0).length;
const live = (rows) => rows.filter((r) => r.ends > Date.now()).length;
export async function shopCount() {
  let shops = [];
  if (C8.ours.market) try { shops = await c8Listings(C8.ours.market); } catch {}
  return inStock(shops.length || !DEMO ? shops : demoListings());
}
export async function orderCount() {
  if (C8.ours.market) ordersP = null;   // read again
  return (await buyOrders()).length;
}
export async function auctionCount() {
  let rows = [];
  if (C8.ours.market) try { const [a, s] = await Promise.all([c8Auctions(C8.ours.market), c8ShipAuctions(C8.ours.market)]); rows = [...a, ...s]; } catch {}
  if (!rows.length && DEMO) rows = demoAuctions();
  return live(rows);
}

// unit: the structure this hub was opened at (?unit=); demo: "demo1".
export async function mountC8BuyOrders(el, { prefix: p, unit = "" } = {}) {
  const store = `hub:c8bo:${p}`, saved = JSON.parse(localStorage.getItem(store) || "{}");
  el.innerHTML = `<div class="c8">${head(!C8.ours.market, "Buy orders: the buyer's EVE waits in escrow. Dock at the buyer's structure with the items in your ship, sell any amount up to what's left, and you're paid in the same step.")}
    <div class="aa-bar"><input class="aa-q" placeholder="search item, structure or buyer" value="${esc(saved.q || "")}">
      ${seg("c8bo-who", [["all", "All orders"], ["mine", "My orders"]], saved.who || "all")}
      ${seg("c8bo-where", [["all", "All structures"], ["here", "This structure"]], saved.where || "all")}
      <span class="aa-dim aa-count">reading the chain…</span></div>
    <div class="aa-list"></div>
    <div class="c8-sell"><div class="aa-dim">Place a buy order on one of your structures: the EVE for the whole order is locked up until it fills, you cancel, or it ends. What sellers bring lands in that structure's storage.</div>
      <div class="c8-row"><label>Item <input class="c8bo-item" placeholder="name or type id" size="22" autocomplete="off"></label><span class="c8bo-sugg c8-row"></span></div>
      <div class="c8-row"><label>Quantity <input class="c8bo-qty" value="500" inputmode="numeric" size="7"></label>
        <label>Price each <input class="c8bo-price" value="10" inputmode="decimal" size="8"> EVE</label>
        ${seg("c8bo-dur", [["24", "1 day"], ["72", "3 days"], ["168", "7 days"], ["720", "30 days"], ["0", "Until cancelled"]], "168")}
        <button class="primary" data-place="1">Place order</button></div>
      <div class="aa-dim c8-note c8bo-note"></div></div></div>`;
  const $ = (q) => el.querySelector(q);
  segs(el);
  await assets;
  const rows = await buyOrders(), demo = rows.some((o) => o.demo), here = demo ? "demo1" : unit;
  if (!rows.length && !DEMO) return emptyPanel(el, "No buy orders on chain yet. Buy orders live in structures, and Cycle 8 has no player structures so far.");
  if (!here) { el.querySelector('.seg[data-for="c8bo-where"]').hidden = true; $(".c8bo-where").value = "all"; }
  const held = new Map(MY_STOCK);   // demo: what your docked ship holds; the real hub reads the ship's hold
  let shown = [], pickT = null, confirm = null;
  function card(o, k) {
    const rest = o.wanted - o.filled, pct = Math.round((o.filled / o.wanted) * 100), have = held.get(o.typeId) || 0;
    const act = o.mine
      ? (confirm === o.id ? `<div class="aa-btns"><span>Cancel and get ${eve(o.priceEach * BigInt(rest))} EVE back?</span><button class="primary" data-cancelyes="${k}">Yes, cancel</button><button data-cancelno="1">No</button></div>`
        : `<div class="aa-btns"><button data-cancel="${k}">Cancel order</button></div>`)
      : `<div class="aa-bid"><input class="aa-amt" value="${Math.min(rest, have) || ""}" placeholder="0" inputmode="numeric"><span>units</span><button class="primary" data-fill="${k}" ${have ? "" : "disabled"}>Sell</button></div>
         <div class="aa-dim">${have ? `your ship holds ${have.toLocaleString()}` : "none in your ship"}</div>`;
    return `<div class="aa-card" data-k="${k}">${img(o.typeId)}
      <div class="aa-main"><div class="aa-name">Wants ${rest.toLocaleString()} × ${esc(itemName(o.typeId))} ${o.mine ? `<span class="c8-st mine">YOUR ORDER</span>` : ""}</div>
        <div class="aa-dim">${esc(o.where)} · by <b>${esc(o.buyer)}</b> · ${o.ends ? `ends in ${left(o.ends)}` : "until cancelled"}</div>
        <div class="c8-row"><div class="c8-bar" style="flex:1"><i style="width:${pct}%"></i></div><span class="aa-dim">${o.filled.toLocaleString()} of ${o.wanted.toLocaleString()} filled</span></div></div>
      <div class="aa-num"><div class="aa-price">${eve(o.priceEach, 4)} EVE</div><div class="aa-dim">each</div><div class="aa-dim">${eve(o.priceEach * BigInt(rest))} EVE waiting</div></div>
      <div class="aa-act">${act}<div class="aa-dim aa-note"></div></div></div>`;
  }
  function render() {
    setCount("Market", "orders", rows.length);
    const q = $(".aa-q").value.trim().toLowerCase(), who = $(".c8bo-who").value, where = $(".c8bo-where").value;
    localStorage.setItem(store, JSON.stringify({ q, who, where }));
    shown = rows.filter((o) => (who === "all" || o.mine) && (where === "all" || o.entity === here) && (!q || [itemName(o.typeId), o.where, o.buyer].some((x) => String(x).toLowerCase().includes(q))))
      .sort((a, b) => itemName(a.typeId).localeCompare(itemName(b.typeId)) || (a.priceEach > b.priceEach ? -1 : 1));
    $(".aa-count").textContent = `${shown.length} of ${rows.length} orders`;
    const pg = LL.page(`bo:${q}:${who}:${where}`, shown);
    $(".aa-list").innerHTML = pg.items.map(card).join("") + pg.more || `<div class="aa-dim">No buy orders match.</div>`;
  }
  // item picker: type, then pick from up to 8 matching names (buttons, no dropdown)
  $(".c8bo-item").addEventListener("input", (e) => {
    const v = e.target.value.trim().toLowerCase();
    pickT = /^\d+$/.test(v) && NAMES[v] ? Number(v) : null;
    const hits = v.length < 2 ? [] : Object.entries(NAMES).filter(([, n]) => n.toLowerCase().includes(v)).slice(0, 8);
    $(".c8bo-sugg").innerHTML = hits.map(([t, n]) => `<button type="button" data-pick="${t}">${esc(n)}</button>`).join("");
  });
  el.addEventListener("input", (e) => { if (e.target.closest(".aa-bar")) render(); });
  LL.bind(el, render);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, o = shown[+(d.fill ?? d.cancel ?? d.cancelyes)], note = b.closest(".aa-card")?.querySelector(".aa-note");
    if (d.pick) { pickT = +d.pick; $(".c8bo-item").value = itemName(pickT); $(".c8bo-sugg").innerHTML = ""; }
    else if (d.fill) {
      const n = parseInt(b.closest(".aa-card").querySelector(".aa-amt").value, 10), rest = o.wanted - o.filled, have = held.get(o.typeId) || 0;
      if (!(n > 0) || n > rest || n > have) { note.textContent = `Sell 1 to ${Math.min(rest, have).toLocaleString()}.`; return; }
      note.innerHTML = `Mockup: dock at <b>${esc(o.where)}</b>, then ${steps((tx) => buyOrderFill(tx, { host: "0x11", order: "0x18", typeId: o.typeId, qty: n, ship: { entity: "0x4", key: DEMO_KEY }, seller: "0x99" }))}: ${n.toLocaleString()} ${esc(itemName(o.typeId))} go from your ship into the buyer's storage, and ${eve(o.priceEach * BigInt(n))} EVE comes to your wallet.`;
    } else if (d.cancel) { confirm = o.id; render(); }
    else if (d.cancelno) { confirm = null; render(); }
    else if (d.cancelyes) {
      confirm = null; render();
      const n2 = el.querySelector(`.aa-card[data-k="${d.cancelyes}"] .aa-note`);
      if (n2) n2.innerHTML = `Mockup: ${steps((tx) => buyOrderCancel(tx, { entity: "0x11", key: DEMO_KEY, order: "0x18" }))}: ${eve(o.priceEach * BigInt(o.wanted - o.filled))} EVE back to your wallet, and the order's fill action comes off your structure.`;
    } else if (d.place) {
      const qty = parseInt($(".c8bo-qty").value, 10), price = parseEve($(".c8bo-price").value), hours = +$(".c8bo-dur").value, n3 = $(".c8bo-note");
      if (!pickT) { n3.textContent = "Pick an item first: type part of its name and click it."; return; }
      if (!(qty > 0) || price <= 0n) { n3.textContent = "Quantity needs a whole number above 0 and the price a number of EVE above 0."; return; }
      const total = price * BigInt(qty);
      n3.innerHTML = `Mockup: ${steps((tx) => buyOrderCreate(tx, { entity: "0x11", key: DEMO_KEY, inventory: 81, typeId: pickT, variant: null, priceEach: price, qty, eveCoin: "0x12", durationMs: hours ? hours * H : null }))}. Locks up <b>${eve(total)} EVE</b> for ${qty.toLocaleString()} ${esc(itemName(pickT))} at ${eve(price, 4)} each, ${hours ? `for ${hours / 24} day${hours === 24 ? "" : "s"}` : "until you cancel"}. Keep that storage powered so sellers can deliver.`;
    }
  });
  render();
}
