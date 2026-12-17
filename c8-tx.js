// Cycle 8 transaction builders for the hubs: one function per thing a pilot signs.
// Each takes a Transaction with the @mysten/sui API (moveCall, object, pure, receivingRef, splitCoins), so the
// real hub passes `new Transaction()` from @mysten/sui and the mockup passes a TxRecorder (below) to show what
// would be signed. Checked against @mysten/sui 2.37 in node (../dev/c8-tx.check.mjs).
//
// Ownership in C8: the pilot's wallet holds their Character's cap. Caps of their structures and ships sit ON the
// Character. So every owner action is: borrow the structure's key off the Character -> act -> put it back.
//   key = { character, characterCap, keyRef: { objectId, version, digest } }   (keyRef = the parked cap)
// Ids: C8 (CCP packages) and C8.ours.market (ours) from c8-config.js.

import { C8 } from "./c8-config.js?v=ef736e09";

const P = { ...C8.packages, ...(C8.calls || {}) };   // calls go to the newest published code; types keep the original ids
const call = (tx, pkg, mod, fn, args, typeArguments) => tx.moveCall({ target: `${pkg}::${mod}::${fn}`, arguments: args, ...(typeArguments ? { typeArguments } : {}) });
const obj = (tx, x) => (typeof x === "string" ? tx.object(x) : x);
const opt = (tx, v) => tx.pure.option("u64", v == null ? null : BigInt(v));
const variantKey = (tx, typeId, variant = 0) => call(tx, P.variant, "variant", "new_key", [tx.pure.string(C8.tenant), tx.pure.u64(BigInt(typeId)), tx.pure.u64(BigInt(variant || 0))]);
const M = () => C8.ours.market || "0x5a1475";   // placeholder address until our package is published

/** Borrow a parked key off the pilot's Character, run fn(cap), put it back. */
export function withKey(tx, key, fn) {
  const character = obj(tx, key.character);
  const [cap, receipt] = call(tx, P.core, "entity", "borrow_access", [character, obj(tx, key.characterCap), tx.receivingRef(key.keyRef)]);
  const out = fn(cap);
  call(tx, P.core, "entity", "return_access", [character, cap, receipt]);
  return out;
}

/** One owner request on `entity`: interact(action) -> handler(req) -> verify_owner -> complete. */
function ownerAction(tx, entity, action, cap, handler) {
  const req = call(tx, P.core, "entity", "interact", [entity, tx.pure.string(action)]);
  handler(req);   // the handler pushes the permission (e.g. OperateModule)
  call(tx, P.core, "access", "verify_owner", [entity, req, cap]);
  call(tx, P.core, "entity", "complete_request", [entity, req]);
}

// ---------- Nodes: power ----------

/** Switch a Creation's grid and/or modules, all in one transaction. changes: [{ module, on }]; grid: true|false|undefined. */
export function setPower(tx, { entity, key, grid, changes = [] }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    if (grid != null) ownerAction(tx, e, "set_power_grid", cap, (req) => call(tx, P.power, "power_grid", "set_power_grid", [e, req, tx.pure.bool(!!grid), tx.object.clock()]));
    for (const c of changes)
      ownerAction(tx, e, "set_desired_state", cap, (req) => call(tx, P.power, "grid_load", "set_desired_state", [e, req, tx.pure.u64(BigInt(c.module)), tx.pure.bool(!!c.on), tx.object.clock()]));
  });
}

// ---------- moving items into the pilot's docked ship ----------

