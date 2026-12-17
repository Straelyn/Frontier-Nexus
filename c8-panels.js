// Cycle 8 preview panels for the hubs: Admin lists (manifests), Storage (Armory slots), Projects.
// Demo data in memory until our package is published and a pilot is connected; every button builds the real
// transaction with c8-tx.js into a TxRecorder and shows what would be signed (dry run).
// Usage: mountC8Lists(el, { prefix }) · mountC8Armory(el, { prefix }) · Projects live in c8-projects.js

import { DEMO, emptyPanel } from "./demo.js?v=9dc70fd1";
import { C8 } from "./c8-config.js?v=9dc70fd1";
import * as TX from "./c8-tx.js?v=9dc70fd1";
import { seg, segs } from "./seg.js?v=9dc70fd1";
import * as LL from "./longlist.js?v=9dc70fd1";
import { setCount } from "./tab-counts.js?v=9dc70fd1";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
let NAMES = {}, ICONS = new Set();
const assets = Promise.all([fetch("data/items.json?v=9dc70fd1").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=9dc70fd1").then((r) => r.json()).catch(() => [])])
  .then(([n, i]) => { NAMES = n; ICONS = new Set(i); });
const itemName = (t) => NAMES[String(t)] || `Item ${t}`;
const icon = (t) => (ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`);
const head = (text) => `<div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${C8.ours.market ? "" : `<span class="aa-demo">DEMO</span> `}${text}</div>`;

// Demo ids: stand-ins so the builders produce a real-shaped transaction.
const A = (n) => "0x" + n.toString(16).padStart(64, "0");
const REF = (n) => ({ objectId: A(n), version: "1", digest: "11111111111111111111111111111111" });
const ME = { name: "Nyra Vale", character: A(1), characterCap: A(2) };
const KEY = { character: ME.character, characterCap: ME.characterCap, keyRef: REF(3) };
const SHIP = { entity: A(4), key: { ...KEY, keyRef: REF(5) } };
/** Demo: what's in your docked ship's hold. The real hub reads the ship's on-chain inventory. Shared, so a store in
 *  one panel shows up in the others. */
export const HOLD = [[84182, 500], [88561, 300], [84210, 100], [78516, 900], [72244, 6]];
/** Inline "pick from your hold" box: one amount per stack (blank = skip). attrs: data-hold="<type>". No popup. */
export function holdBox({ title, sub = "", ok, okAttr, noAttr }) {
  const have = HOLD.filter(([, n]) => n > 0);
  return `<div class="c8-drop"><div><b>${title}</b> <span class="aa-dim">${sub}</span></div>
    ${have.length ? have.map(([t, n]) => `<div class="c8-hold">${icon(t)}<span title="${esc(itemName(t))}">${esc(itemName(t))}</span><input class="c8-q" data-hold="${t}" value="" placeholder="0" inputmode="numeric" size="6"><button type="button" data-holdall="${t}">All ${n.toLocaleString()}</button></div>`).join("")
      : `<div class="aa-dim">Your ship's hold is empty.</div>`}
    <div class="c8-row">${have.length ? `<button class="primary" ${okAttr}="1">${ok}</button>` : ""}<button ${noAttr}="1">Cancel</button></div></div>`;
}
/** Read the hold box: [{ typeId, qty, max }] for the filled-in rows, or { bad } with a message. */
export function holdPicks(root) {
  const picks = [...root.querySelectorAll("[data-hold]")].map((i) => ({ typeId: +i.dataset.hold, raw: i.value.trim(), qty: parseInt(i.value, 10), max: HOLD.find(([t]) => t === +i.dataset.hold)[1] })).filter((m) => m.raw);
  if (!picks.length) return { bad: "Put an amount next to at least one item." };
  const bad = picks.find((m) => !(m.qty > 0) || m.qty > m.max);
  return bad ? { bad: `${esc(itemName(bad.typeId))}: 1 to ${bad.max.toLocaleString()}.` } : { picks };
}
/** The "All N" buttons fill their row. */
export function bindHold(root) {
  root.addEventListener("click", (e) => { const b = e.target.closest("[data-holdall]"); if (b && root.contains(b)) { const t = +b.dataset.holdall; root.querySelector(`[data-hold="${t}"]`).value = HOLD.find(([x]) => x === t)[1]; } });
}
export const fromHold = (picks) => picks.forEach((m) => { HOLD.find(([t]) => t === m.typeId)[1] -= m.qty; });

/** Build with the recorder and describe it: "one transaction, N steps: a → b → c". */
function dry(build, lead) {
  const r = new TX.TxRecorder();
  build(r);
  const steps = r.steps().map((s) => s.replace(/^.*?::/, (m) => m)).map((s) => s.split("::").pop());
  const short = steps.filter((s, i) => !(s === steps[i - 1])).join(" → ");
  return `${lead} <span class="aa-dim">Mockup: one transaction, ${plural(steps.length, "step")} (${esc(short)}).</span>`;
}

// ---------- Admin: lists ----------

const LISTS = () => [
  { id: A(0x101), cap: A(0x201), name: "Members", pilots: ["Nyra Vale", "Ash Corvin", "Mira Sol", "Tal Reyes", "Juno Pike", "Demo Pilot A"], used: ["Armory (main list)", "Projects hall (main list)"] },
  { id: A(0x102), cap: A(0x202), name: "Auditors", pilots: ["Nyra Vale", "Tal Reyes"], used: ["Armory (vault take)"] },
  { id: A(0x103), cap: A(0x203), name: "Allies", pilots: ["Demo Pilot B", "Demo Pilot C"], used: [] },
];
const UNITS = [{ id: A(0x301), name: "Armory" }, { id: A(0x302), name: "Projects hall" }, { id: A(0x303), name: "Trade post" }];

export async function mountC8Lists(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el, "No lists yet. Lists say who may use a structure, and Cycle 8 has no player structures so far.");
  const lists = LISTS();
  if (LL.LONG) { lists[0].pilots.push(...Array.from({ length: 140 }, (_, i) => `Pilot ${i + 1}`)); lists.push(...Array.from({ length: 20 }, (_, i) => ({ id: A(0x500 + i), cap: A(0x600 + i), name: `Wing ${i + 1}`, pilots: [], used: [] }))); }
  let sel = lists[0].id, note = "";
  const charId = (name) => A(0x900 + [...name].reduce((n, c) => n + c.charCodeAt(0), 0));   // demo: names -> Character ids
  function render() {
    const l = lists.find((x) => x.id === sel);
    el.innerHTML = `<div class="c8">${head("Lists are shared rosters on chain. One edit reaches every unit that uses the list: no copies to keep in step. Need a separate one? Copy it to a new list.")}
      <div class="ad-cols"><div class="ad-side">${LL.list(`lists:${p}:side`, lists, { step: 30, at: 12, placeholder: "Find a list", textOf: (x) => x.name, row: (x) => `<button class="ad-li ${x.id === sel ? "on" : ""}" data-sel="${x.id}">${esc(x.name)} <span class="nd-meta">${x.pilots.length}</span></button>` })}
        <span class="ad-add"><input class="c8l-new" placeholder="New list name"><button data-new="1">Make</button></span></div>
      <div class="ad-card"><div class="c8-row"><b>${esc(l.name)}</b> <span class="aa-dim">${plural(l.pilots.length, "pilot")} · used by ${l.used.length ? esc(l.used.join(", ")) : "no unit yet"}</span>
          <button data-copy="1">Copy to a new list</button></div>
        ${LL.list(`lists:${p}:pilots:${l.id}`, l.pilots, { step: 60, at: 20, placeholder: "Find a pilot on this list", empty: "Nobody on it yet.", textOf: (n) => n, wrap: (h) => `<div class="ad-pilots">${h}</div>`, row: (n) => `<span class="ad-pilot">${esc(n)} <button data-rm="${esc(n)}" title="Remove">×</button></span>` })}
        <div class="ad-pilots"><span class="ad-add"><input class="c8l-add" placeholder="Pilot name"><button data-add="1">Add</button></span></div>
        <div class="c8-sell"><div class="aa-dim">Use this list on a unit</div>
          ${seg("c8l-unit", UNITS.map((u) => [u.id, u.name]), UNITS[0].id)}
          ${seg("c8l-how", [["main", "Main list: may use the whole unit"], ["take", "May take from the vault"], ["store", "May store into the vault"]], "main")}
          <div><button class="primary" data-use="1">Apply</button></div></div>
        <div class="aa-dim c8-note">${note}</div></div></div></div>`;
    segs(el);
  }
  LL.bind(el, render);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, l = lists.find((x) => x.id === sel);
    if (d.sel) { sel = d.sel; note = ""; }
    else if (d.new) {
      const name = el.querySelector(".c8l-new").value.trim();
      if (!name) return;
      const x = { id: A(0x110 + lists.length), cap: A(0x210 + lists.length), name, pilots: [], used: [] };
      lists.push(x); sel = x.id;
      note = dry((tx) => TX.manifestNew(tx, { name, owner: ME.character }), `Made <b>${esc(name)}</b>. Its edit key goes on your pilot.`);
    } else if (d.copy) {
      const x = { id: A(0x110 + lists.length), cap: A(0x210 + lists.length), name: `${l.name} (copy)`, pilots: [...l.pilots], used: [] };
      lists.push(x); sel = x.id;
      note = dry((tx) => { TX.manifestNew(tx, { name: x.name, owner: ME.character }); }, `Copied to <b>${esc(x.name)}</b>: a new list, then a second transaction adds the ${l.pilots.length} pilots.`);
    } else if (d.add) {
      const name = el.querySelector(".c8l-add").value.trim();
      if (!name || l.pilots.includes(name)) return;
      l.pilots.push(name);
      note = dry((tx) => TX.manifestEdit(tx, { manifest: l.id, manifestCap: l.cap, add: [charId(name)] }), `Added <b>${esc(name)}</b> to ${esc(l.name)}${l.used.length ? `: ${esc(l.used.join(", "))} let them in at once` : ""}.`);
    } else if (d.rm) {
      l.pilots = l.pilots.filter((n) => n !== d.rm);
      note = dry((tx) => TX.manifestEdit(tx, { manifest: l.id, manifestCap: l.cap, remove: [charId(d.rm)] }), `Removed <b>${esc(d.rm)}</b> from ${esc(l.name)}.`);
    } else if (d.use) {
      const unit = UNITS.find((u) => u.id === el.querySelector(".c8l-unit").value), how = el.querySelector(".c8l-how").value;
      const label = { main: "main list", take: "vault take", store: "vault store" }[how];
      if (!l.used.includes(`${unit.name} (${label})`)) l.used.push(`${unit.name} (${label})`);
      note = dry((tx) => how === "main" ? TX.manifestAttach(tx, { entity: unit.id, key: KEY, manifest: l.id, manifestCap: l.cap })
        : TX.manifestRule(tx, { entity: unit.id, key: KEY, permission: how === "take" ? "CargoOut" : "CargoIn", action: `${how}:82`, manifest: l.id, manifestCap: l.cap }),
        `<b>${esc(unit.name)}</b> now uses ${esc(l.name)} as its ${label}.`);
    } else return;
    render();
  });
  render();
}

// ---------- Storage: Armory slots ----------

const SLOTS = () => [
  { inv: 81, name: "Shared", who: "Members", take: "list", items: [[84182, 1240], [84210, 860], [78516, 3000]] },
  { inv: 82, name: "Vault", who: "Members store · Auditors take", take: "list", auditors: true, items: [[78437, 120], [88561, 412]] },
  { inv: 83, name: "Nyra Vale", who: "personal", take: "personal", mine: true, items: [[72244, 37], [83818, 14]] },
  { inv: 84, name: "Ash Corvin", who: "personal", take: "personal", items: [[84210, 200]] },
];

const armoryData = () => LL.many(SLOTS(), 10, (s, i) => ({ ...s, inv: s.inv + i * 10, name: i ? `${s.name} ${i}` : s.name, mine: !i && s.mine, items: i === 1 && s.mine ? Array.from({ length: 20 }, (_, k) => [[84182, 84210, 88561, 78516, 78437][k % 5], 10 + k]) : s.items }));

/** Tab count: item stacks in the slots you can take from. */
const takeable = (slots) => slots.filter((s) => s.mine || s.take === "list").reduce((n, s) => n + s.items.filter(([, q]) => q > 0).length, 0);
export const armoryCount = () => (DEMO ? takeable(armoryData()) : 0);

export async function mountC8Armory(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el);
  await assets;
  const slots = armoryData();
  let note = "";
  const sel = new Set();   // "inv-type" picked for one-signature moves
  // Gas: every move costs a little SUI. A member with 0 SUI can't sign anything (the old Armory then wrongly said
  // "not enough item"). The real hub reads the wallet's SUI balance; ?nogas shows the warning in the demo.
  const SUI = new URLSearchParams(location.search).has("nogas") ? 0 : 0.42;
  const canTake = (s) => s.mine || (s.take === "list" && (!s.auditors || true));   // demo: Nyra Vale is a member and an auditor
  const canStore = (s) => s.mine || s.take === "list";   // shared and vault: any member stores; personal: only its pilot
  let drop = null;   // { from, to, items: [[type, max]] } waiting for amounts, shown in the target slot
  let storing = null;   // slot whose "store from my ship" box is open
  const slotOf = (inv) => slots.find((x) => x.inv === inv);
  const whoOf = (s) => (s.take === "personal" ? { personal: true, character: ME.character, characterCap: ME.characterCap } : { manifest: s.auditors ? A(0x102) : A(0x101), character: ME.character, characterCap: ME.characterCap });
  /** The inline "how many" box in the slot the items were dropped on. No popup. */
  const dropBox = (s) => {
    if (!drop || drop.to !== s.inv) return "";
    const from = slotOf(drop.from);
    return `<div class="c8-drop"><div><b>Move from ${esc(from.name)}</b> <span class="aa-dim">one signature, no ship needed</span></div>
      ${drop.items.map(([t, max]) => `<div class="c8-row">${icon(t)}<span>${esc(itemName(t))}</span><input class="c8-q" data-dq="${t}" value="${max}" inputmode="numeric" size="6"><span class="aa-dim">of ${max.toLocaleString()}</span></div>`).join("")}
      <div class="c8-row"><button class="primary" data-dropok="1">Move ${drop.items.length > 1 ? `${drop.items.length} items` : "it"}</button><button data-dropno="1">Cancel</button></div></div>`;
  };
  function render() {
    setCount("Storage", "armory", takeable(slots));
    el.innerHTML = `<div class="c8">${head("One unit, several storage slots, each with its own people: shared for Members, a vault Auditors take from, and a personal slot per pilot. Items move between a slot and your docked ship, or drag them from one slot onto another (no ship needed; tick several to drag them together).")}
      ${SUI <= 0 ? `<div class="nd-alert"><span><b>Your wallet has no SUI for gas.</b> Every take or store is a transaction and costs a little SUI, so nothing will go through (the game's error then says "not enough item", which is wrong). Get a little SUI into this wallet, or ask an officer for some.</span></div>`
        : SUI < 0.05 ? `<div class="nd-alert"><span>Gas is low: ${SUI} SUI left. Each move costs a little; top up soon.</span></div>` : ""}
      ${LL.list(`armory:${p}`, [...slots].sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (canTake(b) ? 1 : 0) - (canTake(a) ? 1 : 0)), { step: 8, at: 8, boxed: false, placeholder: "Find a slot, pilot or item",
        textOf: (s) => `${s.name} ${s.who} ${s.items.map(([t]) => itemName(t)).join(" ")}`, wrap: (h) => `<div class="c8-slots">${h}</div>`, row: (s) => `<div class="c8-card" data-slot="${s.inv}"><div class="c8-row"><b>${esc(s.name)}</b> <span class="aa-dim">${esc(s.who)}</span>
          ${s.mine ? '<span class="tk-tag">YOURS</span>' : !canTake(s) ? '<span class="aa-dim">locked to you</span>' : ""}</div>
        ${(s.items.length > 12 ? LL.box : (h) => h)(`<div class="c8-items">${s.items.filter(([, n]) => n > 0).map(([t, n]) => `<div class="c8-item${canTake(s) && n > 0 ? " grab" : ""}" ${canTake(s) && n > 0 ? `data-drag="${s.inv}-${t}"` : ""}>${canTake(s) ? `<input type="checkbox" data-sel="${s.inv}-${t}" ${sel.has(`${s.inv}-${t}`) ? "checked" : ""} aria-label="pick">` : ""}${icon(t)}<span>${esc(itemName(t))}</span><b>${n.toLocaleString()}</b>
          ${canTake(s) ? `<input class="c8-q" data-q="${s.inv}-${t}" value="${Math.min(n, 100)}" inputmode="numeric" size="5"><button data-take="${s.inv}-${t}">Take</button>` : ""}</div>`).join("")}</div>`)}
        ${canTake(s) ? `<div class="c8-row">${(() => { const n = s.items.filter(([t]) => sel.has(`${s.inv}-${t}`)).length; return n ? `<button class="primary" data-takesel="${s.inv}">Take selected (${n}), one signature</button><button data-clearsel="${s.inv}">Clear</button>` : `<button data-selall="${s.inv}">Select all</button>`; })()}
          ${canStore(s) ? `<button data-store="${s.inv}">Store from my ship…</button>` : ""}</div>` : ""}${dropBox(s)}${storing === s.inv ? holdBox({ title: `Store into ${esc(s.name)}`, sub: "from your ship docked here · one signature", ok: "Store", okAttr: "data-storeok", noAttr: "data-storeno" }) : ""}</div>` })}
      <div class="c8-sell"><div class="aa-dim">Owner setup: give a slot its take/store actions, and make it personal to a pilot.</div>
        <div class="c8-row"><label>Slot <input class="c8a-slot" value="85" inputmode="numeric" size="5"></label><label>Personal to <input class="c8a-pilot" placeholder="pilot name (blank = not personal)" size="22"></label>
        <button class="primary" data-setup="1">Set up slot</button></div></div>
      <div class="aa-dim c8-note">${note}</div></div>`;
  }
  LL.bind(el, render);
  // Drag a stack (or the ticked ones in that slot) onto another slot. Mouse events, not HTML5 drag: the game's
  // browser may not run that (same as the standalone Armory).
  el.addEventListener("mousedown", (e) => {
    const it = e.target.closest("[data-drag]");
    if (e.button !== 0 || !it || !el.contains(it) || e.target.closest("input, button")) return;
    e.preventDefault();
    const [inv, t] = it.dataset.drag.split("-").map(Number), from = slotOf(inv);
    const group = sel.has(`${inv}-${t}`) ? from.items.filter(([x, n]) => n > 0 && sel.has(`${inv}-${x}`)) : [from.items.find(([x]) => x === t)];
    const x0 = e.clientX, y0 = e.clientY;
    let ghost = null, over = null;
    const cards = () => [...el.querySelectorAll("[data-slot]")];
    const target = (x, y) => { const c = document.elementFromPoint(x, y)?.closest("[data-slot]"); const s = c && el.contains(c) && slotOf(+c.dataset.slot); return s && s !== from && canStore(s) ? s : null; };
    const stop = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); removeEventListener("keydown", esc_); ghost?.remove(); cards().forEach((c) => c.classList.remove("drop-ok", "drop-over")); };
    const move = (m) => {
      if (!ghost && Math.abs(m.clientX - x0) < 5 && Math.abs(m.clientY - y0) < 5) return;
      if (!ghost) {
        ghost = document.createElement("div");
        ghost.className = "c8-ghost";
        ghost.innerHTML = group.length > 1 ? `<b>${group.length} items</b>` : `${icon(t)}<span>${esc(itemName(t))}</span><b>${group[0][1].toLocaleString()}</b>`;
        document.body.append(ghost);
        cards().forEach((c) => { const s = slotOf(+c.dataset.slot); if (s !== from && canStore(s)) c.classList.add("drop-ok"); });
      }
      ghost.style.left = `${m.clientX + 12}px`; ghost.style.top = `${m.clientY + 12}px`;
      const s = target(m.clientX, m.clientY);
      if (s !== over) { over = s; cards().forEach((c) => c.classList.toggle("drop-over", !!s && +c.dataset.slot === s.inv)); }
    };
    const up = (m) => {
      const dragged = !!ghost, s = dragged && target(m.clientX, m.clientY);
      stop();
      if (!s) return;
      drop = { from: inv, to: s.inv, items: group.map(([x, n]) => [x, n]) };
      note = "";
      render();
      el.querySelector("[data-dq]")?.focus();
    };
    const esc_ = (k) => { if (k.key === "Escape") stop(); };
    addEventListener("mousemove", move); addEventListener("mouseup", up); addEventListener("keydown", esc_);
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-dq]")) el.querySelector("[data-dropok]")?.click();
    if (e.key === "Enter" && e.target.matches("[data-hold]")) el.querySelector("[data-storeok]")?.click();
  });
  bindHold(el);
  el.addEventListener("click", (e) => {
    const c = e.target.closest("input[type=checkbox][data-sel]");
    if (c && el.contains(c)) { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); render(); return; }
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.dropno) drop = null;
    else if (d.dropok) {
      const from = slotOf(drop.from), to = slotOf(drop.to);
      const moves = drop.items.map(([t, max]) => ({ typeId: t, max, qty: parseInt(el.querySelector(`[data-dq="${t}"]`).value, 10) }));
      const bad = moves.find((m) => !(m.qty > 0) || m.qty > m.max);
      if (bad) { note = `${esc(itemName(bad.typeId))}: move 1 to ${bad.max.toLocaleString()}.`; render(); return; }
      for (const m of moves) {
        from.items.find(([x]) => x === m.typeId)[1] -= m.qty;
        const there = to.items.find(([x]) => x === m.typeId);
        if (there) there[1] += m.qty; else to.items.push([m.typeId, m.qty]);
        sel.delete(`${from.inv}-${m.typeId}`);
      }
      note = dry((tx) => TX.armoryMove(tx, { unit: A(0x301), from: from.inv, to: to.inv, moves, fromWho: whoOf(from), toWho: whoOf(to) }),
        `Moved from <b>${esc(from.name)}</b> to <b>${esc(to.name)}</b>: ${moves.map((m) => `${m.qty.toLocaleString()} ${esc(itemName(m.typeId))}`).join(", ")}.`);
      drop = null;
    }
    else if (d.selall) { const s = slots.find((x) => x.inv === +d.selall); s.items.forEach(([t, n]) => n > 0 && sel.add(`${s.inv}-${t}`)); }
    else if (d.clearsel) { for (const k of [...sel]) if (k.startsWith(`${d.clearsel}-`)) sel.delete(k); }
    else if (d.takesel) {
      const s = slots.find((x) => x.inv === +d.takesel), picks = s.items.filter(([t]) => sel.has(`${s.inv}-${t}`));
      const moves = picks.map(([t, n]) => ({ t, n, q: parseInt(el.querySelector(`[data-q="${s.inv}-${t}"]`).value, 10) }));
      const bad = moves.find((m) => !(m.q > 0) || m.q > m.n);
      if (bad) { note = `${esc(itemName(bad.t))}: take 1 to ${bad.n.toLocaleString()}.`; render(); return; }
      const who = s.take === "personal" ? { personal: true, character: ME.character, characterCap: ME.characterCap } : { manifest: s.auditors ? A(0x102) : A(0x101), character: ME.character, characterCap: ME.characterCap };
      for (const m of moves) { s.items.find(([x]) => x === m.t)[1] -= m.q; sel.delete(`${s.inv}-${m.t}`); }
      note = dry((tx) => moves.forEach((m) => TX.armoryTake(tx, { unit: A(0x301), inventory: s.inv, typeId: m.t, qty: m.q, who, ship: SHIP })),
        `${moves.length} items from <b>${esc(s.name)}</b> into your docked ship: ${moves.map((m) => `${m.q.toLocaleString()} ${esc(itemName(m.t))}`).join(", ")}.`);
    }
    else if (d.take) {
      const [inv, t] = d.take.split("-").map(Number), s = slots.find((x) => x.inv === inv), it = s.items.find(([x]) => x === t);
      const q = parseInt(el.querySelector(`[data-q="${d.take}"]`).value, 10);
      if (!(q > 0) || q > it[1]) { note = `Take 1 to ${it[1].toLocaleString()}.`; render(); return; }
      it[1] -= q;
      const who = s.take === "personal" ? { personal: true, character: ME.character, characterCap: ME.characterCap } : { manifest: s.auditors ? A(0x102) : A(0x101), character: ME.character, characterCap: ME.characterCap };
      note = dry((tx) => TX.armoryTake(tx, { unit: A(0x301), inventory: inv, typeId: t, qty: q, who, ship: SHIP }), `${q.toLocaleString()} ${esc(itemName(t))} from <b>${esc(s.name)}</b> into your docked ship.`);
    } else if (d.store) { storing = +d.store; drop = null; note = ""; render(); el.querySelector("[data-hold]")?.focus(); return; }
    else if (d.storeno) storing = null;
    else if (d.storeok) {
      const s = slotOf(storing), r = holdPicks(el);
      if (r.bad) { note = r.bad; render(); return; }
      fromHold(r.picks);
      for (const m of r.picks) { const there = s.items.find(([x]) => x === m.typeId); if (there) there[1] += m.qty; else s.items.push([m.typeId, m.qty]); }
      note = dry((tx) => TX.armoryStore(tx, { unit: A(0x301), inventory: s.inv, items: r.picks, who: whoOf(s), ship: SHIP }),
        `Stored in <b>${esc(s.name)}</b> from your ship: ${r.picks.map((m) => `${m.qty.toLocaleString()} ${esc(itemName(m.typeId))}`).join(", ")}.`);
      storing = null;
    } else if (d.setup) {
      const inv = parseInt(el.querySelector(".c8a-slot").value, 10), who = el.querySelector(".c8a-pilot").value.trim();
      if (!(inv >= 0)) return;
      note = dry((tx) => TX.armorySetup(tx, { entity: A(0x301), key: KEY, inventory: inv, personalTo: who ? A(0x999) : null }),
        who ? `Slot ${inv} gets take/store, personal to <b>${esc(who)}</b>.` : `Slot ${inv} gets take/store. Give it a list under Admin → Lists, or only you can use it.`);
    } else return;
    render();
  });
  render();
}

/** List names and ids, for pickers in other panels (demo; the real hub reads the pilot's manifests). */
export const listChoices = () => LISTS().map((l) => ({ id: l.id, name: l.name, n: l.pilots.length }));
export const armorySlots = () => SLOTS().map((s) => ({ inv: s.inv, name: s.name, who: s.take === "personal" ? "personal" : s.auditors ? "vault" : "shared", mine: !!s.mine }));

/** Shared with c8-projects.js. */
export { head, dry, A, KEY, SHIP, ME, assets, icon, itemName, esc, plural };
