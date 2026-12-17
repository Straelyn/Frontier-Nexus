// Live chain ticker (both hubs), like EF-Map's: every event the world contract writes on the public Sui chain,
// plus any extra packages we pass (our auctions, Pelusium…). Reads only the public GraphQL endpoint.
// A strip under the header scrolls the latest events; "Events" opens an inline panel (no popup) with a
// button per kind (on/off + count since the page opened), All / None, Pause, and the full list.
// Names: structures and pilots from their chain objects (metadata.name), in batches; killmails only carry
// game ids, so the pilot's chain id is derived from the world's ObjectRegistry (game-ids.js).
// Usage: mountTicker(el, { prefix: "sf2" | "nx", packages: [{ pkg, label }], onSystem(id) })

import { DEMO, emptyPanel } from "./demo.js?v=206107f2";
import { gameObjectId } from "./game-ids.js?v=206107f2";
import { C8 } from "./c8-config.js?v=206107f2";
import { allPrices, priceMoves } from "./prices.js?v=206107f2";

const GQL = "https://graphql.testnet.sui.io/graphql";
const WORLD = "0x7be18d6294e533bedd9a5d70a96ce8d9d4b87a7c74188ba65d3fe966bbed9d92";
const POLL_MS = 8000, KEEP = 600, KEEP_TICKS = 120, SHOW = 250;
const WORLD_MODULES = ["killmail", "status", "assembly", "gate", "storage_unit", "turret", "network_node", "metadata", "location",
  "energy", "fuel", "inventory", "character", "rift", "access", "extension_freeze"];
const gql = (query, variables) => fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) })
  .then((r) => r.json()).then((r) => { if (r.errors?.length) throw new Error(r.errors[0].message); return r.data; });
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const v = (x) => x?.["@variant"] ?? x;
const num = (n) => Number(n || 0).toLocaleString();

// Kinds, in the order the panel shows them. on = shown by default.
export const KINDS = [
  ["kill", "Kills", true], ["online", "Structure online", true], ["offline", "Structure offline", true],
  ["anchor", "Anchored / unanchored", true], ["built", "New structures", true], ["gate", "Gates linked / unlinked", true],
  ["jump", "Gate jumps", true], ["permit", "Jump permits", true], ["rename", "Renamed", true], ["reveal", "Location revealed", true],
  ["ext", "Extensions", true], ["turret", "Turret lists", true], ["power", "Power", true], ["fuel", "Fuel in / burn on-off", false],
  ["tick", "Fuel burn ticks", false], ["item", "Item moves", true], ["pilot", "New characters", true], ["rift", "Rifts", true],
  ["access", "Sharing & manifests (C8)", true], ["modules", "Modules & layout (C8)", true],
  ["app", "Our dapps & partners", true], ["other", "Other", false],
];

function kindOf(t, j) {
  const [mod, name] = t.split("::");
  if (mod === "killmail") return "kill";
  if (mod === "status") { const a = v(j.action); return a === "ONLINE" ? "online" : a === "OFFLINE" ? "offline" : "anchor"; }
  if (/Created(Event)?$/.test(name) && ["assembly", "gate", "storage_unit", "turret", "network_node"].includes(mod)) return "built";
  if (name === "GateLinkedEvent" || name === "GateUnlinkedEvent") return "gate";
  if (name === "JumpEvent") return "jump";
  if (name === "JumpPermitIssuedEvent") return "permit";
  if (mod === "metadata") return "rename";
  if (mod === "location") return "reveal";
  if (/Extension|Frozen/.test(name)) return "ext";
  if (mod === "turret") return "turret";
  if (mod === "energy") return "power";
  if (mod === "fuel" && name === "FuelEvent") return v(j.action) === "BURNING_UPDATED" ? "tick" : "fuel";
  if (mod === "inventory") return "item";
  if (mod === "character") return "pilot";
  if (mod === "rift") return "rift";
  return "other";
}

