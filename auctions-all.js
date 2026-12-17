// "All auctions": every running lot from every unit's auction house, in one list (both hubs).
// Reads the public chain: each house announces itself with HouseOpened, its lots live in a table on the house.
// Bidding works from anywhere (the contract checks the bidder's wallet and character, not where they are); an ITEM
// lot's items land in the winner's own slot in the unit that ran it, so the card says where to collect. A HANDOVER
// lot (ships, services) only holds the EVE until the buyer confirms delivery.
// The chain keeps a unit's location as a hash, so the system comes from the unit's NAME when it reads like one
// (e.g. "QX4|707 auctions") or carries an 8-digit system id; then the card offers a route.
// Mockup: the bid box shows the minimum next bid; the real hub signs house::bid with the EVE wallet.
// Usage: mountAllAuctions(el, { pkg, auctionSite, onRoute(systemText) })

const GQL = "https://graphql.testnet.sui.io/graphql";
const ITEM = 0, OPEN = 0, STEP_BPS = 500n;
const gql = (query, variables) => fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) })
  .then((r) => r.json()).then((r) => { if (r.errors?.length) throw new Error(r.errors[0].message); return r.data; });
const eve = (base, dp = 2) => { const s = BigInt(base).toString().padStart(10, "0"); const w = s.slice(0, -9), f = s.slice(-9, -9 + dp).replace(/0+$/, ""); return `${Number(w).toLocaleString()}${f ? `.${f}` : ""}`; };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const minNext = (l) => (l.bids === 0 ? l.start : l.top + ((l.top * STEP_BPS) / 10000n || 1n));   // house::min_raise
const SYSTEM_RE = /\b(\d{8})\b|\b([A-Z0-9]{1,4}(?:[|.\-][A-Z0-9]{1,4}){1,2})\b/;
const systemIn = (name) => { const m = SYSTEM_RE.exec(String(name || "").toUpperCase()); return m ? m[1] || m[2] : null; };
function left(ms) {
  const s = Math.max(0, Math.floor((ms - Date.now()) / 1000));
  if (!s) return "ended";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}

const nameCache = new Map();
export function walletName(addr) {   // character names over wallets, always
  if (!nameCache.has(addr)) nameCache.set(addr, (async () => {
    const d = await gql(`query($o:SuiAddress!){address(address:$o){objects(first:20){nodes{contents{type{repr} json}}}}}`, { o: addr });
    const cid = d.address?.objects.nodes.find((n) => n.contents?.type.repr.endsWith("::character::PlayerProfile"))?.contents.json.character_id;
    if (!cid) return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
    const c = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}}}`, { id: cid });
    return c.object?.asMoveObject?.contents.json?.metadata?.name || `${addr.slice(0, 6)}…`;
  })().catch(() => `${addr.slice(0, 6)}…`));
  return nameCache.get(addr);
}
async function objJson(id) {
  const d = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}}}`, { id });
  return d.object?.asMoveObject?.contents.json ?? null;
}
async function houses(pkg) {
  const out = [];
  let before = null;
  for (let p = 0; p < 20; p++) {
    const d = await gql(`query($t:String!,$b:String){events(last:50,before:$b,filter:{type:$t}){pageInfo{hasPreviousPage startCursor} nodes{contents{json}}}}`,
      { t: `${pkg}::house::HouseOpened`, b: before });
    out.push(...d.events.nodes.map((n) => n.contents.json));
    if (!d.events.pageInfo.hasPreviousPage) break;
    before = d.events.pageInfo.startCursor;
  }
  const newest = new Map();   // a unit's newest house wins
  for (const h of out) newest.set(h.su_id, h.house_id);
  return [...newest.entries()].map(([su, id]) => ({ su, id }));
}
async function lotsOf(h) {
  const j = await objJson(h.id);
  if (!j || j.paused) return [];
  const unit = await objJson(h.su).catch(() => null);
  const unitName = unit?.metadata?.name || "Auction unit";
  const tableId = j.lots?.id;
  const out = [];
  let after = null;
  do {
    const d = await gql(`query($t:SuiAddress!,$a:String){address(address:$t){dynamicFields(first:50,after:$a){pageInfo{hasNextPage endCursor}
      nodes{name{json} value{... on MoveValue{json}}}}}}`, { t: tableId, a: after });
    const df = d.address?.dynamicFields;
    if (!df) break;
    for (const n of df.nodes) {
      const v = n.value?.json;
      if (!v || +v.state !== OPEN) continue;
      out.push({ house: h.id, su: h.su, unitName, online: unit?.status?.status?.["@variant"] === "ONLINE", lot: +n.name.json,
        seller: v.seller, kind: +v.kind, typeId: +v.type_id, qty: +v.quantity, title: v.title || "",
        start: BigInt(v.start_price), reserve: BigInt(v.reserve), buyNow: BigInt(v.buy_now), ends: +v.ends_at_ms,
        bids: +v.bids, top: BigInt(v.top_bid) });
    }
    after = df.pageInfo.hasNextPage ? df.pageInfo.endCursor : null;
  } while (after);
  return out;
}

