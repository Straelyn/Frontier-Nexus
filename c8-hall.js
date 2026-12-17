// Market hall, Cycle 8 preview (hall): other pilots trade at a structure from stalls the owner
// hands out, and the owner taxes them EVE Online style:
//   broker fee  - whoever PLACES an order (sell or buy) pays it up front on the order's value;
//   sales tax   - whoever SELLS pays it on every sale (selling to a buy order, or someone buying from their sell order).
// Default 1% each, set by the owner (max 10% each). Instant buyers pay no tax.
// Reads c8Hall(pkg, unit) once our package is live; demo data until then. Every button is a dry run through the
// real builders (c8-tx.js). "View as" switches between visitor / stall holder / owner in the demo.
// Usage: mountC8Hall(el, { prefix, unit })

import { DEMO, emptyPanel } from "./demo.js?v=71821630";
import { C8 } from "./c8-config.js?v=71821630";
import { c8Hall, c8EntityName, c8Pilot } from "./c8-read.js?v=71821630";
import * as TX from "./c8-tx.js?v=71821630";
import { seg, segs } from "./seg.js?v=71821630";
import * as LL from "./longlist.js?v=71821630";
import { holdBox, holdPicks, bindHold, fromHold } from "./c8-panels.js?v=71821630";

const E = 10n ** 9n, H = 3600e3, DAY = 24 * H;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const eve = (base, dp = 2) => { const s = BigInt(base).toString().padStart(10, "0"); const w = s.slice(0, -9), f = s.slice(-9, -9 + dp).replace(/0+$/, ""); return `${Number(w).toLocaleString()}${f ? `.${f}` : ""}`; };
const parseEve = (v) => { const m = /^(\d+)(?:\.(\d+))?$/.exec(String(v).trim()); return m ? BigInt(m[1]) * E + BigInt(((m[2] || "") + "000000000").slice(0, 9)) : -1n; };
const pct = (bps) => `${(bps / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
const cut = (v, bps) => (BigInt(v) * BigInt(bps)) / 10000n;
let NAMES = {}, ICONS = new Set();
const assets = Promise.all([fetch("data/items.json?v=71821630").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=71821630").then((r) => r.json()).catch(() => [])])
  .then(([n, i]) => { NAMES = n; ICONS = new Set(i); });
const itemName = (t) => NAMES[String(t)] || `Item ${t}`;
const icon = (t) => (ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`);
const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 6e4)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
const left = (ms) => { if (!ms) return "no end"; const s = Math.max(0, (ms - Date.now()) / 1000); return s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`; };
const KEY = { character: "0x1", characterCap: "0x2", keyRef: { objectId: "0x3", version: "1", digest: "1" } };
const SHIP = { entity: "0x4", key: { ...KEY, keyRef: { objectId: "0x5", version: "1", digest: "1" } } };
function steps(build) {
  const r = new TX.TxRecorder(); build(r);
  const st = r.steps().map((x) => x.split("::").pop());
  return `one transaction, ${st.length} step${st.length === 1 ? "" : "s"} (${st.filter((x, i) => x !== st[i - 1]).join(" → ")})`;
}

function demoHall() {
  const now = Date.now();
  const o = (id, side, owner, slot, typeId, price, qty, done, ends) => ({ id, side, owner, slot, typeId, priceEach: price, qty, done, ends });
  return {
    demo: true, id: "hall1", where: "QX4|707 · Trade Post", ownerName: "Nyra Vale", payeeName: "Nyra Vale", brokerBps: 100, salesBps: 100,
    income7d: 412n * E,
    stalls: [{ slot: 81, tenant: "Nyra Vale", mine: true, open: 2 }, { slot: 82, tenant: "Ash Corvin", open: 2 }, { slot: 83, tenant: "Mira Sol", open: 3 }, { slot: 84, tenant: "", open: 0 }],
    stock: [[84182, 1240], [84210, 860], [88561, 412]],   // your stall (Nyra Vale, 81)
    orders: [
      o(1, "sell", "Ash Corvin", 82, 84210, 13n * E, 400, 120, now + 5 * DAY),
      o(2, "sell", "Mira Sol", 83, 84210, 135n * E / 10n, 1000, 0, null),
      o(3, "buy", "Mira Sol", 83, 84210, 11n * E, 500, 200, now + 2 * DAY),
      o(4, "sell", "Nyra Vale", 81, 84182, 92n * E / 10n, 600, 50, now + 6 * DAY),
      o(5, "buy", "Ash Corvin", 82, 84182, 85n * E / 10n, 2000, 0, null),
      o(6, "buy", "Nyra Vale", 81, 78516, E / 2n, 10000, 3500, now + 9 * DAY),
      o(7, "sell", "Mira Sol", 83, 88561, 17n * E, 200, 20, now + 20 * H),
    ],
    // recent trades here (from the hall's fill events) and the same items at other halls and shops (their events)
    trades: [
      { ts: now - 40 * 60e3, typeId: 84210, qty: 120, priceEach: 13n * E, buyer: "Kerrigan Vex", seller: "Ash Corvin" },
      { ts: now - 3 * H, typeId: 84210, qty: 200, priceEach: 11n * E, buyer: "Mira Sol", seller: "Oda Brand" },
      { ts: now - 9 * H, typeId: 84182, qty: 50, priceEach: 92n * E / 10n, buyer: "Tal Reyes", seller: "Nyra Vale" },
      { ts: now - 26 * H, typeId: 78516, qty: 3500, priceEach: E / 2n, buyer: "Nyra Vale", seller: "Rook Mallory" },
      { ts: now - 30 * H, typeId: 88561, qty: 20, priceEach: 17n * E, buyer: "Juno Pike", seller: "Mira Sol" },
    ],
    elsewhere: [
      { where: "TJ2|909 · Fuel Exchange", kind: "hall", side: "sell", typeId: 84210, priceEach: 125n * E / 10n, qty: 300 },
      { where: "E.ZQX.7K2 · Venture stall", kind: "shop", side: "sell", typeId: 84210, priceEach: 14n * E, qty: 80 },
      { where: "TJ2|909 · Fuel Exchange", kind: "hall", side: "buy", typeId: 84210, priceEach: 115n * E / 10n, qty: 1000 },
      { where: "ZR8|K30 · Home Repository", kind: "buy order", side: "buy", typeId: 84182, priceEach: 9n * E, qty: 400 },
      { where: "TJ2|909 · Fuel Exchange", kind: "hall", side: "sell", typeId: 84182, priceEach: 88n * E / 10n, qty: 900 },
      { where: "GH3|O50 · Ore dock", kind: "shop", side: "sell", typeId: 78516, priceEach: 55n * E / 100n, qty: 20000 },
    ],
  };
}

export async function mountC8Hall(el, { prefix: p, unit = "" } = {}) {
  const store = `hub:c8hall:${p}`, saved = JSON.parse(localStorage.getItem(store) || "{}");
  el.innerHTML = `<div class="c8"><div class="aa-dim">reading the chain…</div></div>`;
  await assets;
  let hall = null;
  if (C8.ours.market && unit) {
    try {
      hall = await c8Hall(C8.ours.market, unit);
      if (hall) {
        const name = async (a) => (await c8Pilot(a).catch(() => null))?.name || `${a.slice(0, 6)}…`;
        hall.where = await c8EntityName(unit);
        hall.payeeName = await name(hall.payee);
        for (const s of hall.stalls) s.tenant = await name(s.tenant);
        for (const o of hall.orders) o.owner = hall.stalls.find((s) => s.slot === o.slot)?.tenant || await name(o.owner);
      }
    } catch { hall = null; }
  }
  if (!hall) { if (!DEMO) return emptyPanel(el); hall = demoHall(); }
  if (hall.demo) { hall.orders = LL.many(hall.orders, 20, (o, i) => ({ ...o, id: o.id + i * 100, typeId: i % 2 ? o.typeId : o.typeId, owner: i ? `${o.owner === "Nyra Vale" ? "Pilot" : o.owner} ${i}` : o.owner, priceEach: o.priceEach + BigInt(i) * 10n ** 8n }));
    hall.stalls = LL.many(hall.stalls, 15, (s, i) => ({ ...s, slot: s.slot + i * 10, tenant: i && s.tenant ? `${s.tenant} ${i}` : s.tenant, mine: !i && s.mine })); }
  const me = "Nyra Vale";
  let closeAll = false;
  let role = saved.role || "visitor", pick = saved.pick || null, side = "sell", newT = null, confirm = null, note = "", stallNote = "", ownerNote = "", stocking = false;
  const myStall = () => hall.stalls.find((s) => s.tenant === me);
  const items = () => [...new Set(hall.orders.map((o) => o.typeId))].sort((a, b) => itemName(a).localeCompare(itemName(b)));
  function book(t) {
    const rows = hall.orders.filter((o) => o.typeId === t);
    const sells = rows.filter((o) => o.side === "sell").sort((a, b) => (a.priceEach < b.priceEach ? -1 : 1));
    const buys = rows.filter((o) => o.side === "buy").sort((a, b) => (a.priceEach > b.priceEach ? -1 : 1));
    const line = (o, act) => `<tr><td>${(o.qty - o.done).toLocaleString()}</td><td class="num">${eve(o.priceEach, 4)}</td><td>${esc(o.owner)}${o.owner === me ? " <span class=\"aa-dim\">(you)</span>" : ""}</td><td class="aa-dim">${left(o.ends)}</td>
      <td>${o.owner === me ? "" : `<input class="c8-q" data-hq="${o.id}" value="${Math.min(o.qty - o.done, 100)}" inputmode="numeric" size="5"><button data-${act}="${o.id}">${act === "hbuy" ? "Buy" : "Sell"}</button>`}</td></tr>`;
    const S = LL.page(`hall:${p}:sell:${t}`, sells, 10), B = LL.page(`hall:${p}:buy:${t}`, buys, 10);
    const spread = sells[0] && buys[0] ? `Spread: sellers from ${eve(sells[0].priceEach, 4)}, buyers up to ${eve(buys[0].priceEach, 4)} EVE each.` : "";
    return `<div class="c8-book"><div><h4>Sellers <span class="aa-dim">lowest first · you pay no tax</span></h4>
        <table class="c8-sales"><thead><tr><th>Left</th><th>EVE each</th><th>Stall</th><th>Ends</th><th></th></tr></thead><tbody>${S.items.map((o) => line(o, "hbuy")).join("") || `<tr><td colspan="5" class="aa-dim">nobody is selling</td></tr>`}</tbody></table>${S.more}</div>
      <div><h4>Buyers <span class="aa-dim">highest first · you pay ${pct(hall.salesBps)} sales tax</span></h4>
        <table class="c8-sales"><thead><tr><th>Wants</th><th>EVE each</th><th>Stall</th><th>Ends</th><th></th></tr></thead><tbody>${B.items.map((o) => line(o, "hsell")).join("") || `<tr><td colspan="5" class="aa-dim">nobody is buying</td></tr>`}</tbody></table>${B.more}</div></div>
      <div class="aa-dim">${spread}</div>
      <div class="c8-book"><div><h4>Recent trades here <span class="aa-dim">${esc(itemName(t))}</span></h4>
          ${LL.list(`hall:${p}:trades:${t}`, (hall.trades || []).filter((x) => x.typeId === t), { step: 10, empty: "No trades yet.", row: (x) => `<div class="c8-line"><span class="aa-dim">${ago(x.ts)}</span> ${x.qty.toLocaleString()} at <b>${eve(x.priceEach, 4)} EVE</b> <span class="aa-dim">${esc(x.seller)} → ${esc(x.buyer)}</span></div>` })}</div>
        <div><h4>Elsewhere <span class="aa-dim">other halls, shops and buy orders</span></h4>
          ${["sell", "buy"].map((sd) => { const xs = (hall.elsewhere || []).filter((x) => x.typeId === t && x.side === sd).sort((a, b) => (sd === "sell" ? (a.priceEach < b.priceEach ? -1 : 1) : (a.priceEach > b.priceEach ? -1 : 1)));
            return `<div class="aa-dim">${sd === "sell" ? "For sale elsewhere" : "Wanted elsewhere"}</div>${xs.length ? xs.map((x) => `<div class="c8-line"><b>${eve(x.priceEach, 4)} EVE</b> × ${x.qty.toLocaleString()} <span>${esc(x.where)}</span><span class="aa-dim">${x.kind}</span></div>`).join("") : `<div class="aa-dim">· none</div>`}`; }).join("")}</div></div>`;
  }
  function render() {
    localStorage.setItem(store, JSON.stringify({ role, pick }));
    const list = items();
    if (!list.includes(pick)) pick = list[0] ?? null;
    const st = myStall(), mine = hall.orders.filter((o) => o.owner === me);
    el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${hall.demo ? `<span class="aa-demo">DEMO</span> ` : ""}Market hall at <b>${esc(hall.where)}</b>: pilots trade here from stalls the owner hands out.
        Broker fee <b>${pct(hall.brokerBps)}</b> (paid when placing any order) · Sales tax <b>${pct(hall.salesBps)}</b> (paid by the seller on every sale). Taxes go to ${esc(hall.payeeName)}.</div>
      ${hall.demo ? `<div class="c8-row"><span class="aa-dim">Preview as</span>${seg("c8h-role", [["visitor", "Visitor"], ["tenant", "Stall holder"], ["owner", "Owner"]], role)}</div>` : ""}
      ${list.length ? LL.picker(`hall:${p}:items`, list.map((t) => ({ id: t, html: `${icon(t)} ${esc(itemName(t))}`, text: itemName(t) })), pick, { placeholder: "Find an item" }) : `<div class="aa-dim">No orders yet.</div>`}
      ${pick != null ? book(pick) : ""}
      <div class="aa-dim c8-note">${note}</div>
      ${role !== "visitor" && st ? `<div class="c8-sell"><div class="c8-row"><b>Your stall</b><span class="aa-dim">slot ${st.slot} · ${hall.stock.map(([t, n]) => `${n.toLocaleString()} ${esc(itemName(t))}`).join(" · ")}</span><button data-stock="1">Stock from my ship…</button></div>
          ${stocking ? holdBox({ title: "Stock your stall", sub: "from your ship docked here · one signature", ok: "Stock", okAttr: "data-stockok", noAttr: "data-stockno" }) : ""}
          <div class="c8-row">${seg("c8h-side", [["sell", "Sell order"], ["buy", "Buy order"]], side)}
            <label>Item <input class="c8h-item" placeholder="name or type id" size="20" autocomplete="off" value="${newT ? esc(itemName(newT)) : ""}"></label><span class="c8h-sugg c8-row"></span></div>
          <div class="c8-row"><label>Quantity <input class="c8h-qty" value="100" inputmode="numeric" size="7"></label><label>Price each <input class="c8h-price" value="10" inputmode="decimal" size="8"> EVE</label>
            ${seg("c8h-dur", [["24", "1 day"], ["168", "7 days"], ["720", "30 days"], ["0", "No end"]], "168")}<button class="primary" data-place="1">Place order</button></div>
          <div class="aa-dim c8h-fee"></div>
          ${mine.length ? `<div class="aa-dim">Your orders here</div>${LL.list(`hall:${p}:mine`, mine, { textOf: (o) => itemName(o.typeId) + " " + o.side, row: (o) => `<div class="c8-line">${icon(o.typeId)} <b>${o.side === "sell" ? "Selling" : "Buying"}</b> ${(o.qty - o.done).toLocaleString()} × ${esc(itemName(o.typeId))} at ${eve(o.priceEach, 4)} · ${left(o.ends)}
            ${confirm === o.id ? `<span>${o.side === "buy" ? `Cancel and get ${eve(o.priceEach * BigInt(o.qty - o.done))} EVE back (the broker fee stays paid)?` : "Cancel? The broker fee stays paid."}</span><button class="primary" data-cyes="${o.id}">Yes, cancel</button><button data-cno="1">No</button>`
              : `<button data-cancel="${o.id}">Cancel</button>`}</div>` })}` : ""}
          <div class="aa-dim c8-note">${stallNote}</div></div>`
        : role === "tenant" ? `<div class="aa-dim">You don't have a stall here. Ask the owner for one.</div>` : ""}
      ${role === "owner" ? `<div class="c8-sell"><div class="c8-row"><b>Owner: taxes and stalls</b><span class="aa-dim">collected in the last 7 days: ${eve(hall.income7d || 0n)} EVE</span></div>
          <div class="c8-row"><label>Broker fee <input class="c8h-broker" value="${hall.brokerBps / 100}" inputmode="decimal" size="4"> %</label><label>Sales tax <input class="c8h-sales" value="${hall.salesBps / 100}" inputmode="decimal" size="4"> %</label>
            <label>Pay taxes to <input class="c8h-payee" value="${esc(hall.payeeName)}" size="14"></label><button class="primary" data-tax="1">Save taxes</button><span class="aa-dim">0 – 10% each; default 1%</span></div>
          <div class="c8-row"><span>${hall.orders.length.toLocaleString()} open order${hall.orders.length === 1 ? "" : "s"} in the hall</span>
            ${closeAll ? `<span>Close every order? Buy orders get their unspent EVE back; sell orders' stock stays in the stalls. Broker fees stay paid.</span><button class="primary" data-closeyes="1">Yes, close all</button><button data-closeno="1">No</button>`
              : `<button data-closeall="1" ${hall.orders.length ? "" : "disabled"}>Close all orders</button>`}</div>
          ${LL.list(`hall:${p}:stalls`, hall.stalls, { textOf: (s) => `slot ${s.slot} ${s.tenant || "empty"}`, placeholder: "Find a stall or pilot", wrap: (h) => `<div class="c8-items">${h}</div>`, row: (s) => `<div class="c8-line">Slot ${s.slot} · ${s.tenant ? `<b>${esc(s.tenant)}</b> · ${s.open} open order${s.open === 1 ? "" : "s"}` : `<span class="aa-dim">empty</span>`}
            <input class="c8-q" data-tenant="${s.slot}" placeholder="pilot" size="10"><button data-assign="${s.slot}" ${s.open ? "disabled title=\"has open orders\"" : ""}>${s.tenant ? "Hand over" : "Assign"}</button></div>` })}
          <div class="aa-dim c8-note">${ownerNote}</div></div>` : ""}</div>`;
    fee();
  }
  function fee() {
    const box = el.querySelector(".c8h-fee");
    if (!box) return;
    const qty = parseInt(el.querySelector(".c8h-qty").value, 10), price = parseEve(el.querySelector(".c8h-price").value);
    if (!(qty > 0) || price <= 0n) { box.textContent = ""; return; }
    const value = price * BigInt(qty), f = cut(value, hall.brokerBps), s = cut(value, hall.salesBps);
    box.innerHTML = side === "sell"
      ? `Order value ${eve(value)} EVE · broker fee now <b>${eve(f)} EVE</b> · if it all sells you get ${eve(value - s)} EVE after ${pct(hall.salesBps)} sales tax.`
      : `Order value ${eve(value)} EVE, locked up until filled · broker fee now <b>${eve(f)} EVE</b> · total now ${eve(value + f)} EVE. Sellers pay the sales tax.`;
  }
  el.addEventListener("input", (e) => {
    const t = e.target;
    if (t.classList.contains("c8h-role")) { role = t.value; note = stallNote = ownerNote = ""; render(); }
    else if (t.classList.contains("c8h-side")) { side = t.value; fee(); }
    else if (t.classList.contains("c8h-qty") || t.classList.contains("c8h-price")) fee();
    else if (t.classList.contains("c8h-item")) {
      const v = t.value.trim().toLowerCase();
      newT = /^\d+$/.test(v) && NAMES[v] ? Number(v) : null;
      const pool = side === "sell" ? hall.stock.map(([x]) => [String(x), itemName(x)]) : Object.entries(NAMES);
      const hits = v.length < 2 && side !== "sell" ? [] : pool.filter(([, n]) => n.toLowerCase().includes(v)).slice(0, 8);
      el.querySelector(".c8h-sugg").innerHTML = hits.map(([x, n]) => `<button type="button" data-newt="${x}">${esc(n)}</button>`).join("");
    }
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, order = (id) => hall.orders.find((o) => o.id === +id);
    const qtyOf = (id) => parseInt(el.querySelector(`[data-hq="${id}"]`).value, 10);
    if (d.pick) { pick = +d.pick; note = ""; render(); }
    else if (d.hbuy) {
      const o = order(d.hbuy), n = qtyOf(d.hbuy);
      if (!(n > 0) || n > o.qty - o.done) { note = `Buy 1 to ${(o.qty - o.done).toLocaleString()}.`; render(); return; }
      note = `Mockup: dock here, then ${steps((tx) => TX.hallBuy(tx, { hall: "0x19", entity: "0x11", order: o.id, typeId: o.typeId, qty: n, eveCoin: "0x12", ship: SHIP }))}. You pay ${eve(o.priceEach * BigInt(n))} EVE (no tax for buyers) and get ${n.toLocaleString()} ${esc(itemName(o.typeId))} in your ship; ${esc(o.owner)} gets ${eve(o.priceEach * BigInt(n) - cut(o.priceEach * BigInt(n), hall.salesBps))} after the ${pct(hall.salesBps)} sales tax.`;
      render();
    } else if (d.hsell) {
      const o = order(d.hsell), n = qtyOf(d.hsell);
      if (!(n > 0) || n > o.qty - o.done) { note = `Sell 1 to ${(o.qty - o.done).toLocaleString()}.`; render(); return; }
      const gross = o.priceEach * BigInt(n), tax = cut(gross, hall.salesBps);
      note = `Mockup: dock here, then ${steps((tx) => TX.hallSell(tx, { hall: "0x19", entity: "0x11", order: o.id, typeId: o.typeId, qty: n, ship: SHIP, seller: "0x99" }))}. ${n.toLocaleString()} ${esc(itemName(o.typeId))} go from your ship into ${esc(o.owner)}'s stall; you get <b>${eve(gross - tax)} EVE</b> (${eve(gross)} minus ${eve(tax)} sales tax).`;
      render();
    } else if (d.newt) { newT = +d.newt; el.querySelector(".c8h-item").value = itemName(newT); el.querySelector(".c8h-sugg").innerHTML = ""; }
    else if (d.stock) { stocking = true; stallNote = ""; render(); el.querySelector("[data-hold]")?.focus(); }
    else if (d.stockno) { stocking = false; render(); }
    else if (d.stockok) {
      const r = holdPicks(el);
      if (r.bad) { stallNote = r.bad; render(); return; }
      fromHold(r.picks);
      for (const m of r.picks) { const there = hall.stock.find(([x]) => x === m.typeId); if (there) there[1] += m.qty; else hall.stock.push([m.typeId, m.qty]); }
      stallNote = `Mockup: ${steps((tx) => r.picks.forEach((m) => TX.hallStock(tx, { hall: "0x19", entity: "0x11", slot: myStall().slot, typeId: m.typeId, qty: m.qty, ship: SHIP })))}. In your stall now, ready to sell: ${r.picks.map((m) => `${m.qty.toLocaleString()} ${esc(itemName(m.typeId))}`).join(", ")}.`;
      stocking = false; render();
    }
    else if (d.place) {
      const qty = parseInt(el.querySelector(".c8h-qty").value, 10), price = parseEve(el.querySelector(".c8h-price").value), hours = +el.querySelector(".c8h-dur").value;
      if (!newT) { stallNote = "Pick an item first."; render(); return; }
      if (!(qty > 0) || price <= 0n) { stallNote = "Quantity needs a whole number above 0 and the price a number of EVE above 0."; render(); return; }
      if (side === "sell") { const have = hall.stock.find(([t]) => t === newT)?.[1] || 0; if (qty > have) { stallNote = `Your stall has ${have.toLocaleString()} ${esc(itemName(newT))}. Stock it first, or sell less.`; render(); return; } }
      const value = price * BigInt(qty), f = cut(value, hall.brokerBps);
      stallNote = `Mockup: ${steps((tx) => TX.hallPlace(tx, { hall: "0x19", side, slot: myStall().slot, typeId: newT, priceEach: price, qty, eveCoin: "0x12", durationMs: hours ? hours * H : null }))}: ${side === "sell" ? "sell" : "buy"} order for ${qty.toLocaleString()} ${esc(itemName(newT))} at ${eve(price, 4)} each. You pay ${eve(f)} EVE broker fee now${side === "buy" ? ` plus ${eve(value)} EVE into escrow` : ""}.`;
      render();
    } else if (d.closeall) { closeAll = true; render(); }
    else if (d.closeno) { closeAll = false; render(); }
    else if (d.closeyes) {
      const ids = hall.orders.map((o) => o.id); hall.orders = []; hall.stalls.forEach((s) => (s.open = 0)); closeAll = false;
      ownerNote = `Closed ${ids.length.toLocaleString()} orders. Mockup: ${steps((tx) => TX.hallOwnerClose(tx, { hall: "0x19", entity: "0x11", key: KEY, orders: ids.slice(0, 3) }))}${ids.length > 3 ? `, with owner_close repeated for each of the ${ids.length} orders (the real hub splits very long lists over a few signatures)` : ""}.`;
      render();
    } else if (d.cancel) { confirm = +d.cancel; render(); }
    else if (d.cno) { confirm = null; render(); }
    else if (d.cyes) {
      const o = order(d.cyes); confirm = null;
      stallNote = `Mockup: ${steps((tx) => TX.hallCancel(tx, { hall: "0x19", order: o.id }))}. ${o.side === "buy" ? `${eve(o.priceEach * BigInt(o.qty - o.done))} EVE comes back to your wallet.` : "Your stock stays in your stall."} The broker fee isn't refunded.`;
      render();
    } else if (d.tax) {
      const bf = Number(el.querySelector(".c8h-broker").value), st = Number(el.querySelector(".c8h-sales").value);
      if (!(bf >= 0 && bf <= 10 && st >= 0 && st <= 10)) { ownerNote = "Each tax is 0 to 10%."; render(); return; }
      const bb = Math.round(bf * 100), sb = Math.round(st * 100);
      ownerNote = `Mockup: ${steps((tx) => TX.hallSetTax(tx, { hall: "0x19", entity: "0x11", key: KEY, payee: "0x99", brokerBps: bb, salesBps: sb }))}. From now on: broker fee ${pct(bb)}, sales tax ${pct(sb)}. Fees already paid stay as they were.`;
      hall.brokerBps = bb; hall.salesBps = sb; render();
    } else if (d.assign) {
      const who = el.querySelector(`[data-tenant="${d.assign}"]`).value.trim();
      if (!who) { ownerNote = "Type the pilot's name first."; render(); return; }
      ownerNote = `Mockup: ${steps((tx) => TX.hallSetStall(tx, { hall: "0x19", entity: "0x11", key: KEY, slot: +d.assign, tenant: "0x20" }))}: slot ${d.assign} becomes <b>${esc(who)}</b>'s stall. The first time a slot is used it also gets its two hall actions.`;
      hall.stalls.find((s) => s.slot === +d.assign).tenant = who; render();
    }
  });
  LL.bind(el, () => render());
  bindHold(el);
  segs(el);   // once: it listens on el, which outlives every render
  render();
}
