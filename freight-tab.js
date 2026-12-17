// Freight tab (both hubs): hauling through Pelusium (pelusium.world), a freight board with on-chain escrow on Sui.
// The shipper pays freight (and optionally the goods) into escrow; a courier locks a bond and accepts; the pickup unit's
// owner approves that haul (anti-raid); the courier withdraws at pickup and delivers at the drop-off unit, which pays out.
// Reads: Pelusium's public API (GET, any origin): /api/logistics/jobs/. Writes in the real hub: @pelusium/sdk
// (buildCreateHaulJobTx, buildAcceptHaulJobTx, buildApproveHaulPickupTx, buildAuthorizePelusiumExtensionTx), dry
// runs via POST /api/logistics/intents/create-haul/ with dryRun:true + a wallet proof. Pays in SUI on testnet; Pelusium switches to EVE at launch (user,
// 2026-12-04): set COIN below. Both coins have 9 decimals, so the *_mist amounts read the same.
// Package ids come from the SDK (STILLNESS_TESTNET), never hard-coded. Mockup: nothing is signed or sent.
// Usage: mountFreight(el, { prefix: "sf2" | "nx", onRoute(fromSystemId, toSystemId) })
import { seg, segs } from "./seg.js?v=ef736e09";
import { walletName } from "./auctions-all.js?v=ef736e09";
import { mountFreightLive } from "./freight-live.js?v=ef736e09";

const API = "https://api.pelusium.world/api/logistics";
const COIN = "SUI";   // "EVE" once Pelusium launches on EVE
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sui = (mist) => { const v = Number(mist || 0) / 1e9; return v ? v.toLocaleString(undefined, { maximumFractionDigits: v < 1 ? 3 : 2 }) : "0"; };
const STATUS = { open: ["info", "Open"], accepted: ["warn", "Accepted"], picked_up: ["warn", "In transit"], delivered: ["good", "Delivered"], cancelled: ["bad", "Cancelled"], overdue: ["bad", "Overdue"] };
// Mock: what sits in this unit, and hauls waiting for the unit owner's pickup approval.
const UNIT_ITEMS = [[84210, "Carbon Weave", 1200], [84182, "Reinforced Alloys", 800], [88561, "Thermal Composites", 450]];
const WAITING = [{ flight: "PELU-MOCK01", item: "Reinforced Alloys", qty: 300, courier: "a courier", to: "ZR8|K30" }];