/** Deposit an Item into the pilot's own ship through its deposit action (owner). */
function intoShip(tx, ship, item) {
  const s = obj(tx, ship.entity);
  withKey(tx, ship.key, (cap) => {
    const req = call(tx, P.core, "entity", "interact", [s, tx.pure.string(ship.depositAction || "deposit")]);
    call(tx, P.core, "entity", "verify_owner", [s, req, cap]);
    call(tx, P.inventory, "inventory", "deposit", [s, req, item]);
    call(tx, P.power, "grid_load", "assert_online", [s, req, tx.object.clock()]);
    call(tx, P.core, "access", "verify_owner", [s, req, cap]);   // CargoIn
    call(tx, P.core, "entity", "complete_request", [s, req]);
  });
}
/** Take an Item out of the pilot's own ship (owner withdraw action). */
function fromShip(tx, ship, typeId, variant, qty) {
  const s = obj(tx, ship.entity);
  return withKey(tx, ship.key, (cap) => {
    const req = call(tx, P.core, "entity", "interact", [s, tx.pure.string(ship.withdrawAction || "withdraw")]);
    call(tx, P.core, "entity", "verify_owner", [s, req, cap]);
    const item = call(tx, P.inventory, "inventory", "withdraw", [s, req, variantKey(tx, typeId, variant), tx.pure.u64(BigInt(qty))]);
    call(tx, P.power, "grid_load", "assert_online", [s, req, tx.object.clock()]);
    call(tx, P.core, "access", "verify_owner", [s, req, cap]);   // CargoOut
    call(tx, P.core, "entity", "complete_request", [s, req]);
    return item;
  });
}
const payWith = (tx, amount, coin) => tx.splitCoins(obj(tx, coin), [tx.pure.u64(BigInt(amount))]);

// ---------- Shop ----------

export function shopBuy(tx, { shop, listing, typeId, variant, qty, price, eveCoin, ship }) {
  const [pay] = payWith(tx, price, eveCoin);
  const item = call(tx, M(), "shop", "buy", [obj(tx, shop), tx.pure.string(listing), variantKey(tx, typeId, variant), tx.pure.u64(BigInt(qty)), pay, tx.object.clock()]);
  intoShip(tx, ship, item);
  tx.mergeCoins(obj(tx, eveCoin), [pay]);   // whatever `buy` didn't take goes back to the coin
}
export function shopList(tx, { entity, key, listing, inventory, typeId, variant, qty, price, payee }) {
  withKey(tx, key, (cap) => call(tx, M(), "shop", "list", [obj(tx, entity), cap, tx.pure.string(listing), tx.pure.u64(BigInt(inventory)), tx.pure.u64(BigInt(typeId)), opt(tx, variant), tx.pure.u64(BigInt(qty)), tx.pure.u64(BigInt(price)), tx.pure.address(payee)]));
}

// ---------- Item auctions ----------

export function auctionCreate(tx, { entity, key, inventory, typeId, variant, qty, reserve, buyNow, durationMs, payee }) {
  withKey(tx, key, (cap) => call(tx, M(), "auction", "create", [obj(tx, entity), cap, tx.pure.u64(BigInt(inventory)), tx.pure.u64(BigInt(typeId)), opt(tx, variant), tx.pure.u64(BigInt(qty)),
    tx.pure.u64(BigInt(reserve)), opt(tx, buyNow || null), tx.pure.u64(BigInt(durationMs)), tx.pure.address(payee), tx.object.clock()]));
}
export function auctionBid(tx, { auction, amount, eveCoin }) {
  const [pay] = payWith(tx, amount, eveCoin);
  call(tx, M(), "auction", "bid", [obj(tx, auction), pay, tx.object.clock()]);
}
export function auctionClaim(tx, { seller, auction, typeId, variant, ship }) {
  const item = call(tx, M(), "auction", "claim", [obj(tx, seller), obj(tx, auction), variantKey(tx, typeId, variant), tx.object.clock()]);
  intoShip(tx, ship, item);
}
export function auctionRefund(tx, { auction }) { call(tx, M(), "auction", "refund", [obj(tx, auction), tx.object.clock()]); }

// ---------- Ship auctions ----------

