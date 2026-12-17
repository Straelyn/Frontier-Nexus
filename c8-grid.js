// Nodes tab, Cycle 8 preview: one Creation's power grid read from CCP's new modular contracts (c8-read.js).
// In C8 there are no network-node objects: every Creation (structure or ship) carries its own PowerGrid with
// generators, fuel bays and modules, each module with the owner's desired on/off. Read-only until our C8
// package exists; the switches show what the hub will send (grid on/off, per-module desired state, bulk = one PTB).
// Usage: mountC8Grid(el, { prefix: "sf2" | "nx", wallet })

import { C8 } from "./c8-config.js?v=9dc70fd1";
import { c8Recent, c8Entity, c8Pilot, c8Owned, c8Items } from "./c8-read.js?v=9dc70fd1";
import { setPower, TxRecorder } from "./c8-tx.js?v=9dc70fd1";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (n, d = 1) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d });
let ITEMS = {};
const items = fetch("data/items.json?v=9dc70fd1").then((r) => r.json()).then((x) => (ITEMS = x)).catch(() => {});
const tname = (id) => ITEMS[String(id)] || `type ${id}`;

export function mountC8Grid(el, { prefix: p, wallet } = {}) {
  let picks = [], cur = null, ent = null, msg = "", busy = false;
  const pending = new Map();   // module id -> wanted on/off; applied together in one transaction
  let gridWant = null;
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  function render() {
    const g = ent?.grid;
    el.innerHTML = `<div class="c8">
      <div class="c8-head"><span class="tk-tag tk-c8">C8</span> CCP's new modular contracts, <b>${esc(C8.env)}</b> deployment on testnet (tenant ${esc(C8.tenant)}). Read-only preview: at launch this replaces the node list above.</div>
      <div class="c8-picks">${picks.length ? picks.map((x) => `<button class="${x.id === cur ? "on" : ""}" data-pick="${x.id}">${esc(x.name || `creation ${x.key}`)}</button>`).join("") : `<span class="tk-dim">${busy ? "reading the chain…" : "no creations found"}</span>`}</div>
      ${msg ? `<div class="tk-dim">${esc(msg)}</div>` : ""}
      ${ent ? `<div class="c8-card">
        <div class="c8-row"><b>${esc(ent.name || `creation ${ent.key}`)}</b> <span class="tk-dim">${esc(ent.id.slice(0, 8))}…${esc(ent.id.slice(-4))}</span>
          ${g ? chip(g.on ? "on" : "off", g.on ? "GRID ON" : "GRID OFF") : chip("off", "NO GRID")}
          ${chip("", ent.policy?.open ? "OPEN TO ALL" : ent.policy?.manifest ? "MANIFEST" : "OWNER ONLY")}
          ${ent.layout ? `<span class="tk-dim">${ent.layout.sections} section${ent.layout.sections === 1 ? "" : "s"}, ${ent.layout.modules} slots</span>` : ""}</div>
        ${g ? `<div class="c8-row tk-dim">needs ${num(g.needMw, 2)} MW of ${num(g.maxMw, 2)} MW online · as of last settle ${new Date(g.settledAt).toLocaleString([], { hour12: false })}</div>
        <div class="c8-cols">
          <div><h4>Generators</h4>${g.generators.map((x) => `<div class="c8-line">${chip(x.on ? "on" : "off", x.on ? "ON" : "OFF")} ${num(x.maxMw)} MW · burns ${esc(tname(x.fuelType))}</div>`).join("") || `<div class="tk-dim">none</div>`}
            <h4>Fuel bays</h4>${g.bays.map((b) => `<div class="c8-line">${chip(b.on ? "on" : "off", b.on ? "ON" : "OFF")} ${num(b.fuel)} ${esc(tname(b.fuelType))}</div>`).join("") || `<div class="tk-dim">none</div>`}
            ${ent.inventories.length ? `<h4>Inventories</h4>${ent.inventories.map((i, k) => `<div class="c8-line">${esc(i.name || `slot ${k + 1}`)} · ${i.count} stack${i.count === 1 ? "" : "s"} <button data-inv="${k}">Show</button><div class="c8-inv" data-invout="${k}"></div></div>`).join("")}` : ""}</div>
          <div><h4>Modules</h4>${g.modules.map((m) => `<div class="c8-line">${chip(m.on ? "on" : "off", m.on ? "ON" : "OFF")} ${esc(tname(ent.modules.find((x) => x.component === m.id)?.typeId))} <span class="tk-dim">${m.needMw ? `${num(m.needMw, 2)} MW ${m.kind === "Elastic" ? "elastic" : "firm"}` : "no draw"}</span>
            <button class="${pending.has(m.id) ? "on" : ""}" data-dry="${m.id}">${pending.has(m.id) ? (pending.get(m.id) ? "→ online" : "→ offline") : m.on ? "Offline" : "Online"}</button></div>`).join("") || `<div class="tk-dim">none</div>`}</div>
        </div>` : ""}
        ${g ? `<div class="c8-row"><button class="${gridWant != null ? "on" : ""}" data-grid="1">${gridWant != null ? (gridWant ? "Grid → on" : "Grid → off") : g.on ? "Switch grid off" : "Switch grid on"}</button>
          <button data-all="1">All modules on</button><button data-none="1">All modules off</button><button data-clear="1">Clear</button>
          <button class="primary" data-apply="1" ${pending.size || gridWant != null ? "" : "disabled"}>Apply ${pending.size + (gridWant != null ? 1 : 0)} change${pending.size + (gridWant != null ? 1 : 0) === 1 ? "" : "s"}</button></div>` : ""}
        <div class="c8-row tk-dim">Owner actions: ${ent.actions.owner.length ? ent.actions.owner.map(esc).join(", ") : "none yet (our shop / auction actions go here)"}</div>
      </div>` : ""}</div>`;
  }
  async function load(id) {
    cur = id; ent = null; msg = "reading…"; pending.clear(); gridWant = null; render();
    try { await items; ent = await c8Entity(id); msg = ent ? "" : "That creation is gone from the chain."; } catch (e) { msg = `chain unreachable (${e.message})`; }
    render();
  }
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    if (b.dataset.pick) load(b.dataset.pick);
    else if (b.dataset.dry) {   // queue a switch; a second click un-queues it
      const m = ent.grid.modules.find((x) => x.id === b.dataset.dry);
      pending.has(m.id) ? pending.delete(m.id) : pending.set(m.id, !m.on);
      msg = ""; render();
    }
    else if (b.dataset.grid) { gridWant = gridWant != null ? null : !ent.grid.on; render(); }
    else if (b.dataset.all || b.dataset.none) { for (const m of ent.grid.modules) { if (m.on !== !!b.dataset.all) pending.set(m.id, !!b.dataset.all); else pending.delete(m.id); } render(); }
    else if (b.dataset.clear) { pending.clear(); gridWant = null; msg = ""; render(); }
    else if (b.dataset.apply) {
      const r = new TxRecorder(), key = { character: "0x1", characterCap: "0x2", keyRef: { objectId: "0x3", version: "1", digest: "1" } };
      setPower(r, { entity: ent.id, key, grid: gridWant ?? undefined, changes: [...pending].map(([module, on]) => ({ module, on })) });
      msg = `Mockup: one transaction, ${r.steps().length} steps: borrow this creation's key off your pilot, ${gridWant != null ? `grid ${gridWant ? "on" : "off"}, ` : ""}${pending.size} module switch${pending.size === 1 ? "" : "es"} (each: interact → set_desired_state → verify_owner → complete), key back. Signed with your wallet in the real hub.`;
      pending.clear(); gridWant = null; render();
    }
    else if (b.dataset.inv) {
      const out = el.querySelector(`[data-invout="${b.dataset.inv}"]`);
      out.textContent = "reading…";
      const st = await c8Items(ent.inventories[Number(b.dataset.inv)]).catch(() => null);
      out.innerHTML = st ? st.map((s) => `${esc(tname(s.typeId))}${s.variant !== "0" ? ` <span class="tk-dim">v${esc(s.variant)}</span>` : ""} ${num(s.qty, 0)}`).join(" · ") || "empty" : "chain unreachable";
    }
  });
  (async () => {
    busy = true; render();
    try {
      // The connected pilot's own creations first (wallet -> pilot cap -> caps on the pilot), then the newest on the deployment.
      const pilot = wallet ? await c8Pilot(wallet).catch(() => null) : null;
      const mine = pilot ? await c8Owned(pilot.id) : [];
      picks = [...mine.map((x) => ({ ...x, name: `mine: creation ${x.key}` })), ...(await c8Recent(10)).filter((x) => !mine.some((m) => m.id === x.id))];
      if (!pilot && wallet) msg = "No Cycle 8 pilot for this wallet on the test deployment; showing the newest creations there.";
    } catch (e) { msg = `chain unreachable (${e.message})`; }
    busy = false; render();
    if (picks[0]) load(picks[0].id);
  })();
}
