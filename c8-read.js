// Cycle 8 reads for the hubs: plain GraphQL on the public Sui chain, no SDK, no wallet needed.
// Model (CCP world-contracts, ADR 0002/0003/0005/0007): everything is an Entity; its parts are Components
// stored as dynamic fields (entity::ComponentKey(u64)), next to its Policy, actions and docked list.
// Ownership: an AccessCap{entity} per Entity. A pilot's own cap sits in their wallet; the caps of their
// structures and ships sit on the pilot's Character entity (transfer-to-object).
// Ids come from c8-config.js; at the real Cycle 8 publish only that file changes.
//
//   const pilot = await c8Pilot(wallet)            -> { id, key, tribe, name } | null
//   const list  = await c8Owned(pilot.id)          -> [{ id, key, name }]
//   const e     = await c8Entity(id)               -> { id, key, name, policy, grid, inventories, modules, layout, docked, actions }
//   const inv   = await c8Items(e.inventories[0])  -> [{ typeId, variant, qty }]
//   const m     = await c8Manifest(id)             -> { id, name, characters: [...] }

import { C8 } from "./c8-config.js?v=9dc70fd1";

const GQL = "https://graphql.testnet.sui.io/graphql";
const SCALE = 1e9;
const P = C8.packages;
const gql = (query, variables) => fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) })
  .then((r) => r.json()).then((r) => { if (r.errors?.length) throw new Error(r.errors[0].message); return r.data; });
const v = (x) => x?.["@variant"] ?? x;
const vec = (m) => (m?.contents || []);

const CAP = `${P.core}::access_cap::AccessCap`;
async function capsOwnedBy(owner) {
  const out = [];
  let after = null;
  for (let p = 0; p < 10; p++) {
    const d = await gql(`query($o:SuiAddress!,$t:String!,$c:String){address(address:$o){objects(first:50,after:$c,filter:{type:$t}){pageInfo{hasNextPage endCursor} nodes{address contents{json}}}}}`, { o: owner, t: CAP, c: after });
    const o = d.address?.objects;
    if (!o) break;
    out.push(...o.nodes.map((n) => ({ cap: n.address, entity: n.contents.json.entity, transferable: n.contents.json.transferable })));
    if (!o.pageInfo.hasNextPage) break;
    after = o.pageInfo.endCursor;
  }
  return out;
}

async function fields(objectId) {
  const out = [];
  let after = null;
  for (let p = 0; p < 20; p++) {
    const d = await gql(`query($a:SuiAddress!,$c:String){object(address:$a){dynamicFields(first:50,after:$c){pageInfo{hasNextPage endCursor} nodes{name{type{repr} json} value{... on MoveValue{type{repr} json}}}}}}`, { a: objectId, c: after });
    const f = d.object?.dynamicFields;
    if (!f) break;
    out.push(...f.nodes);
    if (!f.pageInfo.hasNextPage) break;
    after = f.pageInfo.endCursor;
  }
  return out;
}

async function objectsJson(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const d = await gql(`query($k:[ObjectKey!]!){multiGetObjects(keys:$k){address asMoveObject{contents{type{repr} json}}}}`, { k: ids.slice(i, i + 50).map((address) => ({ address })) });
    for (const o of d.multiGetObjects || []) if (o?.asMoveObject) out.set(o.address, { type: o.asMoveObject.contents.type.repr, json: o.asMoveObject.contents.json });
  }
  return out;
}

// Names live in the metadata component; read it from the entity's fields.
const nameOf = (fs) => fs.map((f) => f.value?.json).find((j) => j?.inner && "name" in j.inner && "description" in j.inner)?.inner?.name || "";

/** The pilot (Character entity) whose cap is in this wallet. */
export async function c8Pilot(wallet) {
  const caps = await capsOwnedBy(wallet);
  if (!caps.length) return null;
  const objs = await objectsJson(caps.map((c) => c.entity));
  for (const c of caps) {
    const o = objs.get(c.entity);
    if (!o) continue;
    const fs = await fields(c.entity);
    const id = fs.find((f) => /identity::Identity/.test(f.value?.type?.repr || ""));
    if (id) return { id: c.entity, cap: c.cap, key: o.json.key?.id, tribe: id.value.json.inner?.tribe_id, name: nameOf(fs) };
  }
  return null;
}

