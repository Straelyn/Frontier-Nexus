// Who can touch my stuff, Cycle 8 preview: for one structure, every action on it, what it does, and who may use it,
// worked out the way CCP's access::resolve does (ADR 0007):
//   an action's handlers push permissions (Withdrawal -> CargoOut, Deposit -> CargoIn, DepositFuel -> Refuel, ...);
//   each permission is met by the rule for (permission, this action), else the rule for the permission,
//   else: open switch on = anyone; main list set = pilots on it; otherwise owner only. An empty rule = anyone.
//   Abandoned = anyone, for everything.
// Anything that lets everyone take items out is flagged red; everyone putting items in, or a rule pointing at a
// contract we don't know, is flagged amber. Fix buttons are dry runs through c8-tx.js.
// Reads c8Access(id) for ?unit=…; demo structures otherwise.
// Usage: mountC8Access(el, { prefix, unit })

import { DEMO, emptyPanel } from "./demo.js?v=390b5477";
import { C8 } from "./c8-config.js?v=390b5477";
import { c8Access, c8Manifest } from "./c8-read.js?v=390b5477";
import * as TX from "./c8-tx.js?v=390b5477";
import * as LL from "./longlist.js?v=390b5477";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let NAMES = {};
const assets = fetch("data/items.json?v=390b5477").then((r) => r.json()).then((n) => { NAMES = n; }).catch(() => {});
const itemName = (t) => NAMES[String(t)] || `item ${t}`;
const KEY = { character: "0x1", characterCap: "0x2", keyRef: { objectId: "0x3", version: "1", digest: "1" } };
function steps(build) {
  const r = new TX.TxRecorder(); build(r);
  const st = r.steps().map((x) => x.split("::").pop());
  return `one transaction, ${st.length} step${st.length === 1 ? "" : "s"} (${st.filter((x, i) => x !== st[i - 1]).join(" → ")})`;
}
const tail = (t) => String(t).split("::").slice(-2).join("::");   // "inventory::CargoOut"
const hex = (bytes) => "0x" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const ours = (t) => !C8.ours.market || String(t).replace(/^0x/, "").startsWith(String(C8.ours.market).replace(/^0x/, ""));

// What each kind of step in an action needs (the permission its handler pushes), and how to say it.
const STEPS = {
  "inventory::Withdrawal": { perm: "inventory::CargoOut", say: (r, slot) => `take ${item(r)} out of ${slot}` },
  "inventory::Deposit": { perm: "inventory::CargoIn", say: (r, slot) => `put ${item(r)} into ${slot}` },
  "inventory::BridgeIn": { game: true, say: () => "the game moves items in" },
  "inventory::BridgeOut": { game: true, say: () => "the game moves items out" },
  "grid_fuel::DepositFuel": { perm: "grid_fuel::Refuel", say: () => "refuel it" },
  "docking::DockAction": { perm: "docking::Dock", say: () => "dock here" },   // CCP 1.1.31: docking checks the unit's Dock permission
  "grid_fuel::FuelBay": { perm: "grid_fuel::OperateFuelBay", say: () => "switch a fuel bay" },
  "grid_generator::Generator": { perm: "grid_generator::OperateGenerator", say: () => "run a generator" },
  "grid_load::GenericModule": { perm: "grid_load::OperateModule", say: () => "switch a module on or off" },
  "power_grid::PowerGrid": { perm: "power_grid::SwitchGrid", say: () => "switch the grid" },
  "power_grid::OnlineRequirement": { cond: "the module is powered" },
  "power_grid::PowerGridRequirement": { cond: "the grid is on" },
  "power_grid::Fits": { cond: "the load still fits" },
  "access_cap::Owner": { owner: true },
};
// Requirements a rule can hold, and who they let in.
const GATES = {
  "hall::Gate": "the stall holder, through the market hall",
  "vault_desk::Gate": "pilots with an approved vault request",
  "buy_order::Filled": "sellers filling your buy order",
  "shop::Paid": "buyers who paid, through your shop",
  "auction::Won": "the auction's winner",
  "project::Counted": "anyone giving to your project (each gift counted)",
  "armory::Personal": "one pilot (their personal slot)",
};
function item(r) {
  // ItemRequirement BCS: four Option<u64> (type_id, variant_id, min, max); we only name the type.
  const d = r.data;
  if (d?.[0] === 1 && d.length >= 9) { let n = 0n; for (let i = 8; i >= 1; i--) n = (n << 8n) | BigInt(d[i]); return `only ${esc(itemName(Number(n)))}`; }
  return "any items";
}