// Cycle 8 (new modular contracts, c8-config.js). Everything is an Entity; power, inventory and layout are
// components with their own events. Amounts on the power side are x1e9.
function kindOfC8(t, j) {
  const [mod, name] = t.split("::");
  if (mod === "record") return "kill";
  if (mod === "entity") return name === "EntityCreated" ? "built" : "anchor";
  if (mod === "metadata") return "rename";
  if (mod === "identity") return "pilot";
  if (name === "DesiredStateChanged") return j.online ? "online" : "offline";
  if (name === "PowerToggled") return "power";
  if (name === "DrawChanged") return "tick";
  if (/^Fuel(Added|Withdrawn|Siphoned|LoadDestroyed)$/.test(name)) return "fuel";
  if (mod === "item") return "item";
  if (mod === "access" || mod === "manifest") return "access";
  if (["layout", "grid_load", "grid_generator", "generator", "fuel_bay", "grid_fuel", "power_grid", "inventory"].includes(mod)) return "modules";
  return "other";
}
const SCALE = 1e9;
const qty = (n) => Number(n || 0) / SCALE;
const c8Names = new Map();   // entity id -> name (from MetadataChanged)
const c8Pilots = new Set();   // entity ids that are characters
function ent(id) {
  const n = c8Names.get(id), o = objs.get(id), key = o?.keyId;
  if (n) return `<b>${esc(n)}</b>`;
  if (c8Pilots.has(id)) return `<span class="tk-dim">pilot ${key || short(id)}</span>`;
  return `<span class="tk-dim">creation ${key || short(id)}</span>`;
}
function textC8(e) {
  const j = e.j, name = e.t.split("::")[1];
  switch (e.kind) {
    case "kill": return `☠ <span class="tk-dim">pilot ${esc(j.killer_id?.id)}</span> destroyed <span class="tk-dim">pilot ${esc(j.victim_id?.id)}</span>'s ${v(j.loss_type) === "STRUCTURE" ? "structure" : "ship"} in ${sys(j.solar_system_id?.id)}`;
    case "built": return `${ent(j.entity_id)} <b class="tk-good">created</b>${e.setup ? ` with ${e.setup}` : ""}`;
    case "anchor": return `${ent(j.entity_id)} <b class="tk-bad">removed</b>`;
    case "rename": return `${ent(j.entity_id)} renamed${j.name ? ` to <b>${esc(j.name)}</b>` : " (name cleared)"}`;
    case "pilot": return name === "CharacterCreated" ? `${ent(j.character_id)} <b class="tk-good">created</b> <span class="tk-dim">tribe ${j.tribe_id}</span>` : `${ent(j.character_id)} moved to tribe ${j.tribe_id}`;
    case "online": case "offline": return `${ent(j.entity_id)}: module ${esc(j.module_id)} switched <b class="${j.online ? "tk-good\">on" : "tk-bad\">off"}</b>${e.more ? ` (+${e.more} more)` : ""}`;
    case "power": return `${ent(j.entity_id)} power grid <b class="${j.on ? "tk-good\">on" : "tk-bad\">off"}</b>`;
    case "tick": return `${ent(j.entity_id)}: module ${esc(j.module_id)} now draws ${num(qty(j.active_draw))} MW`;
    case "fuel": {
      const f = esc(typeName(j.fuel_type));
      return name === "FuelAdded" ? `${ent(j.entity_id)}: +${num(qty(j.amount))} ${f} fuel (${num(qty(j.resulting_amount))} in bay)`
        : name === "FuelWithdrawn" ? `${ent(j.entity_id)}: took out ${num(qty(j.quantity))} ${f} fuel`
        : name === "FuelSiphoned" ? `${ent(j.entity_id)}: ${num(qty(j.quantity))} ${f} fuel siphoned by the game`
        : `${ent(j.entity_id)}: ${num(qty(j.quantity))} ${f} fuel destroyed`;
    }
    case "item": {
      const verb = { ItemMinted: "brought in", ItemDeposited: "deposited", ItemWithdrawn: "withdrew", ItemBurned: "used up", ItemsDeposited: "deposited", ItemsWithdrawn: "withdrew", ItemsDestroyed: "lost" }[name] || humanize(name);
      const list = j.key ? `${esc(typeName(j.key.type_id))} ${num(j.quantity)}` : `${(j.items || j.balances || []).length} stacks`;
      return `${ent(j.entity_id)}: ${verb} ${list}`;
    }
    case "access": return name === "ManifestCreated" ? `new manifest <b>${esc(j.name)}</b>`
      : name === "ManifestRenamed" ? `manifest renamed to <b>${esc(j.name)}</b>`
      : name === "CharactersAdded" ? `${j.characters?.length || 0} pilot(s) added to a manifest`
      : name === "CharactersRemoved" ? `${j.characters?.length || 0} pilot(s) removed from a manifest`
      : name === "ManifestAttached" ? `${ent(j.entity_id)} now follows a manifest`
      : name === "ManifestDetached" ? `${ent(j.entity_id)} dropped its manifest`
      : name === "OpenChanged" ? `${ent(j.entity_id)} ${j.open ? "opened to everyone" : "closed to the public"}`
      : name === "RuleChanged" ? `${ent(j.entity_id)}: access rule ${j.set ? "set" : "cleared"}`
      : name === "StatusChanged" ? `${ent(j.entity_id)} ownership ${esc(String(v(j.status)).toLowerCase())}`
      : `${ent(j.entity_id)} ${esc(humanize(name))}`;
    case "modules": return `${ent(j.entity_id)}: ${e.setup || esc(humanize(name))}`;
    default: return `<span class="tk-dim">${esc(e.t.split("::")[0])}</span> ${esc(humanize(name))}`;
  }
}
// One C8 transaction often writes dozens of layout / power / fuel-bay events for one Creation. Fold them:
// created + set up -> one "created with ..." line; otherwise one "modules" line per entity per transaction.
function mergeC8(evs) {
  const drop = new Set(), byTx = new Map();
  for (const e of evs) if (e.world === "c8" && e.tx) byTx.set(e.tx, [...(byTx.get(e.tx) || []), e]);
  for (const list of byTx.values()) {
    for (const p of list.filter((e) => e.t === "identity::CharacterCreated"))
      list.filter((e) => e.kind === "built" && e.j.entity_id === p.j.character_id).forEach((e) => drop.add(e));
    list.filter((e) => /AccessCap(Created|Destroyed)/.test(e.t)).forEach((e) => drop.add(e));
    const byEnt = new Map();
    for (const e of list) if (e.kind === "modules" || e.kind === "fuel" || e.kind === "online" || e.kind === "offline" || e.kind === "power")
      byEnt.set(e.j.entity_id, [...(byEnt.get(e.j.entity_id) || []), e]);
    for (const [id, es] of byEnt) {
      const mods = es.filter((e) => e.kind === "modules");
      const sw = es.filter((e) => e.kind === "online" || e.kind === "offline");
      if (sw.length > 1) { sw[0].more = sw.length - 1; sw.slice(1).forEach((e) => drop.add(e)); }
      if (!mods.length) continue;
      const c = (re) => mods.filter((e) => re.test(e.t)).length;
      const parts = [];
      const add = (n, w) => n && parts.push(`${n} ${w}${n === 1 ? "" : "s"}`);
      add(c(/SectionAdded/), "section"); add(c(/ModuleAdded|ModuleConnected/) ? Math.max(c(/ModuleAdded/), c(/ModuleConnected/)) : 0, "module");
      add(c(/GeneratorInstalled/), "generator"); add(c(/FuelBayInstalled/), "fuel bay"); add(c(/InventoryInstalled/), "inventory");
      if (c(/PowerGridInstalled/)) parts.unshift("a power grid");
      const removed = c(/Uninstalled|Removed|Detached|Disconnected/);
      const summary = parts.length ? parts.join(", ") : removed ? `${removed} parts removed` : "";
      const created = list.find((e) => e.kind === "built" && e.j.entity_id === id && !drop.has(e));
      if (created && summary) { created.setup = summary; mods.forEach((e) => drop.add(e)); continue; }
      const head = mods[0];
      head.setup = summary ? (removed && parts.length ? `set up ${summary}; ${removed} parts removed` : parts.length ? `set up ${summary}` : `taken apart (${summary})`) : `${mods.length} layout changes`;
      mods.slice(1).forEach((e) => drop.add(e));
      es.filter((e) => e.kind === "fuel" && (created || head) && /FuelLoadDestroyed/.test(e.t) && removed).forEach((e) => drop.add(e));
    }
  }
  return evs.filter((e) => !drop.has(e));
}

