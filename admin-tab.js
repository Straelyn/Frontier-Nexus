// Admin tab for the hub mockups (both looks). Only with ?demo=1 (live, the Admin tab is just Manifests). Mock data, kept in this browser (localStorage "hub:admin:<hub>").
// Sections:
//   Units    - your units: extension, system, status, pause, dApp link; each unit's own lists (Auditors, Members,
//              Blocked) with add / remove, "Load a saved list" (replace or add) and "Save as list".
//   Lists    - saved lists: make, rename, delete, edit, and load one into a slot on many units at once.
//              Loading COPIES the list: a unit's list can then change on its own (user, 2026-12-03).
//   Panels   - who sees each hub tab (Everyone / Members / Auditors / Admins) on the current unit (picked under Units;
//              in game the unit whose dApp link opened the hub), "Use these on every unit", and "Preview as".
//   Settings - co-admins, market + auction fees, where fees are paid (straight to a wallet as each sale happens:
//              nothing piles up to withdraw), pause every unit.
//   Log      - what was changed here.
// Usage: mountAdmin(el, { prefix, hub, tabs: [tab names], onChange }) ; visibleTabs(hub, tabs) for the tab bar.

import { DEMO } from "./demo.js?v=aaa64567";

export const AUDIENCES = ["Everyone", "Members", "Auditors", "Admins"];
const SLOTS = ["Auditors", "Members", "Blocked"];
const rank = (a) => AUDIENCES.indexOf(a);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const key = (hub) => `hub:admin:${hub}`;

function fresh() {
  return {
    as: "Admins",
    units: [
      { id: "u1", name: "Armory", type: "Storage Unit", ext: "Storage", sys: "ZR8|K30", on: true, paused: false, lists: { Auditors: ["Nyra Vale", "Demo Pilot A"], Members: ["Nyra Vale", "Demo Pilot A", "Demo Pilot B", "Demo Pilot C"], Blocked: [] } },
      { id: "u2", name: "Exchange", type: "Storage Unit", ext: "Market", sys: "KD7|303", on: true, paused: false, lists: { Auditors: ["Nyra Vale"], Members: [], Blocked: ["Demo Pilot E"] } },
      { id: "u3", name: "Auction hall", type: "Storage Unit", ext: "Auction", sys: "GH3|O50", on: false, paused: false, lists: { Auditors: [], Members: [], Blocked: [] } },
      { id: "u4", name: "ZR8|K30 > NM5|V20", type: "Heavy Gate", ext: "Toll gate", sys: "ZR8|K30", on: true, paused: false, lists: { Auditors: [], Members: ["Nyra Vale"], Blocked: ["Demo Pilot E"] } },
      { id: "u5", name: "H31 guard", type: "Turret", ext: "Turrets", sys: "ZR8|K30", on: true, paused: false, lists: { Auditors: [], Members: ["Demo Pilot B"], Blocked: ["Demo Pilot E"] } },
    ],
    saved: [
      { id: "l1", name: "Auditors", pilots: ["Nyra Vale", "Demo Pilot A", "Demo Pilot D"] },
      { id: "l2", name: "Allies", pilots: ["Demo Pilot B", "Demo Pilot C"] },
      { id: "l3", name: "Known pirates", pilots: ["Demo Pilot E"] },
    ],
    cur: "u1",                               // the unit the hub is open on (in game: the unit whose dApp link opened it)
    panels: { unit: {} },                    // unit[id][tab] = audience; unset = Everyone
    admins: ["Nyra Vale"], fees: { market: 2, auction: 5 }, payee: "Nyra Vale", paid7: 1840, log: [],
  };
}
export function loadAdmin(hub) {
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(key(hub)) || "{}") }; } catch { return fresh(); }
}
const audienceOf = (s, tab, unit = s.cur) => s.panels.unit[unit]?.[tab] || "Everyone";
/** Tabs the current "Preview as" visitor sees; the Admin tab only for admins. */
export function visibleTabs(hub, tabs) {
  if (!DEMO) return tabs;   // tab audiences are part of the sample admin; live, everyone sees every tab
  const s = loadAdmin(hub);
  return tabs.filter((t) => (t === "Admin" ? s.as === "Admins" : rank(s.as) >= rank(audienceOf(s, t))));
}
export const previewingAs = (hub) => (DEMO ? loadAdmin(hub).as : "Admins");
export function setPreview(hub, as) { const s = loadAdmin(hub); s.as = as; localStorage.setItem(key(hub), JSON.stringify(s)); }