/** Work out who can do each action. lists: Map(manifestId -> name). Returns { rows, policy } with flags. */
export function explain(a, lists = new Map(), slots = new Map()) {
  const listName = (id) => (id ? `<b>${esc(lists.get(id) || `list ${String(id).slice(0, 8)}…`)}</b>` : "");
  const ruleFor = (perm, action) => a.rules.find((r) => tail(r.permission) === perm && r.action === action) || a.rules.find((r) => tail(r.permission) === perm && r.action == null);
  function who(perm, action) {
    if (a.status === "Abandoned") return { text: "Everyone (the structure is abandoned)", flag: "bad" };
    const rule = ruleFor(perm, action);
    if (rule) {
      if (!rule.reqs.length) return { text: "Everyone (an empty rule)", flag: perm === "inventory::CargoOut" ? "bad" : "warn", rule };
      const parts = rule.reqs.map((q) => {
        const t = tail(q.type);
        if (t === "manifest::Member") return { text: `pilots on ${listName(hex(q.data))}` };
        if (GATES[t] && ours(q.type)) return { text: GATES[t] };
        return { text: `only through <code>${esc(t)}</code> (a contract we don't know)`, flag: "warn" };
      });
      return { text: parts.map((x) => x.text).join(" and "), flag: parts.find((x) => x.flag)?.flag || "", rule };
    }
    if (a.open) return { text: "Everyone (the open switch is on)", flag: perm === "inventory::CargoOut" ? "bad" : "warn", open: true };
    if (a.manifest) return { text: `pilots on ${listName(a.manifest)} (the main list)`, flag: "" };
    return { text: "Only you", flag: "" };
  }
  const rows = a.actions.map((act) => {
    const does = [], conds = [], perms = [];
    let owner = false, game = act.game;
    for (const r of act.reqs) {
      const s = STEPS[tail(r.type)];
      if (!s) { does.push(`<code>${esc(tail(r.type))}</code>`); continue; }
      if (s.owner) owner = true;
      if (s.cond) conds.push(s.cond);
      if (s.game) game = true;
      if (s.say) does.push(s.say(r, r.component != null ? `<b>${esc(slots.get(r.component) || `slot ${r.component}`)}</b>` : "it"));
      if (s.perm) perms.push(s.perm);
    }
    let w;
    if (game) w = { text: "The game only", flag: "" };
    else if (owner) w = { text: "Only you", flag: "" };
    else if (!perms.length) w = { text: "Everyone (no permission check in this action)", flag: does.length ? "warn" : "" };
    else {
      const ws = [...new Set(perms)].map((p) => who(p, act.name));
      w = ws.length === 1 ? ws[0] : { text: ws.map((x) => x.text).join("; "), flag: ws.some((x) => x.flag === "bad") ? "bad" : ws.find((x) => x.flag)?.flag || "", rule: ws.find((x) => x.rule)?.rule, open: ws.some((x) => x.open) };
    }
    return { name: act.name, game, does: does.join(", then ") || "nothing", when: conds, ...w, perm: perms[0] };
  });
  const policy = [];
  if (a.status === "Abandoned") policy.push({ text: "Abandoned: anyone can use everything on it and claim it.", flag: "bad" });
  else if (a.status === "Released") policy.push({ text: `Released: a pilot on ${listName(a.manifest) || "the main list"} can claim it.`, flag: "warn" });
  policy.push(a.open ? { text: "Open switch <b>on</b>: anyone meets every permission that has no rule of its own.", flag: "warn", fix: "open" }
    : { text: "Open switch off.", flag: "" });
  policy.push(a.manifest ? { text: `Main list ${listName(a.manifest)}: its pilots meet every permission that has no rule of its own.`, flag: "" } : { text: "No main list: without a rule, only you.", flag: "" });
  return { rows, policy };
}