function demoLots() {   // shown only while no auction house exists on chain
  const now = Date.now(), E = 10n ** 9n, H = 3600e3;
  return [
    { unitName: "QX4|707 · Trade Post", seller: "Demo Pilot A", kind: ITEM, typeId: 84182, qty: 500, title: "", start: 400n * E, reserve: 0n, buyNow: 900n * E, ends: now + 2.4 * H, bids: 3, top: 520n * E },
    { unitName: "WY6|L40 Market", seller: "Demo Pilot B", kind: ITEM, typeId: 98308, qty: 2, title: "", start: 250n * E, reserve: 300n * E, buyNow: 0n, ends: now + 0.3 * H, bids: 1, top: 260n * E },
    { unitName: "Home Repository", seller: "Demo Pilot C", kind: ITEM, typeId: 83818, qty: 14, title: "", start: 120n * E, reserve: 0n, buyNow: 0n, ends: now + 26 * H, bids: 0, top: 0n },
    { unitName: "30019772 depot", seller: "Demo Pilot D", kind: 1, typeId: 0, qty: 0, title: "Reiver hull, fitted for mining", start: 2000n * E, reserve: 2500n * E, buyNow: 4000n * E, ends: now + 50 * H, bids: 2, top: 2300n * E },
    { unitName: "Fuel Exchange", seller: "Demo Pilot E", kind: ITEM, typeId: 78516, qty: 3000, title: "", start: 900n * E, reserve: 0n, buyNow: 1500n * E, ends: now + 5.5 * H, bids: 5, top: 1180n * E },
  ].map((l, i) => ({ ...l, demo: true, lot: i + 1, house: "demo", su: "demo", online: true }));
}

import { DEMO, emptyPanel } from "./demo.js?v=390b5477";
import { seg, segs } from "./seg.js?v=390b5477";