/** Sell a Creation: its key moves off your Character onto the auction. */
export function shipAuctionCreate(tx, { character, characterCap, keyRef, creation, reserve, buyNow, durationMs, payee }) {
  call(tx, M(), "ship_auction", "create", [obj(tx, character), obj(tx, characterCap), tx.receivingRef(keyRef), obj(tx, creation),
    tx.pure.u64(BigInt(reserve)), opt(tx, buyNow || null), tx.pure.u64(BigInt(durationMs)), tx.pure.address(payee), tx.object.clock()]);
}
export function shipAuctionBid(tx, { auction, amount, eveCoin, character, characterCap }) {
  const [pay] = payWith(tx, amount, eveCoin);
  call(tx, M(), "ship_auction", "bid", [obj(tx, auction), pay, obj(tx, character), obj(tx, characterCap), tx.object.clock()]);
}
/** keyRef: the cap parked on the auction object. */
export function shipAuctionSettle(tx, { auction, keyRef }) { call(tx, M(), "ship_auction", "settle", [obj(tx, auction), tx.receivingRef(keyRef), tx.object.clock()]); }

// ---------- Service lots (things the chain can't lock: hauls, escorts, builds, ships handed over in space) ----------

export function serviceHouseOpen(tx, { feeBps }) { call(tx, M(), "service_auction", "open_house", [tx.pure.u64(BigInt(feeBps))]); }
export function serviceHouseAdmin(tx, { house, fee, paused, to }) {
  if (fee != null) call(tx, M(), "service_auction", "set_fee", [obj(tx, house), tx.pure.u64(BigInt(fee))]);
  if (paused != null) call(tx, M(), "service_auction", "set_paused", [obj(tx, house), tx.pure.bool(!!paused)]);
  if (to) call(tx, M(), "service_auction", "transfer_admin", [obj(tx, house), tx.pure.address(to)]);
}
export function serviceCreate(tx, { house, title, aboutType, reserve, buyNow, durationMs }) {
  call(tx, M(), "service_auction", "create", [obj(tx, house), tx.pure.string(title), tx.pure.u64(BigInt(aboutType || 0)), tx.pure.u64(BigInt(reserve)),
    opt(tx, buyNow || null), tx.pure.u64(BigInt(durationMs)), tx.object.clock()]);
}
export function serviceBid(tx, { lot, amount, eveCoin }) {
  const [pay] = payWith(tx, amount, eveCoin);
  call(tx, M(), "service_auction", "bid", [obj(tx, lot), pay, tx.object.clock()]);
}
export function serviceSettle(tx, { lot }) { call(tx, M(), "service_auction", "settle", [obj(tx, lot), tx.object.clock()]); }
/** Buyer: delivered. Settles first when the lot has ended but nobody settled it yet. */
export function serviceConfirm(tx, { house, lot, settle = false }) {
  if (settle) serviceSettle(tx, { lot });
  call(tx, M(), "service_auction", "confirm_delivery", [obj(tx, house), obj(tx, lot)]);
}
export function serviceRefundBuyer(tx, { lot, settle = false }) { if (settle) serviceSettle(tx, { lot }); call(tx, M(), "service_auction", "refund_buyer", [obj(tx, lot)]); }
export function serviceResolve(tx, { house, lot, toSeller }) { call(tx, M(), "service_auction", "resolve", [obj(tx, house), obj(tx, lot), tx.pure.bool(!!toSeller)]); }
export function serviceCancel(tx, { lot }) { call(tx, M(), "service_auction", "cancel", [obj(tx, lot)]); }
export function serviceAdminCancel(tx, { house, lot }) { call(tx, M(), "service_auction", "admin_cancel", [obj(tx, house), obj(tx, lot)]); }

// ---------- Projects ----------

export function projectGive(tx, { host, project, typeId, variant, qty, ship }) {
  const item = fromShip(tx, ship, typeId, variant, qty);
  call(tx, M(), "project", "give", [obj(tx, host), obj(tx, project), item, tx.object.clock()]);
}
export function projectCreate(tx, { entity, key, inventory, name, goals }) {
  withKey(tx, key, (cap) => call(tx, M(), "project", "create", [obj(tx, entity), cap, tx.pure.u64(BigInt(inventory)), tx.pure.string(name),
    tx.pure.vector("u64", goals.map((g) => BigInt(g.typeId))), tx.pure.vector("u64", goals.map((g) => BigInt(g.need)))]));
}

