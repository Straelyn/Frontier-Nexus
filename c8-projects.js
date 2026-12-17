// Projects, Cycle 8 preview (project), with everything the standalone Projects dApp had:
//   Open / Completed tabs, Donors, Log;
//   members give from their docked ship;
//   admins (characters the owner adds) haul out, haul in, take to build and write off, every move counted on chain;
//   the owner edits the list, manages admins, marks finished / reopens, deletes a closed project.
// A project lives on one slot of its structure, so "move a project to another depot" isn't a thing in C8:
// start a new one on the other structure. "Preview as" switches Member / Admin / Owner in the demo.
// Demo data in memory until our package is live; every button builds the real transaction (c8-tx.js) as a dry run.
// Usage: mountC8Projects(el, { prefix })

import { DEMO, emptyPanel } from "./demo.js?v=806e9521";
import * as TX from "./c8-tx.js?v=806e9521";
import * as LL from "./longlist.js?v=806e9521";
import { setCount } from "./tab-counts.js?v=806e9521";
import { seg, segs } from "./seg.js?v=806e9521";
import { head, dry, A, KEY, SHIP, ME, assets, icon, itemName, esc, plural } from "./c8-panels.js?v=806e9521";

const HOST = A(0x302);
const PILOT_IDS = { "Nyra Vale": A(0x501), "Ash Corvin": A(0x502), "Mira Sol": A(0x503), "Tal Reyes": A(0x504), "Juno Pike": A(0x505), "Demo Pilot A": A(0x506) };
const ago = (ms) => { const h = (Date.now() - ms) / 36e5; return h < 1 ? "just now" : h < 24 ? `${Math.floor(h)}h ago` : `${Math.floor(h / 24)}d ago`; };
const MY_HOLD = [[84182, 500], [88561, 300], [84210, 100], [78516, 900]];
const KIND = { give: "gave", out: "hauled out", in: "hauled back in", build: "took to build", lostHere: "wrote off (gone from the slot)", lostCarried: "wrote off (lost in a hold)" };

function demo() {
  const now = Date.now(), H = 36e5;
  const g = (t, need, got, extra = {}) => ({ t, need, got, used: 0, carried: 0, lost: 0, ...extra });
  const projects = [
    { id: A(0x401), name: "Heavy Gate build", host: "Projects hall", slot: 86, open: true, admins: ["Nyra Vale", "Ash Corvin"],
      goals: [g(84182, 5000, 3400, { carried: 400, used: 600 }), g(88561, 2400, 1800), g(84210, 800, 800, { used: 300, lost: 20 })],
      givers: [["Nyra Vale", 2100], ["Ash Corvin", 1900], ["Mira Sol", 1200], ["Demo Pilot A", 800]] },
    { id: A(0x402), name: "Mini Gate kit", host: "Projects hall", slot: 87, open: true, admins: ["Nyra Vale"],
      goals: [g(84182, 800, 120), g(78516, 400, 0)], givers: [["Tal Reyes", 120]] },
    { id: A(0x403), name: "Turret ring", host: "Projects hall", slot: 88, open: false, admins: ["Nyra Vale"],
      goals: [g(84182, 600, 600, { used: 600 }), g(88561, 200, 200, { used: 200 })], givers: [["Juno Pike", 500], ["Nyra Vale", 300]] },
  ];
  const log = [
    { ts: now - 2 * H, who: "Ash Corvin", kind: "out", t: 84182, q: 400, p: A(0x401) },
    { ts: now - 5 * H, who: "Mira Sol", kind: "give", t: 88561, q: 300, p: A(0x401) },
    { ts: now - 26 * H, who: "Nyra Vale", kind: "build", t: 84182, q: 600, p: A(0x401) },
    { ts: now - 30 * H, who: "Nyra Vale", kind: "lostCarried", t: 84210, q: 20, p: A(0x401) },
    { ts: now - 50 * H, who: "Tal Reyes", kind: "give", t: 84182, q: 120, p: A(0x402) },
  ];
  return { projects: LL.many(projects, 6, (x, i) => ({ ...x, id: i ? `${x.id}-${i}` : x.id, name: i ? `${x.name} ${i}` : x.name, goals: x.goals.map((y) => ({ ...y })), givers: x.givers.map((y) => [...y]), admins: [...x.admins] })),
    log: LL.many(log, 10, (x, i) => ({ ...x, ts: x.ts - i * 7 * H })) };
}
/** Tab count: open projects. */
export const projectCount = () => !DEMO ? 0 : demo().projects.filter((x) => x.open).length;
const here = (g) => g.got - g.used - g.carried - g.lost;

