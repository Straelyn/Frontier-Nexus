// Ship pages, Cycle 8 preview: one card per ship you own (a Creation with thrusters), with its fit, its power
// (what each module draws against what the generators give, and the fuel), its holds, and the pilot's recent kills
// and losses. C8 killmails name pilots, the loss type and the system, not the ship, so the record is the pilot's.
// Reads the chain for a connected wallet; demo ships otherwise.
// Usage: mountC8Ships(el, { prefix, wallet, onSystem })

import { DEMO, emptyPanel } from "./demo.js?v=71821630";
import { c8Pilot, c8Owned, c8Entity, c8Fit, c8Killmails } from "./c8-read.js?v=71821630";
import { c8GameObjectId } from "./game-ids.js?v=71821630";
import { C8 } from "./c8-config.js?v=71821630";
import { assets, itemName, hasThrusters } from "./c8-assets.js?v=71821630";
import * as LL from "./longlist.js?v=71821630";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let ICONS = new Set();
const icons = fetch("data/icons.json?v=71821630").then((r) => r.json()).then((i) => { ICONS = new Set(i); }).catch(() => {});
const icon = (t) => (ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`);
const mw = (n) => `${(+n).toLocaleString(undefined, { maximumFractionDigits: 2 })} MW`;
const ago = (ms) => { const h = (Date.now() - ms) / 36e5; return h < 1 ? "just now" : h < 24 ? `${Math.floor(h)}h ago` : `${Math.floor(h / 24)}d ago`; };
const bar = (part, whole, cls = "") => `<span class="c8s-bar ${cls}"><span style="width:${Math.min(100, whole ? (part / whole) * 100 : 0).toFixed(1)}%"></span></span>`;

function demoShips() {
  const now = Date.now(), H = 36e5;
  const m = (typeId, needMw, on = true) => ({ typeId, needMw, on });
  return {
    demo: true, pilot: "Nyra Vale",
    ships: [
      { id: "s1", name: "Nyra Vale's Reiver", hull: 96050, where: "docked at QX4|707",
        modules: [m(95323, 0), m(95320, 1.1), m(95326, 0.4), m(95325, 0.5), m(95303, 0.6, false), m(95317, 0.3), m(95315, 0.2), m(95486, 0.4), m(95302, 0.3)],
        generators: [{ name: "Reactor", maxMw: 4, on: true }], bays: [{ fuelType: 78516, fuel: 640, capacity: 1000, on: true }],
        holds: [{ name: "Cargo hold", used: 1840, capacity: 5000, items: [[84210, 40], [78437, 120]] }] },
      { id: "s2", name: "Hauler LAI", hull: 97511, where: "TJ2|909",
        modules: [m(95323, 0), m(95320, 1.1), m(95325, 0.5), m(95315, 0.2), m(95315, 0.2), m(95302, 0.3)],
        generators: [{ name: "Reactor", maxMw: 2.5, on: true }], bays: [{ fuelType: 78516, fuel: 85, capacity: 800, on: true }],
        holds: [{ name: "Cargo hold", used: 21400, capacity: 24000, items: [[98308, 2], [88764, 95]] }] },
    ],
    kills: [
      { ts: now - 5 * H, won: true, other: "Kerrigan Vex", loss: "SHIP", sys: "30000101", where: "QX4|707" },
      { ts: now - 31 * H, won: false, other: "rats (Feral)", loss: "SHIP", sys: "30000141", where: "TJ2|909" },
      { ts: now - 3 * 24 * H, won: true, other: "Oda Brand", loss: "STRUCTURE", sys: "30000104", where: "E.ZQX.7K2" },
    ],
  };
}

/** One creation as a ship card; ships only (thrusters fitted) unless any is set. */
async function shipCard(id, any = false) {
  const [e, fit] = await Promise.all([c8Entity(id), c8Fit(id)]);
  if (!e || (!any && !hasThrusters(fit?.modules))) return null;
  const g = e.grid || { modules: [], generators: [], bays: [] };
  const draw = new Map(g.modules.map((x) => [String(x.id), x]));
  return { id: e.id, name: e.name || `ship ${e.key}`, where: "",
    modules: e.modules.map((x) => ({ typeId: x.typeId, name: x.name, needMw: draw.get(String(x.component))?.needMw ?? 0, on: draw.get(String(x.component))?.on })),
    generators: g.generators.map((x) => ({ name: `generator ${x.id}`, maxMw: x.maxMw, on: x.on })),
    bays: g.bays.map((b) => ({ fuelType: b.fuelType, fuel: b.fuel, capacity: b.capacity, on: b.on })),
    holds: e.inventories.map((i, k) => ({ name: i.name || `hold ${k + 1}`, used: i.used, capacity: i.capacity, items: [] })) };
}

async function readShips(wallet) {
  const pilot = await c8Pilot(wallet);
  if (!pilot) return null;
  const owned = await c8Owned(pilot.id);
  const ships = (await Promise.all(owned.map((o) => shipCard(o.id)))).filter(Boolean);
  return { pilot: pilot.name, ships, kills: await c8Killmails(pilot.key).catch(() => []) };
}

/** In the game, the dApp tab's link carries the assembly's in-game id (?itemId=…&tenant=…): read that one, no wallet. */
async function readFromGame() {
  const q = new URLSearchParams(location.search), item = q.get("itemId");
  if (!item || !/^\d+$/.test(item)) return null;
  const s = await shipCard(c8GameObjectId(C8.shared.objectRegistry, C8.packages.core, BigInt(item), q.get("tenant") || "stillness"), true);
  return s ? { pilot: "", ships: [s], kills: [], fromGame: true } : null;
}

export async function mountC8Ships(el, { prefix: p, wallet = "", onSystem } = {}) {
  const store = `hub:c8ship:${p}`;
  el.innerHTML = `<div class="c8"><div class="aa-dim">reading the chain…</div></div>`;
  await Promise.all([assets, icons]);
  let data = null;
  let failed = "";
  try { if (wallet) data = await readShips(wallet); } catch (e) { data = null; failed = e.message || String(e); }
  if (!data?.ships.length) try { data = (await readFromGame()) || data; } catch { /* keep what we have */ }
  if (!data?.ships.length && !DEMO) return emptyPanel(el, failed ? `Couldn't read the chain just now (${esc(failed)}). Open the tab again in a minute.` : wallet ? "No ships found for this wallet on the Cycle 8 chain." : "Connect your wallet (top right) to see your ships.");
  if (!data?.ships.length) { data = demoShips(); data.kills = LL.many(data.kills, 15, (k, i) => ({ ...k, ts: k.ts - i * 864e5, other: i ? `${k.other} ${i}` : k.other }));
    data.ships = LL.many(data.ships, 8, (x, i) => ({ ...x, id: `${x.id}-${i}`, name: i ? `${x.name} ${i}` : x.name })); }
  let pick = localStorage.getItem(store);
  function render() {
    const s = data.ships.find((x) => x.id === pick) || data.ships[0];
    pick = s.id; localStorage.setItem(store, pick);
    const need = s.modules.filter((m) => m.on !== false).reduce((a, m) => a + m.needMw, 0), max = s.generators.filter((g) => g.on).reduce((a, g) => a + g.maxMw, 0);
    const offNeed = s.modules.filter((m) => m.on === false).reduce((a, m) => a + m.needMw, 0);
    const won = data.kills.filter((k) => k.won).length, lost = data.kills.length - won;
    el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${data.demo ? `<span class="aa-demo">DEMO</span> ` : ""}${data.fromGame ? "The assembly this dApp was opened from, read straight from the chain (no wallet needed)." : "Your ships: anything you own with thrusters on it."}</div>
      ${LL.picker(`ship:${p}:pick`, data.ships.map((x) => ({ id: x.id, html: `${x.hull ? icon(x.hull) : ""} ${esc(x.name)}`, text: `${x.name} ${x.hull ? itemName(x.hull) : ""} ${x.where}` })), s.id, { placeholder: "Find a ship" })}
      <div class="c8s">
        <div class="c8s-top">${s.hull ? `<span class="c8s-hull">${icon(s.hull)}</span>` : ""}<div><div class="c8s-name">${esc(s.name)}</div>
          <div class="aa-dim">${s.hull ? esc(itemName(s.hull)) + " · " : ""}${s.modules.length} modules${s.where ? ` · ${esc(s.where)}` : ""}</div></div></div>
        <div class="c8s-grid">
          <div class="c8s-box"><h4>Fit</h4>${LL.box(s.modules.map((m) => `<div class="c8-line c8s-mod ${m.on === false ? "off" : ""}">${icon(m.typeId)} ${esc(m.name || itemName(m.typeId))}
              <span class="aa-dim">${m.needMw ? mw(m.needMw) : "no draw"}${m.on === false ? " · offline" : ""}</span></div>`).join(""))}</div>
          <div class="c8s-box"><h4>Power</h4>
            <div>Online modules draw <b>${mw(need)}</b> of <b>${mw(max)}</b> ${bar(need, max, need > max ? "over" : need / max > 0.9 ? "tight" : "")}</div>
            <div class="aa-dim">${need > max ? "More than the generators give: something will drop offline." : `${mw(max - need)} spare`}${offNeed ? ` · switching the offline module${s.modules.filter((m) => m.on === false).length === 1 ? "" : "s"} on needs ${mw(offNeed)} more${need + offNeed > max ? " (won't fit)" : ""}` : ""}</div>
            ${s.bays.map((b) => `<div style="margin-top:8px">Fuel: ${Math.round(b.fuel).toLocaleString()} / ${Math.round(b.capacity).toLocaleString()} ${b.fuelType ? esc(itemName(b.fuelType)) : ""} ${bar(b.fuel, b.capacity, b.fuel / b.capacity < 0.15 ? "over" : b.fuel / b.capacity < 0.3 ? "tight" : "")}</div>`).join("") || `<div class="aa-dim">No fuel bay.</div>`}
            <h4 style="margin-top:12px">Holds</h4>${LL.box(s.holds.map((h) => `<div>${esc(h.name)}: ${h.used.toLocaleString()} / ${h.capacity.toLocaleString()} m³ ${bar(h.used, h.capacity, h.used / h.capacity > 0.9 ? "tight" : "")}</div>
              ${h.items.length ? `<div class="aa-dim">${h.items.map(([t, n]) => `${n.toLocaleString()} ${esc(itemName(t))}`).join(" · ")}</div>` : ""}`).join(""))}</div>
          ${data.fromGame ? "" : `<div class="c8s-box"><h4>Recent kills and losses <span class="aa-dim">${esc(data.pilot)}: ${won} won, ${lost} lost</span></h4>
            ${LL.list(`ship:${p}:kills`, data.kills, { step: 10, empty: "No killmails yet.", textOf: (k) => `${k.won ? "kill" : "loss"} ${k.other} ${k.where} ${k.loss}`, placeholder: "Find a pilot or system", row: (k) => `<div class="c8-line"><span class="${p}-chip ${k.won ? "good" : "bad"}">${k.won ? "kill" : "loss"}</span>
              ${k.won ? `destroyed ${esc(k.other)}'s ${k.loss === "STRUCTURE" ? "structure" : "ship"}` : `lost a ${k.loss === "STRUCTURE" ? "structure" : "ship"} to ${esc(k.other)}`}
              <button class="c8-link" data-sys="${esc(k.sys)}">${esc(k.where || `system ${k.sys}`)}</button><span class="aa-dim">${ago(k.ts)}</span></div>` })}
            <div class="aa-dim" style="margin-top:6px">Killmails record the pilot, not the ship, so this is ${esc(data.pilot)}'s record across every ship.</div></div>`}
        </div></div></div>`;
  }
  LL.bind(el, () => render());
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    if (b.dataset.pick) { pick = b.dataset.pick; render(); }
    else if (b.dataset.sys) onSystem?.(b.dataset.sys);
  });
  render();
}