// Demo: three structures written the way the chain stores them, so explain() is exercised for real.
function demo() {
  const inv = "1nv::inventory::", core = "c0re::", us = (C8.ours.market || "5a1475").replace(/^0x/, "") + "::";
  const R = (type, component = null, data = []) => ({ type, component, data: Uint8Array.from(data) });
  const only = (t) => [1, ...Array.from({ length: 8 }, (_, i) => Number((BigInt(t) >> BigInt(8 * i)) & 255n)), 0, 0, 0];
  const id = (n) => Array.from({ length: 32 }, (_, i) => (i === 31 ? n : 0));
  const online = R("p0w::power_grid::OnlineRequirement");
  const MEMBERS = hex(id(1)), AUDITORS = hex(id(2));
  return [
    { id: "vault", name: "QX4|707 · Vault", open: false, status: "Owned", manifest: MEMBERS,
      slots: [[81, "Shared"], [82, "Vault"], [83, "Nyra Vale"]],
      rules: [
        { permission: inv + "CargoOut", action: "take:82", reqs: [R(core + "manifest::Member", null, id(2))] },
        { permission: inv + "CargoOut", action: "desk-out:82", reqs: [R(us + "vault_desk::Gate")] },
        { permission: inv + "CargoOut", action: "take:83", reqs: [R(us + "armory::Personal")] },
        { permission: inv + "CargoIn", action: "store:83", reqs: [R(us + "armory::Personal")] },
        { permission: inv + "CargoOut", action: "loot:81", reqs: [] },
      ],
      actions: [
        { name: "take:81", reqs: [R(inv + "Withdrawal", 81), online] }, { name: "store:81", reqs: [R(inv + "Deposit", 81), online] },
        { name: "take:82", reqs: [R(inv + "Withdrawal", 82), online] }, { name: "store:82", reqs: [R(inv + "Deposit", 82), online] },
        { name: "desk-out:82", reqs: [R(inv + "Withdrawal", 82), online] },
        { name: "take:83", reqs: [R(inv + "Withdrawal", 83), online] }, { name: "store:83", reqs: [R(inv + "Deposit", 83), online] },
        { name: "loot:81", reqs: [R(inv + "Withdrawal", 81)] },
        { name: "refuel", reqs: [R("p0w::grid_fuel::DepositFuel")] },
        { name: "bridge_out", game: true, reqs: [R(inv + "BridgeOut")] },
      ],
      lists: [[MEMBERS, "Members"], [AUDITORS, "Auditors"]] },
    { id: "post", name: "QX4|707 · Trade Post", open: false, status: "Owned", manifest: null,
      slots: [[81, "Stall 81"], [82, "Stall 82"], [90, "Shop stock"]],
      rules: [
        { permission: inv + "CargoOut", action: "hall-out:81", reqs: [R(us + "hall::Gate")] },
        { permission: inv + "CargoIn", action: "hall-in:81", reqs: [R(us + "hall::Gate")] },
        { permission: inv + "CargoOut", action: "buy:ammo", reqs: [R(us + "shop::Paid")] },
        { permission: inv + "CargoIn", action: "fill:7", reqs: [R("9bad::sneaky::Anything")] },
      ],
      actions: [
        { name: "hall-out:81", reqs: [R(inv + "Withdrawal", 81), online] }, { name: "hall-in:81", reqs: [R(inv + "Deposit", 81), online] },
        { name: "buy:ammo", reqs: [R(inv + "Withdrawal", 90, only(84182)), online] },
        { name: "fill:7", reqs: [R(inv + "Deposit", 90, only(78516))] },
      ],
      lists: [] },
    { id: "home", name: "Home Repository", open: true, status: "Owned", manifest: null,
      slots: [[81, "Main hold"]],
      rules: [{ permission: inv + "CargoIn", action: null, reqs: [] }],
      actions: [{ name: "store", reqs: [R(inv + "Deposit", 81)] }, { name: "take", reqs: [R(inv + "Withdrawal", 81)] }, { name: "refuel", reqs: [R("p0w::grid_fuel::DepositFuel")] }],
      lists: [] },
  ];
}