/** Owner: close / reopen / delete (delete only once closed). */
export function projectClose(tx, { entity, key, project }) { withKey(tx, key, (cap) => call(tx, M(), "project", "close", [obj(tx, entity), cap, obj(tx, project)])); }
export function projectReopen(tx, { entity, key, project }) { withKey(tx, key, (cap) => call(tx, M(), "project", "reopen", [obj(tx, entity), cap, obj(tx, project)])); }
export function projectDelete(tx, { entity, key, project }) { withKey(tx, key, (cap) => call(tx, M(), "project", "delete", [obj(tx, entity), cap, obj(tx, project)])); }
/** Owner: edit the list. goals: [{ typeId, need }] (need 0 removes a type nobody has given yet). */
export function projectSetNeed(tx, { entity, key, project, goals }) {
  withKey(tx, key, (cap) => call(tx, M(), "project", "set_need", [obj(tx, entity), cap, obj(tx, project),
    tx.pure.vector("u64", goals.map((g) => BigInt(g.typeId))), tx.pure.vector("u64", goals.map((g) => BigInt(g.need)))]));
}
/** Owner: add or remove a co-admin (a character id). */
export function projectAdmin(tx, { entity, key, project, character, add }) {
  withKey(tx, key, (cap) => call(tx, M(), "project", add ? "add_admin" : "remove_admin", [obj(tx, entity), cap, obj(tx, project), tx.pure.id(character)]));
}
export const PROJECT_MOVE = { out: 0, build: 1, lostHere: 2, lostCarried: 3 };
/** Admin: take stock out of the project slot into your docked ship. kind "out" (haul) or "build". */
export function projectTake(tx, { host, project, character, characterCap, typeId, variant, qty, kind, ship }) {
  const item = call(tx, M(), "project", "take", [obj(tx, host), obj(tx, project), obj(tx, character), obj(tx, characterCap),
    variantKey(tx, typeId, variant), tx.pure.u64(BigInt(qty)), tx.pure.u8(PROJECT_MOVE[kind]), tx.object.clock()]);
  intoShip(tx, ship, item);
}
/** Admin: haul carried stock from your docked ship back into the project slot. */
export function projectPutBack(tx, { host, project, character, characterCap, typeId, variant, qty, ship }) {
  const item = fromShip(tx, ship, typeId, variant, qty);
  call(tx, M(), "project", "put_back", [obj(tx, host), obj(tx, project), obj(tx, character), obj(tx, characterCap), item, tx.object.clock()]);
}
/** Admin: record stock that's gone. from "here" (the slot) or "carried" (a hauler's hold). */
export function projectWriteOff(tx, { project, character, characterCap, typeId, qty, from }) {
  call(tx, M(), "project", "write_off", [obj(tx, project), obj(tx, character), obj(tx, characterCap), tx.pure.u64(BigInt(typeId)), tx.pure.u64(BigInt(qty)),
    tx.pure.u8(from === "carried" ? PROJECT_MOVE.lostCarried : PROJECT_MOVE.lostHere)]);
}

// ---------- Buy orders ----------