export async function mountAllAuctions(el, { pkg, auctionSite = "", onRoute } = {}) {
  el.innerHTML = `<div class="aa"><div class="aa-bar">
      <input class="aa-q" placeholder="search item, unit or seller">
      ${seg("aa-kind", [["all", "All lots"], ["item", "Items"], ["handover", "Ships &amp; services"]], "all")}
      ${seg("aa-sort", [["end", "Ending soonest"], ["new", "Newest"], ["low", "Price: low to high"], ["high", "Price: high to low"]], "end")}
      <span class="aa-dim aa-count">reading the chain…</span></div>
    <div class="aa-list"></div></div>`;
  const $ = (s) => el.querySelector(s);
  segs(el);
  const [names, icons] = await Promise.all([fetch("data/items.json?v=390b5477").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=390b5477").then((r) => r.json()).catch(() => [])]);
  const hasIcon = new Set(icons);

  let lots = [], demo = false;
  try {
    const hs = pkg ? await houses(pkg) : [];
    lots = (await Promise.all(hs.map((h) => lotsOf(h).catch(() => [])))).flat();
    await Promise.all(lots.map(async (l) => { l.seller = await walletName(l.seller); }));
  } catch { /* chain unreachable: fall through to the demo */ }
  if (!lots.length) { if (!DEMO) { el.innerHTML = `<div class="aa"><div class="aa-dim">No auctions running.</div></div>`; return; } lots = demoLots(); demo = true; }

  const price = (l) => (l.bids ? l.top : l.start);
  function render() {
    const q = $(".aa-q").value.trim().toLowerCase(), kind = $(".aa-kind").value, sort = $(".aa-sort").value;
    const shown = lots.filter((l) => (kind === "all" || (kind === "item") === (l.kind === ITEM)) &&
      (!q || [l.title, names[l.typeId], l.unitName, l.seller].some((s) => String(s || "").toLowerCase().includes(q))))
      .sort((a, b) => sort === "end" ? a.ends - b.ends : sort === "new" ? b.lot - a.lot : sort === "low" ? (price(a) < price(b) ? -1 : 1) : (price(a) > price(b) ? -1 : 1));
    const units = new Set(lots.map((l) => (l.demo ? l.unitName : l.su))).size;
    $(".aa-count").innerHTML = `${demo ? `<span class="aa-demo">DEMO</span> no auction houses on chain yet · ` : ""}${shown.length} of ${lots.length} lots · ${units} unit${units === 1 ? "" : "s"}`;
    $(".aa-list").innerHTML = shown.map((l, k) => {
      const item = l.kind === ITEM, what = item ? `${names[l.typeId] || `Item ${l.typeId}`}` : l.title || "Handover lot";
      const sys = systemIn(l.unitName);
      const img = item && hasIcon.has(l.typeId) ? `<img src="icons/${l.typeId}.png" alt="" draggable="false">` : `<span class="aa-noimg">${item ? "?" : "⇄"}</span>`;
      return `<div class="aa-card" data-k="${k}">
        <div class="aa-img">${img}${item ? `<span class="qty">${l.qty.toLocaleString()}</span>` : ""}</div>
        <div class="aa-main"><div class="aa-name">${esc(what)}</div>
          <div class="aa-dim">${esc(l.unitName)}${l.online ? "" : " · unit offline"} · by <b>${esc(l.seller)}</b></div>
          <div class="aa-dim">${item ? `Items land in your slot at <b>${esc(l.unitName)}</b>: collect them there.` : "Ship or service: your EVE is held until you confirm you got it."}</div></div>
        <div class="aa-num"><div class="aa-price">${eve(price(l))} EVE</div>
          <div class="aa-dim">${l.bids ? `${l.bids} bid${l.bids === 1 ? "" : "s"}` : "starting price"}${l.reserve > 0n && l.top < l.reserve ? " · reserve not met" : ""}</div>
          ${l.buyNow > 0n ? `<div class="aa-dim">buy now ${eve(l.buyNow)} EVE</div>` : ""}
          <div class="aa-left" data-ends="${l.ends}">${left(l.ends)}</div></div>
        <div class="aa-act">
          <div class="aa-bid"><input class="aa-amt" value="${eve(minNext(l), 9).replace(/,/g, "")}" inputmode="decimal"><span>EVE</span><button class="primary aa-go">Bid</button></div>
          <div class="aa-btns">${sys && onRoute ? `<button class="aa-route" data-sys="${esc(sys)}">Route to ${esc(sys)}</button>` : ""}</div>
          <div class="aa-dim aa-note"></div></div>
      </div>`;
    }).join("") || `<div class="aa-dim">No lots match.</div>`;
    shownLots = shown;
  }
  let shownLots = [];
  for (const s of [".aa-q", ".aa-kind", ".aa-sort"]) $(s).addEventListener("input", render);
  $(".aa-list").addEventListener("click", (e) => {
    const card = e.target.closest(".aa-card"), l = card && shownLots[+card.dataset.k];
    if (!l) return;
    if (e.target.closest(".aa-route")) { onRoute?.(e.target.closest(".aa-route").dataset.sys); return; }
    if (e.target.closest(".aa-go")) {
      const note = card.querySelector(".aa-note"), v = card.querySelector(".aa-amt").value.trim();
      const m = /^(\d+)(?:\.(\d+))?$/.exec(v);
      const amt = m ? BigInt(m[1]) * 10n ** 9n + BigInt(((m[2] || "") + "000000000").slice(0, 9)) : -1n;
      if (amt < minNext(l) && !(l.buyNow > 0n && amt >= l.buyNow)) { note.textContent = `The lowest bid now is ${eve(minNext(l))} EVE.`; return; }
      note.textContent = `Mockup: the real hub signs a ${eve(amt)} EVE bid with your wallet${l.buyNow > 0n && amt >= l.buyNow ? " (buy now: it ends the lot)" : ""}. Outbid EVE comes straight back.`;
    }
  });
  render();
  const tick = setInterval(() => {
    if (!el.isConnected) { clearInterval(tick); return; }
    el.querySelectorAll(".aa-left").forEach((x) => { x.textContent = left(+x.dataset.ends); });
  }, 1000);
}