/** Creations (structures, ships) whose caps sit on this pilot. */
export async function c8Owned(pilotId) {
  const caps = await capsOwnedBy(pilotId);
  const objs = await objectsJson(caps.map((c) => c.entity));
  return caps.filter((c) => objs.has(c.entity)).map((c) => ({ id: c.entity, cap: c.cap, key: objs.get(c.entity).json.key?.id }));
}

/** Everything the hubs show about one Creation, from its dynamic fields. */
export async function c8Entity(id) {
  const [objs, fs] = await Promise.all([objectsJson([id]), fields(id)]);
  const o = objs.get(id);
  if (!o) return null;
  const e = { id, key: o.json.key?.id, name: nameOf(fs), policy: null, grid: null, inventories: [], modules: [], layout: null, docked: [], actions: { owner: [], admin: [] } };
  for (const f of fs) {
    const kt = f.name.type.repr, vt = f.value?.type?.repr || "", j = f.value?.json;
    if (kt.endsWith("entity::PolicyKey")) e.policy = { open: j.open, status: v(j.status), manifest: j.manifest, rules: vec(j.rules).length };
    else if (kt.endsWith("entity::DockedEntitiesKey")) e.docked = vec(j);
    else if (kt.endsWith("entity::OwnerActionsKey")) e.actions.owner = vec(j).map((a) => a.key);
    else if (kt.endsWith("entity::AdminActionsKey")) e.actions.admin = vec(j).map((a) => a.key);
    else if (kt.endsWith("entity::ComponentKey")) {
      const cid = f.name.json.pos0, inner = j?.inner;
      if (vt.includes("::power_grid::PowerGrid")) e.grid = grid(inner);
      else if (vt.includes("::inventory::Inventory")) e.inventories.push({ component: cid, name: j.name, typeId: inner.type_id, capacity: Number(inner.capacity), used: Number(inner.used), table: inner.items?.balances?.id, count: Number(inner.items?.balances?.size || 0) });
      else if (vt.includes("::generic_module::")) e.modules.push({ component: cid, typeId: inner.type_id, name: j.name || "" });
      else if (vt.includes("::layout::")) e.layout = { sections: vec(inner.section_ids).length, modules: Number(inner.module_to_section?.size || 0) };
    }
  }
  return e;
}

// The grid as of its last settle. Fuel burned since then is only known by simulating `projected_*`
// (CCP's SDK does that); the hub shows "at last settle" and the settle time.
function grid(g) {
  const modules = vec(g.modules).map(({ key, value: m }) => ({ id: key, on: m.desired_online, kind: v(m.module_spec.draw_kind), needMw: Number(m.module_spec.power_req) / SCALE, drawMw: Number(m.active_draw_at_last_settled) / SCALE, priority: Number(m.module_spec.priority) }));
  const generators = vec(g.generators).map(({ key, value: x }) => ({ id: key, on: x.online, fuelType: x.fuel_type, fuels: x.selectable_fuel_types, maxMw: Number(x.max_output_mw) / SCALE }));
  const bays = vec(g.bays).map(({ key, value: b }) => ({ id: key, on: b.online, capacity: Number(b.capacity) / SCALE, fuelType: b.fuel?.fuel_type ?? b.fuel?.type_id, fuel: Number(b.fuel?.amount ?? b.fuel?.quantity ?? 0) / SCALE }));
  return { on: g.on_at_last_settled, settledAt: Number(g.last_settled_ms), modules, generators, bays,
    needMw: modules.filter((m) => m.on).reduce((s, m) => s + m.needMw, 0), maxMw: generators.filter((x) => x.on).reduce((s, x) => s + x.maxMw, 0) };
}

/** Item stacks in one Inventory component (its LinkedTable of VariantKey -> Balance). */
export async function c8Items(inv) {
  if (!inv?.table) return [];
  return (await fields(inv.table)).map((f) => {
    const k = f.name.json, val = f.value?.json?.value ?? f.value?.json;
    return { typeId: k.type_id, variant: k.variant_id, qty: Number(val?.value ?? val ?? 0) };
  }).filter((x) => x.qty > 0);
}

/** A shared manifest: who is on the list. */
export async function c8Manifest(id) {
  const o = (await objectsJson([id])).get(id);
  if (!o) return null;
  const j = o.json;
  let characters = vec(j.characters);
  if (!characters.length && j.characters?.id) characters = (await fields(j.characters.id)).map((f) => f.name.json);
  return { id, name: j.name, characters, version: j.roster_version };
}

