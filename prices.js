// Prices from every Cycle 8 market we can read on the public chain, not only ours: one list of past sales for the
// hubs' price history and net worth. All of it is EVE paid per sale; type ids are the game's.
// Cycle 7 sales are NOT counted: values reset at the new cycle (user, 2026-12-06), so old prices would mislead.
// The C7 readers (the C7 exchange's OrderFilled, EF-Map market_events::OrderFilledEvent, >_GAVEL LotClosed + LotListed)
// stay below in C7_SOURCES as a pattern: when those markets republish on C8, point an entry at the new package ids
// and move it into SOURCES. Until any C8 market has a sale, the hub shows sample prices (DEMO).
//
//   const sales = await allPrices()   -> [{ ts, typeId, qty, price (bigint, EVE base units, whole sale), via }]
//   unitPrice(sales, typeId)          -> recent EVE per unit (median of the last 5 sales) or null

import { C8 } from "./c8-config.js?v=9dc70fd1";
import { c8Sales } from "./c8-read.js?v=9dc70fd1";

const GQL = "https://graphql.testnet.sui.io/graphql";
const EXCHANGE = "0xc23061f99b6378debe88daaa18d51fec2937908b8bad4b4b0fd60cf298bbdad5";   // C7 exchange, original id (events keep it)
const EFMAP = "0x30bed3877ed706ac7124eaf01feda66bdf16633cf77b6d8ba60f514b0ed11bc5";      // EF-Map civ-control
const GAVEL = "0xd1783be854ef9a8eb02e66c642ee90d5da16595ae0356a368adaa2d584933f64";      // >_GAVEL auction::house

async function events(type, pages = 10) {
  const out = [];
  let before = null;
  for (let p = 0; p < pages; p++) {
    const r = await fetch(GQL, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: `query($t:String!,$b:String){events(last:50,before:$b,filter:{type:$t}){pageInfo{hasPreviousPage startCursor} nodes{timestamp contents{json}}}}`, variables: { t: type, b: before } }) }).then((x) => x.json());
    if (r.errors?.length) throw new Error(r.errors[0].message);
    const e = r.data.events;
    out.unshift(...e.nodes.map((n) => ({ ts: Date.parse(n.timestamp), ...n.contents.json })));
    if (!e.pageInfo.hasPreviousPage) break;
    before = e.pageInfo.startCursor;
  }
  return out;
}

// Cycle 7 markets, not read (prices reset at C8). Kept as the pattern for their C8 versions.
export const C7_SOURCES = [
  { name: "C7 exchange", read: async () => (await events(`${EXCHANGE}::exchange::OrderFilled`))
      .map((e) => ({ ts: e.ts, typeId: Number(e.type_id), qty: Number(e.quantity), price: BigInt(e.paid) })) },
  { name: "EF-Map market", read: async () => (await events(`${EFMAP}::market_events::OrderFilledEvent`))
      .map((e) => ({ ts: e.ts, typeId: Number(e.item_type_id), qty: Number(e.quantity), price: BigInt(e.total) })) },
  { name: ">_GAVEL", read: async () => {
      const [listed, closed] = await Promise.all([events(`${GAVEL}::house::LotListed`), events(`${GAVEL}::house::LotClosed`)]);
      const lots = new Map(listed.filter((l) => Number(l.kind) === 0).map((l) => [`${l.house_id}|${l.lot_id}`, l]));
      return closed.filter((c) => c.sold).map((c) => { const l = lots.get(`${c.house_id}|${c.lot_id}`); return l && { ts: c.ts, typeId: Number(l.type_id), qty: Number(l.quantity), price: BigInt(c.price) }; }).filter(Boolean);
    } },
];

// Cycle 8 markets: ours now; others get an entry here once they're live on C8.
export const SOURCES = [
  { name: "Hub market", read: async () => (C8.ours.market ? (await c8Sales(C8.ours.market)).map((s) => ({ ...s, typeId: Number(s.typeId) })) : []) },
];

const CACHE = "hub:prices:c8:v1", TTL = 10 * 60e3;
let pending = null;
/** Every sale from every source, oldest first. Cached for 10 minutes in this tab; a source that fails is skipped. */
export function allPrices() {
  if (pending) return pending;
  pending = (async () => {
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE) || "null");
      if (c && Date.now() - c.at < TTL) return c.rows.map((r) => ({ ...r, price: BigInt(r.price) }));
    } catch {}
    const parts = await Promise.all(SOURCES.map((s) => s.read().then((rows) => rows.map((r) => ({ ...r, via: s.name }))).catch(() => [])));
    const rows = parts.flat().filter((r) => r.qty > 0 && r.price > 0n).sort((a, b) => a.ts - b.ts);
    try { sessionStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), rows: rows.map((r) => ({ ...r, price: String(r.price) })) })); } catch {}
    return rows;
  })();
  return pending;
}

/** Recent EVE per unit for one item: the median of its last 5 sales (one odd sale can't swing it), or null. */
export function unitPrice(sales, typeId) {
  const last = sales.filter((s) => s.typeId === Number(typeId)).slice(-5).map((s) => Number(s.price) / 1e9 / s.qty).sort((a, b) => a - b);
  if (!last.length) return null;
  const m = last.length >> 1;
  return last.length % 2 ? last[m] : (last[m - 1] + last[m]) / 2;
}

/** Price arrows: per item, the recent unit price (median of the last 5 sales) against the same a week earlier.
 *  Returns [{ typeId, now, before, pct }] for items with sales on both sides, biggest moves first. */
export function priceMoves(sales, days = 7) {
  const cut = Date.now() - days * 864e5, out = [];
  for (const t of new Set(sales.map((s) => Number(s.typeId)))) {
    const now = unitPrice(sales, t), before = unitPrice(sales.filter((s) => s.ts < cut), t);
    if (now != null && before) out.push({ typeId: t, now, before, pct: ((now - before) / before) * 100 });
  }
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}