/** Place a buy order on your own structure: price × qty EVE comes out of `eveCoin` into escrow. durationMs: null = until cancelled. */
export function buyOrderCreate(tx, { entity, key, inventory, typeId, variant, priceEach, qty, eveCoin, durationMs }) {
  withKey(tx, key, (cap) => call(tx, M(), "buy_order", "create", [obj(tx, entity), cap, tx.pure.u64(BigInt(inventory)), tx.pure.u64(BigInt(typeId)), opt(tx, variant),
    tx.pure.u64(BigInt(priceEach)), tx.pure.u64(BigInt(qty)), obj(tx, eveCoin), opt(tx, durationMs ?? null), tx.object.clock()]));
}
/** Sell into a buy order from your ship docked at the buyer's structure; the pay comes back to your wallet in the same transaction. */
export function buyOrderFill(tx, { host, order, typeId, variant, qty, ship, seller }) {
  const item = fromShip(tx, ship, typeId, variant, qty);
  const pay = call(tx, M(), "buy_order", "fill", [obj(tx, host), obj(tx, order), item, tx.object.clock()]);
  tx.transferObjects([pay], tx.pure.address(seller));
}
export function buyOrderCancel(tx, { entity, key, order }) {
  withKey(tx, key, (cap) => call(tx, M(), "buy_order", "cancel", [obj(tx, entity), cap, obj(tx, order)]));
}
export function buyOrderExpire(tx, { order }) { call(tx, M(), "buy_order", "expire", [obj(tx, order), tx.object.clock()]); }

// ---------- Market hall (others trade at your structure; broker fee + sales tax to the owner) ----------

const u64 = (tx, n) => tx.pure.u64(BigInt(n));
const ms = (tx, d) => opt(tx, d ?? null);
export function hallOpen(tx, { entity, key, payee }) { withKey(tx, key, (cap) => call(tx, M(), "hall", "open_default", [obj(tx, entity), cap, tx.pure.address(payee)])); }
export function hallSetTax(tx, { hall, entity, key, payee, brokerBps, salesBps }) {
  withKey(tx, key, (cap) => call(tx, M(), "hall", "set_tax", [obj(tx, hall), obj(tx, entity), cap, tx.pure.address(payee), u64(tx, brokerBps), u64(tx, salesBps)]));
}
export function hallSetStall(tx, { hall, entity, key, slot, tenant }) {
  withKey(tx, key, (cap) => call(tx, M(), "hall", "set_stall", [obj(tx, hall), obj(tx, entity), cap, u64(tx, slot), tx.pure.address(tenant)]));
}
export function hallCloseStall(tx, { hall, entity, key, slot }) { withKey(tx, key, (cap) => call(tx, M(), "hall", "close_stall", [obj(tx, hall), obj(tx, entity), cap, u64(tx, slot)])); }
/** Stock your stall from your ship docked at the hall. */
export function hallStock(tx, { hall, entity, slot, typeId, variant, qty, ship }) {
  const item = fromShip(tx, ship, typeId, variant, qty);
  call(tx, M(), "hall", "stock", [obj(tx, hall), obj(tx, entity), u64(tx, slot), item, tx.object.clock()]);
}
export function hallUnstock(tx, { hall, entity, slot, typeId, variant, qty, ship }) {
  const item = call(tx, M(), "hall", "unstock", [obj(tx, hall), obj(tx, entity), u64(tx, slot), variantKey(tx, typeId, variant), u64(tx, qty), tx.object.clock()]);
  intoShip(tx, ship, item);
}
/** Post an order from your stall; side "sell" | "buy". Pays the broker fee (and, for buy, the escrow) from eveCoin. */
export function hallPlace(tx, { hall, side, slot, typeId, variant, priceEach, qty, eveCoin, durationMs }) {
  call(tx, M(), "hall", side === "buy" ? "place_buy" : "place_sell", [obj(tx, hall), u64(tx, slot), u64(tx, typeId), u64(tx, variant || 0), u64(tx, priceEach), u64(tx, qty), obj(tx, eveCoin), ms(tx, durationMs), tx.object.clock()]);
}
/** Buy from a sell order (no tax for you); the items go into your docked ship. */
export function hallBuy(tx, { hall, entity, order, typeId, variant, qty, eveCoin, ship }) {
  const item = call(tx, M(), "hall", "buy", [obj(tx, hall), obj(tx, entity), u64(tx, order), variantKey(tx, typeId, variant), u64(tx, qty), obj(tx, eveCoin), tx.object.clock()]);
  intoShip(tx, ship, item);
}
/** Sell into a buy order from your docked ship; your pay (minus sales tax) comes back to your wallet. */
export function hallSell(tx, { hall, entity, order, typeId, variant, qty, ship, seller }) {
  const item = fromShip(tx, ship, typeId, variant, qty);
  const pay = call(tx, M(), "hall", "sell", [obj(tx, hall), obj(tx, entity), u64(tx, order), item, tx.object.clock()]);
  tx.transferObjects([pay], tx.pure.address(seller));
}
export function hallCancel(tx, { hall, order }) { call(tx, M(), "hall", "cancel", [obj(tx, hall), u64(tx, order)]); }
/** Structure owner: close anyone's order (Close all orders = one call per order in one transaction). */
export function hallOwnerClose(tx, { hall, entity, key, orders }) { withKey(tx, key, (cap) => { for (const o of orders) call(tx, M(), "hall", "owner_close", [obj(tx, hall), obj(tx, entity), cap, u64(tx, o)]); }); }