// ---- names (cached for the page) ----
const objs = new Map();      // object id -> { name, typeId, kind } | null, or a pending Promise
let registry = null;
const items = fetch("data/items.json?v=206107f2").then((r) => r.json()).catch(() => ({}));
let ITEMS = {};
items.then((x) => (ITEMS = x));
async function loadObjects(ids) {
  const want = [...new Set(ids.filter((id) => id && !objs.has(id)))];
  for (let i = 0; i < want.length; i += 50) {
    const part = want.slice(i, i + 50);
    part.forEach((id) => objs.set(id, null));
    try {
      const d = await gql(`query($k:[ObjectKey!]!){multiGetObjects(keys:$k){address asMoveObject{contents{type{repr} json}}}}`, { k: part.map((address) => ({ address })) });
      for (const o of d.multiGetObjects || []) {
        const c = o?.asMoveObject?.contents;
        if (c) objs.set(o.address, { name: c.json?.metadata?.name || "", typeId: c.json?.type_id, kind: c.type.repr.split("::")[1], keyId: c.json?.key?.id });
      }
    } catch { part.forEach((id) => objs.delete(id)); }
  }
}
const pilotIds = new Map(); // game id -> chain id
async function charIdOf(gameId) {
  if (!pilotIds.has(gameId)) {
    if (!registry) registry = (await gql(`query($t:String!){objects(first:1,filter:{type:$t}){nodes{address}}}`, { t: `${WORLD}::object_registry::ObjectRegistry` })).objects.nodes[0]?.address;
    pilotIds.set(gameId, registry ? gameObjectId(registry, WORLD, gameId) : null);
  }
  return pilotIds.get(gameId);
}
// Rolled items carry their variant in the high bits: type_id = (variant << 32) | base type.
const typeName = (id) => { if (!id) return ""; const n = BigInt(id), base = n & 0xffffffffn; return ITEMS[String(n)] || ITEMS[String(base)] || `type ${base}`; };
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "?");
function who(id) { const o = objs.get(id); return o && o.name ? `<b>${esc(o.name)}</b>` : `<span class="tk-dim">pilot ${short(id)}</span>`; }
function what(id, typeId) {
  const o = objs.get(id), t = typeName(typeId ?? o?.typeId);
  return o?.name ? `<b>${esc(o.name)}</b>${t ? ` <span class="tk-dim">(${esc(t)})</span>` : ""}` : t ? `a <b>${esc(t)}</b>` : `<span class="tk-dim">structure ${short(id)}</span>`;
}
const sys = (id) => `<button class="tk-sys" data-sys="${id}">system ${id}</button>`;
const humanize = (n) => n.replace(/Event(V\d+)?$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();

function text(e) {
  const j = e.j, [mod, name] = e.t.split("::");
  if (e.label) return `<span class="tk-tag">${esc(e.label)}</span> ${esc(humanize(name))}`;
  if (e.world === "c8") return `<span class="tk-tag tk-c8">C8</span> ${textC8(e)}`;
  switch (e.kind) {
    case "kill": return `☠ ${who(e.killer)} destroyed ${who(e.victim)}'s ${v(j.loss_type) === "STRUCTURE" ? "structure" : "ship"} in ${sys(j.solar_system_id?.item_id)}`;
    case "online": return `${what(j.assembly_id)} came <b class="tk-good">online</b>${e.produce ? " and started producing power" : ""}${e.node ? `, powered by ${what(e.node)}` : ""}`;
    case "offline": return `${what(j.assembly_id)} went <b class="tk-bad">offline</b>${e.produceStop ? " and stopped producing power" : ""}${e.alsoOff ? `, taking ${e.alsoOff} structure${e.alsoOff === 1 ? "" : "s"} with it` : ""}${e.freed ? `, freeing power on ${what(e.freed)}` : ""}`;
    case "anchor": return `${what(j.assembly_id)} ${esc(String(v(j.action)).toLowerCase())}${e.freed ? `, freeing power on ${what(e.freed)}` : ""}`;
    case "built": return `${what(j.assembly_id || j.storage_unit_id || j.turret_id || j.network_node_id, j.type_id)} <b class="tk-good">built</b>`;
    case "gate": return `gate ${what(j.source_gate_id)} ${name === "GateLinkedEvent" ? "linked to" : "unlinked from"} ${what(j.destination_gate_id)}`;
    case "jump": return `${who(j.character_id)} jumped ${what(j.source_gate_id)} → ${what(j.destination_gate_id)}`;
    case "permit": return `jump permit for ${who(j.character_id)} at ${what(j.source_gate_id)}`;
    case "rename": return `${what(j.assembly_id)} renamed${j.name ? ` to <b>${esc(j.name)}</b>` : " (name cleared)"}`;
    case "reveal": return `${what(j.assembly_id, j.type_id)} revealed in ${sys(j.solarsystem)}`;
    case "ext": return `${what(j.assembly_id)}: extension ${/Revoked/.test(name) ? "removed" : /Frozen/.test(name) ? "frozen" : `set to <b>${esc(String(j.extension_type || "").split("::").slice(1).join("::"))}</b>`}`;
    case "turret": return `${what(j.turret_id)} changed its target list`;
    case "power": return name === "StartEnergyProductionEvent" ? `${what(j.energy_source_id)} started producing power`
      : name === "StopEnergyProductionEvent" ? `${what(j.energy_source_id)} stopped producing power`
      : `${what(j.energy_source_id)} ${name === "EnergyReservedEvent" ? "now powers" : "stopped powering"} a ${esc(typeName(j.assembly_type_id))}`;
    case "fuel": case "tick": {
      const a = v(j.action), d = Number(j.new_quantity) - Number(j.old_quantity);
      return `${what(j.assembly_id)}: ${a === "BURNING_UPDATED" ? `burned ${num(-d)}` : a === "DEPOSITED" ? `+${num(d)}` : esc(String(a).toLowerCase().replace("_", " "))} ${esc(typeName(j.type_id))} (${num(j.new_quantity)} left)`;
    }
    case "item": {
      const verb = { ItemMinted: "brought in", ItemDeposited: "deposited", ItemWithdrawn: "withdrew", ItemBurned: "used up", ItemDestroyed: "lost" }[name.replace(/Event(V\d+)?$/, "")] || humanize(name);
      const list = e.stacks ? [...e.stacks].map(([n, q]) => `${esc(n)} ${num(q)}`).join(" · ") : `${esc(typeName(j.type_id))} ${num(j.quantity)}`;
      return `${j.character_id ? `${who(j.character_id)} ` : ""}${verb} ${list} ${j.character_id ? "at" : "from"} ${what(j.assembly_id)}`;
    }
    case "pilot": return `new pilot ${who(j.character_id)}${j.tribe_id ? ` <span class="tk-dim">tribe ${j.tribe_id}</span>` : ""}`;
    case "rift": return `rift ${name === "RiftSpawnedEvent" ? "spawned" : "location broadcast"}${j.solarsystem ? ` in ${sys(j.solarsystem)}` : ""}`;
    default: return `<span class="tk-dim">${esc(mod)}</span> ${esc(humanize(name))}`;
  }
}
async function names(evs) {
  const ids = [];
  for (const e of evs) {
    const j = e.j;
    if (e.world === "c8") {
      if (e.t === "metadata::MetadataChanged" && j.name && !c8Names.has(j.entity_id)) c8Names.set(j.entity_id, j.name);
      if (/^identity::Character/.test(e.t)) c8Pilots.add(j.character_id);
      if (e.t === "entity::EntityCreated" && j.key?.id && !objs.has(j.entity_id)) objs.set(j.entity_id, { name: "", keyId: j.key.id, kind: "entity" });
      ids.push(j.entity_id, j.character_id);
      continue;
    }
    if (e.kind === "kill") { e.killer = await charIdOf(j.killer_id?.item_id); e.victim = await charIdOf(j.victim_id?.item_id); ids.push(e.killer, e.victim); }
    ids.push(j.assembly_id, j.storage_unit_id, j.turret_id, j.network_node_id, j.source_gate_id, j.destination_gate_id, j.character_id, j.energy_source_id);
  }
  await loadObjects(ids.filter((x) => typeof x === "string" && x.startsWith("0x")));
}

// One transaction, one line. The game writes several events per action:
//  placing  = owner key + "anchored" + blank name + "created"     -> one "built" line
//  node on  = fuel burn started + power started + node online   -> "came online and started producing power"
//  node off = power stopped + node offline + its structures off  -> "went offline …, taking N structures with it"
//  switch on/off a structure = node reserves/releases power + status -> "came online, powered by <node>"
function mergeTx(evs) {
  const byTx = new Map();
  for (const e of evs) if (e.tx) byTx.set(e.tx, [...(byTx.get(e.tx) || []), e]);
  const drop = new Set();
  for (const list of byTx.values()) {
    if (list.length < 2) continue;
    const st = (a, ...acts) => list.find((e) => e.t === "status::StatusChangedEvent" && e.j.assembly_id === a && acts.includes(v(e.j.action)));
    const idOf = (e) => e.j.assembly_id || e.j.storage_unit_id || e.j.turret_id || e.j.network_node_id;
    for (const b of list.filter((e) => e.kind === "built")) {
      const x = idOf(b);
      for (const e of list) if (e !== b && ((e.t === "status::StatusChangedEvent" && e.j.assembly_id === x && v(e.j.action) === "ANCHORED")
        || (e.kind === "rename" && e.j.assembly_id === x && !e.j.name) || e.t === "access::OwnerCapCreatedEvent")) drop.add(e);
    }
    for (const p of list.filter((e) => e.kind === "power")) {
      const node = p.j.energy_source_id, name = p.t.split("::")[1];
      if (name === "StartEnergyProductionEvent") {
        const on = st(node, "ONLINE");
        if (on) { on.produce = true; drop.add(p); list.filter((e) => e.kind === "fuel" && e.j.assembly_id === node).forEach((e) => drop.add(e)); }
      } else if (name === "StopEnergyProductionEvent") {
        const off = st(node, "OFFLINE");
        if (off) {
          off.produceStop = true; drop.add(p);
          const rest = list.filter((e) => e !== off && e.t === "status::StatusChangedEvent" && v(e.j.action) === "OFFLINE");
          off.alsoOff = rest.length; rest.forEach((e) => drop.add(e));
          list.filter((e) => e.kind === "fuel" && e.j.assembly_id === node).forEach((e) => drop.add(e));
        }
      } else {
        const reserve = name === "EnergyReservedEvent", tid = String(p.j.assembly_type_id);
        const cands = list.filter((e) => e.t === "status::StatusChangedEvent" && !drop.has(e) && !e.node && !e.freed
          && (reserve ? v(e.j.action) === "ONLINE" : ["OFFLINE", "UNANCHORED"].includes(v(e.j.action))) && e.j.assembly_id !== node);
        const hit = cands.find((e) => String(objs.get(e.j.assembly_id)?.typeId) === tid) || cands[0];
        if (hit) { reserve ? (hit.node = node) : (hit.freed = node); drop.add(p); }
      }
    }
  }
  return evs.filter((e) => !drop.has(e));
}

// One pilot moving many stacks in the same second is one line: "brought in Silica 11,201 · Water 6,031".
function mergeItems(evs) {
  const out = [], at = new Map();
  for (const e of evs) {
    if (e.kind !== "item") { out.push(e); continue; }
    const k = [e.t, e.j.character_id, e.j.assembly_id, Math.floor(e.ts / 1000)].join("|"), g = at.get(k);
    const add = (x) => { const n = typeName(x.j.type_id); x.stacks.set(n, (x.stacks.get(n) || 0) + Number(x.j.quantity || 0)); };
    if (g) add(Object.assign(e, { stacks: g.stacks })) ; else { e.stacks = new Map(); add(e); at.set(k, e); out.push(e); }
  }
  return out;
}

// ---- price arrows: C8 market prices vs a week earlier (demo, marked, until there are sales) ----
const prices = { moves: [], demo: false };
async function loadPrices() {
  let sales = await allPrices().catch(() => []), demo = false;
  if (!priceMoves(sales).length && DEMO) { sales = (await import("./c8-assets.js?v=206107f2")).demoSales(); demo = true; }
  ITEMS = Object.keys(ITEMS).length ? ITEMS : await items;
  Object.assign(prices, { moves: priceMoves(sales).slice(0, 8), demo });
  feed.subs.forEach((f) => f());
}
function priceText(m) {
  const up = m.pct >= 0.5, down = m.pct <= -0.5, n = m.now >= 100 ? m.now.toFixed(0) : m.now >= 10 ? m.now.toFixed(1) : m.now.toFixed(2);
  return `<span class="tk-item tk-price"><b>${esc(ITEMS[m.typeId] || `item ${m.typeId}`)}</b> ${n} <span class="${up ? "tk-good\">▲" : down ? "tk-bad\">▼" : "tk-dim\">▶"} ${Math.abs(m.pct).toFixed(1)}%</span></span>`;
}

/** Numbers for the header's readout lines: events and kills seen since the page opened, the biggest price move. */
export function tickerStats() {
  const sum = (f) => Object.entries(feed.counts).reduce((n, [k, v]) => n + (f(k) ? v : 0), 0);
  const m = prices.moves[0];
  return { started: feed.started && !feed.error, events: sum(() => true), kills: sum((k) => k.endsWith(":kill")), jumps: sum((k) => k.endsWith(":jump")),
    move: m ? { name: ITEMS[m.typeId] || `item ${m.typeId}`, now: m.now, pct: m.pct, demo: prices.demo } : null };
}

// ---- feed (one per page, shared by every mount) ----
const feed = { events: [], counts: {}, subs: new Set(), fresh: new Set(), started: false, paused: false, error: "" };
/** For the NEXUS ring's pulse mode: fn(events) for each batch of new events (not the opening fill). Returns an unsubscribe. */
export function onTicker(fn) { feed.fresh.add(fn); return () => feed.fresh.delete(fn); }
/** Newest event of these kinds we hold (opening fill included), events of these kinds since `ms` ago, and the feed's state. */
export function tickerPulse(kinds, ms) {
  const k = new Set(kinds), list = feed.events.filter((e) => k.has(e.kind));
  return { last: list[0]?.ts || 0, recent: list.filter((e) => e.ts > Date.now() - ms).length, started: feed.started, error: feed.error };
}
/** Events of the last `ms` (not fuel ticks), newest first: the ring's dim history dots. */
export const tickerRecent = (ms) => feed.events.filter((e) => e.kind !== "tick" && e.ts > Date.now() - ms);
async function pull(src, first) {
  const out = [];
  if (first) {
    // Opening fill: the newest 20 of each world module (fuel separately), so a burst of routine fuel ticks
    // can't hide the kills, jumps and renames. Then follow the whole package from its newest cursor.
    const head = await gql(`query($t:String!){events(last:1,filter:{type:$t}){pageInfo{endCursor} nodes{timestamp}}}`, { t: src.pkg });
    src.cursor = head.events.pageInfo.endCursor;
    const mods = src.world === "live" ? WORLD_MODULES : [""];
    const pages = await Promise.all(mods.map((m) => gql(`query($t:String!){events(last:${src.world === "live" ? 20 : src.world === "c8" ? 40 : 50},filter:{type:$t}){nodes{timestamp transaction{digest} contents{type{repr} json}}}}`, { t: m ? `${src.pkg}::${m}` : src.pkg }).catch(() => null)));
    for (const d of pages) if (d) out.push(...d.events.nodes);
  } else {
    for (let p = 0; p < 10; p++) {
      const d = await gql(`query($t:String!,$c:String){events(first:50,after:$c,filter:{type:$t}){pageInfo{endCursor hasNextPage} nodes{timestamp transaction{digest} contents{type{repr} json}}}}`, { t: src.pkg, c: src.cursor });
      out.push(...d.events.nodes);
      if (d.events.pageInfo.endCursor) src.cursor = d.events.pageInfo.endCursor;
      if (!d.events.pageInfo.hasNextPage) break;
    }
  }
  return out.map((n) => {
    const t = n.contents.type.repr.split("::").slice(1).join("::").replace(/<.*$/, ""), j = n.contents.json || {};
    return { ts: Date.parse(n.timestamp), tx: n.transaction?.digest, t, j, world: src.world || "live", label: src.label,
      kind: src.label ? "app" : src.world === "c8" ? kindOfC8(t, j) : kindOf(t, j) };
  });
}
async function tick(sources, first) {
  if (feed.paused && !first) return;
  try {
    const got = (await Promise.all(sources.map((s) => pull(s, first).catch(() => [])))).flat().sort((a, b) => b.ts - a.ts);
    feed.error = "";
    if (got.length) {
      await items; await names(got.filter((e) => e.kind !== "tick"));
      const merged = mergeC8(mergeItems(mergeTx(got)));
      for (const e of merged) { const k = `${e.world}:${e.kind}`; feed.counts[k] = (feed.counts[k] || 0) + 1; }
      if (!first) feed.fresh.forEach((f) => f(merged));
      let ticks = 0, rest = 0;   // fuel ticks get a small share, so they never push real events out
      feed.events = [...merged, ...feed.events].sort((a, b) => b.ts - a.ts)
        .filter((e) => (e.kind === "tick" ? ++ticks <= KEEP_TICKS : ++rest <= KEEP));
    }
  } catch (err) { feed.error = "chain unreachable"; }
  feed.subs.forEach((f) => f());
}
function start(packages) {
  if (feed.started) return;
  feed.started = true;
  const sources = [{ pkg: WORLD, world: "live" }, ...Object.values(C8.packages).map((pkg) => ({ pkg, world: "c8" })),
    ...packages.filter((p) => p.pkg).map((p) => ({ pkg: p.pkg, label: p.label, world: "app" }))];
  tick(sources, true).then(() => setInterval(() => tick(sources, false), POLL_MS));
  loadPrices(); setInterval(loadPrices, 10 * 60e3);
}

export function mountTicker(el, { prefix: p, packages = [], onSystem } = {}) {
  const store = `hub:ticker:${p}`;
  const on = new Set(JSON.parse(localStorage.getItem(store) || "null") || KINDS.filter((k) => k[2]).map((k) => k[0]));
  let open = false, world = localStorage.getItem(`${store}:world`) || "live";
  const inWorld = (w) => w === "app" || world === "both" || w === world;
  const count = (k) => Object.entries(feed.counts).reduce((s, [key, n]) => { const [w, kk] = key.split(":"); return s + (kk === k && inWorld(w) ? n : 0); }, 0);
  const save = () => localStorage.setItem(store, JSON.stringify([...on]));
  const time = (ts) => { const d = new Date(ts), t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${t.slice(0, 5)}`; };
  el.innerHTML = `<div class="tk ${p}-tk"><div class="tk-bar">
      <button class="tk-live" data-pause="1"><span class="tk-dot"></span><span class="tk-livet">Live</span></button>
      <div class="tk-window"><div class="tk-strip"></div></div>
      <button class="tk-open" data-open="1"><span class="tk-opent">Events</span> <span class="tk-dim tk-total"></span></button></div>
    <div class="tk-panel" hidden></div></div>`;
  const $ = (s) => el.querySelector(s);
  let lastStrip = "";
  function render() {   // only what changed: the strip keeps scrolling, the list keeps its scroll position
    const shown = feed.events.filter((e) => on.has(e.kind) && inWorld(e.world));
    $(".tk-live").classList.toggle("off", feed.paused); $(".tk-livet").textContent = feed.paused ? "Paused" : "Live";
    $(".tk-opent").textContent = open ? "Close" : "Events"; $(".tk-total").textContent = shown.length;
    const px = prices.moves.length ? `<span class="tk-item tk-price"><span class="tk-tag tk-c8">PRICES${prices.demo ? " · DEMO" : ""}</span> <span class="tk-dim">EVE each, vs a week ago</span></span>${prices.moves.map(priceText).join("")}` : "";
    const items = px + shown.slice(0, 14).map((e) => `<span class="tk-item k-${e.kind}"><span class="tk-time">${time(e.ts)}</span> ${text(e)}</span>`).join("");
    const html = items ? `${items}<span class="tk-gap"></span>${items}` : `<span class="tk-dim">${feed.error || (feed.started ? "Waiting for activity…" : "reading the chain…")}</span>`;
    if (html !== lastStrip) { $(".tk-strip").innerHTML = html; $(".tk-strip").classList.toggle("moving", !!items); lastStrip = html; }
    const panel = $(".tk-panel");
    panel.hidden = !open;
    if (!open) return;
    const top = panel.querySelector(".tk-list")?.scrollTop || 0;
    const W = [["live", "Live game"], ["c8", `Cycle 8 test (${C8.env})`], ["both", "Both"]];
    panel.innerHTML = `<div class="tk-kinds tk-worlds">${W.map(([k, l]) => `<button class="tk-kind${world === k ? " on" : ""}" data-world="${k}">${l}</button>`).join("")}</div>
      <div class="tk-kinds">${KINDS.map(([k, label]) => `<button class="tk-kind${on.has(k) ? " on" : ""}" data-kind="${k}">${label} <span class="tk-n">${count(k)}</span></button>`).join("")}
        <button data-all="1">All</button><button data-none="1">None</button></div>
      <div class="tk-dim tk-help">Every event on the public chain since this page opened (plus the most recent ones before it); counts are since then too. Fuel burn ticks are the game's routine fuel updates, every 15–30 min per node (in Cycle 8: a module's power draw changing). Cycle 8 test = CCP's new modular contracts on testnet, ids in c8-config.js.</div>
      <div class="tk-list">${shown.slice(0, SHOW).map((e) => `<div class="tk-row k-${e.kind}"><span class="tk-time">${time(e.ts)}</span><span>${text(e)}</span></div>`).join("") || `<div class="tk-dim">Nothing of the kinds switched on yet.</div>`}</div>`;
    panel.querySelector(".tk-list").scrollTop = top;
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.sys) { onSystem?.(d.sys); return; }
    if (d.world) { world = d.world; localStorage.setItem(`${store}:world`, world); lastStrip = ""; render(); return; }
    if (d.pause) feed.paused = !feed.paused;
    else if (d.open) open = !open;
    else if (d.kind) { on.has(d.kind) ? on.delete(d.kind) : on.add(d.kind); save(); }
    else if (d.all) { KINDS.forEach(([k]) => on.add(k)); save(); }
    else if (d.none) { on.clear(); save(); }
    else return;
    render();
  });
  feed.subs.add(render);
  render();
  start(packages);
}
