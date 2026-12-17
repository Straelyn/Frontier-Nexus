// Service lots, Cycle 8 preview (service_auction): >_GAVEL's HANDOVER lots, for what the chain can't
// lock up (hauls, escorts, build jobs, a ship handed over in space). The winning bid waits in the lot until the
// buyer confirms delivery; the seller can refund; if they disagree the house admin pays one side or the other.
// "Preview as" Bidder / Seller / House admin in the demo. Every button builds the real transaction (c8-tx.js), dry run.
// Usage: mountC8Service(el, { prefix })

import { DEMO, emptyPanel } from "./demo.js?v=b5bae72a";
import * as TX from "./c8-tx.js?v=b5bae72a";
import * as LL from "./longlist.js?v=b5bae72a";
import { setCount } from "./tab-counts.js?v=b5bae72a";
import { seg, segs } from "./seg.js?v=b5bae72a";
import { dry, A, assets, icon, itemName, esc } from "./c8-panels.js?v=b5bae72a";

const E = 1e9, H = 36e5;
const HOUSE = A(0x601);
const eve = (n) => `${(+n).toLocaleString(undefined, { maximumFractionDigits: 2 })} EVE`;
const left = (ms) => { const s = Math.max(0, (ms - Date.now()) / 1000); return s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`; };
const minBid = (l) => (l.top ? Math.ceil(l.top * 1.05 * 100) / 100 : l.reserve);
const HULLS = [[0, "Nothing"], [96050, ""], [97511, ""]];

function demo() {
  const now = Date.now();
  const l = (id, seller, title, about, reserve, buyNow, ends, top, topName, bids, state = "open") => ({ id: A(0x700 + id), seller, title, about, reserve, buyNow, ends: now + ends, top, topName, bids, state });
  const lots = [
    l(1, "Ash Corvin", "Haul 20,000 m³ from ZR8|K30 to TJ2|909", 0, 100, 400, 5 * H, 160, "Kerrigan Vex", 3),
    l(2, "Mira Sol", "Escort through QX4|707 (2 hours, 2 ships)", 0, 60, null, 26 * H, 0, "", 0),
    l(3, "Oda Brand", "Reiver, fitted, handed over at E.ZQX.7K2", 96050, 900, 1500, 50 * 60e3, 1100, "Nyra Vale", 6),
    l(4, "Nyra Vale", "Build a Mini Gate kit from your materials", 0, 250, null, 3 * 24 * H, 260, "Tal Reyes", 1),
    l(5, "Rook Mallory", "LAI hull delivered to your dock", 97511, 400, null, -2 * H, 520, "Nyra Vale", 4, "awaiting"),
    l(6, "Nyra Vale", "Haul 8,000 m³ of fuel to KD7|303", 0, 80, null, -20 * H, 95, "Juno Pike", 2, "awaiting"),
    l(7, "Kerrigan Vex", "Escort to the Feral belts", 0, 50, null, -3 * 24 * H, 75, "Mira Sol", 2, "awaiting"),
  ];
  return { house: { name: "Service house", admin: "Nyra Vale", fee: 5, paused: false }, lots: LL.many(lots, 6, (x, i) => ({ ...x, id: i ? `${x.id}-${i}` : x.id, title: i ? `${x.title} (${i})` : x.title })) };
}

/** Tab count: service lots still taking bids. */
const bidding = (lots) => lots.filter((l) => l.state === "open" && l.ends > Date.now()).length;
export const serviceCount = () => (DEMO ? bidding(demo().lots) : 0);

export async function mountC8Service(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el, "No service lots on chain yet.");
  await assets;
  const S = demo(), me = "Nyra Vale";
  let as = "bidder", note = "", confirmDown = "", listing = false;
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const find = (id) => S.lots.find((x) => x.id === id);

  function lotRow(l) {
    const ended = Date.now() >= l.ends, mineSell = l.seller === me, mineBuy = l.topName === me;
    let act = "";
    if (l.state === "open" && !ended && as !== "admin" && !mineSell) act = `<input class="c8-q" data-amt="${l.id}" value="${minBid(l)}" inputmode="decimal" size="7"><button class="primary" data-bid="${l.id}">Bid</button>`;
    else if (l.state === "open" && !ended && mineSell && as === "seller" && !l.bids) act = `<button data-cancel="${l.id}">Take down</button>`;
    else if (l.state === "open" && ended) act = `<button data-settle="${l.id}">Settle</button>`;
    if (as === "admin" && l.state === "open") act += confirmDown === l.id ? `<span>Take it down${l.top ? ` and refund ${esc(l.topName)}'s ${eve(l.top)}` : ""}?</span><button class="primary" data-down="${l.id}">Yes, take it down</button><button data-askdown="">No</button>` : `<button data-askdown="${l.id}">Take down</button>`;
    const status = l.state === "awaiting" ? chip("warn", "waiting for handover") : l.state === "paid" ? chip("good", "paid") : l.state === "refunded" ? chip("", "refunded") : ended ? chip("warn", "ended, waiting to be settled") : "";
    return `<div class="aa-card c8-svc">${l.about ? `<div class="aa-img">${icon(l.about)}</div>` : `<div class="aa-img"><span class="aa-noimg">⛭</span></div>`}
      <div class="aa-main"><div class="aa-name">${esc(l.title)} ${status}</div>
        <div class="aa-dim">by <b>${esc(l.seller)}</b>${l.about ? ` · about: ${esc(itemName(l.about))}` : ""} · the winning bid waits in the lot until the buyer confirms delivery</div>
        ${l.state === "awaiting" ? handover(l, mineSell, mineBuy) : ""}</div>
      <div class="aa-num"><div class="aa-price">${eve(l.top || l.reserve)}</div><div class="aa-dim">${l.bids ? `${l.bids} bid${l.bids === 1 ? "" : "s"} · top: <b>${esc(l.topName)}</b>` : "reserve, no bids yet"}</div>
        ${l.buyNow ? `<div class="aa-dim">buy now ${eve(l.buyNow)}</div>` : ""}${l.state === "open" ? `<div class="aa-left">${ended ? "ended" : left(l.ends)}</div>` : ""}
        <div class="aa-bid">${act}</div></div></div>`;
  }
  function handover(l, mineSell, mineBuy) {
    if (as === "admin") return `<div class="c8-row"><span>${eve(l.top)} from <b>${esc(l.topName)}</b> waits.</span><button class="primary" data-resolve="${l.id}:1">Pay seller</button><button data-resolve="${l.id}:0">Refund buyer</button></div>`;
    if (as === "bidder" && mineBuy) return `<div class="c8-row"><span>You won it. Once ${esc(l.seller)} has delivered:</span><button class="primary" data-confirm="${l.id}">Confirm delivery</button>
      <span class="aa-dim">Not delivered? Ask the seller to refund, or the house admin (${esc(S.house.admin)}) to settle it.</span></div>`;
    if (as === "seller" && mineSell) return `<div class="c8-row"><span>Deliver to <b>${esc(l.topName)}</b>; they confirm and you're paid ${eve(l.top * (1 - S.house.fee / 100))}.</span><button data-refund="${l.id}">Refund buyer</button></div>`;
    return "";
  }

  function render() {
    setCount("Auction", "service", bidding(S.lots));
    const vis = (l) => (as === "seller" ? l.seller === me : as === "bidder" ? l.state === "open" || l.topName === me : true);
    const open = S.lots.filter((l) => l.state === "open" && vis(l)), waiting = S.lots.filter((l) => l.state === "awaiting" && (as === "admin" || l.seller === me || l.topName === me));
    const done = S.lots.filter((l) => ["paid", "refunded"].includes(l.state) && (as === "admin" || l.seller === me || l.topName === me));
    el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> <span class="aa-demo">DEMO</span> Service lots: hauls, escorts, build jobs, a ship handed over in space. Bids work like item auctions; the winning bid waits in the lot until the buyer confirms delivery. House fee ${S.house.fee}% (to ${esc(S.house.admin)}, who settles disputes).</div>
      <div class="c8-row"><span class="aa-dim">Preview as</span>${[["bidder", "Bidder"], ["seller", "Seller"], ["admin", "House admin"]].map(([k, l]) => `<button data-as="${k}" class="${as === k ? "on" : ""}">${l}</button>`).join("")}</div>
      ${S.house.paused ? `<div class="nd-alert"><span>The house is paused: no new lots.</span></div>` : ""}
      <div class="aa-dim c8-note">${note}</div>
      ${waiting.length ? `<h4 class="tu-h">${as === "admin" ? "Handovers waiting (settle disputes here)" : "Waiting for handover"}</h4>${LL.list(`svc:${p}:wait`, waiting.sort((a, b) => a.ends - b.ends), { row: lotRow, wrap: (h) => `<div class="aa-list">${h}</div>`, boxed: false })}` : as === "admin" ? `<div class="aa-dim">No handovers waiting. If a buyer and seller disagree, settle it here.</div>` : ""}
      <h4 class="tu-h">${as === "seller" ? "Your open lots" : "Open lots"}</h4>
      ${LL.list(`svc:${p}:open`, open.sort((a, b) => a.ends - b.ends), { row: lotRow, textOf: (l) => `${l.title} ${l.seller}`, placeholder: "Find a lot", empty: "No open lots.", wrap: (h) => `<div class="aa-list">${h}</div>`, boxed: false })}
      ${done.length ? `<h4 class="tu-h">Finished</h4>${LL.list(`svc:${p}:done`, done, { row: (l) => `<div class="c8-line">${esc(l.title)} <span class="aa-dim">${l.state === "paid" ? `paid ${esc(l.seller)} ${eve(l.top * (1 - S.house.fee / 100))}` : `refunded ${esc(l.topName)} ${eve(l.top)}`}</span></div>` })}` : ""}
      ${as === "seller" && !S.house.paused ? (listing ? listForm() : `<div><button class="primary" data-listing="1">Put a service up for auction</button></div>`) : ""}
      ${as === "admin" ? `<div class="c8-sell"><b>House admin</b>
        <div class="c8-row"><label>Fee on sales, % (0 to 10) <input class="bt-in svc-fee" value="${S.house.fee}" size="4"></label><button data-fee="1">Set fee</button>
          <button data-pause="1">${S.house.paused ? "Reopen the house" : "Pause the house"}</button></div>
        <div class="c8-row"><input class="bt-in svc-to" placeholder="wallet address 0x…" size="34"><button data-hand="1">Hand the house to another wallet</button></div></div>` : ""}</div>`;
  }
  function listForm() {
    return `<div class="c8-sell"><div class="c8-row"><label>Title <input class="bt-in svc-title" size="40" maxlength="120" placeholder="What you'll do or hand over"></label></div>
      <div class="c8-row"><span class="aa-dim">What is it about (optional, for the picture)</span>${seg("svc-about", HULLS.map(([t, n]) => [String(t), t ? itemName(t) : n]), "0")}</div>
      <div class="c8-row"><label>Start price (EVE) <input class="bt-in svc-reserve" value="100" size="7"></label><label>Buy now (optional) <input class="bt-in svc-bn" size="7"></label>
        <span class="aa-dim">Runs for</span>${seg("svc-dur", [["1", "1 hour"], ["6", "6 hours"], ["24", "1 day"], ["72", "3 days"], ["168", "7 days"]], "24")}</div>
      <div class="c8-row"><button class="primary" data-list="1">List it</button><button data-listing="">Cancel</button></div></div>`;
  }

  segs(el);
  LL.bind(el, render);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, v = (c) => el.querySelector(`.${c}`)?.value?.trim() ?? "";
    note = "";
    if (d.as) { as = d.as; confirmDown = ""; listing = false; }
    else if (d.bid) {
      const l = find(d.bid), amt = parseFloat(el.querySelector(`[data-amt="${d.bid}"]`).value);
      if (!(amt >= minBid(l))) note = `The lowest bid now is ${eve(minBid(l))}.`;
      else { const prev = l.topName; l.top = amt; l.topName = me; l.bids++; if (l.buyNow && amt >= l.buyNow) l.ends = Date.now();
        note = dry((tx) => TX.serviceBid(tx, { lot: l.id, amount: BigInt(Math.round(amt * E)), eveCoin: A(0x12) }), `Bid ${eve(amt)} on <b>${esc(l.title)}</b>${prev && prev !== me ? `; ${esc(prev)}'s bid went straight back to them` : ""}.`); }
    }
    else if (d.settle) { const l = find(d.settle); l.state = l.top ? "awaiting" : "closed"; note = dry((tx) => TX.serviceSettle(tx, { lot: l.id }), l.top ? "Settled: the winning bid waits for the handover." : "Settled: no bids, the lot is closed."); }
    else if (d.confirm) { const l = find(d.confirm); l.state = "paid"; note = dry((tx) => TX.serviceConfirm(tx, { house: HOUSE, lot: l.id }), `Confirmed: ${esc(l.seller)} gets ${eve(l.top * (1 - S.house.fee / 100))} (${S.house.fee}% house fee).`); }
    else if (d.refund) { const l = find(d.refund); l.state = "refunded"; note = dry((tx) => TX.serviceRefundBuyer(tx, { lot: l.id }), `Refunded ${esc(l.topName)}'s ${eve(l.top)}.`); }
    else if (d.resolve) { const [id, s] = d.resolve.split(":"), l = find(id); l.state = s === "1" ? "paid" : "refunded";
      note = dry((tx) => TX.serviceResolve(tx, { house: HOUSE, lot: l.id, toSeller: s === "1" }), s === "1" ? `Paid ${esc(l.seller)}.` : `Refunded ${esc(l.topName)}.`); }
    else if (d.cancel) { const l = find(d.cancel); l.state = "closed"; note = dry((tx) => TX.serviceCancel(tx, { lot: l.id }), "Lot taken down."); }
    else if (d.askdown !== undefined) confirmDown = d.askdown;
    else if (d.down) { const l = find(d.down); l.state = l.top ? "refunded" : "closed"; confirmDown = ""; note = dry((tx) => TX.serviceAdminCancel(tx, { house: HOUSE, lot: l.id }), `Taken down${l.top ? `; ${esc(l.topName)} got ${eve(l.top)} back` : ""}.`); }
    else if (d.listing !== undefined) listing = !!d.listing;
    else if (d.list) {
      const title = v("svc-title"), reserve = parseFloat(v("svc-reserve")), bn = v("svc-bn") ? parseFloat(v("svc-bn")) : null, hours = +v("svc-dur"), about = +v("svc-about");
      if (!title) note = "Give it a title.";
      else if (!(reserve > 0)) note = "Set a start price.";
      else if (bn != null && !(bn >= reserve)) note = "Buy now has to be at least the start price.";
      else { S.lots.push({ id: A(0x7f0 + S.lots.length), seller: me, title, about, reserve, buyNow: bn, ends: Date.now() + hours * H, top: 0, topName: "", bids: 0, state: "open" }); listing = false;
        note = dry((tx) => TX.serviceCreate(tx, { house: HOUSE, title, aboutType: about, reserve: BigInt(Math.round(reserve * E)), buyNow: bn ? BigInt(Math.round(bn * E)) : null, durationMs: hours * H }), `Listed <b>${esc(title)}</b>.`); }
    }
    else if (d.fee) { const f = parseFloat(v("svc-fee")); if (f >= 0 && f <= 10) { S.house.fee = f; note = dry((tx) => TX.serviceHouseAdmin(tx, { house: HOUSE, fee: Math.round(f * 100) }), `Fee set to ${f}% (new lots use it).`); } else note = "The fee is 0 to 10%."; }
    else if (d.pause) { S.house.paused = !S.house.paused; note = dry((tx) => TX.serviceHouseAdmin(tx, { house: HOUSE, paused: S.house.paused }), S.house.paused ? "House paused: no new lots." : "House reopened."); }
    else if (d.hand) { const to = v("svc-to"); note = /^0x[0-9a-f]{64}$/i.test(to) ? dry((tx) => TX.serviceHouseAdmin(tx, { house: HOUSE, to }), "The house goes to that wallet; you lose admin here.") : "Paste a full wallet address (0x and 64 characters)."; }
    else return;
    render();
  });
  render();
}