// ---------- Access fixes (who can touch my stuff) ----------

/** Turn the open switch off (or on): with it on, anyone meets every permission that has no rule. */
export function accessSetOpen(tx, { entity, key, open }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    const req = call(tx, P.core, "access", "set_open", [e, tx.pure.bool(!!open)]);
    call(tx, P.core, "entity", "verify_owner", [e, req, cap]);
    call(tx, P.core, "entity", "complete_request", [e, req]);
  });
}
/** Remove one rule, e.g. an empty (= everyone) CargoOut rule. permission: full type, e.g. `${P.inventory}::inventory::CargoOut`. */
export function accessClearRule(tx, { entity, key, permission, action }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    const req = call(tx, P.core, "access", "clear_rule", [e, tx.pure.option("string", action ?? null)], [permission]);
    call(tx, P.core, "entity", "verify_owner", [e, req, cap]);
    call(tx, P.core, "entity", "complete_request", [e, req]);
  });
}
/** Switch off an action entirely (owner). */
export function accessDisableAction(tx, { entity, key, action }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    const req = call(tx, P.core, "entity", "disable_action", [e, tx.pure.string(action)]);
    call(tx, P.core, "entity", "verify_owner", [e, req, cap]);
    call(tx, P.core, "entity", "complete_request", [e, req]);
  });
}

// ---------- Vault requests (vault_desk) ----------

/** Owner: open a request desk on a Vault slot, decided by the `auditors` list (a manifest). */
export function deskOpen(tx, { entity, key, slot, auditors }) {
  withKey(tx, key, (cap) => call(tx, M(), "vault_desk", "open", [obj(tx, entity), cap, u64(tx, slot), obj(tx, auditors)]));
}
export function deskSetAuditors(tx, { desk, entity, key, auditors }) {
  withKey(tx, key, (cap) => call(tx, M(), "vault_desk", "set_auditors", [obj(tx, desk), obj(tx, entity), cap, obj(tx, auditors)]));
}
/** Member: ask for qty of an item, as your Character (its cap is in your wallet). */
export function deskAsk(tx, { desk, character, characterCap, typeId, variant, qty, note }) {
  call(tx, M(), "vault_desk", "ask", [obj(tx, desk), obj(tx, character), obj(tx, characterCap), u64(tx, typeId), u64(tx, variant || 0), u64(tx, qty), tx.pure.string(note || "")]);
}
export function deskCancel(tx, { desk, request }) { call(tx, M(), "vault_desk", "cancel", [obj(tx, desk), u64(tx, request)]); }
/** Auditor: approve up to what was asked. */
export function deskApprove(tx, { desk, request, qty, auditors, character, characterCap, note }) {
  call(tx, M(), "vault_desk", "approve", [obj(tx, desk), u64(tx, request), u64(tx, qty), obj(tx, auditors), obj(tx, character), obj(tx, characterCap), tx.pure.string(note || ""), tx.object.clock()]);
}
export function deskDeny(tx, { desk, request, auditors, character, characterCap, note }) {
  call(tx, M(), "vault_desk", "deny", [obj(tx, desk), u64(tx, request), obj(tx, auditors), obj(tx, character), obj(tx, characterCap), tx.pure.string(note || "")]);
}
/** Member: collect an approved request into your ship docked at the structure. */
export function deskCollect(tx, { desk, entity, request, character, characterCap, typeId, variant, ship }) {
  const item = call(tx, M(), "vault_desk", "collect", [obj(tx, desk), obj(tx, entity), u64(tx, request), obj(tx, character), obj(tx, characterCap), variantKey(tx, typeId, variant), tx.object.clock()]);
  intoShip(tx, ship, item);
}