export async function mountC8Projects(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el, "No projects on chain yet. A project lives in a structure, and Cycle 8 has no player structures so far.");
  await assets;
  const S = demo();
  let tab = "open", as = "owner", openId = S.projects[0].id, mode = "", note = "", confirm = false, adminText = "";
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const pj = () => S.projects.find((x) => x.id === openId);
  const isAdmin = (pr) => as === "owner" || (as === "admin" && pr.admins.includes(ME.name));
  const say = (build, lead) => (note = dry(build, lead));
  const who = { character: ME.character, characterCap: ME.characterCap };

  function card(pr) {
    const total = pr.goals.reduce((n, g) => n + g.need, 0), have = pr.goals.reduce((n, g) => n + Math.min(g.got, g.need), 0);
    const adm = isAdmin(pr), own = as === "owner", sel = pr.id === openId;
    return `<div class="c8-card pj ${sel ? "on" : ""}"><div class="c8-row"><button class="bt-target" data-openp="${pr.id}"><b>${esc(pr.name)}</b></button>
        <span class="aa-dim">at ${esc(pr.host)} · slot ${pr.slot} · ${Math.floor((have / total) * 100)}% gathered</span>${pr.open ? "" : chip("good", "finished")}</div>
      ${sel ? `${pr.goals.map((g) => `<div class="c8-goal"><span class="c8-gi">${icon(g.t)}</span><span>${esc(itemName(g.t))}</span>
          <span class="c8-bar"><i style="width:${Math.min(100, (g.got / g.need) * 100)}%"></i></span><span class="aa-dim">${g.got.toLocaleString()} / ${g.need.toLocaleString()}</span></div>
          ${adm ? `<div class="aa-dim pj-split">in the slot ${here(g).toLocaleString()}${g.carried ? ` · out with haulers ${g.carried.toLocaleString()}` : ""}${g.used ? ` · built with ${g.used.toLocaleString()}` : ""}${g.lost ? ` · written off ${g.lost.toLocaleString()}` : ""}</div>` : ""}`).join("")}
        <div class="aa-dim">Top givers: ${pr.givers.length ? pr.givers.slice(0, 5).map(([n, q]) => `${esc(n)} ${q.toLocaleString()}`).join(" · ") : "no donations yet"}</div>
        ${pr.open && as !== "owner" ? giveForm(pr) : ""}
        ${adm ? `<div class="c8-row pj-modes">${[["build", "Take to build"], ["out", "Haul out"], ["in", "Haul in"], ["lost", "Write off"], ...(own ? [["targets", "Edit list"], ["admins", `Admins (${pr.admins.length})`]] : [])]
            .map(([k, l]) => `<button data-mode="${k}" class="${mode === k ? "on" : ""}">${l}</button>`).join("")}
          ${own ? `<button data-finish="1">${pr.open ? "Mark finished" : "Reopen project"}</button>${pr.open ? "" : `<button data-mode="delete" class="${mode === "delete" ? "on" : ""}">Delete</button>`}` : ""}</div>
          ${modeBox(pr)}` : ""}` : ""}</div>`;
  }

  function giveForm(pr) {
    const want = pr.goals.filter((g) => g.got < g.need);
    if (!want.length) return `<div class="aa-dim">Everything on the list is in.</div>`;
    return `<div class="c8-sell"><div class="aa-dim">Give from your docked ship. Every unit is counted on chain; only what's still needed is accepted.</div>
      ${seg("pj-give-t", want.map((g) => [String(g.t), `${itemName(g.t)} · still ${(g.need - g.got).toLocaleString()}`]), String(want[0].t))}
      <div class="c8-row"><label>Amount <input class="pj-give-q" value="100" inputmode="numeric" size="7"></label><button class="primary" data-give="1">Give</button></div></div>`;
  }

  function qtyRow(max, act, label) {
    return `<div class="c8-row"><label>Amount <input class="pj-q" value="${Math.min(100, max)}" inputmode="numeric" size="7"></label>
      ${[["1", 1], ["¼", Math.round(max / 4)], ["½", Math.round(max / 2)], ["All", max]].map(([t, v]) => `<button data-setq="${Math.max(1, v)}">${t}</button>`).join("")}
      <button class="primary" data-act="${act}">${label}</button></div>`;
  }

  function modeBox(pr) {
    if (!mode) return "";
    const pick = (cls, list, f) => (list.length ? seg(cls, list.map((g) => [String(g.t), `${itemName(g.t)} · ${f(g).toLocaleString()}`]), String(list[0].t)) : "");
    if (mode === "build" || mode === "out") {
      const list = pr.goals.filter((g) => here(g) > 0);
      if (!list.length) return `<div class="aa-dim">Nothing in the slot.</div>`;
      return `<div class="c8-sell"><div class="aa-dim">${mode === "build" ? "Take stock to build with: it goes into your docked ship and counts as used." : "Haul a load out: it goes into your docked ship and counts as carried until you haul it back in or write it off."}</div>
        ${pick("pj-t", list, here)}${qtyRow(here(list[0]), mode, mode === "build" ? "Take to build" : "Haul out")}</div>`;
    }
    if (mode === "in") {
      const list = pr.goals.filter((g) => g.carried > 0);
      if (!list.length) return `<div class="aa-dim">Nothing out with haulers.</div>`;
      return `<div class="c8-sell"><div class="aa-dim">Haul carried stock back into the project slot from your docked ship.</div>${pick("pj-t", list, (g) => g.carried)}${qtyRow(list[0].carried, "in", "Haul in")}</div>`;
    }
    if (mode === "lost") {
      const list = pr.goals.filter((g) => here(g) > 0 || g.carried > 0);
      if (!list.length) return `<div class="aa-dim">Nothing to write off.</div>`;
      return `<div class="c8-sell"><div class="aa-dim">Record stock that's gone, so the counts stay true. Nothing moves.</div>
        ${seg("pj-from", [["carried", "Lost in a hauler's hold"], ["here", "Gone from the slot"]], "carried")}
        ${pick("pj-t", list, (g) => g.carried + here(g))}${qtyRow(list[0].carried || here(list[0]), "lost", "Write off")}</div>`;
    }
    if (mode === "targets") return `<div class="c8-sell"><div class="aa-dim">What the project needs. A need can't go under what's been given; 0 takes off a line nobody has given to.</div>
        ${pr.goals.map((g) => `<label class="c8-need">${icon(g.t)} ${esc(itemName(g.t))} <input data-need="${g.t}" value="${g.need}" inputmode="numeric" size="7"> <span class="aa-dim">given ${g.got.toLocaleString()}</span></label>`).join("")}
        <div class="aa-dim">Add a line</div><div class="c8-row">${MY_HOLD.filter(([t]) => !pr.goals.some((g) => g.t === t)).map(([t]) => `<label class="c8-need">${esc(itemName(t))} <input data-need="${t}" placeholder="0" inputmode="numeric" size="6"></label>`).join("")}</div>
        <div><button class="primary" data-act="targets">Save list</button></div></div>`;
    if (mode === "admins") return `<div class="c8-sell"><div class="aa-dim">Admins can haul, build and write off. You (the owner) set the list and edit what's needed.</div>
        ${pr.admins.map((n) => `<div class="c8-line"><b>${esc(n)}</b>${n === ME.name ? `<span class="aa-dim">you</span>` : ""}<button data-rmadmin="${esc(n)}">Remove</button></div>`).join("")}
        <div class="c8-row"><input class="bt-in pj-admin" value="${esc(adminText)}" placeholder="Pilot name" size="18">${Object.keys(PILOT_IDS).filter((n) => !pr.admins.includes(n)).slice(0, 6).map((n) => `<button data-pickadmin="${esc(n)}">${esc(n)}</button>`).join("")}
          <button class="primary" data-act="addadmin">Add admin</button></div></div>`;
    if (mode === "delete") return `<div class="nd-alert"><span>Delete <b>${esc(pr.name)}</b>? Its history stays on chain; the materials stay in the slot for you to use.</span>
        ${confirm ? `<button class="primary" data-act="delete">Yes, delete it</button><button data-mode="">Cancel</button>` : `<button data-confirm="1">Delete</button>`}</div>`;
    return "";
  }

  function newForm() {
    return `<div class="c8-sell"><div class="aa-dim">New project (owner of the structure): name, slot, and what it needs. You start as its first admin.</div>
      <div class="c8-row"><label>Name <input class="c8p-name" value="Mini Gate kit" size="16"></label><label>Slot <input class="c8p-slot" value="89" inputmode="numeric" size="5"></label></div>
      <div class="c8-row">${MY_HOLD.map(([t]) => `<label class="c8-need">${esc(itemName(t))} <input data-newneed="${t}" placeholder="0" inputmode="numeric" size="6"></label>`).join("")}</div>
      <div><button class="primary" data-new="1">Start project</button></div></div>`;
  }

  function render() {
    setCount("Projects", "projects", S.projects.filter((x) => x.open).length);
    const open = S.projects.filter((x) => x.open), done = S.projects.filter((x) => !x.open);
    const donors = new Map(); for (const pr of S.projects) for (const [n, q] of pr.givers) donors.set(n, (donors.get(n) || 0) + q);
    const list = tab === "open" ? open : done;
    let body;
    if (tab === "open" || tab === "done") body = LL.list(`pj:${p}:${tab}`, list, { row: card, textOf: (x) => `${x.name} ${x.goals.map((g) => itemName(g.t)).join(" ")}`, placeholder: "Find a project", boxed: false,
      empty: tab === "open" ? "No open projects." : "Nothing finished yet.", wrap: (h) => `<div class="pj-list">${h}</div>` }) + (tab === "open" && as === "owner" ? newForm() : "");
    else if (tab === "donors") body = LL.list(`pj:${p}:donors`, [...donors].sort((a, b) => b[1] - a[1]), { empty: "No donations yet.", textOf: ([n]) => n, placeholder: "Find a pilot",
      row: ([n, q], i) => `<div class="c8-line"><span class="aa-dim">${i + 1}.</span><b>${esc(n)}</b><span>${q.toLocaleString()} units</span></div>` });
    else body = LL.list(`pj:${p}:log`, S.log, { empty: "Nothing yet.", textOf: (r) => `${r.who} ${KIND[r.kind]} ${itemName(r.t)} ${S.projects.find((x) => x.id === r.p)?.name}`, placeholder: "Find a pilot, item or project",
      row: (r) => `<div class="c8-logrow"><time>${ago(r.ts)}</time><span><b>${esc(r.who)}</b> ${KIND[r.kind]} ${r.q.toLocaleString()} ${esc(itemName(r.t))}<small>${esc(S.projects.find((x) => x.id === r.p)?.name || "")}</small></span>
        <span class="${r.kind === "give" || r.kind === "in" ? "in" : "out"}">${r.kind === "give" || r.kind === "in" ? "+" : "−"}${r.q.toLocaleString()}</span></div>` });
    el.innerHTML = `<div class="c8">${head("Projects gather materials into one storage slot. Gifts are counted on chain; admins' hauls, builds and write-offs are too, so the counts always add up.")}
      <div class="c8-row"><span class="aa-dim">Preview as</span>${[["member", "Member"], ["admin", "Admin"], ["owner", "Owner"]].map(([k, l]) => `<button data-as="${k}" class="${as === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="c8-row bt-tabs">${[["open", `Open (${open.length})`], ["done", `Completed (${done.length})`], ["donors", `Donors (${donors.size})`], ["log", `Log (${S.log.length})`]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="aa-dim c8-note">${note}</div>${body}</div>`;
  }

  const val = (cls) => el.querySelector(`.${cls}`)?.value;
  const qty = () => parseInt(val("pj-q"), 10);
  const logIt = (kind, t, q, pr) => S.log.unshift({ ts: Date.now(), who: ME.name, kind, t, q, p: pr.id });

  LL.bind(el, render);
  segs(el);
  el.addEventListener("input", (e) => { if (e.target.matches(".pj-admin")) adminText = e.target.value; });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b) || b.closest(".seg")) return;
    const d = b.dataset, pr = pj();
    note = "";
    if (d.as) { as = d.as; mode = ""; }
    else if (d.tab) { tab = d.tab; mode = ""; const first = (tab === "done" ? S.projects.filter((x) => !x.open) : S.projects.filter((x) => x.open))[0]; if (first && (tab === "open" || tab === "done")) openId = first.id; }
    else if (d.openp) { openId = d.openp; mode = ""; confirm = false; }
    else if (d.mode !== undefined) { mode = mode === d.mode ? "" : d.mode; confirm = false; }
    else if (d.setq) { el.querySelector(".pj-q").value = d.setq; return; }
    else if (d.confirm) confirm = true;
    else if (d.pickadmin) adminText = d.pickadmin;
    else if (d.give) {
      const t = +val("pj-give-t"), q = parseInt(val("pj-give-q"), 10), g = pr.goals.find((x) => x.t === t), hold = MY_HOLD.find(([x]) => x === t)?.[1] || 0;
      if (!(q > 0) || q > g.need - g.got) note = `The project takes 1 to ${(g.need - g.got).toLocaleString()} ${esc(itemName(t))}.`;
      else if (q > hold) note = `Your docked ship holds ${hold.toLocaleString()} ${esc(itemName(t))}.`;
      else { g.got += q; const me = pr.givers.find(([n]) => n === ME.name); if (me) me[1] += q; else pr.givers.push([ME.name, q]); pr.givers.sort((a, c) => c[1] - a[1]); logIt("give", t, q, pr);
        say((tx) => TX.projectGive(tx, { host: HOST, project: pr.id, typeId: t, qty: q, ship: SHIP }), `Gave ${q.toLocaleString()} ${esc(itemName(t))} to <b>${esc(pr.name)}</b>.`); }
    }
    else if (d.act === "build" || d.act === "out") {
      const t = +val("pj-t"), g = pr.goals.find((x) => x.t === t), q = qty();
      if (!(q > 0) || q > here(g)) note = `The slot has ${here(g).toLocaleString()} ${esc(itemName(t))} for this project.`;
      else { if (d.act === "out") g.carried += q; else g.used += q; logIt(d.act, t, q, pr); mode = "";
        say((tx) => TX.projectTake(tx, { host: HOST, project: pr.id, ...who, typeId: t, qty: q, kind: d.act, ship: SHIP }), `${d.act === "out" ? "Hauled out" : "Took to build"} ${q.toLocaleString()} ${esc(itemName(t))}.`); }
    }
    else if (d.act === "in") {
      const t = +val("pj-t"), g = pr.goals.find((x) => x.t === t), q = qty();
      if (!(q > 0) || q > g.carried) note = `Only ${g.carried.toLocaleString()} ${esc(itemName(t))} is out with haulers.`;
      else { g.carried -= q; logIt("in", t, q, pr); mode = "";
        say((tx) => TX.projectPutBack(tx, { host: HOST, project: pr.id, ...who, typeId: t, qty: q, ship: SHIP }), `Hauled ${q.toLocaleString()} ${esc(itemName(t))} back in.`); }
    }
    else if (d.act === "lost") {
      const t = +val("pj-t"), from = val("pj-from"), g = pr.goals.find((x) => x.t === t), q = qty(), max = from === "carried" ? g.carried : here(g);
      if (!(q > 0) || q > max) note = `There's ${max.toLocaleString()} ${esc(itemName(t))} ${from === "carried" ? "out with haulers" : "in the slot"} to write off.`;
      else { if (from === "carried") g.carried -= q; g.lost += q; logIt(from === "carried" ? "lostCarried" : "lostHere", t, q, pr); mode = "";
        say((tx) => TX.projectWriteOff(tx, { project: pr.id, ...who, typeId: t, qty: q, from }), `Wrote off ${q.toLocaleString()} ${esc(itemName(t))}.`); }
    }
    else if (d.act === "targets") {
      const goals = [...el.querySelectorAll("[data-need]")].map((x) => ({ typeId: +x.dataset.need, need: x.value.trim() === "" ? null : parseInt(x.value, 10) })).filter((g) => g.need !== null);
      const bad = goals.find((g) => !(g.need >= 0) || g.need < (pr.goals.find((x) => x.t === g.typeId)?.got || 0));
      if (bad) note = `${esc(itemName(bad.typeId))} can't go under what's been given.`;
      else if (!goals.some((g) => g.need > 0)) note = "A project needs at least one line.";
      else { for (const g of goals) { const x = pr.goals.find((y) => y.t === g.typeId); if (g.need === 0) pr.goals = pr.goals.filter((y) => y !== x); else if (x) x.need = g.need; else pr.goals.push({ t: g.typeId, need: g.need, got: 0, used: 0, carried: 0, lost: 0 }); }
        mode = ""; say((tx) => TX.projectSetNeed(tx, { entity: HOST, key: KEY, project: pr.id, goals }), "List saved."); }
    }
    else if (d.act === "addadmin") {
      const n = Object.keys(PILOT_IDS).find((x) => x.toLowerCase() === adminText.trim().toLowerCase());
      if (!n) note = "No pilot by that name (the real hub searches the pilot list).";
      else if (pr.admins.includes(n)) note = `${esc(n)} is already an admin.`;
      else { pr.admins.push(n); adminText = ""; say((tx) => TX.projectAdmin(tx, { entity: HOST, key: KEY, project: pr.id, character: PILOT_IDS[n], add: true }), `${esc(n)} is now an admin of <b>${esc(pr.name)}</b>.`); }
    }
    else if (d.rmadmin) { pr.admins = pr.admins.filter((x) => x !== d.rmadmin); say((tx) => TX.projectAdmin(tx, { entity: HOST, key: KEY, project: pr.id, character: PILOT_IDS[d.rmadmin] || A(0x5ff), add: false }), `${esc(d.rmadmin)} removed.`); }
    else if (d.finish) {
      pr.open = !pr.open; mode = "";
      say((tx) => (pr.open ? TX.projectReopen : TX.projectClose)(tx, { entity: HOST, key: KEY, project: pr.id }), pr.open ? `<b>${esc(pr.name)}</b> reopened: gifts are taken again.` : `<b>${esc(pr.name)}</b> marked finished: no more gifts; the materials stay in the slot.`);
      tab = pr.open ? "open" : "done";
    }
    else if (d.act === "delete") {
      S.projects = S.projects.filter((x) => x !== pr); mode = ""; confirm = false; openId = S.projects.find((x) => !x.open)?.id || S.projects[0]?.id;
      say((tx) => TX.projectDelete(tx, { entity: HOST, key: KEY, project: pr.id }), `Deleted <b>${esc(pr.name)}</b>.`);
    }
    else if (d.new) {
      const name = val("c8p-name").trim(), slot = parseInt(val("c8p-slot"), 10);
      const goals = [...el.querySelectorAll("[data-newneed]")].map((x) => ({ typeId: +x.dataset.newneed, need: parseInt(x.value, 10) })).filter((g) => g.need > 0);
      if (!name || !(slot >= 0) || !goals.length) note = "A project needs a name, a slot and at least one item with an amount.";
      else { const id = A(0x410 + S.projects.length); S.projects.push({ id, name, host: "Projects hall", slot, open: true, admins: [ME.name], goals: goals.map((g) => ({ t: g.typeId, need: g.need, got: 0, used: 0, carried: 0, lost: 0 })), givers: [] }); openId = id;
        say((tx) => { TX.projectCreate(tx, { entity: HOST, key: KEY, inventory: slot, name, goals }); TX.projectAdmin(tx, { entity: HOST, key: KEY, project: id, character: ME.character, add: true }); }, `Started <b>${esc(name)}</b>, with you as its first admin.`); }
    }
    else return;
    render();
  });
  render();
}