/** Manifests whose ManifestCap is held by this pilot or wallet (one per role). */
export async function c8ManifestsOf(owner) {
  const d = await gql(`query($o:SuiAddress!,$t:String!){address(address:$o){objects(first:50,filter:{type:$t}){nodes{contents{json}}}}}`, { o: owner, t: `${P.core}::manifest::ManifestCap` });
  const ids = (d.address?.objects?.nodes || []).map((n) => n.contents.json.manifest_id).filter(Boolean);
  return Promise.all(ids.map(c8Manifest));
}

export { SCALE as C8_SCALE };

/** Newest Creations on this deployment that still exist (pilots left out), for a quick pick list. */
export async function c8Recent(n = 12) {
  const d = await gql(`query($t:String!){events(last:50,filter:{type:$t}){nodes{contents{json}}}}`, { t: `${P.core}::entity::EntityCreated` });
  const made = d.events.nodes.map((x) => x.contents.json).reverse();
  const pilots = new Set((await gql(`query($t:String!){events(last:50,filter:{type:$t}){nodes{contents{json}}}}`, { t: `${P.character}::identity::CharacterCreated` })).events.nodes.map((x) => x.contents.json.character_id));
  const live = await objectsJson(made.map((m) => m.entity_id));
  return made.filter((m) => live.has(m.entity_id) && !pilots.has(m.entity_id)).slice(0, n).map((m) => ({ id: m.entity_id, key: m.key.id }));
}

// ---- Our market package (our market package) ----

async function allEvents(type, max = 20) {
  const out = [];
  let before = null;
  for (let p = 0; p < max; p++) {
    const d = await gql(`query($t:String!,$b:String){events(last:50,before:$b,filter:{type:$t}){pageInfo{hasPreviousPage startCursor} nodes{timestamp sender{address} contents{json}}}}`, { t: type, b: before });
    out.unshift(...d.events.nodes.map((n) => ({ ts: Date.parse(n.timestamp), sender: n.sender?.address, ...n.contents.json })));
    if (!d.events.pageInfo.hasPreviousPage) break;
    before = d.events.pageInfo.startCursor;
  }
  return out;   // oldest first
}

const entityCache = new Map();
function cachedEntity(id) {
  if (!entityCache.has(id)) entityCache.set(id, c8Entity(id).catch(() => null));
  return entityCache.get(id);
}
/** Units of (type, variant) in one Inventory component of an entity, right now. */
export async function c8Stock(entityId, inventoryId, typeId, variantId) {
  const e = await cachedEntity(entityId);
  const inv = e?.inventories.find((i) => String(i.component) === String(inventoryId));
  if (!inv) return 0;
  const st = await c8Items(inv);
  return st.filter((s) => String(s.typeId) === String(typeId) && (variantId == null || String(s.variant) === String(variantId)))
    .reduce((n, s) => n + s.qty, 0);
}
export async function c8EntityName(id) { const e = await cachedEntity(id); return e?.name || (e ? `creation ${e.key}` : "gone"); }
export async function c8Online(id, inventoryId) {   // the inventory module is switched on and the grid is on
  const e = await cachedEntity(id);
  return !!(e?.grid?.on && e.grid.modules.find((m) => String(m.id) === String(inventoryId))?.on);
}

/** Every live shop listing: Listed, minus Unlisted, with Repriced applied and Sold counted; checked against the
 *  structure's owner actions (a seller can drop an action without our contract). */
export async function c8Listings(pkg) {
  const [listed, repriced, unlisted, sold] = await Promise.all(["Listed", "Repriced", "Unlisted", "Sold"].map((n) => allEvents(`${pkg}::shop::${n}`)));
  const k = (x) => `${x.entity_id}|${x.name}`, map = new Map();
  for (const x of listed) map.set(k(x), { entity: x.entity_id, name: x.name, inventory: x.inventory_id, typeId: x.type_id, variant: x.variant_id, qty: Number(x.quantity), price: BigInt(x.price), payee: x.payee, listedAt: x.ts, sold: 0 });
  for (const x of repriced) { const l = map.get(k(x)); if (l && x.ts >= l.listedAt) Object.assign(l, { price: BigInt(x.price), payee: x.payee }); }
  for (const x of unlisted) { const l = map.get(k(x)); if (l && x.ts >= l.listedAt) map.delete(k(x)); }
  for (const x of sold) { const l = map.get(k(x)); if (l && x.ts >= l.listedAt) l.sold++; }
  const out = [];
  for (const l of map.values()) { const e = await cachedEntity(l.entity); if (e && e.actions.owner.includes(l.name)) out.push(l); }
  return out;
}