// ---------- Armory ----------

/** Take from a slot into your docked ship. who: { manifest, character, characterCap } for a listed slot, or
 *  { personal: true, character, characterCap } for your own slot. */
export function armoryTake(tx, { unit, inventory, typeId, variant, qty, who, ship }) {
  const u = obj(tx, unit);
  const req = call(tx, P.core, "entity", "interact", [u, tx.pure.string(`take:${inventory}`)]);
  const item = call(tx, P.inventory, "inventory", "withdraw", [u, req, variantKey(tx, typeId, variant), tx.pure.u64(BigInt(qty))]);
  call(tx, P.power, "grid_load", "assert_online", [u, req, tx.object.clock()]);
  call(tx, P.core, "access", "resolve", [u, req]);
  armoryWho(tx, req, who);
  call(tx, P.core, "entity", "complete_request", [u, req]);
  intoShip(tx, ship, item);
}
/** Store from your docked ship into a slot: per item, out of the ship (owner withdraw), then store:<inventory>.
 *  items: [{ typeId, variant?, qty }] · who: as armoryTake's who (the rule on the slot's store action). */
export function armoryStore(tx, { unit, inventory, items, who, ship }) {
  const u = obj(tx, unit);
  for (const m of items) {
    const item = fromShip(tx, ship, m.typeId, m.variant, m.qty);
    const req = call(tx, P.core, "entity", "interact", [u, tx.pure.string(`store:${inventory}`)]);
    call(tx, P.inventory, "inventory", "deposit", [u, req, item]);
    call(tx, P.power, "grid_load", "assert_online", [u, req, tx.object.clock()]);
    call(tx, P.core, "access", "resolve", [u, req]);
    armoryWho(tx, req, who);
    call(tx, P.core, "entity", "complete_request", [u, req]);
  }
}
function armoryWho(tx, req, who) {
  if (who.personal) call(tx, M(), "armory", "verify_personal", [req, obj(tx, who.character), obj(tx, who.characterCap)]);
  else call(tx, P.core, "manifest", "verify_character", [obj(tx, who.manifest), req, obj(tx, who.character), obj(tx, who.characterCap)]);
}
/** Move items from one slot to another of the same unit: take:<from> then store:<to>, per item, one signature.
 *  No ship needed: CCP's deposit takes an item that came out of the same structure. Tested in more_tests.move.
 *  moves: [{ typeId, variant?, qty }] · fromWho / toWho: as armoryTake's who (the rule on each slot). */
export function armoryMove(tx, { unit, from, to, moves, fromWho, toWho }) {
  const u = obj(tx, unit);
  for (const m of moves) {
    const out = call(tx, P.core, "entity", "interact", [u, tx.pure.string(`take:${from}`)]);
    const item = call(tx, P.inventory, "inventory", "withdraw", [u, out, variantKey(tx, m.typeId, m.variant), tx.pure.u64(BigInt(m.qty))]);
    call(tx, P.power, "grid_load", "assert_online", [u, out, tx.object.clock()]);
    call(tx, P.core, "access", "resolve", [u, out]);
    armoryWho(tx, out, fromWho);
    call(tx, P.core, "entity", "complete_request", [u, out]);
    const inn = call(tx, P.core, "entity", "interact", [u, tx.pure.string(`store:${to}`)]);
    call(tx, P.inventory, "inventory", "deposit", [u, inn, item]);
    call(tx, P.power, "grid_load", "assert_online", [u, inn, tx.object.clock()]);
    call(tx, P.core, "access", "resolve", [u, inn]);
    armoryWho(tx, inn, toWho);
    call(tx, P.core, "entity", "complete_request", [u, inn]);
  }
}

