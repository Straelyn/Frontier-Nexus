// Vault requests, Cycle 8 preview (vault_desk): a member asks for items from the Vault slot, an
// auditor approves (the same amount or less) or denies with a reason, and the member collects exactly what was
// approved into their docked ship within 7 days. Auditors can't approve their own requests.
// Reads c8Desks(pkg, unit) once our package is live; demo data until then. Every button is a dry run through the
// real builders (c8-tx.js). "Preview as" switches member / auditor / owner in the demo.
// Usage: mountC8Desk(el, { prefix, unit })

import { DEMO, emptyPanel } from "./demo.js?v=206107f2";
import { C8 } from "./c8-config.js?v=206107f2";
import { c8Desks, c8EntityName, c8Pilot } from "./c8-read.js?v=206107f2";
import * as TX from "./c8-tx.js?v=206107f2";
import { seg, segs } from "./seg.js?v=206107f2";
import * as LL from "./longlist.js?v=206107f2";
import { armorySlots, listChoices } from "./c8-panels.js?v=206107f2";

const DAY = 864e5;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let NAMES = {}, ICONS = new Set();
const assets = Promise.all([fetch("data/items.json?v=206107f2").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=206107f2").then((r) => r.json()).catch(() => [])])
  .then(([n, i]) => { NAMES = n; ICONS = new Set(i); });
const itemName = (t) => NAMES[String(t)] || `Item ${t}`;
const icon = (t) => (ICONS.has(Number(t)) ? `<img src="icons/${t}.png" alt="" draggable="false">` : `<span class="aa-noimg">?</span>`);
const ago = (ms) => { const h = (Date.now() - ms) / 36e5; return h < 1 ? "just now" : h < 24 ? `${Math.floor(h)}h ago` : `${Math.floor(h / 24)}d ago`; };
const KEY = { character: "0x1", characterCap: "0x2", keyRef: { objectId: "0x3", version: "1", digest: "1" } };
const SHIP = { entity: "0x4", key: { ...KEY, keyRef: { objectId: "0x5", version: "1", digest: "1" } } };
function steps(build) {
  const r = new TX.TxRecorder(); build(r);
  const st = r.steps().map((x) => x.split("::").pop());
  return `one transaction, ${st.length} step${st.length === 1 ? "" : "s"} (${st.filter((x, i) => x !== st[i - 1]).join(" → ")})`;
}
const words = (q) => `${q.who} ${itemName(q.typeId)} ${q.state} ${q.note} ${q.reply} ${q.auditor}`;
const CHIP = { waiting: "warn", approved: "good", denied: "bad", collected: "", cancelled: "", "ran out": "" };

function demoDesk() {
  const now = Date.now();
  const r = (id, who, typeId, asked, state, approved, at, note, reply = "", auditor = "") => ({ id, who, typeId, asked, state, approved, at, note, reply, auditor });
  return {
    demo: true, where: "QX4|707 · Vault", slot: 82, auditorsName: "Auditors", auditors: ["Ash Corvin", "Mira Sol"],
    stock: [[84182, 2400], [84210, 900], [88561, 420], [78516, 6000]],
    requests: [
      r(0, "Nyra Vale", 84182, 300, "approved", 250, now - 5 * 36e5, "Heavy Gate at TJ2|909", "250 for now, rest next week", "Ash Corvin"),
      r(1, "Nyra Vale", 78516, 2000, "waiting", 0, now - 2 * 36e5, "fuel for the 4 nodes"),
      r(2, "Juno Pike", 84210, 200, "waiting", 0, now - 9 * 36e5, "printer run"),
      r(3, "Mira Sol", 88561, 100, "waiting", 0, now - 26 * 36e5, "turret refit"),
      r(4, "Nyra Vale", 88561, 50, "denied", 0, now - 3 * DAY, "spare beakers", "kept for the turret refit", "Mira Sol"),
      r(5, "Tal Reyes", 84182, 500, "collected", 500, now - 4 * DAY, "smelter", "ok", "Ash Corvin"),
    ],
  };
}

export async function mountC8Desk(el, { prefix: p, unit = "" } = {}) {
  const store = `hub:c8desk:${p}`, saved = JSON.parse(localStorage.getItem(store) || "{}");
  el.innerHTML = `<div class="c8"><div class="aa-dim">reading the chain…</div></div>`;
  await assets;
  let desk = null;
  if (C8.ours.market && unit) {
    try {
      const d = (await c8Desks(C8.ours.market, unit))[0];
      if (d) {
        const name = async (a) => (await c8Pilot(a).catch(() => null))?.name || `${String(a).slice(0, 6)}…`;
        desk = { ...d, where: await c8EntityName(unit), auditorsName: "Auditors", auditors: [], stock: [],
          requests: await Promise.all(d.requests.map(async (q) => ({ ...q, who: await name(q.wallet), at: q.approvedAt || Date.now(), auditor: q.auditor ? await c8EntityName(q.auditor) : "" }))) };
      }
    } catch { desk = null; }
  }
  if (!desk) { if (!DEMO) return emptyPanel(el); desk = demoDesk(); }
  if (desk.demo) desk.requests = LL.many(desk.requests, 25, (q, i) => ({ ...q, id: q.id + i * 100, who: i && q.who !== "Nyra Vale" ? `${q.who} ${i}` : q.who, at: q.at - i * 36e5 }));
  const me = "Nyra Vale";
  let role = saved.role || "member", show = saved.show || "open", pickT = null, confirm = null, note = "", audNote = "", ownNote = "";
  let setup = null;   // owner picker: { mode: "open" | "aud", slot, list }
  const isAuditor = () => role === "auditor";
  const who = () => (isAuditor() ? "Ash Corvin" : me);   // the demo auditor is Ash Corvin
  const have = (t) => desk.stock.find(([x]) => x === t)?.[1] ?? 0;

  function row(q, mode) {
    const chip = `<span class="${p}-chip ${CHIP[q.state] || ""}">${q.state}</span>`;
    const left = q.state === "approved" ? ` · collect within ${Math.max(0, Math.ceil((q.at + 7 * DAY - Date.now()) / DAY))}d` : "";
    const head = `${icon(q.typeId)} <b>${q.asked.toLocaleString()} × ${esc(itemName(q.typeId))}</b>${mode === "queue" ? ` for <b>${esc(q.who)}</b>` : ""} ${chip}
      <span class="aa-dim">${ago(q.at)}${q.note ? ` · “${esc(q.note)}”` : ""}${q.auditor ? ` · ${esc(q.auditor)}: ${q.approved ? `${q.approved.toLocaleString()} approved` : "denied"}${q.reply ? ` – “${esc(q.reply)}”` : ""}` : ""}${left}</span>`;
    let act = "";
    if (mode === "mine") {
      if (q.state === "approved") act = `<button class="primary" data-collect="${q.id}">Collect ${q.approved.toLocaleString()}</button>`;
      if (q.state === "approved" || q.state === "waiting")
        act += confirm === q.id ? `<span>Cancel this request?</span><button class="primary" data-cyes="${q.id}">Yes, cancel</button><button data-cno="1">No</button>` : `<button data-cancel="${q.id}">Cancel</button>`;
    } else if (mode === "queue" && q.state === "waiting") {
      act = q.who === who() ? `<span class="aa-dim">your own request: another auditor decides</span>`
        : `<label>Give <input class="c8-q" data-aq="${q.id}" value="${Math.min(q.asked, have(q.typeId) || q.asked)}" inputmode="numeric" size="6"></label>
           <input class="c8-q" data-an="${q.id}" placeholder="note (optional)" size="16"><button class="primary" data-approve="${q.id}">Approve</button><button data-deny="${q.id}">Deny</button>
           <span class="aa-dim">vault has ${have(q.typeId).toLocaleString()}</span>`;
    }
    return `<div class="c8-line c8d-req"><div>${head}</div>${act ? `<div class="c8-row">${act}</div>` : ""}</div>`;
  }

  function render() {
    localStorage.setItem(store, JSON.stringify({ role, show }));
    const mine = desk.requests.filter((q) => q.who === who()).sort((a, b) => b.at - a.at);
    const waiting = desk.requests.filter((q) => q.state === "waiting").sort((a, b) => a.at - b.at);
    const done = desk.requests.filter((q) => q.state !== "waiting").sort((a, b) => b.at - a.at);
    const mineShown = show === "open" ? mine.filter((q) => q.state === "waiting" || q.state === "approved") : mine;
    el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${desk.demo ? `<span class="aa-demo">DEMO</span> ` : ""}Vault requests at <b>${esc(desk.where)}</b> (slot ${desk.slot}):
        ask for what you need, an auditor on <b>${esc(desk.auditorsName)}</b>${desk.auditors.length ? ` (${desk.auditors.map(esc).join(", ")})` : ""} approves it, then you collect it into your docked ship within 7 days.</div>
      ${desk.demo ? `<div class="c8-row"><span class="aa-dim">Preview as</span>${seg("c8d-role", [["member", "Member"], ["auditor", "Auditor (Ash Corvin)"], ["owner", "Owner"]], role)}</div>` : ""}
      ${role !== "owner" ? `<div class="c8-sell"><div class="c8-row"><b>Ask for items</b></div>
          ${desk.stock.length ? LL.picker(`desk:${p}:stock`, desk.stock.map(([t, n]) => ({ id: t, html: `${icon(t)} ${esc(itemName(t))} <span class="aa-dim">${n.toLocaleString()}</span>`, text: itemName(t) })), pickT, { attr: "pickt", placeholder: "Find an item in the vault" }) : `<div class="aa-dim">The vault is empty.</div>`}
          <div class="c8-row"><label>Quantity <input class="c8d-qty" value="100" inputmode="numeric" size="7"></label><label>What for <input class="c8d-note" placeholder="e.g. Heavy Gate at TJ2|909" size="26"></label>
            <button class="primary" data-ask="1">Send request</button></div>
          <div class="aa-dim c8-note">${note}</div>
          <div class="c8-row"><b>Your requests</b>${seg("c8d-show", [["open", "Open"], ["all", "All"]], show)}</div>
          ${LL.list(`desk:${p}:mine:${show}`, mineShown, { row: (q) => row(q, "mine"), textOf: words, empty: `Nothing ${show === "open" ? "open" : "yet"}.` })}</div>` : ""}
      ${isAuditor() ? `<div class="c8-sell"><div class="c8-row"><b>Waiting for an auditor</b><span class="aa-dim">${waiting.length} request${waiting.length === 1 ? "" : "s"}, oldest first</span></div>
          ${LL.list(`desk:${p}:queue`, waiting, { row: (q) => row(q, "queue"), textOf: words, empty: "All caught up.", placeholder: "Find a pilot or item" })}
          <div class="aa-dim c8-note">${audNote}</div>
          <div class="c8-row"><b>Decided</b></div>${LL.list(`desk:${p}:done`, done, { row: (q) => row(q, "log"), textOf: words, step: 6 })}</div>` : ""}
      ${role === "owner" ? `<div class="c8-sell"><div class="c8-row"><b>Owner: the request desk</b></div>
          <div class="c8-row"><span class="aa-dim">Desk on slot ${desk.slot}, decided by the list <b>${esc(desk.auditorsName)}</b> (edit who is on it in Admin → Lists).</span></div>
          <div class="c8-row"><button data-open="1" ${setup?.mode === "open" ? "class=\"on\"" : ""}>Open a desk on another slot</button><button data-aud="1" ${setup?.mode === "aud" ? "class=\"on\"" : ""}>Use a different list</button></div>
          ${setup ? setupBox() : ""}
          <div class="aa-dim">The desk adds one action to the slot that only works through an approved request, so members don't need take rights on the vault.
            You still own the structure: you can move anything in it yourself.</div>
          <div class="c8-row"><b>Recent</b></div>${LL.list(`desk:${p}:all`, desk.requests.slice().sort((a, b) => b.at - a.at), { row: (q) => row(q, "queue"), textOf: words, step: 6 })}
          <div class="aa-dim c8-note">${ownNote}</div></div>` : ""}</div>`;
  }

  /** Inline picker for the owner: which slot gets a desk, and which list decides. Button rows, no dropdowns. */
  function setupBox() {
    const slots = armorySlots().filter((s) => s.inv !== desk.slot && s.who !== "personal"), lists = listChoices();   // personal slots have one pilot: no desk
    const pick = (attr, xs, cur, label) => xs.map((x) => `<button type="button" data-${attr}="${x.id ?? x.inv}" class="${String(cur) === String(x.id ?? x.inv) ? "on" : ""}">${label(x)}</button>`).join("");
    return `<div class="c8-drop">${setup.mode === "open" ? `<div><b>Slot</b> <span class="aa-dim">the desk sits on this slot (personal slots are left out)</span></div>
        <div class="c8-row">${pick("dslot", slots, setup.slot, (s) => `${esc(s.name)} <span class="aa-dim">${s.inv} · ${s.who}</span>`)}</div>` : ""}
      <div><b>Decided by</b> <span class="aa-dim">auditors on this list approve or deny</span></div>
      <div class="c8-row">${pick("dlist", lists, setup.list, (l) => `${esc(l.name)} <span class="aa-dim">${l.n}</span>`)}</div>
      <div class="c8-row"><button class="primary" data-dok="1">${setup.mode === "open" ? "Open the desk" : "Switch list"}</button><button data-dno="1">Cancel</button></div></div>`;
  }
  el.addEventListener("input", (e) => {
    const t = e.target;
    if (t.classList.contains("c8d-role")) { role = t.value; note = audNote = ownNote = ""; confirm = null; render(); }
    else if (t.classList.contains("c8d-show")) { show = t.value; render(); }
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, req = (id) => desk.requests.find((q) => q.id === +id);
    if (d.pickt) { pickT = +d.pickt; note = ""; render(); }
    else if (d.ask) {
      const qty = parseInt(el.querySelector(".c8d-qty").value, 10), text = el.querySelector(".c8d-note").value.trim();
      if (!pickT) { note = "Pick an item first."; render(); return; }
      if (!(qty > 0)) { note = "Ask for a whole number above 0."; render(); return; }
      note = `Mockup: ${steps((tx) => TX.deskAsk(tx, { desk: "0x22", character: "0x1", characterCap: "0x2", typeId: pickT, qty, note: text }))}. Your request for ${qty.toLocaleString()} ${esc(itemName(pickT))} goes to the auditors${qty > have(pickT) ? ` (the vault has ${have(pickT).toLocaleString()} right now, so they may approve less)` : ""}.`;
      desk.requests.push({ id: desk.requests.length, who: who(), typeId: pickT, asked: qty, state: "waiting", approved: 0, at: Date.now(), note: text, reply: "", auditor: "" });
      render();
    } else if (d.collect) {
      const q = req(d.collect);
      note = `Mockup: dock at ${esc(desk.where)}, then ${steps((tx) => TX.deskCollect(tx, { desk: "0x22", entity: "0x11", request: q.id, character: "0x1", characterCap: "0x2", typeId: q.typeId, ship: SHIP }))}. ${q.approved.toLocaleString()} ${esc(itemName(q.typeId))} go into your ship. Needs the vault online.`;
      q.state = "collected"; render();
    } else if (d.cancel) { confirm = +d.cancel; render(); }
    else if (d.cno) { confirm = null; render(); }
    else if (d.cyes) {
      const q = req(d.cyes); confirm = null;
      note = `Mockup: ${steps((tx) => TX.deskCancel(tx, { desk: "0x22", request: q.id }))}. Request withdrawn.`;
      q.state = "cancelled"; render();
    } else if (d.approve || d.deny) {
      const q = req(d.approve || d.deny), text = el.querySelector(`[data-an="${q.id}"]`).value.trim();
      if (d.approve) {
        const n = parseInt(el.querySelector(`[data-aq="${q.id}"]`).value, 10);
        if (!(n > 0) || n > q.asked) { audNote = `Approve 1 to ${q.asked.toLocaleString()} (what ${esc(q.who)} asked for).`; render(); return; }
        audNote = `Mockup: ${steps((tx) => TX.deskApprove(tx, { desk: "0x22", request: q.id, qty: n, auditors: "0x16", character: "0x20", characterCap: "0x21", note: text }))}. ${esc(q.who)} can collect ${n.toLocaleString()} ${esc(itemName(q.typeId))} for the next 7 days.`;
        Object.assign(q, { state: "approved", approved: n, reply: text, auditor: who(), at: Date.now() });
      } else {
        if (!text) { audNote = "Say why in the note, so they know."; render(); return; }
        audNote = `Mockup: ${steps((tx) => TX.deskDeny(tx, { desk: "0x22", request: q.id, auditors: "0x16", character: "0x20", characterCap: "0x21", note: text }))}. ${esc(q.who)} sees your reason.`;
        Object.assign(q, { state: "denied", reply: text, auditor: who() });
      }
      render();
    } else if (d.open || d.aud) { setup = { mode: d.open ? "open" : "aud", slot: null, list: null }; ownNote = ""; render(); }
    else if (d.dslot) { setup.slot = +d.dslot; render(); }
    else if (d.dlist) { setup.list = d.dlist; render(); }
    else if (d.dno) { setup = null; render(); }
    else if (d.dok) {
      const l = listChoices().find((x) => x.id === setup.list), s = armorySlots().find((x) => x.inv === setup.slot);
      if (setup.mode === "open" && !s) { ownNote = "Pick a slot first."; render(); return; }
      if (!l) { ownNote = "Pick the list that decides."; render(); return; }
      if (setup.mode === "open") ownNote = `Mockup: ${steps((tx) => TX.deskOpen(tx, { entity: "0x11", key: KEY, slot: s.inv, auditors: l.id }))}. <b>${esc(s.name)}</b> (slot ${s.inv}) gets a request desk; <b>${esc(l.name)}</b> decides. Members ask there without take rights on the slot.`;
      else { ownNote = `Mockup: ${steps((tx) => TX.deskSetAuditors(tx, { desk: "0x22", entity: "0x11", key: KEY, auditors: l.id }))}. <b>${esc(l.name)}</b> decides from now on; requests already approved stay approved.`; desk.auditorsName = l.name; desk.auditors = []; }
      setup = null; render();
    }
  });
  LL.bind(el, () => render());
  segs(el);
  render();
}
