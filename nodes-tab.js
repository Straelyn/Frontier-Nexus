// Nodes tab for the hub mockups: the Command Deck's controls (control-panel/app/src/Panel.tsx), on mock data.
// Bases grouped by system in collapsible boxes (a node named "origin > destination" stands in the origin; other names
// go under "Other"; structures with no node of yours under "No node"), each node folding its structures.
// Controls, as in the Command Deck: Selected online / Selected offline, Select all nodes, Select all structures,
// Clear, Transfer selected… (personal build only), Collapse all / Expand all, filter, Fuel watch; Restart them (nodes stopped with
// fuel); names edited in place + Save names / Undo; per system Select system; per node fold, Select base,
// Online/Offline; per structure Online/Offline. Mockup: the real hub signs these with the wallet.
// Usage: mountNodes(el, { prefix: "sf2" | "nx", transfer: true|false })
import { DEMO, emptyPanel } from "./demo.js?v=806e9521";

const MOCK = () => [
  { node: { name: "GH3|O50 > HL7 / DT2", fuel: 495, h: 140, on: true }, items: [["Heavy Catapult", "GH3|O50 > VQ1|E70", true], ["Heavy Catapult", "GH3|O50 > XP9|O60", true]] },
  { node: { name: "NM5|V20 > H31", fuel: 0, h: 0, on: false }, items: [["Mini Catapult", "NM5|V20 > ZR8|K30", false], ["Storage Unit", "Belt cache", false]] },
  { node: { name: "ZR8|K30 > BOL", fuel: 2364, h: 610, on: true }, items: [["Heavy Gate", "ZR8|K30 > NM5|V20", true], ["Turret", "H31 guard", true]] },
  { node: { name: "ZR8|K30 > P21", fuel: 120, h: 18, on: true }, items: [["Mini Gate", "ZR8|K30 > KD7|303", true]] },
  { node: { name: "KD7|303 > H31", fuel: 900, h: 0, on: false }, items: [["Mini Printer", "Printer", false], ["Storage Unit", "Repository", false]] },
  { node: { name: "Lucky Hangar", fuel: 0, h: 0, on: false }, items: [] },
  { node: null, items: [["Storage Unit", "Old depot", false]] },
];
const SHAPE = /^[A-Z0-9]{1,4}(?:[|.\-][A-Z0-9]{1,4}){1,2}$/;
function systemOf(b) {
  if (!b.node) return "No node";
  const name = b.node.name.trim(), origin = name.split(/\s*(?:>+|->|→)\s*/)[0].trim().toUpperCase();
  if (/>|->|→/.test(name) && origin) return origin;
  return SHAPE.test(origin) ? origin : "Other";
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Tab count: network nodes. */
export const nodeCount = () => (DEMO ? MOCK().filter((b) => b.node).length : 0);

export function mountNodes(el, { prefix: p, transfer = false }) {
  if (!DEMO) return emptyPanel(el, "No network nodes in Cycle 8 yet. This fills in once nodes can be built.");
  // every structure gets an id; a node's structures are "b.i", the node itself "b"
  const bases = MOCK().map((b, k) => ({ ...b, id: `${k}`, node: b.node && { ...b.node, id: `${k}` },
    items: b.items.map(([type, name, on], i) => ({ id: `${k}.${i}`, type, name, on })) }));
  const chosen = new Set(), folded = new Set(), names = {};
  let filter = "", note = "";
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const all = () => bases.flatMap((b) => [...(b.node ? [b.node] : []), ...b.items]);
  const find = (id) => all().find((x) => x.id === id);
  const stuck = () => bases.filter((b) => b.node && !b.node.on && b.node.fuel > 0);
  const nameOf = (x) => names[x.id] ?? x.name;

  function row(x, type, head = false, extra = "") {
    return `<div class="nd-row${head ? " head" : ""}"><input type="checkbox" data-pick="${x.id}" ${chosen.has(x.id) ? "checked" : ""}>
      <span class="nd-type">${type}</span><input class="nd-name" data-name="${x.id}" value="${esc(nameOf(x))}">
      ${chip(x.on ? "good" : "bad", x.on ? "online" : "offline")}${extra}
      <button class="nd-btn" data-flip="${x.id}">${x.on ? "Offline" : "Online"}</button></div>`;
  }
  // Fuel watch, as in the Command Deck: every node ranked by how long its fuel lasts (red under a day, amber under three).
  function fuelWatch() {
    const SOON = 24, WATCH = 72;
    const rows = bases.filter((b) => b.node).map((b) => { const n = b.node;
      const st = !n.fuel ? { rank: 1e9, cls: "bad", text: "empty" } : !n.on ? { rank: 1e9 - 1, cls: "bad", text: "stopped, has fuel" }
        : { rank: n.h, cls: n.h < SOON ? "bad" : n.h < WATCH ? "warn" : "good", text: n.h >= 48 ? `${Math.floor(n.h / 24)} days` : `${n.h} h` };
      return { n, st }; }).sort((a, b) => a.st.rank - b.st.rank);
    const urgent = rows.filter((r) => r.st.rank < SOON).length, empty = rows.filter((r) => r.st.text === "empty").length, head = rows.filter((r) => r.st.rank < WATCH).length;
    const sum = urgent + empty === 0 && head === 0 ? "Every running node has more than three days of fuel."
      : `${plural(urgent, "node")} under a day${empty ? `, ${plural(empty, "node")} empty` : ""}, ${plural(head, "node")} under three days.`;
    return `<details class="nd-fuel" ${fuelOpen ? "open" : ""}><summary><b>Fuel watch</b> <span class="nd-meta">${sum}</span></summary>
      ${rows.map(({ n, st }) => `<div class="nd-fuel-row"><span>${esc(nameOf(n))}</span><span class="nd-meta">${n.fuel.toLocaleString()} fuel</span>${chip(st.cls, st.text)}</div>`).join("")}</details>`;
  }
  let fuelOpen = true;
  el.addEventListener("toggle", (e) => { if (e.target.matches?.(".nd-fuel")) fuelOpen = e.target.open; }, true);
  function render() {
    const f = filter.toLowerCase();
    const hit = (x, t) => !f || nameOf(x).toLowerCase().includes(f) || t.toLowerCase().includes(f);
    const vis = bases.map((b) => (!f || (b.node && hit(b.node, "network node")) ? b : { ...b, items: b.items.filter((i) => hit(i, i.type)) }))
      .filter((b) => !f || (b.node && hit(b.node, "network node")) || b.items.length);
    const groups = new Map();
    for (const b of vis) { const k = systemOf(b); groups.set(k, [...(groups.get(k) || []), b]); }
    const rank = (k) => (k === "No node" ? 2 : k === "Other" ? 1 : 0);
    const order = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const renamed = Object.keys(names).filter((id) => names[id] !== find(id)?.name);
    const st = stuck();
    el.innerHTML = `<div class="nd-bulk"><span class="nd-meta">${plural(all().length, "structure")} on ${plural(bases.filter((b) => b.node).length, "node")} · ${chosen.size} selected</span>
        <button class="primary" data-act="on" ${chosen.size ? "" : "disabled"}>Selected online</button>
        <button data-act="off" ${chosen.size ? "" : "disabled"}>Selected offline</button>
        <button data-act="nodes">Select all nodes</button><button data-act="structs">Select all structures</button>
        <button data-act="clear" ${chosen.size ? "" : "disabled"}>Clear</button>
        ${transfer ? `<button data-act="xfer" ${chosen.size ? "" : "disabled"}>Transfer selected…</button>` : ""}
        <button data-act="fold">Collapse all</button><button data-act="unfold" ${folded.size ? "" : "disabled"}>Expand all</button>
        <input class="nd-filter" placeholder="Filter by name or type" value="${esc(filter)}"></div>
      ${st.length ? `<div class="nd-alert"><span><b>${plural(st.length, "node")} stopped with fuel inside</b> (${st.map((b) => esc(b.node.name)).join(", ")}). Restarting brings the node and everything on it back online.</span><button class="primary" data-act="restart">Restart them</button></div>` : ""}
      ${renamed.length ? `<div class="nd-alert"><span><b>${plural(renamed.length, "name")} changed</b>, not saved yet.</span><button class="primary" data-act="save">Save names</button><button data-act="undo">Undo</button></div>` : ""}
      ${fuelWatch()}
      ${note ? `<div class="nd-note">${note}</div>` : ""}
      <div class="nd-systems">${order.map((sys) => {
        const list = groups.get(sys), xs = list.flatMap((b) => [...(b.node ? [b.node] : []), ...b.items]);
        const on = xs.filter((x) => x.on).length, stopped = list.filter((b) => b.node && !b.node.on && b.node.fuel > 0).length;
        const low = list.filter((b) => b.node?.on && b.node.h < 24).length, shut = folded.has(`sys:${sys}`) && !f;
        const allSel = xs.length && xs.every((x) => chosen.has(x.id));
        return `<div class="nd-system${stopped ? " stuck" : low ? " low" : ""}"><div class="nd-shead">
            <button class="nd-fold" data-fold="sys:${esc(sys)}">${shut ? "▸" : "▾"} <span class="nd-sys">${esc(sys)}</span></button>
            <span class="nd-meta">${plural(list.filter((b) => b.node).length, "node")} · ${plural(xs.length, "structure")} · ${on}/${xs.length} online</span>
            ${stopped ? chip("bad", `${stopped} stopped`) : ""}${low ? chip("warn", `${low} under 24 h fuel`) : ""}
            <button class="nd-btn" data-selsys="${esc(sys)}">${allSel ? "Clear system" : "Select system"}</button></div>
          ${shut ? "" : list.map((b) => {
            const ids = [...(b.node ? [b.node.id] : []), ...b.items.map((i) => i.id)], bShut = folded.has(b.id) && !f;
            const allB = ids.every((id) => chosen.has(id)), n = b.node;
            return `<div class="nd-base"><div class="nd-bhead">${b.items.length ? `<button class="nd-fold small" data-fold="${b.id}">${bShut ? "▸" : "▾"} ${b.items.length}</button>` : ""}
                ${n ? row(n, "Network Node", true, ` <span class="nd-meta">fuel ${n.fuel.toLocaleString()}${n.on ? ` · ≈${n.h >= 48 ? `${Math.floor(n.h / 24)} days` : `${n.h} h`}` : " · not burning"}</span>${!n.on && n.fuel > 0 ? chip("bad", "stopped with fuel") : ""}
                  ${b.items.length ? `<button class="nd-btn" data-selbase="${b.id}">${allB ? "Clear base" : "Select base"}</button>` : ""}`) : `<b class="nd-meta">No node of yours</b>`}</div>
              ${bShut ? "" : b.items.map((i) => row(i, i.type)).join("") || `<div class="nd-row nd-meta">Nothing of yours on this node.</div>`}</div>`;
          }).join("")}</div>`;
      }).join("")}</div>`;
  }
  const flip = (ids, on) => { for (const id of ids) { const x = find(id); if (x) x.on = on; } };
  const sysIds = (sys) => bases.filter((b) => systemOf(b) === sys).flatMap((b) => [...(b.node ? [b.node.id] : []), ...b.items.map((i) => i.id)]);
  el.addEventListener("click", (e) => {
    const t = e.target.closest("button, input[type=checkbox]");
    if (!t) return;
    const d = t.dataset;
    if (d.pick) { t.checked ? chosen.add(d.pick) : chosen.delete(d.pick); }
    else if (d.flip) { const x = find(d.flip); x.on = !x.on; note = `Mockup: the real hub signs ${x.on ? "online" : "offline"} for ${esc(nameOf(x))}.`; }
    else if (d.fold) { folded.has(d.fold) ? folded.delete(d.fold) : folded.add(d.fold); }
    else if (d.selsys) { const ids = sysIds(d.selsys), all = ids.every((id) => chosen.has(id)); ids.forEach((id) => (all ? chosen.delete(id) : chosen.add(id))); }
    else if (d.selbase) { const b = bases.find((x) => x.id === d.selbase), ids = [b.node.id, ...b.items.map((i) => i.id)], all = ids.every((id) => chosen.has(id)); ids.forEach((id) => (all ? chosen.delete(id) : chosen.add(id))); }
    else if (d.act === "on" || d.act === "off") { flip([...chosen], d.act === "on"); note = `Mockup: ${plural(chosen.size, "structure")} switched ${d.act} in one signature.`; }
    else if (d.act === "nodes") bases.forEach((b) => b.node && chosen.add(b.node.id));
    else if (d.act === "structs") all().forEach((x) => chosen.add(x.id));
    else if (d.act === "clear") chosen.clear();
    else if (d.act === "xfer") note = `Mockup: Transfer hands the owner key of ${plural(chosen.size, "structure")} to another character (you confirm on the next step).`;
    else if (d.act === "fold") order().forEach((s) => folded.add(`sys:${s}`));
    else if (d.act === "unfold") folded.clear();
    else if (d.act === "restart") { stuck().forEach((b) => flip([b.node.id, ...b.items.map((i) => i.id)], true)); note = "Mockup: stopped nodes restarted with everything on them."; }
    else if (d.act === "save") { for (const [id, v] of Object.entries(names)) { const x = find(id); if (x) x.name = v; } for (const k in names) delete names[k]; note = "Mockup: names saved in one signature."; }
    else if (d.act === "undo") for (const k in names) delete names[k];
    else return;
    render();
  });
  const order = () => [...new Set(bases.map(systemOf))];
  el.addEventListener("input", (e) => {
    if (e.target.matches(".nd-filter")) { filter = e.target.value; const pos = e.target.selectionStart; render(); const box = el.querySelector(".nd-filter"); box.focus(); box.setSelectionRange(pos, pos); }
  });
  el.addEventListener("change", (e) => { if (e.target.dataset.name) { names[e.target.dataset.name] = e.target.value; render(); } });
  render();
}