export function mountAdmin(el, { prefix: p, hub, tabs, onChange = () => {} }) {
  const s = loadAdmin(hub);
  let sec = "Units", unitSel = s.cur || s.units[0].id, listSel = s.saved[0]?.id || "", note = "";
  const targets = new Set();
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const save = () => { localStorage.setItem(key(hub), JSON.stringify(s)); onChange(); };
  const log = (t) => { s.log.unshift({ at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), t }); s.log.length = Math.min(s.log.length, 50); note = `Mockup: ${t}. The real hub signs this.`; };
  const unit = () => s.units.find((u) => u.id === unitSel);
  const list = () => s.saved.find((l) => l.id === listSel);
  const pilots = (names, attr) => names.length ? names.map((n) => `<span class="ad-pilot">${esc(n)}<button title="Remove" data-${attr}="${esc(n)}">×</button></span>`).join("") : `<span class="nd-meta">nobody</span>`;
  const addBox = (attr, ph = "Pilot name or showinfo link") => `<span class="ad-add"><input data-addin="${attr}" placeholder="${ph}"><button data-add="${attr}">Add</button></span>`;

  function units() {
    const u = unit();
    return `<table class="ad-table"><thead><tr><th>Unit</th><th>Type</th><th>Runs</th><th>System</th><th>Status</th>${SLOTS.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>
      ${s.units.map((x) => `<tr class="${x.id === unitSel ? "on" : ""}" data-unit="${x.id}"><td><b>${esc(x.name)}</b></td><td>${x.type}</td><td>${x.ext}</td><td>${x.sys}</td>
        <td>${x.paused ? chip("warn", "paused") : x.on ? chip("good", "online") : chip("bad", "offline")}</td>${SLOTS.map((k) => `<td class="num">${x.lists[k].length}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <div class="ad-card"><div class="ad-head"><b>${esc(u.name)}</b> <span class="nd-meta">${u.type} · ${u.ext} · ${u.sys}</span>
        <button data-act="pause">${u.paused ? "Resume" : "Pause"}</button><button data-act="link">Copy dApp link</button><button data-act="panelsfor">Panels on this unit</button></div>
        ${SLOTS.map((k) => `<div class="ad-slot"><div class="ad-slot-head"><b>${k}</b> <span class="nd-meta">${plural(u.lists[k].length, "pilot")}</span>
            <button data-saveas="${k}" ${u.lists[k].length ? "" : "disabled"}>Save as list</button></div>
          ${s.saved.length ? `<div class="ad-loadrow"><span class="nd-meta">Load a saved list:</span>
            <span class="ad-seg">${["replace", "add"].map((m) => `<button data-lmode="${m}" class="${loadMode === m ? "on" : ""}">${m === "replace" ? "Replace" : "Add to it"}</button>`).join("")}</span>
            ${s.saved.map((l) => `<button data-load="${k}" data-lid="${l.id}">${esc(l.name)} <span class="nd-meta">${l.pilots.length}</span></button>`).join("")}</div>` : ""}
          <div class="ad-pilots">${pilots(u.lists[k], `rm-${k}`)}${addBox(k)}</div></div>`).join("")}
      </div>`;
  }
  function lists() {
    const l = list();
    return `<div class="ad-cols"><div class="ad-side">${s.saved.map((x) => `<button class="ad-li ${x.id === listSel ? "on" : ""}" data-list="${x.id}">${esc(x.name)} <span class="nd-meta">${x.pilots.length}</span></button>`).join("")}
        <span class="ad-add"><input data-addin="newlist" placeholder="New list name"><button data-add="newlist">Make</button></span></div>
      ${l ? `<div class="ad-card"><div class="ad-head"><input class="ad-title" data-rename value="${esc(l.name)}"><span class="nd-meta">${plural(l.pilots.length, "pilot")} · saved in the hub, not on any unit until loaded</span>
          <button data-act="dellist">Delete list</button></div>
        <div class="ad-pilots">${pilots(l.pilots, "rm-list")}${addBox("list")}</div>
        <div class="ad-load"><b>Load into units</b> <span class="nd-meta">copies the list; each unit's copy can change on its own</span>
          <div class="ad-targets">${s.units.map((u) => `<label><input type="checkbox" data-target="${u.id}" ${targets.has(u.id) ? "checked" : ""}> ${esc(u.name)} <span class="nd-meta">${u.ext}</span></label>`).join("")}</div>
          <div class="ad-row">as <span class="ad-seg">${SLOTS.map((k) => `<button data-slotpick="${k}" class="${slotPick === k ? "on" : ""}">${k}</button>`).join("")}</span>
            <button data-act="alltargets">All units</button>
            <button class="primary" data-apply="replace" ${targets.size ? "" : "disabled"}>Replace their list</button><button data-apply="add" ${targets.size ? "" : "disabled"}>Add to their list</button></div></div>
      </div>` : `<div class="ad-card nd-meta">No saved lists yet.</div>`}</div>`;
  }
  function panels() {
    const u = unitSel, name = esc(unit().name);
    return `<div class="ad-row"><span>Panels on <b>${name}</b> <span class="nd-meta">(the unit you picked under Units; in game, the unit whose dApp link opened the hub)</span></span>
        <button class="ad-push" data-act="copyall">Use these on every unit</button></div>
      <div class="ad-row">Preview the hub as <span class="ad-seg">${AUDIENCES.map((a) => `<button data-as="${a}" class="${a === s.as ? "on" : ""}">${a === "Admins" ? "Admin (you)" : a === "Everyone" ? "Visitor" : a.slice(0, -1)}</button>`).join("")}</span></div>
      <table class="ad-table"><thead><tr><th>Panel</th>${AUDIENCES.map((a) => `<th class="c">${a === "Admins" ? "Admins only" : a}</th>`).join("")}</tr></thead><tbody>
        ${tabs.filter((t) => t !== "Admin").map((t) => { const a = audienceOf(s, t, u);
          return `<tr><td>${esc(t)}</td>${AUDIENCES.map((x) => `<td class="c"><input type="radio" name="pa-${esc(t)}" data-tab="${esc(t)}" value="${x}" ${a === x ? "checked" : ""}></td>`).join("")}</tr>`; }).join("")}
        <tr><td>Admin</td>${AUDIENCES.map((x) => `<td class="c">${x === "Admins" ? "●" : ""}</td>`).join("")}</tr></tbody></table>
      <p class="nd-meta">A tab set to Members is seen by members, auditors and admins. Members / Auditors mean this unit's own lists (Units).</p>`;
  }
  function settings() {
    return `<div class="ad-grid"><div class="ad-card"><b>Co-admins</b> <span class="nd-meta">can change everything here</span><div class="ad-pilots">${pilots(s.admins, "rm-admin")}${addBox("admin")}</div></div>
      <div class="ad-card"><b>Fees</b><div class="ad-row">Market <input type="number" min="0" max="20" step="0.5" data-fee="market" value="${s.fees.market}"> % · Auction <input type="number" min="0" max="20" step="0.5" data-fee="auction" value="${s.fees.auction}"> %</div></div>
      <div class="ad-card"><b>Fees are paid to</b><div class="ad-row"><input class="ad-payee" value="${esc(s.payee || "Nyra Vale")}" size="16" placeholder="pilot or wallet"><button class="primary" data-act="payee">Save</button></div>
        <span class="nd-meta">Paid automatically with each sale, nothing to withdraw. ${(s.paid7 ?? 0).toLocaleString()} EVE paid out in the last 7 days.</span></div>
      <div class="ad-card"><b>Emergency</b><div class="ad-row"><button data-act="pauseall">Pause every unit</button><button data-act="resumeall">Resume every unit</button></div><span class="nd-meta">Paused units refuse every move until resumed.</span></div></div>`;
  }
  const logView = () => s.log.length ? `<table class="ad-table"><tbody>${s.log.map((x) => `<tr><td class="nd-meta">${x.at}</td><td>${esc(x.t)}</td></tr>`).join("")}</tbody></table>` : `<p class="nd-meta">Nothing changed yet.</p>`;

  function render() {
    el.innerHTML = `<div class="ad-secs">${["Units", "Lists", "Panels", "Settings", "Log"].map((x) => `<button class="ad-sec ${x === sec ? "on" : ""}" data-sec="${x}">${x}</button>`).join("")}</div>
      ${note ? `<div class="nd-note">${note}</div>` : ""}
      ${sec === "Units" ? units() : sec === "Lists" ? lists() : sec === "Panels" ? panels() : sec === "Settings" ? settings() : logView()}`;
  }
  let slotPick = "Auditors", loadMode = "replace";
  const valueOf = (attr) => el.querySelector(`[data-addin="${attr}"]`)?.value.trim().replace(/^showinfo:\d+\/\/(\d+)$/, "Pilot $1") || "";
  const merge = (a, b) => [...new Set([...a, ...b])];

  el.addEventListener("click", (e) => {
    const t = e.target.closest("button, tr[data-unit], input[type=checkbox]");
    if (!t) return;
    const d = t.dataset, u = unit();
    if (d.sec) { sec = d.sec; note = ""; }
    else if (d.unit) { unitSel = d.unit; s.cur = d.unit; }
    else if (d.list) listSel = d.list;
    else if (d.target) { t.checked ? targets.add(d.target) : targets.delete(d.target); }
    else if (d.add) {
      const v = valueOf(d.add); if (!v) return;
      if (d.add === "newlist") { const id = `l${Date.now()}`; s.saved.push({ id, name: v, pilots: [] }); listSel = id; log(`made list "${v}"`); }
      else if (d.add === "list") { list().pilots = merge(list().pilots, [v]); log(`added ${v} to saved list "${list().name}"`); }
      else if (d.add === "admin") { s.admins = merge(s.admins, [v]); log(`made ${v} a co-admin`); }
      else { u.lists[d.add] = merge(u.lists[d.add], [v]); log(`added ${v} to ${u.name} ${d.add}`); }
    }
    else if (Object.keys(d).some((k) => k.startsWith("rm"))) {
      const k = Object.keys(d).find((x) => x.startsWith("rm")), who = d[k], slot = k.slice(2);   // rmAuditors, rmList, rmAdmin
      if (slot === "List") list().pilots = list().pilots.filter((x) => x !== who);
      else if (slot === "Admin") { if (s.admins.length === 1) { note = "There must be at least one admin."; render(); return; } s.admins = s.admins.filter((x) => x !== who); }
      else u.lists[slot] = u.lists[slot].filter((x) => x !== who);
      log(`removed ${who} from ${slot === "List" ? `saved list "${list().name}"` : slot === "Admin" ? "co-admins" : `${u.name} ${slot}`}`);
    }
    else if (d.lmode) { loadMode = d.lmode; render(); return; }
    else if (d.slotpick) { slotPick = d.slotpick; render(); return; }
    else if (d.as) { s.as = d.as; note = s.as === "Admins" ? "" : `Previewing as ${s.as === "Everyone" ? "a visitor" : s.as.slice(0, -1).toLowerCase()}: the tab bar shows what they see. Switch back here, or with the bar above the tabs.`; }
    else if (d.load) {
      const l = s.saved.find((x) => x.id === d.lid);
      if (!l) return;
      u.lists[d.load] = loadMode === "replace" ? [...l.pilots] : merge(u.lists[d.load], l.pilots);
      log(`${loadMode === "replace" ? "loaded" : "added"} list "${l.name}" ${loadMode === "replace" ? "as" : "to"} ${u.name} ${d.load}`);
    }
    else if (d.saveas) { const name = `${u.name} ${d.saveas}`, id = `l${Date.now()}`; s.saved.push({ id, name, pilots: [...u.lists[d.saveas]] }); listSel = id; log(`saved ${u.name} ${d.saveas} as list "${name}"`); }
    else if (d.apply) {
      const l = list(), slot = slotPick;
      s.units.filter((x) => targets.has(x.id)).forEach((x) => { x.lists[slot] = d.apply === "replace" ? [...l.pilots] : merge(x.lists[slot], l.pilots); });
      log(`loaded list "${l.name}" ${d.apply === "replace" ? "as" : "into"} ${slot} on ${plural(targets.size, "unit")}`);
    }
    else if (d.act === "alltargets") s.units.forEach((x) => targets.add(x.id));
    else if (d.act === "pause") { u.paused = !u.paused; log(`${u.paused ? "paused" : "resumed"} ${u.name}`); }
    else if (d.act === "link") { const link = `${location.origin}${location.pathname}?unit=${u.id}`; navigator.clipboard?.writeText(link).catch(() => {}); note = `dApp link for ${esc(u.name)}: ${esc(link)} (paste it into the unit's dApp URL in game).`; render(); return; }
    else if (d.act === "panelsfor") sec = "Panels";
    else if (d.act === "copyall") { const p = { ...(s.panels.unit[unitSel] || {}) }; s.units.forEach((x) => (s.panels.unit[x.id] = { ...p })); log(`panels of ${u.name} copied to every unit`); }
    else if (d.act === "dellist") { const l = list(); s.saved = s.saved.filter((x) => x !== l); listSel = s.saved[0]?.id || ""; log(`deleted saved list "${l.name}" (units keep their copies)`); }
    else if (d.act === "payee") { const v = el.querySelector(".ad-payee").value.trim(); if (!v) return; s.payee = v; log(`fees now paid to ${v}`); }
    else if (d.act === "pauseall" || d.act === "resumeall") { s.units.forEach((x) => (x.paused = d.act === "pauseall")); log(`${d.act === "pauseall" ? "paused" : "resumed"} every unit`); }
    else return;
    save(); render();
  });
  el.addEventListener("change", (e) => {
    const t = e.target, d = t.dataset;
    if (d.tab) {
      (s.panels.unit[unitSel] ||= {})[d.tab] = t.value;
      log(`${d.tab}: ${t.value === "Admins" ? "admins only" : t.value === "Everyone" ? "everyone" : `${t.value.toLowerCase()} and up`} on ${unit().name}`);
    } else if (d.fee) { s.fees[d.fee] = Math.max(0, Math.min(20, +t.value || 0)); log(`${d.fee} fee set to ${s.fees[d.fee]} %`); }
    else if (d.rename !== undefined) { const l = list(), old = l.name; l.name = t.value.trim() || old; if (l.name !== old) log(`renamed list "${old}" to "${l.name}"`); }
    else return;
    save(); render();
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.addin) el.querySelector(`[data-add="${e.target.dataset.addin}"]`)?.click(); });
  render();
}