/** Every auction still worth showing (open, or ended and waiting for its claim), live from its object. */
export async function c8Auctions(pkg) {
  const created = await allEvents(`${pkg}::auction::Created`);
  const objs = await objectsJson(created.map((c) => c.auction_id));
  return created.map((c) => {
    const j = objs.get(c.auction_id)?.json;
    if (!j) return null;
    return { id: c.auction_id, entity: c.entity_id, action: c.action, inventory: j.inventory_id, typeId: c.type_id, variant: c.variant_id, qty: Number(c.quantity),
      reserve: BigInt(j.reserve), buyNow: j.buy_now != null ? BigInt(j.buy_now) : 0n, ends: Number(j.ends_at_ms), top: BigInt(j.top?.value ?? j.top ?? 0),
      topBidder: j.top_bidder ?? null, bids: Number(j.bids), state: Number(j.state), payee: c.payee, created: c.ts };
  }).filter((a) => a && a.state === 0);
}

// ---- Activity, history, my bids, ship lots ----

/** Every item move in and out of one unit's storage slots, newest first. CCP's inventory events carry the slot
 *  (component_id) but not the pilot; the transaction sender is the wallet that signed it. */
export async function c8Moves(entityId, max = 20) {
  const t = (n) => `${P.inventory}::item::${n}`;
  const [dep, wd, deps, wds] = await Promise.all([t("ItemDeposited"), t("ItemWithdrawn"), t("ItemsDeposited"), t("ItemsWithdrawn")].map((x) => allEvents(x, max)));
  const one = (e, deposit) => ({ ts: e.ts, deposit, slot: Number(e.component_id), typeId: e.key?.type_id, variant: e.key?.variant_id, qty: Number(e.quantity), wallet: e.sender });
  const many = (e, deposit) => (e.items || []).map((i) => ({ ts: e.ts, deposit, slot: Number(e.component_id), typeId: i.key?.type_id, variant: i.key?.variant_id, qty: Number(i.quantity), wallet: e.sender }));
  const mine = (e) => e.entity_id === entityId;
  return [...dep.filter(mine).map((e) => one(e, true)), ...wd.filter(mine).map((e) => one(e, false)),
    ...deps.filter(mine).flatMap((e) => many(e, true)), ...wds.filter(mine).flatMap((e) => many(e, false))].sort((a, b) => b.ts - a.ts);
}

/** Past sales of every item: shop buys (lot price) and claimed auctions (winning bid), oldest first. */
export async function c8Sales(pkg) {
  const [sold, created, claimed, fills, trades] = await Promise.all([allEvents(`${pkg}::shop::Sold`), allEvents(`${pkg}::auction::Created`), allEvents(`${pkg}::auction::Claimed`), allEvents(`${pkg}::buy_order::OrderFilled`), allEvents(`${pkg}::hall::Traded`)]);
  const lots = new Map(created.map((c) => [c.auction_id, c]));
  return [...sold.map((s) => ({ ts: s.ts, typeId: s.key?.type_id, qty: Number(s.quantity), price: BigInt(s.price), via: "shop", where: s.entity_id, buyer: s.buyer })),
    ...fills.map((f) => ({ ts: f.ts, typeId: f.type_id, qty: Number(f.quantity), price: BigInt(f.paid), via: "buy order", seller: f.seller })),
    ...trades.map((t) => ({ ts: t.ts, typeId: t.type_id, qty: Number(t.quantity), price: BigInt(t.paid), via: "market hall", seller: t.seller, buyer: t.buyer })),
    ...claimed.map((c) => { const l = lots.get(c.auction_id); return l && { ts: c.ts, typeId: l.type_id, qty: Number(l.quantity), price: BigInt(c.amount), via: "auction", where: l.entity_id, buyer: c.winner }; }).filter(Boolean)]
    .sort((a, b) => a.ts - b.ts);
}