export async function mountFreight(el, { prefix: p, onRoute } = {}) {
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  let view = "board", note = "", jobs = [], demo = false, loaded = false, extOn = false, approved = new Set();
  const [names, icons] = await Promise.all([fetch("data/items.json?v=ef736e09").then((r) => r.json()).catch(() => ({})), fetch("data/icons.json?v=ef736e09").then((r) => r.json()).catch(() => [])]);
  const hasIcon = new Set(icons);
  const icon = (id, qty) => `<div class="aa-img">${hasIcon.has(String(id)) || hasIcon.has(Number(id)) ? `<img src="icons/${id}.png" alt="" draggable="false">` : `<span class="aa-noimg">▣</span>`}${qty ? `<span class="qty">${Number(qty).toLocaleString()}</span>` : ""}</div>`;

  async function load() {
    try {
      const open = await fetch(`${API}/jobs/?market=open&limit=50`).then((r) => r.json());
      jobs = open.jobs || [];
      if (!jobs.length) { jobs = (await fetch(`${API}/jobs/?limit=20`).then((r) => r.json())).jobs || []; demo = true; }
      await Promise.all(jobs.map(async (j) => { j.shipperName = j.shipper ? await walletName(j.shipper) : "—"; j.courierName = j.courier ? await walletName(j.courier) : ""; }));
    } catch { jobs = []; }
    loaded = true; render();
  }

  function board() {
    if (!loaded) return `<div class="aa-dim">reading Pelusium…</div>`;
    if (!jobs.length) return `<div class="aa-dim">Pelusium didn't answer, or has no hauls yet.</div>`;
    return `${demo ? `<div class="fr-note">No open hauls right now. These are <b>Pelusium's own demo jobs</b>, shown so you can see the layout.</div>` : ""}
      <div class="aa-list">${jobs.map((j, i) => {
        const [cls, label] = STATUS[j.status] || ["info", esc(j.jobStatus || j.status)];
        return `<div class="aa-card">${icon(j.type_id, j.quantity)}
          <div class="aa-main"><div class="aa-name">${demo ? '<span class="aa-demo">DEMO</span>' : ""}${esc(names[j.type_id] || `Item ${j.type_id}`)} ${chip(cls, label)}</div>
            <div class="aa-dim">${esc(j.flightNumber || "no flight number")} · ${j.pickupSystemId && j.dropoffSystemId ? `${j.pickupSystemId} → ${j.dropoffSystemId} · ${j.distanceLy ?? "?"} LY · ${j.hopCount ?? "?"} hops` : "route unknown"}</div>
            <div class="aa-dim">Shipper ${esc(j.shipperName)}${j.courierName ? ` · courier ${esc(j.courierName)}` : ""}</div></div>
          <div class="aa-num"><div class="aa-price">${sui(j.freight_mist)} ${COIN}</div><div class="aa-dim">freight pay</div>
            ${Number(j.goods_mist) ? `<div class="aa-dim">goods ${sui(j.goods_mist)} ${COIN}</div>` : ""}${Number(j.required_bond_mist) ? `<div class="aa-dim">bond ${sui(j.required_bond_mist)} ${COIN}</div>` : ""}</div>
          <div class="aa-act"><div class="aa-btns">
            ${j.status === "open" ? `<button class="primary" data-accept="${i}">Accept haul</button>` : ""}
            <button data-route="${i}">Route pickup → drop-off</button></div></div></div>`;
      }).join("")}</div>`;
  }

  function ship() {
    return `<div class="fr-form">
      <div class="${p}-label">From this unit</div>
      <div class="fr-items">${UNIT_ITEMS.map(([id, n, q], i) => `<button type="button" class="fr-item${i === 0 ? " on" : ""}" data-item="${i}">${icon(id, q)}<span>${esc(n)}</span></button>`).join("")}</div>
      <input type="hidden" class="fr-pick" value="0">
      <div class="fr-grid">
        <label>Quantity <input class="fr-qty" type="number" min="1" value="100"></label>
        <label>Drop-off unit <input class="fr-to" placeholder="unit id (0x…) or its dApp link"></label>
        <label>Freight pay (${COIN}) <input class="fr-pay" type="number" min="0" step="0.01" value="0.05"></label>
        <label>Goods price (${COIN}, if selling) <input class="fr-goods" type="number" min="0" step="0.1" value="0"></label>
      </div>
      <div class="${p}-label">Deliver within</div>${seg("fr-sla", [["12", "12 h"], ["24", "24 h"], ["72", "3 days"], ["168", "7 days"]], "24")}
      <div class="${p}-label">Courier bond</div>${seg("fr-bond", [["none", "None"], ["part", "Part of the goods"], ["full", "110% of the goods"]], "none")}
      <div class="aa-btns" style="margin-top:12px"><button data-dry="1">Check it (dry run)</button><button class="primary" data-create="1">Create haul</button></div></div>`;
  }

  function approvals() {
    const left = WAITING.filter((w) => !approved.has(w.flight));
    return `<div class="fr-note">A courier can only take cargo out of this unit after you approve <b>that haul</b>. Nobody else can empty it.</div>
      ${left.length ? left.map((w) => `<div class="nd-row"><span class="nd-type">${esc(w.flight)}</span><span>${w.qty} ${esc(w.item)} → ${esc(w.to)}, courier ${esc(w.courier)}</span>
        <button class="primary" data-approve="${w.flight}">Approve pickup</button></div>`).join("") : `<div class="aa-dim">Nothing waiting for your approval.</div>`}`;
  }

  function setup() {
    return `<div class="nd-row"><span class="nd-type">Pelusium on this unit</span>${extOn ? chip("good", "authorized") : chip("warn", "not authorized")}
        ${extOn ? "" : `<button class="primary" data-ext="1">Authorize Pelusium</button>`}</div>
      <div class="fr-note">Both the pickup and the drop-off unit need Pelusium authorized before a haul can use them.
        <b>Open question:</b> on today's contracts a unit runs one extension, so this could replace the hub's own. The new
        access-control contracts may let both share a unit. Check before anyone authorizes it.</div>
      <div class="aa-dim">Pays in ${COIN}${COIN === "SUI" ? " for now: Pelusium 0.1 runs on Stillness (Sui testnet) and moves to EVE at launch" : ""}. Fees are charged in their contract
        and shown before you sign. Docs: pelusium.world/docs/builder-api.</div>`;
  }

  function render() {
    el.innerHTML = `<div class="fr"><div class="aa-bar">${seg("fr-view", [["board", "Open hauls"], ["live", "Post a live haul"], ["ship", "Ship from this unit"], ["approve", `Pickup approvals${WAITING.length - approved.size ? ` (${WAITING.length - approved.size})` : ""}`], ["setup", "Unit setup"]], view)}
      <span class="aa-dim">via Pelusium</span></div>
      <div class="nd-note fr-msg"${note ? "" : " hidden"}>${note}</div>
      ${view === "live" ? `<div class="fr-live"></div>` : view === "board" ? board() : view === "ship" ? ship() : view === "approve" ? approvals() : setup()}</div>`;
    if (view === "live") mountFreightLive(el.querySelector(".fr-live"), { prefix: p, names, icon: (id) => icon(id) });
  }

  segs(el);
  el.addEventListener("change", (e) => { if (e.target.matches(".fr-view")) { view = e.target.value; note = ""; render(); } });
  el.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    const d = t.dataset, $ = (s) => el.querySelector(s);
    if (d.item) { $(".fr-pick").value = d.item; el.querySelectorAll(".fr-item").forEach((b) => b.classList.toggle("on", b === t)); return; }
    if (d.accept) { const j = jobs[d.accept]; note = `Mockup: the real hub locks your ${sui(j.required_bond_mist)} ${COIN} bond and accepts ${esc(j.flightNumber)} in one signature.`; }
    else if (d.route) { const j = jobs[d.route]; onRoute?.(String(j.pickupSystemId), String(j.dropoffSystemId)); return; }
    else if (d.dry || d.create) {
      const [, n] = UNIT_ITEMS[$(".fr-pick").value], qty = $(".fr-qty").value, to = $(".fr-to").value.trim();
      const msg = $(".fr-msg"); msg.hidden = false;   // keep the form as typed: only the message changes
      if (!to) { msg.innerHTML = "Add the drop-off unit first."; return; }
      msg.innerHTML = d.dry ? `Mockup: Pelusium checks ${qty} ${esc(n)} → ${esc(to.slice(0, 12))}… without spending anything (dry run, wallet proof only).`
        : `Mockup: the real hub signs create_haul_job: ${$(".fr-pay").value} ${COIN} freight${Number($(".fr-goods").value) ? ` + ${$(".fr-goods").value} ${COIN} goods` : ""} into escrow, ${$(".fr-sla").value} h window.`;
      return;
    }
    else if (d.approve) { approved.add(d.approve); note = `Mockup: pickup for ${esc(d.approve)} approved with the unit's owner key.`; }
    else if (d.ext) { extOn = true; note = "Mockup: Pelusium extension authorized on this unit."; }
    else return;
    render();
  });
  render();
  load();
}