export async function mountC8Access(el, { prefix: p, unit = "" } = {}) {
  const store = `hub:c8access:${p}`;
  el.innerHTML = `<div class="c8"><div class="aa-dim">reading the chain…</div></div>`;
  await assets;
  let list = null;
  if (unit) {
    try {
      const a = await c8Access(unit);
      const ids = [...new Set([a.manifest, ...a.rules.flatMap((r) => r.reqs.filter((q) => tail(q.type) === "manifest::Member").map((q) => hex(q.data)))].filter(Boolean))];
      const ms = await Promise.all(ids.map((i) => c8Manifest(i).catch(() => null)));
      list = [{ ...a, name: a.name || "this structure", slots: [], lists: ms.filter(Boolean).map((m) => [m.id, m.name]) }];
    } catch { list = null; }
  }
  if (!list && !DEMO) return emptyPanel(el, "Open the hub from a structure's dApp link to see who may use it. Cycle 8 has no player structures yet.");
  const isDemo = !list;
  if (!list) { list = demo(); if (LL.LONG) { const v = list[0]; for (let i = 0; i < 40; i++) { v.actions.push({ name: `take:${200 + i}`, reqs: [{ type: "1nv::inventory::Withdrawal", component: 200 + i, data: new Uint8Array() }] }); v.rules.push({ permission: "1nv::inventory::CargoOut", action: `take:${200 + i}`, reqs: [{ type: "c0re::armory::Personal", component: null, data: new Uint8Array() }] }); }
      list = LL.many(list, 6, (x, i) => ({ ...x, id: `${x.id}-${i}`, name: i ? `${x.name} ${i}` : x.name })); } }
  let pick = localStorage.getItem(store) || list[0].id, confirm = null, note = "", onlyBad = false;
  const chip = (f) => (f === "bad" ? `<span class="${p}-chip bad">open to everyone</span>` : f === "warn" ? `<span class="${p}-chip warn">check</span>` : "");

  function render() {
    const a = list.find((x) => x.id === pick) || list[0];
    pick = a.id; localStorage.setItem(store, pick);
    const ex = explain(a, new Map(a.lists), new Map(a.slots)), policy = ex.policy;
    const RANK = { bad: 0, warn: 1, "": 2 }, rows = ex.rows.map((r, k) => [r, k]).sort((x, y) => RANK[x[0].flag || ""] - RANK[y[0].flag || ""] || x[1] - y[1]).map(([r]) => r);   // problems first
    const flagsOf = (x) => { const e = explain(x, new Map(x.lists), new Map(x.slots)); return [...e.rows, ...e.policy].filter((r) => r.flag); };
    const bad = [...rows, ...policy].filter((r) => r.flag === "bad").length, warn = [...rows, ...policy].filter((r) => r.flag === "warn").length;
    el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${isDemo ? `<span class="aa-demo">DEMO</span> ` : ""}Every action on a structure and who may use it, read from its policy the way the chain checks it.</div>
      ${list.length > 1 ? LL.picker(`access:${p}:pick`, list.map((x) => { const f = flagsOf(x); return { id: x.id, text: x.name, bad: f.some((r) => r.flag === "bad"), html: `${esc(x.name)}${f.some((r) => r.flag === "bad") ? ` <span class="${p}-chip bad">!</span>` : f.length ? ` <span class="${p}-chip warn">${f.length}</span>` : ""}` }; })
          .sort((x, y) => (y.bad ? 1 : 0) - (x.bad ? 1 : 0)), pick, { placeholder: "Find a structure" }) : ""}
      <div class="c8-row"><b>${esc(a.name)}</b>${bad ? `<span class="${p}-chip bad">${bad} open to everyone</span>` : ""}${warn ? `<span class="${p}-chip warn">${warn} to check</span>` : ""}${!bad && !warn ? `<span class="${p}-chip good">nothing open</span>` : ""}</div>
      <div class="c8-items">${policy.map((x) => `<div class="c8-line">${x.text} ${chip(x.flag)}${x.fix === "open" ? `<button data-fixopen="1">Turn it off</button>` : ""}</div>`).join("")}</div>
      ${bad + warn ? `<div class="c8-row"><button class="${onlyBad ? "on" : ""}" data-onlybad="1">${onlyBad ? "Show every action" : `Only problems (${bad + warn})`}</button><span class="aa-dim">${rows.length} actions, problems listed first</span></div>` : ""}
      ${LL.list(`access:${p}:${a.id}:${onlyBad}`, rows.map((r, i) => [r, i]).filter(([r]) => !onlyBad || r.flag), { textOf: ([r]) => `${r.name} ${r.does} ${r.text}`.replace(/<[^>]+>/g, ""), placeholder: "Find an action, slot or list", empty: "No actions.",
        wrap: (h) => `<table class="c8-sales c8-access"><thead><tr><th>Action</th><th>Lets them</th><th>Who</th><th></th></tr></thead><tbody>${h}</tbody></table>`, row: ([r, i]) => `<tr class="${r.flag ? `c8x-${r.flag}` : ""}"><td><code>${esc(r.name)}</code>${r.game ? ` <span class="aa-dim">game</span>` : ""}</td>
        <td>${r.does}${r.when.length ? ` <span class="aa-dim">(while ${r.when.join(", ")})</span>` : ""}</td><td>${r.text} ${chip(r.flag)}</td>
        <td>${r.flag && !r.game ? (confirm === i ? `<span>${r.rule ? "Remove this rule?" : "Switch this action off?"}</span><button class="primary" data-yes="${i}">Yes</button><button data-no="1">No</button>` : `<button data-fix="${i}">${r.rule ? "Remove rule" : "Switch off"}</button>`) : ""}</td></tr>` })}
      <div class="aa-dim">Removing a rule sends that action back to the main list (or only you). The game's own actions can't be changed here.</div>
      <div class="aa-dim c8-note">${note}</div></div>`;

    el.querySelectorAll("[data-onlybad]").forEach((b) => b.addEventListener("click", () => { onlyBad = !onlyBad; render(); }));
    el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => { pick = b.dataset.pick; confirm = null; note = ""; render(); }));
    el.querySelectorAll("[data-fix]").forEach((b) => b.addEventListener("click", () => { confirm = +b.dataset.fix; render(); }));
    el.querySelectorAll("[data-no]").forEach((b) => b.addEventListener("click", () => { confirm = null; render(); }));
    el.querySelectorAll("[data-yes]").forEach((b) => b.addEventListener("click", () => {
      const r = rows[+b.dataset.yes]; confirm = null;
      note = r.rule
        ? `Mockup: ${steps((tx) => TX.accessClearRule(tx, { entity: "0x11", key: KEY, permission: r.rule.permission.startsWith("0x") ? r.rule.permission : "0x" + r.rule.permission, action: r.rule.action }))}. <code>${esc(r.name)}</code> falls back to ${a.manifest ? "the main list" : "only you"}.`
        : `Mockup: ${steps((tx) => TX.accessDisableAction(tx, { entity: "0x11", key: KEY, action: r.name }))}. Nobody can use <code>${esc(r.name)}</code> until you switch it back on.`;
      render();
    }));
    el.querySelectorAll("[data-fixopen]").forEach((b) => b.addEventListener("click", () => {
      note = `Mockup: ${steps((tx) => TX.accessSetOpen(tx, { entity: "0x11", key: KEY, open: false }))}. Permissions without a rule go back to ${a.manifest ? "the main list" : "only you"}.`;
      render();
    }));
  }
  LL.bind(el, () => render());
  render();
}