/** Auction ids this wallet has bid on (item and ship auctions), with its highest bid on each. */
export async function c8MyBids(pkg, wallet) {
  const out = new Map();
  for (const mod of ["auction", "ship_auction"]) for (const b of await allEvents(`${pkg}::${mod}::BidPlaced`)) {
    if (b.bidder !== wallet) continue;
    const prev = out.get(b.auction_id);
    if (!prev || BigInt(b.amount) > prev.amount) out.set(b.auction_id, { amount: BigInt(b.amount), ts: b.ts, ship: mod === "ship_auction" });
  }
  return out;
}

/** Open (or ended, not yet settled) ship auctions, live from their objects. */
export async function c8ShipAuctions(pkg) {
  const created = await allEvents(`${pkg}::ship_auction::Created`);
  const objs = await objectsJson(created.map((c) => c.auction_id));
  return created.map((c) => {
    const j = objs.get(c.auction_id)?.json;
    if (!j || !j.open) return null;
    return { id: c.auction_id, ship: true, creation: c.creation, seller: c.seller_character, reserve: BigInt(j.reserve), buyNow: j.buy_now != null ? BigInt(j.buy_now) : 0n,
      ends: Number(j.ends_at_ms), top: BigInt(j.top?.value ?? j.top ?? 0), topBidder: j.top_bidder ?? null, bids: Number(j.bids), payee: c.payee, created: c.ts };
  }).filter(Boolean);
}

/** A ship's (or structure's) fit: its modules by type with the on/off each is set to, its holds and power. */
export async function c8Fit(entityId) {
  const e = await cachedEntity(entityId);
  if (!e) return null;
  const on = new Map((e.grid?.modules || []).map((m) => [String(m.id), m.on]));
  return { name: e.name, key: e.key, modules: e.modules.map((m) => ({ typeId: m.typeId, name: m.name, on: on.get(String(m.component)) })),
    holds: e.inventories.map((i) => ({ name: i.name, used: i.used, capacity: i.capacity, count: i.count })), grid: e.grid ? { maxMw: e.grid.maxMw, needMw: e.grid.needMw } : null };
}

/** Open buy orders (not full, not cancelled, not past their end), live from their objects. */
export async function c8BuyOrders(pkg) {
  const created = await allEvents(`${pkg}::buy_order::OrderCreated`);
  const objs = await objectsJson(created.map((c) => c.order_id));
  return created.map((c) => {
    const j = objs.get(c.order_id)?.json;
    if (!j?.open) return null;
    const ends = j.ends_at_ms != null ? Number(j.ends_at_ms) : null;
    if (ends && ends <= Date.now()) return null;
    return { id: c.order_id, entity: c.entity_id, inventory: c.inventory_id, buyer: c.buyer, typeId: Number(c.type_id), variant: c.variant_id ?? null,
      priceEach: BigInt(j.price_each), wanted: Number(j.wanted), filled: Number(j.filled), escrow: BigInt(j.escrow?.value ?? j.escrow ?? 0), ends, created: c.ts };
  }).filter(Boolean);
}

/** The market hall on a structure, if it has one: taxes, stalls and every open order (sell and buy). */
export async function c8Hall(pkg, entityId) {
  const opened = (await allEvents(`${pkg}::hall::HallOpened`)).filter((h) => h.entity_id === entityId).at(-1);
  if (!opened) return null;
  const j = (await objectsJson([opened.hall_id])).get(opened.hall_id)?.json;
  if (!j) return null;
  const [stalls, orders] = await Promise.all([fields(j.stalls.id), fields(j.orders.id)]);
  return { id: opened.hall_id, entity: entityId, payee: j.payee, brokerBps: Number(j.broker_bps), salesBps: Number(j.sales_bps),
    stalls: stalls.map((f) => ({ slot: Number(f.name.json), tenant: f.value.json.tenant, open: Number(f.value.json.open_orders) })),
    orders: orders.map((f) => { const o = f.value.json; return { id: Number(f.name.json), side: Number(o.side) === 1 ? "buy" : "sell", owner: o.owner, slot: Number(o.slot),
      typeId: Number(o.type_id), variant: Number(o.variant_id), priceEach: BigInt(o.price_each), qty: Number(o.quantity), done: Number(o.done),
      ends: o.ends_at_ms != null ? Number(o.ends_at_ms) : null }; }).filter((o) => !o.ends || o.ends > Date.now()) };
}

