// Turrets tab for the hub mockups: Turret Command (turret-guard/app/src/Guard.tsx) brought into both hubs.
// Your turrets with their mode (Peace / War / Hold fire), install / remove, "all turrets in one signature",
// the four lists (ally pilots, enemy pilots, allied tribes, enemy tribes) edited on one turret and saved to it or to
// all, "Load a saved list" from the Admin tab's saved lists, and How it decides.
// Cycle 8 has no turret module on chain yet (only generic_module), so this follows today's Turret Command rules;
// it moves to C8 once CCP ships turrets. Mock data in memory; buttons say what the real hub would sign.
// Usage: mountTurrets(el, { prefix, hub })

import { DEMO, emptyPanel } from "./demo.js?v=806e9521";
import { loadAdmin } from "./admin-tab.js?v=806e9521";
import * as LL from "./longlist.js?v=806e9521";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const MODES = ["peace", "war", "hold"];
const MODE_NAME = { peace: "Peace", war: "War", hold: "Hold fire" };
const MODE_LINE = {
  peace: "Peace: only ships that start an attack, listed enemies and aggressive NPCs are targets.",
  war: "War: every pilot outside your tribe and allies is a target.",
  hold: "Hold: the turret fires on no one.",
};
const KEYS = ["allyPilots", "enemyPilots", "allyTribes", "enemyTribes"];
const INFO = {
  allyPilots: { title: "Ally pilots", note: "Never fired on, whatever they do.", what: "pilot" },
  enemyPilots: { title: "Enemy pilots", note: "Always fired on, even from your own tribe.", what: "pilot" },
  allyTribes: { title: "Allied tribes", note: "Spared until they start an attack.", what: "tribe" },
  enemyTribes: { title: "Enemy tribes", note: "Always fired on.", what: "tribe" },
};
const MAX = 64;
// Demo pilots: in-game character id -> name (the real hub looks names up on chain).
const PILOTS = { 2112000001: "Nyra Vale", 2112000003: "Ash Corvin", 2112000100: "Demo Pilot A", 2112000101: "Demo Pilot B", 2112000102: "Demo Pilot C", 2112000103: "Demo Pilot D", 2112000666: "Demo Pilot E", 2112000201: "Kerrigan Vex", 2112000202: "Oda Brand" };
const TRIBES = { 98000500: "Demo Tribe" };
const nameOf = (k, id) => (INFO[k].what === "pilot" ? PILOTS[id] : TRIBES[id]) || String(id);
const empty = (mode = "peace") => ({ mode, allyPilots: [], enemyPilots: [], allyTribes: [], enemyTribes: [] });
const copy = (s) => ({ mode: s.mode, ...Object.fromEntries(KEYS.map((k) => [k, [...s[k]]])) });
const same = (a, b) => KEYS.every((k) => a[k].join(",") === b[k].join(","));

function demo() {
  const base = [
    { id: "t1", name: "H31 guard", on: true, ext: "guard", here: true, s: { ...empty("peace"), allyTribes: [98000111], enemyPilots: [2112000666], allyPilots: [2112000101, 2112000102] } },
    { id: "t2", name: "H31 gate turret", on: true, ext: "guard", s: { ...empty("war"), enemyPilots: [2112000666, 2112000201] } },
    { id: "t3", name: "Armory turret", on: true, ext: "none", s: empty() },
    { id: "t4", name: "Belt cache turret", on: false, ext: "other", s: empty() },
  ];
  return LL.many(base, 6, (t, i) => ({ ...t, id: `${t.id}-${i}`, name: i ? `${t.name} ${i}` : t.name, here: t.here && !i, s: copy(t.s) }));
}

/** "showinfo:1376//2112000101" or a bare 4-10 digit number -> id. */
function parseId(text) {
  const m = text.match(/showinfo:\d+\/\/(\d+)/) ?? text.match(/\b(\d{4,10})\b/);
  const n = m ? Number(m[1]) : NaN;
  if (Number.isSafeInteger(n) && n > 0 && n <= 4294967295) return n;
  const byName = Object.entries(PILOTS).find(([, v]) => v.toLowerCase() === text.trim().toLowerCase());
  return byName ? Number(byName[0]) : null;
}

/** Tab count: your turrets. */
export const turretCount = () => (DEMO ? demo().length : 0);