// ---------- Admin: lists (manifests) ----------

export function manifestNew(tx, { name, owner }) {
  const mcap = call(tx, P.core, "manifest", "new", [tx.pure.string(name)]);
  tx.transferObjects([mcap], tx.pure.address(owner));
}
export function manifestEdit(tx, { manifest, manifestCap, add = [], remove = [] }) {
  if (add.length) call(tx, P.core, "manifest", "add_characters", [obj(tx, manifest), obj(tx, manifestCap), tx.pure.vector("id", add)]);
  if (remove.length) call(tx, P.core, "manifest", "remove_characters", [obj(tx, manifest), obj(tx, manifestCap), tx.pure.vector("id", remove)]);
}
/** Make a list the unit's main manifest (everyone on it may use anything not given its own rule). */
export function manifestAttach(tx, { entity, key, manifest, manifestCap }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    const req = call(tx, P.core, "access", "attach_manifest", [e, obj(tx, manifest), obj(tx, manifestCap)]);
    call(tx, P.core, "entity", "verify_owner", [e, req, cap]);
    call(tx, P.core, "entity", "complete_request", [e, req]);
  });
}
/** Give one action's permission to a list, e.g. CargoOut on take:<vault> to Auditors. permission: "CargoIn" | "CargoOut". */
export function manifestRule(tx, { entity, key, permission, action, manifest, manifestCap }) {
  const e = obj(tx, entity);
  withKey(tx, key, (cap) => {
    const req = call(tx, P.core, "access", "set_list_rule", [e, tx.pure.option("string", action ?? null), obj(tx, manifest), obj(tx, manifestCap)], [`${P.inventory}::inventory::${permission}`]);
    call(tx, P.core, "entity", "verify_owner", [e, req, cap]);
    call(tx, P.core, "entity", "complete_request", [e, req]);
  });
}
export function armorySetup(tx, { entity, key, inventory, personalTo }) {
  withKey(tx, key, (cap) => {
    call(tx, M(), "armory", "open_slot", [obj(tx, entity), cap, tx.pure.u64(BigInt(inventory))]);
    if (personalTo) call(tx, M(), "armory", "assign_slot", [obj(tx, entity), cap, tx.pure.u64(BigInt(inventory)), tx.pure.id(personalTo)]);
  });
}

// ---------- Mockup recorder ----------

/** Same calls as a Transaction, recorded. `steps()` gives "module::function" lines for the dry-run note. */
export class TxRecorder {
  constructor() {
    this.calls = [];
    const v = (kind) => (x) => ({ $: kind, x });
    this.pure = Object.assign(v("pure"), { u8: v("u8"), u64: v("u64"), bool: v("bool"), string: v("string"), address: v("address"), id: v("id"), option: (t, x) => ({ $: `option<${t}>`, x }), vector: (t, x) => ({ $: `vector<${t}>`, x }) });
    this.object = Object.assign((id) => ({ $: "object", id }), { clock: () => ({ $: "object", id: "0x6" }) });
  }
  receivingRef(r) { return { $: "receiving", r }; }
  moveCall({ target }) { this.calls.push(target.split("::").slice(1).join("::")); const r = { $: "result", n: this.calls.length }; return new Proxy(r, { get: (o, k) => (k === Symbol.iterator ? function* () { yield r; yield r; } : o[k]) }); }
  splitCoins() { this.calls.push("splitCoins"); return [{ $: "coin" }]; }
  mergeCoins() { this.calls.push("mergeCoins"); }
  transferObjects() { this.calls.push("transferObjects"); }
  steps() { return this.calls; }
}