/** Vault request desks on a structure: requests from the table, notes joined from Asked / Decided events (notes aren't stored). */
export const DESK_STATES = ["waiting", "approved", "denied", "collected", "cancelled"];
export async function c8Desks(pkg, entityId) {
  const opened = (await allEvents(`${pkg}::vault_desk::DeskOpened`, 50)).filter((d) => d.entity_id === entityId);
  if (!opened.length) return [];
  const [asked, decided, objs] = await Promise.all([allEvents(`${pkg}::vault_desk::Asked`, 200), allEvents(`${pkg}::vault_desk::Decided`, 200), objectsJson(opened.map((d) => d.desk_id))]);
  const k = (d, r) => `${d}:${r}`;
  const notes = new Map(asked.map((a) => [k(a.desk_id, a.request_id), a.note]));
  const replies = new Map(decided.map((a) => [k(a.desk_id, a.request_id), { note: a.note, auditor: a.auditor }]));
  return Promise.all(opened.map(async (d) => {
    const j = objs.get(d.desk_id)?.json;
    if (!j) return null;
    const rows = await fields(j.requests.id);
    return { id: d.desk_id, slot: Number(j.slot), auditors: j.auditors,
      requests: rows.map((f) => { const r = f.value.json, id = Number(f.name.json), rep = replies.get(k(d.desk_id, String(id))) || replies.get(k(d.desk_id, id));
        const state = DESK_STATES[Number(r.state)], approvedAt = Number(r.approved_at_ms);
        return { id, character: r.character, wallet: r.wallet, typeId: Number(r.type_id), variant: Number(r.variant_id), asked: Number(r.asked), approved: Number(r.approved),
          state: state === "approved" && Date.now() > approvedAt + 7 * 864e5 ? "ran out" : state, approvedAt,
          note: notes.get(k(d.desk_id, String(id))) ?? notes.get(k(d.desk_id, id)) ?? "", reply: rep?.note || "", auditor: rep?.auditor || null }; }) };
  })).then((a) => a.filter(Boolean));
}

/** Who may do what on a Creation: its policy (open switch, status, main list, rules) and its actions, raw.
 *  Requirements come back as { type: "pkg::module::Struct", component, data: Uint8Array }. Explain them with c8-access.js. */
const b64 = (s) => (typeof s === "string" ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : Uint8Array.from(s || []));
const reqOf = (r) => ({ type: String(r.type_name?.name ?? r.type_name ?? ""), component: r.component_id != null ? Number(r.component_id) : null, data: b64(r.data) });
export async function c8Access(id) {
  const fs = await fields(id);
  const out = { id, name: nameOf(fs), open: false, status: "Owned", manifest: null, rules: [], actions: [] };
  for (const f of fs) {
    const kt = f.name.type.repr, j = f.value?.json;
    if (kt.endsWith("entity::PolicyKey")) {
      Object.assign(out, { open: !!j.open, status: v(j.status), manifest: j.manifest || null });
      out.rules = vec(j.rules).map((r) => ({ permission: r.key.permission, action: r.key.action ?? null, reqs: (r.value || []).map(reqOf) }));
    } else if (kt.endsWith("entity::OwnerActionsKey") || kt.endsWith("entity::AdminActionsKey")) {
      const game = kt.endsWith("AdminActionsKey");
      for (const a of vec(j)) out.actions.push({ name: a.key, game, reqs: (a.value?.requirements || []).map(reqOf).reverse() });   // stored reversed
    }
  }
  return out;
}

/** Killmails naming this pilot (game id = their Character's key id), newest first. C8 killmails name pilots and the
 *  loss type (SHIP / STRUCTURE) and system, not which ship: so a ship page can only show its pilot's record. */
export async function c8Killmails(pilotKey, max = 10) {
  const all = await allEvents(`${P.killmail}::record::KillmailCreated`, max);
  const k = String(pilotKey);
  return all.filter((e) => String(e.killer_id?.id) === k || String(e.victim_id?.id) === k).reverse()
    .map((e) => ({ ts: Number(e.kill_timestamp) * 1000, won: String(e.killer_id?.id) === k, other: String(String(e.killer_id?.id) === k ? e.victim_id?.id : e.killer_id?.id),
      loss: v(e.loss_type), sys: String(e.solar_system_id?.id ?? "") }));
}
