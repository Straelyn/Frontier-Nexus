// Toll gates tab for FRONTIER//NEXUS (personal, not for the tribe hub): the Toll gate dApp (toll-gate/app/src/Toll.tsx).
// Pass & permit: your standing at this gate, buy a pass (12 h / 24 h / 3 days), take a permit before each jump.
// Traffic: jumps, pass sales, active passes, permits given (used / unused), takings.
// Owner: prices, the rules turret (its ally / enemy lists and peace / war mode decide who rides free or is refused),
//        where tolls are paid (straight to a wallet with each pass sold: nothing to withdraw), close / open the gate, a pilot (give a free pass, end their pass, wave through once),
//        point both gates' dApp links here, remove the toll. "Set up a toll" for a gate pair without one.
// Cycle 8 has no gate module on chain yet, so this follows today's toll rules. Mock data in memory; buttons say
// what the real hub would sign.
// Usage: mountToll(el, { prefix })

import { DEMO, emptyPanel } from "./demo.js?v=206107f2";
import * as LL from "./longlist.js?v=206107f2";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const eve = (n) => `${(+n).toLocaleString(undefined, { maximumFractionDigits: 2 })} EVE`;
const H = 36e5, D = 24 * H;
const dur = (ms) => { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${(m / 1440).toFixed(1)} days`; };
const ago = (ms) => `${dur(Date.now() - ms)} ago`;
const PASSES = [{ i: 0, h: 12, label: "12 hours" }, { i: 1, h: 24, label: "24 hours" }, { i: 2, h: 72, label: "3 days" }];
const PILOTS = { 2112000001: ["Nyra Vale", 98000500], 2112000003: ["Ash Corvin", 98000500], 2112000101: ["Demo Pilot B", 98000111], 2112000666: ["Demo Pilot E", 98000777], 2112000201: ["Kerrigan Vex", 98000777], 2112000202: ["Oda Brand", 98000888], 2112000203: ["Rook Mallory", 98000888], 2112000204: ["Demo Pilot F", 98000999] };
const THEY = { owner: "the owner", tribe: "rides free (owner's tribe)", allyPilot: "rides free (ally pilot)", allyTribe: "rides free (allied tribe)", pay: "pays the toll", refused: "refused (enemy, or war mode)" };
const nm = (id) => PILOTS[id]?.[0] || `pilot ${id}`;
const OWNER = { id: 2112000001, tribe: 98000500 };
const VERDICT = {
  owner: "You own this gate: you ride free.", tribe: "Your tribe owns this gate: you ride free.",
  allyPilot: "You're on the owner's ally list: you ride free.", allyTribe: "Your tribe is an ally of the owner: you ride free.",
  pay: "This gate charges a toll. Buy a pass, then take a permit before each jump.",
  refused: "You're not allowed through this gate: the owner lists you as an enemy, or the gate is in war mode.",
};
const TURRETS = [
  { id: "t1", name: "H31 guard", mode: "peace", allyPilots: [2112000101], enemyPilots: [2112000666], allyTribes: [98000111], enemyTribes: [] },
  { id: "t2", name: "H31 gate turret", mode: "war", allyPilots: [], enemyPilots: [2112000666, 2112000201], allyTribes: [], enemyTribes: [98000777] },
];
const NO_RULES = { mode: "peace", allyPilots: [], enemyPilots: [], allyTribes: [], enemyTribes: [] };

function verdict(pilot, tribe, r) {
  const raw = pilot === OWNER.id ? "owner" : r.allyPilots.includes(pilot) ? "allyPilot" : r.enemyPilots.includes(pilot) ? "refused"
    : tribe === OWNER.tribe ? "tribe" : r.allyTribes.includes(tribe) ? "allyTribe" : r.enemyTribes.includes(tribe) ? "refused" : r.mode === "war" ? "refused" : "pay";
  return raw === "refused" && r.mode === "hold" ? "pay" : raw;
}

function demo() {
  const now = Date.now();
  const toll = { prices: [5, 8, 12], rules: "t1", paused: false, payee: "Nyra Vale", paidTotal: 1184, earned7: 236,
    passes: new Map([[2112000202, now + 20 * H], [2112000203, now + 5 * H], [2112000101, now + 2 * D]]),
    sales: [{ who: 2112000202, h: 24, paid: 8, ts: now - 4 * H }, { who: 2112000203, h: 12, paid: 5, ts: now - 7 * H }, { who: 2112000101, h: 72, kind: "grant", ts: now - D }],
    permits: [{ id: "p1", who: 2112000202, ts: now - 3 * H, used: true, why: "pass" }, { id: "p2", who: 2112000003, ts: now - 5 * H, used: true, why: "tribe" }, { id: "p3", who: 2112000203, ts: now - 6 * H, used: false, why: "pass" }, { id: "p4", who: 2112000101, ts: now - 20 * H, used: true, why: "ally pilot" }],
  };
  toll.permits = LL.many(toll.permits, 12, (x, i) => ({ ...x, id: `${x.id}-${i}`, ts: x.ts - i * 3 * H }));
  toll.sales = LL.many(toll.sales, 10, (x, i) => ({ ...x, ts: x.ts - i * 9 * H }));
  return [
    { id: "g1", a: "ZR8|K30 > NM5|V20", b: "NM5|V20 > ZR8|K30", toll },
    { id: "g2", a: "ZR8|K30 > KD7|303", b: "KD7|303 > ZR8|K30", toll: null },
  ];
}

/** Tab count: your toll gates. */
export const tollCount = () => (DEMO ? demo().length : 0);

export function mountToll(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el, "No player gates in Cycle 8 yet, so there are no tolls to set. This fills in once gates can be built.");
  const gates = demo();
  let gate = gates[0], tab = "gate", as = "stranger", note = "", confirmRemove = false, pilotText = "", target = null, grantH = 24, permits = 0, myPassEnds = 0, prices = null, turretPick = null, setup = null;
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const rulesOf = (t) => TURRETS.find((x) => x.id === t?.rules) || NO_RULES;
  // "Preview as": who is looking at the Pass & permit page
  const VIEW = { stranger: [2112000204, 98000999, "a stranger"], saint: [2112000003, 98000500, "a Saint"], ally: [2112000101, 98000111, "an ally pilot"], enemy: [2112000666, 98000777, "a listed enemy"] };

  function passPage(t) {
    const [pid, tribe] = VIEW[as], v = verdict(pid, tribe, rulesOf(t)), free = !["pay", "refused"].includes(v);
    const passLeft = Math.max(0, Math.max(as === "stranger" ? myPassEnds : 0, t.passes.get(pid) || 0) - Date.now());
    const can = !t.paused && (free || (v === "pay" && passLeft > 0));
    return `<div class="c8-row"><span class="aa-dim">Preview as</span>${Object.entries(VIEW).map(([k, [, , label]]) => `<button data-as="${k}" class="${as === k ? "on" : ""}">${label}</button>`).join("")}</div>
      <div class="c8-card"><b>Your standing</b>
        ${t.paused ? `<div>The owner has closed this gate.</div>` : `<div>${v === "pay" ? (passLeft ? `Your pass runs for another <b>${dur(passLeft)}</b>. No need to pay again: just take a permit before each jump.` : VERDICT.pay) : free ? "You ride free here, no pass needed." : VERDICT[v]}</div>
          ${free ? `<div class="aa-dim">${VERDICT[v]}</div>` : ""}`}
        <div class="aa-dim">Permits in hand: <b>${permits}</b></div>
        <div class="c8-row"><button class="primary" data-permit="1" ${can ? "" : "disabled"}>Get jump permit</button></div>
        <div class="aa-dim">A permit is good for <b>one jump</b> in either direction and lasts up to an hour. Take one before each jump.</div></div>
      ${v === "pay" && !t.paused ? `<div class="c8-card"><b>Buy a pass</b><div class="c8-row">${PASSES.map((ps) => t.prices[ps.i] > 0
          ? `<button data-buy="${ps.i}">${ps.label} · ${eve(t.prices[ps.i])}</button>` : `<button disabled>${ps.label} · not sold</button>`).join("")}</div>
        <div class="aa-dim">Passes cover any number of jumps while they last. Your first permit comes with the pass.</div></div>` : ""}`;
  }

  function trafficPage(t) {
    const now = Date.now(), active = [...t.passes].filter(([, e]) => e > now).sort((a, b) => a[1] - b[1]);
    const used = t.permits.filter((x) => x.used);
    const stats = [[used.filter((x) => now - x.ts < D).length, "jumps 24h"], [used.filter((x) => now - x.ts < 7 * D).length, "jumps 7d"], [t.sales.filter((s) => s.kind !== "grant").length, "passes sold"], [t.earned7, "EVE earned 7d"], [t.paidTotal, "EVE paid out, all time"]];
    return `<div class="c8-stats tl-stats">${stats.map(([n, l]) => `<div><b>${(+n).toLocaleString()}</b><span>${l}</span></div>`).join("")}</div>
      <div class="c8-cols"><div><h4>Active passes (${active.length})</h4>${active.length ? LL.box(active.map(([id, e]) => `<div class="c8-line"><b>${esc(nm(id))}</b><span class="aa-dim">ends in ${dur(e - now)}</span></div>`).join("")) : `<div class="aa-dim">Nobody holds a pass right now.</div>`}
        <h4>Pass sales (${t.sales.length})</h4>${LL.list(`tl:${p}:sales`, t.sales, { step: 10, empty: "No passes sold yet.", row: (s) => `<div class="c8-line"><b>${esc(nm(s.who))}</b><span class="aa-dim">${s.kind === "grant" ? "free pass from the owner" : PASSES.find((x) => x.h === s.h)?.label} · ${ago(s.ts)}</span><span>${s.kind === "grant" ? "gift" : eve(s.paid)}</span></div>` })}</div>
        <div><h4>Permits given (${t.permits.length})</h4>${LL.list(`tl:${p}:permits`, t.permits, { step: 15, empty: "No permits yet.", textOf: (x) => `${nm(x.who)} ${x.why}`, placeholder: "Find a pilot",
          row: (x) => `<div class="c8-line"><b>${esc(nm(x.who))}</b><span class="aa-dim">${esc(x.why)} · ${ago(x.ts)}</span>${chip(x.used ? "good" : "", x.used ? "used" : "unused")}</div>` })}</div></div>`;
  }

  function ownerPage(t) {
    const pr = prices || t.prices.map(String), r = rulesOf(t), tp = turretPick ?? t.rules ?? "";
    return `<div class="c8-cols"><div>
        <h4>Prices</h4><div class="c8-row">${PASSES.map((ps) => `<label>${ps.label} <input class="tl-price" data-price="${ps.i}" value="${pr[ps.i] === "0" ? "" : esc(pr[ps.i])}" placeholder="not sold" size="6" inputmode="decimal"> EVE</label>`).join("")}</div>
        <div class="c8-row"><button data-save="prices">Save prices</button></div>
        <h4>Rules</h4><div class="aa-dim">Rules turret: the gate uses this turret's ally and enemy lists and its peace / war mode, and picks up changes straight away.</div>
        <div class="c8-row"><button data-turret="" class="${tp === "" ? "on" : ""}">No rules turret</button>${TURRETS.map((x) => `<button data-turret="${x.id}" class="${tp === x.id ? "on" : ""}">${esc(x.name)} <span class="aa-dim">${x.mode} · ${x.enemyPilots.length + x.enemyTribes.length} enemies</span></button>`).join("")}</div>
        <div class="aa-dim">Now: ${t.rules ? `mode <b>${r.mode}</b>, ${plural(r.enemyPilots.length, "enemy pilot")}, ${plural(r.enemyTribes.length, "enemy tribe")}, ${plural(r.allyPilots.length, "ally pilot")}, ${plural(r.allyTribes.length, "allied tribe")}` : "no rules turret: your tribe rides free, everyone else pays"}.</div>
        <div class="c8-row"><button data-save="turret" ${tp === (t.rules || "") ? "disabled" : ""}>Save rules turret</button></div>
        <h4>Takings</h4><div class="aa-dim">Every pass pays straight to this wallet when it's bought; nothing waits in the gate.</div>
        <div class="c8-row"><label>Pay tolls to <input class="tl-payee bt-in" value="${esc(t.payee)}" size="16"></label><button data-payee="1">Save</button>
          <button data-pause="1">${t.paused ? "Open the gate" : "Close the gate"}</button></div></div>
      <div><h4>A pilot</h4><div class="c8-row"><input class="tl-pilot" value="${esc(pilotText)}" placeholder="In-game id, chat link or name" size="24"><button data-find="1">Find</button></div>
        ${target ? `<div><b>${esc(nm(target))}</b> · tribe ${PILOTS[target]?.[1] || "none"} · ${THEY[verdict(target, PILOTS[target]?.[1], r)]}${(t.passes.get(target) || 0) > Date.now() ? ` · pass ends in ${dur(t.passes.get(target) - Date.now())}` : ""}</div>
          <div class="c8-row">${[[12, "12 hours"], [24, "24 hours"], [72, "3 days"], [168, "7 days"]].map(([h, l]) => `<button data-granth="${h}" class="${grantH === h ? "on" : ""}">${l}</button>`).join("")}<button class="primary" data-grant="1">Give pass</button></div>
          <div class="c8-row"><button data-revoke="1" ${(t.passes.get(target) || 0) > Date.now() ? "" : "disabled"}>End their pass</button><button data-wave="1" title="Sends one permit to them, rules or not">Wave through once</button></div>` : ""}
        <h4>Gates</h4><div class="aa-dim">${esc(gate.a)} and ${esc(gate.b)}: both get the toll (the game only honours a permit when both ends run the same extension).</div>
        <div class="c8-row"><button data-links="1">Point both dApp links here</button><button data-remove="1">Remove toll</button></div>
        ${confirmRemove ? `<div class="nd-alert"><span>Take the toll off both gates? They go back to free jumps for everyone.</span><button class="primary" data-removeyes="1">Yes, remove it</button><button data-remove="">Keep it</button></div>` : ""}</div></div>`;
  }

  function setupPage() {
    const sp = setup || ["5", "8", "12"];
    return `<div class="c8-card"><b>No toll here</b><div class="aa-dim">${esc(gate.a)} and ${esc(gate.b)} are free jumps. Set up a toll: pick prices (leave one empty to not sell it), then sign once for both gates.</div>
      <div class="c8-row">${PASSES.map((ps) => `<label>${ps.label} <input class="tl-setup" data-sp="${ps.i}" value="${esc(sp[ps.i])}" placeholder="not sold" size="6"> EVE</label>`).join("")}</div>
      <div class="c8-row"><button class="primary" data-setup="1">Set up a toll</button></div></div>`;
  }

  function render() {
    const t = gate.toll;
    el.innerHTML = `<div class="c8 tl"><div class="c8-head"><span class="aa-demo">DEMO</span> Passes, permits and traffic for your gates. Cycle 8 has no gate module on chain yet, so this runs on today's toll rules.</div>
      <div class="c8-row"><span class="aa-dim">Your gates</span>${gates.map((g) => `<button data-gate="${g.id}" class="${g === gate ? "on" : ""}">${esc(g.a)} <span class="aa-dim">${g.toll ? (g.toll.paused ? "closed" : "toll") : "no toll"}</span></button>`).join("")}</div>
      ${t ? `<div class="c8-row bt-tabs">${[["gate", "Pass &amp; permit"], ["traffic", "Traffic"], ["owner", "Owner"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}
          ${chip("info", t.rules ? `rules: ${rulesOf(t).mode}` : "no rules turret")}${t.paused ? chip("bad", "closed") : ""}</div>` : ""}
      ${note ? `<div class="nd-note">${note}</div>` : ""}
      ${!t ? setupPage() : tab === "gate" ? passPage(t) : tab === "traffic" ? trafficPage(t) : ownerPage(t)}</div>`;
  }

  function find() {
    const m = pilotText.match(/showinfo:\d+\/\/(\d+)/) ?? pilotText.match(/\b(\d{6,10})\b/);
    const id = m ? Number(m[1]) : Number(Object.entries(PILOTS).find(([, [n]]) => n.toLowerCase() === pilotText.trim().toLowerCase())?.[0]);
    target = id && PILOTS[id] ? id : null;
    note = target ? "" : "No pilot found for that. Paste their chat link or in-game id.";
  }

  LL.bind(el, render);
  el.addEventListener("input", (e) => {
    const x = e.target;
    if (x.matches(".tl-pilot")) pilotText = x.value;
    else if (x.dataset.price) { prices = prices || gate.toll.prices.map(String); prices[+x.dataset.price] = x.value; }
    else if (x.dataset.sp) { setup = setup || ["5", "8", "12"]; setup[+x.dataset.sp] = x.value; }
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches(".tl-pilot")) { find(); render(); } });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset, t = gate.toll;
    note = "";
    if (d.gate) { gate = gates.find((g) => g.id === d.gate); prices = null; turretPick = null; target = null; confirmRemove = false; }
    else if (d.tab) tab = d.tab;
    else if (d.as) as = d.as;
    else if (d.permit) { permits++; note = "Mockup: permit received. Jump within the hour: each permit is good for one jump."; }
    else if (d.buy) { const ps = PASSES[+d.buy]; myPassEnds = Math.max(Date.now(), myPassEnds) + ps.h * H; permits++; t.paidTotal += t.prices[ps.i]; t.earned7 += t.prices[ps.i]; t.sales.unshift({ who: VIEW[as][0], h: ps.h, paid: t.prices[ps.i], ts: Date.now() }); note = `Mockup: pass bought (${ps.label}, ${eve(t.prices[ps.i])}). Your first permit is in your wallet.`; }
    else if (d.save === "prices") { const v = (prices || t.prices.map(String)).map((s) => (String(s).trim() ? Number(s) : 0)); if (v.some((n) => !(n >= 0))) note = "Prices must be numbers."; else { t.prices = v; prices = null; note = "Mockup: prices saved."; } }
    else if (d.turret !== undefined) turretPick = d.turret;
    else if (d.save === "turret") { t.rules = turretPick || null; turretPick = null; note = "Mockup: rules turret saved."; }
    else if (d.payee) { const v = el.querySelector(".tl-payee").value.trim(); if (v) { t.payee = v; note = `Mockup: tolls now pay straight to ${esc(v)}.`; } }
    else if (d.pause) { t.paused = !t.paused; note = t.paused ? "Mockup: gate closed: no passes or permits." : "Mockup: gate open again."; }
    else if (d.find) find();
    else if (d.granth) grantH = +d.granth;
    else if (d.grant) { t.passes.set(target, Math.max(Date.now(), t.passes.get(target) || 0) + grantH * H); t.sales.unshift({ who: target, h: grantH, kind: "grant", ts: Date.now() }); note = `Mockup: free pass given to ${esc(nm(target))}.`; }
    else if (d.revoke) { t.passes.delete(target); note = `Mockup: ${esc(nm(target))}'s pass ended.`; }
    else if (d.wave) { t.permits.unshift({ id: `w${Date.now()}`, who: target, ts: Date.now(), used: false, why: "waved through" }); note = `Mockup: ${esc(nm(target))} can make one jump in the next hour.`; }
    else if (d.links) note = "Mockup: both gates now open this page.";
    else if (d.remove !== undefined) confirmRemove = !!d.remove;
    else if (d.removeyes) { gate.toll = null; confirmRemove = false; tab = "gate"; note = "Mockup: toll removed: both gates are free again."; }
    else if (d.setup) { const v = (setup || ["5", "8", "12"]).map((s) => (String(s).trim() ? Number(s) : 0)); if (v.some((n) => !(n >= 0)) || !v.some((n) => n > 0)) note = "Set at least one price, numbers only."; else { gate.toll = { prices: v, rules: null, paused: false, payee: "Nyra Vale", paidTotal: 0, earned7: 0, passes: new Map(), sales: [], permits: [] }; setup = null; tab = "owner"; note = "Mockup: toll set up on both gates in one signature."; } }
    else return;
    render();
  });
  render();
}