export function mountTurrets(el, { prefix: p, hub } = {}) {
  if (!DEMO) return emptyPanel(el, "No player turrets in Cycle 8 yet. This fills in once turrets can be built.");
  const turrets = demo();
  let source = turrets.find((t) => t.ext === "guard")?.id || "", draft = copy(turrets.find((t) => t.id === source)?.s || empty());
  let note = "", err = {}, loadFor = "";
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const guarded = () => turrets.filter((t) => t.ext === "guard");
  const find = (id) => turrets.find((t) => t.id === id);

  function listBox(k) {
    const ids = draft[k], info = INFO[k];
    const saved = info.what === "pilot" ? (loadAdmin(hub).saved || []) : [];
    const items = ids.map((id) => `<span class="tu-id" title="${id}">${esc(nameOf(k, id))}<button data-rm="${k}:${id}" aria-label="Remove">×</button></span>`).join("");
    return `<div class="tu-list tu-${k}"><div class="tu-lhead"><b>${info.title}</b><span class="aa-dim">${ids.length}/${MAX}</span></div>
      <div class="aa-dim">${info.note}</div>
      ${ids.length ? (ids.length > 12 ? LL.box(`<div class="tu-ids">${items}</div>`) : `<div class="tu-ids">${items}</div>`) : `<div class="aa-dim">None</div>`}
      <div class="c8-row"><input class="tu-add" data-add="${k}" placeholder="Add ${info.what}: paste a chat link or id" size="26"><button data-addbtn="${k}">Add</button>
        ${saved.length ? `<button data-load="${k}" class="${loadFor === k ? "on" : ""}">Load a saved list</button>` : ""}</div>
      ${loadFor === k ? `<div class="c8-row tu-load"><span class="aa-dim">Add everyone on:</span>${saved.map((l) => `<button data-loadlist="${k}:${esc(l.id)}">${esc(l.name)} (${l.pilots.length})</button>`).join("")}<button data-load="">Cancel</button></div>` : ""}
      ${err[k] ? `<div class="aa-dim tu-err">${esc(err[k])}</div>` : ""}</div>`;
  }

  function render() {
    const g = guarded(), src = find(source), changed = src && !same(src.s, draft);
    const turretRow = (t) => {
      const listed = KEYS.reduce((n, k) => n + t.s[k].length, 0);
      return `<div class="tu-turret ${t.here ? "here" : ""}"><div class="c8-row"><b>${esc(t.name)}</b>
          ${chip(t.on ? "good" : "", t.on ? "Online" : "Offline")}
          ${t.ext === "guard" ? chip(t.s.mode === "war" ? "bad" : t.s.mode === "hold" ? "info" : "good", MODE_NAME[t.s.mode]) : chip("warn", t.ext === "other" ? "Other code" : "Game default")}
          ${t.ext === "guard" && listed ? chip("info", plural(listed, "listed id")) : ""}${t.here ? chip("info", "This turret") : ""}</div>
        ${t.ext !== "guard" ? `<div class="aa-dim">${t.ext === "other" ? "Runs someone else's targeting code. Installing Turret Command replaces it." : "Uses the game's default targeting: it fires on every pilot outside your tribe who comes in range."}</div>` : ""}
        <div class="c8-row">${t.ext !== "guard" ? `<button class="primary" data-install="${t.id}">Install</button>`
          : MODES.map((m) => `<button data-mode="${t.id}:${m}" class="${t.s.mode === m ? "on" : ""}" ${t.s.mode === m ? "disabled" : ""}>${MODE_NAME[m]}</button>`).join("")}
          ${t.ext !== "none" ? `<button data-remove="${t.id}">Remove</button>` : ""}</div></div>`;
    };
    el.innerHTML = `<div class="c8 tu">
      <div class="c8-head"><span class="aa-demo">DEMO</span> Sets who your turrets shoot: peace, war or hold fire, with ally and enemy lists. Cycle 8 has no turret module on chain yet, so this runs on today's Turret Command rules.</div>
      <div class="tu-bulk"><b>All ${plural(turrets.length, "turret")}, one signature</b>
        <div class="c8-row"><button class="primary" data-all="install">Install on all</button>
          ${MODES.map((m) => `<button data-all="${m}" class="${g.length && g.every((t) => t.s.mode === m) ? "on" : ""}">All ${m === "hold" ? "hold fire" : m}</button>`).join("")}</div></div>
      ${LL.list(`tu:${p}:turrets`, turrets, { row: turretRow, textOf: (t) => `${t.name} ${MODE_NAME[t.s.mode]} ${t.on ? "online" : "offline"}`, placeholder: "Find a turret", wrap: (h) => `<div class="tu-turrets">${h}</div>` })}
      ${note ? `<div class="nd-note">${note}</div>` : ""}
      ${g.length ? `<h3 class="tu-h">Allies and enemies</h3>
        <div class="aa-dim">Pilots by in-game character id (select a name in chat, right-click, <i>Copy selected with formatting</i>, paste), tribes by tribe id. Saved inside each turret's settings.</div>
        <div class="aa-dim">Editing</div>
        ${LL.picker(`tu:${p}:src`, g.map((t) => ({ id: t.id, html: `${esc(t.name)}${t.here ? " (this turret)" : ""}`, text: t.name })), source, { attr: "src", placeholder: "Find a turret" })}
        <div class="tu-lists">${KEYS.map(listBox).join("")}</div>
        <div class="c8-row"><button class="primary" data-save="one" ${changed ? "" : "disabled"}>Save to this turret</button>
          <button data-save="all">Save to all ${plural(g.length, "turret")}</button>
          ${changed ? `<button data-undo="1">Undo changes</button>` : ""}</div>` : ""}
      <h3 class="tu-h">How it decides</h3>
      <ul class="tu-rules">
        <li><b>Hold</b> fires on no one.</li>
        <li><b>Never</b> you, your ally pilots, or your tribe (unless a tribe mate is on the enemy list).</li>
        <li><b>Allied tribes</b> are spared until they start an attack.</li>
        <li><b>Listed enemies</b> are always fired on.</li>
        <li><b>NPCs</b> are fired on while they start an attack or are aggressive.</li>
        <li><b>Peace</b> (default): other pilots only while they start an attack. <b>War</b>: every other pilot in range.</li>
        <li>Attackers first, then listed enemies, then the aggressive; the most damaged first.</li>
        <li>A change applies the next time the game asks the turret (a ship entering range, or starting or stopping an attack).</li>
      </ul></div>`;
  }

  function add(k) {
    const box = el.querySelector(`[data-add="${k}"]`), id = parseId(box?.value || "");
    if (!id) err[k] = `Paste a ${INFO[k].what} link or ${INFO[k].what} id.`;
    else if (draft[k].includes(id)) err[k] = "Already on the list.";
    else if (draft[k].length >= MAX) err[k] = `At most ${MAX} per list.`;
    else { draft[k].push(id); delete err[k]; }
    render();
  }

  LL.bind(el, render);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.install) { const t = find(d.install); t.ext = "guard"; t.s = empty("peace"); note = `Mockup: Turret Command installed on ${esc(t.name)}, in peace.`; }
    else if (d.remove) { const t = find(d.remove); t.ext = "none"; t.s = empty(); if (source === t.id) { source = guarded()[0]?.id || ""; draft = copy(find(source)?.s || empty()); } note = `Mockup: removed; ${esc(t.name)} is back on the game's default targeting.`; }
    else if (d.mode) { const [id, m] = d.mode.split(":"), t = find(id); t.s.mode = m; note = `${esc(t.name)}: ${MODE_LINE[m]} <span class="aa-dim">Mockup: one signature.</span>`; }
    else if (d.all) {
      if (d.all === "install") {
        const n = turrets.filter((t) => t.ext !== "guard").length;
        turrets.forEach((t) => { if (t.ext !== "guard") { t.ext = "guard"; t.s = empty("peace"); } });
        note = n ? `Mockup: ${plural(n, "turret")} now run Turret Command (new installs start in peace; turrets already on it kept their mode and lists).` : "Every turret already runs Turret Command.";
      } else { const g = guarded(); g.forEach((t) => (t.s.mode = d.all)); note = `Mockup: ${plural(g.length, "turret")} set to ${MODE_NAME[d.all].toLowerCase()} in one signature.`; }
    }
    else if (d.src) { source = d.src; draft = copy(find(source).s); err = {}; loadFor = ""; }
    else if (d.rm) { const [k, id] = d.rm.split(":"); draft[k] = draft[k].filter((x) => String(x) !== id); }
    else if (d.addbtn) { add(d.addbtn); return; }
    else if (d.load !== undefined) loadFor = loadFor === d.load ? "" : d.load;
    else if (d.loadlist) {
      const [k, lid] = d.loadlist.split(":"), l = (loadAdmin(hub).saved || []).find((x) => x.id === lid);
      const ids = (l?.pilots || []).map((n) => Object.entries(PILOTS).find(([, v]) => v === n)?.[0]).filter(Boolean).map(Number);
      const missing = (l?.pilots.length || 0) - ids.length, fresh = ids.filter((id) => !draft[k].includes(id)).slice(0, MAX - draft[k].length);
      draft[k].push(...fresh); loadFor = "";
      note = `Added ${plural(fresh.length, "pilot")} from <b>${esc(l?.name)}</b> to ${INFO[k].title.toLowerCase()}${missing ? ` (${missing} without a known character id were skipped)` : ""}. Not saved yet.`;
    }
    else if (d.save === "one") { const t = find(source); t.s = { ...copy(draft), mode: t.s.mode }; note = `Mockup: lists saved to ${esc(t.name)}.`; }
    else if (d.save === "all") { const g = guarded(); g.forEach((t) => (t.s = { ...copy(draft), mode: t.s.mode })); note = `Mockup: lists saved to ${plural(g.length, "turret")} in one signature (each keeps its mode).`; }
    else if (d.undo) { draft = copy(find(source).s); err = {}; }
    else return;
    render();
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset?.add) add(e.target.dataset.add); });
  render();
}
