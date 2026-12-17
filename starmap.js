// Map + route planner for the all-in-one hubs (both builds share it; colours come from opts.theme).
//
// Data: data/stars.json from a separate build script: positions (LY) and built-in gate links for one cycle.
// Names: only CURRENT names are shown. opts.forge (optional) is a names service: names are read from it and a name
// you save is offered back to it; one it has not taken stays in this browser. Without it, names are saved in this
// browser only. opts.names adds names from the hub. Any other system shows as "Unknown · <id>".
// Gates: built-in gate links from the data file, plus player gates: opts.extraLinks (from the chain / the hub) and
// gates you add by hand (saved in this browser): two systems, a label, a toll in EVE and who may use it.
// Planner: fewest jumps or shortest distance, waypoints (via), systems to avoid, jump range, optional fuel per LY,
// toll total, and the route copied as plain text or as in-game chat links.
//
// Usage: mountStarmap(el, { to: "<system to plan to>", theme, forge: { base, key, map }, names: { [id]: "name" }, extraLinks: [{ a, b, label, toll, access }], cycle, storageKey })

import { seg as segBtns, segs, syncSegs } from "./seg.js?v=390b5477";

export async function mountStarmap(el, opts = {}) {
  // opts.route === false: map only. Cycle 8 has no gates or catapults (travel is by slingshot), so the hubs switch the
  // planner off until routes mean something again; the code stays for when they do.
  const routeOff = opts.route === false;
  const th = { star: "200,190,170", hot: "242,207,128", route: "242,207,128", gate: "122,216,240", pgate: "194,58,72", text: "#e6dcc8", dim: "#a89b86", font: "12px system-ui", ...opts.theme };
  const KEY = opts.storageKey || "starmap";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(`${KEY}:${k}`)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v));
  // Name codes: "SN1." + base64 of [[id, name], ...]. Text only, so it pastes into any chat; nothing is sent anywhere.
  const nameCode = (names) => "SN1." + btoa(unescape(encodeURIComponent(JSON.stringify(Object.entries(names).map(([id, n]) => [+id, n])))));
  const readCode = (text) => {
    const m = String(text || "").trim().match(/^SN1\.([A-Za-z0-9+/=]+)$/);
    if (!m) return null;
    try { const v = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
      return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && Number.isFinite(+x[0]) && typeof x[1] === "string" && x[1].trim()).map(([id, n]) => [+id, n.trim().slice(0, 40)]) : null; } catch { return null; }
  };
  const settings = { range: 80, fuel: "", mode: "jumps", npc: "repair", pgates: true, build: false, btype: "heavy", bcost: 6, ...load("settings", {}) };
  if (!["off", "repair", "working"].includes(settings.npc)) settings.npc = "repair";
  // built-in (NPC) gates: repairing one costs about as much as building a Heavy Gate (user, 2026-12-03), so by default
  // each counts like a new gate pair and the planner takes one only where its direction and length save that much
  // gates you could build (in-game link ranges, user-confirmed 2026-11-15; build cost per gate from spacecomponentsbytype constructionCost)
  const BUILD = { heavy: { name: "Heavy Gate", ly: 365, mats: [20, 106, 231, 43] }, mini: { name: "Mini Gate", ly: 105, mats: [4, 21, 46, 8] } };
  const MATS = ["Magnet", "Structural Plate", "Building Foam", "Still Kernel"];

  el.innerHTML = `
    <div class="sm-bar">
      <label>From <input class="sm-from" placeholder="name or id" autocomplete="off"></label>
      <label>To <input class="sm-to" placeholder="name or id" autocomplete="off"></label>
      <label>Jump range <span class="sm-unit"><input class="sm-range" type="number" min="5" max="1000" step="5"> LY</span></label>
      <label>Fuel per LY <span class="sm-unit"><input class="sm-fuel" type="number" min="0" step="0.1" placeholder="optional"></span></label>
      <label>Plan for ${segBtns("sm-mode", [["jumps", "Fewest jumps"], ["dist", "Shortest distance"]], "jumps")}</label>
    </div>
    <div class="sm-bar">
      <label class="sm-wide">Via <input class="sm-via" placeholder="waypoints, comma separated (name or id)"></label>
      <label class="sm-wide">Avoid <input class="sm-avoid" placeholder="systems to stay out of, comma separated"></label>
      <label>Built-in gates ${segBtns("sm-npc", [["off", "skip"], ["repair", "need repair"], ["working", "working"]], "repair")}</label>
      <label class="sm-chk"><input class="sm-pgates" type="checkbox"> player gates</label>
      <button class="primary sm-go">Plan route</button>
    </div>
    <div class="sm-bar">
      <label class="sm-chk"><input class="sm-build" type="checkbox"> gates we could build</label>
      <label>Gate ${segBtns("sm-btype", [["heavy", "Heavy Gate (365 LY)"], ["mini", "Mini Gate (105 LY)"]], "heavy")}</label>
      <label>Build or repair a gate only if it saves at least <span class="sm-unit"><input class="sm-bcost" type="number" min="1" max="100" step="1"> jumps</span></label>
      <span class="sm-dim">Built-in gates set to "need repair" use the same number. The list says which gates to build or repair.</span>
    </div>
    <div class="sm-sugg" hidden></div>
    <div class="sm-body">
      <div class="sm-stage"><canvas class="sm-canvas"></canvas>
        <div class="sm-vbtns"><button data-v="top">Top</button><button data-v="tilt">Tilt</button><button data-v="side">Side</button><button data-v="all">All</button><button data-v="route">Route</button><button data-v="spin">Spin</button></div></div>
      <div class="sm-side">
        <div class="sm-info">Loading the star map…</div>
        <div class="sm-card" hidden></div>
        <div class="sm-copy" hidden><button class="sm-copy-text">Copy route</button><button class="sm-copy-links">Copy as game links</button>${opts.share === "efmap" ? `<button class="sm-copy-share">Copy EF-Map link</button>` : opts.share === "forge" ? `<button class="sm-copy-share">Copy Forge map link</button>` : ""}<span class="sm-dim sm-share-note"></span></div>
        <ol class="sm-hops"></ol>
        ${(opts.pins || []).length ? `<details class="sm-pinbox" open><summary>${opts.pinTitle || "Your stuff"} <span class="sm-dim">(${opts.pins.length})</span></summary><ul class="sm-pins"></ul></details>` : ""}
        <details class="sm-gatebox"><summary>Player gates <span class="sm-dim sm-gcount"></span></summary>
          <div class="sm-gform">
            <input class="sm-ga" placeholder="from (name or id)"><input class="sm-gb" placeholder="to (name or id)">
            <input class="sm-gl" placeholder="label (optional)"><input class="sm-gt" type="number" min="0" step="1" placeholder="toll EVE">
            ${segBtns("sm-gacc", [["open", "anyone"], ["tribe", "tribe only"], ["permit", "needs a permit"]], "open")}
            <button class="sm-gadd">Add gate</button>
          </div>
          <ul class="sm-glist"></ul>
        </details>
      </div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  const cv = $(".sm-canvas"), ctx = cv.getContext("2d"), info = $(".sm-info"), hopsEl = $(".sm-hops"), card = $(".sm-card");
  $(".sm-range").value = settings.range; $(".sm-fuel").value = settings.fuel; $(".sm-mode").value = settings.mode;
  $(".sm-npc").value = settings.npc; $(".sm-pgates").checked = settings.pgates;
  $(".sm-build").checked = settings.build; $(".sm-btype").value = settings.btype; $(".sm-bcost").value = settings.bcost;
  segs(el); syncSegs(el);

  const data = await fetch(opts.src || "data/stars.json?v=390b5477").then((r) => r.json());
  const N = data.ids.length, X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  for (let i = 0; i < N; i++) { X[i] = data.xyz[i * 3]; Y[i] = data.xyz[i * 3 + 1]; Z[i] = data.xyz[i * 3 + 2]; }
  const idx = new Map(data.ids.map((id, i) => [id, i]));
  const dist = (i, j) => Math.hypot(X[i] - X[j], Y[i] - Y[j], Z[i] - Z[j]);

  // ---------- names: current only ----------
  let myNames = load("names", {});   // names saved here that the Forge has not taken (yet)
  let forgeNames = {}, nameSrc = {}, forgeState = opts.forge ? "loading" : "off";
  const known = (i) => myNames[data.ids[i]] || forgeNames[data.ids[i]] || (opts.names || {})[data.ids[i]] || null;
  const label = (i) => known(i) || `Unknown · ${data.ids[i]}`;
  const short = (i) => known(i) || String(data.ids[i]);
  // name suggestions as buttons under the boxes (no dropdowns): the part after the last comma is matched
  let nameList = [];
  // Pins (opts.pins: [{ sys: id or name, label, kind: "ship" | "structure", note }]): drawn on the map and listed in
  // the side panel. Names resolve through find(), so the memo is cleared whenever the name list changes.
  const pinAt = new Map();
  const pinIndex = (p) => { if (!pinAt.has(p)) pinAt.set(p, find(p.sys)); return pinAt.get(p); };
  const pesc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function renderPins() {
    const ul = $(".sm-pins");
    if (!ul) return;
    ul.innerHTML = opts.pins.map((p, k) => { const i = pinIndex(p);
      return `<li><b>${p.kind === "ship" ? "▲" : "◆"} ${pesc(p.label)}</b> <span class="sm-dim">${i != null ? pesc(short(i)) : `${pesc(p.sys || "no system set")} (not on the map)`}${p.note ? ` · ${pesc(p.note)}` : ""}</span>
        ${i != null ? `<span class="sm-cbtns"><button data-pin="${k}" data-pa="show">Show</button>${routeOff ? "" : `<button data-pin="${k}" data-pa="to">Route here</button>`}</span>` : ""}</li>`; }).join("");
  }
  function rebuildList() {
    pinAt.clear();
    nameList = [];
    for (let i = 0; i < N; i++) { const k = known(i); if (k) nameList.push(k); }
    nameList.sort();
  }
  let suggFor = null;
  function suggest(inp) {
    const box = $(".sm-sugg"), parts = inp.value.split(","), q = parts[parts.length - 1].trim().toLowerCase();
    const hits = q.length < 2 ? [] : nameList.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q).slice(0, 8);
    suggFor = inp; box.hidden = !hits.length;
    box.innerHTML = hits.map((n) => `<button type="button" data-sug="${n.replace(/"/g, "&quot;")}">${n}</button>`).join("");
  }
  for (const c of [".sm-from", ".sm-to", ".sm-via", ".sm-avoid"]) $(c).addEventListener("input", (e) => suggest(e.target));
  $(".sm-sugg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sug]"); if (!b || !suggFor) return;
    const parts = suggFor.value.split(","); parts[parts.length - 1] = (parts.length > 1 ? " " : "") + b.dataset.sug;
    suggFor.value = parts.join(","); $(".sm-sugg").hidden = true; suggFor.dispatchEvent(new Event("change", { bubbles: true })); suggFor.focus();
  });
  function find(v) {
    const s = String(v ?? "").trim();
    if (!s) return null;
    const m = /(\d{8})/.exec(s);            // an id, also inside "Unknown · 30000002" or a pasted showinfo link
    if (m && idx.has(+m[1])) return idx.get(+m[1]);
    const low = s.toLowerCase();
    for (let i = 0; i < N; i++) { const k = known(i); if (k && k.toLowerCase() === low) return i; }
    return null;
  }
  // ---------- the Forge: names in, charted names out ----------
  const forge = opts.forge ? { base: "", ...opts.forge } : null;
  const forgeFetch = (path, init = {}) => fetch(forge.base + path, { ...init, credentials: forge.key ? "omit" : "include",
    headers: { ...(init.headers || {}), ...(forge.key ? { Authorization: `Bearer ${forge.key}` } : {}) } });
  async function loadForge() {
    if (!forge) return;
    try {
      const r = await forgeFetch("/api/network");
      if (r.status === 401) { forgeState = "login"; return; }
      const d = await r.json();
      if (!d.ok) { forgeState = "error"; return; }
      const n = {}, src = {};
      for (const [id, nm, st] of d.names?.systems || []) { n[id] = nm; src[id] = st === "confirmed" ? "EF-Map, confirmed" : st === "conflict" ? "EF-Map, names disagree" : "EF-Map, reported"; }
      for (const [nm, v] of Object.entries(d.list?.systems || {})) if (v && v.id) { n[v.id] = nm; src[v.id] = "charted by the tribe"; }
      forgeNames = n; nameSrc = src; forgeState = "ok";
      // a name saved here that the Forge now has under the same spelling is no longer needed here
      let changed = false;
      for (const [id, nm] of Object.entries(myNames)) if (n[id] && n[id].toUpperCase() === nm.toUpperCase()) { delete myNames[id]; changed = true; }
      if (changed) save("names", myNames);
    } catch { forgeState = "unreachable"; }
  }
  // send one name as a charted system; the answer says whether the Forge added it
  async function chartOnForge(id, name) {
    if (!forge || forgeState !== "ok") return { ok: false, why: forgeText() };
    try {
      const r = await forgeFetch("/api/network", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chart: { [name]: id } }) });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, why: `the Forge said: ${x.error || r.status}` };
      if ((x.added || []).length) return { ok: true, added: true };
      return { ok: true, added: false, why: `the Forge already has ${name} on its list` };
    } catch { return { ok: false, why: "the Forge could not be reached" }; }
  }
  function forgeText() {
    return { off: "", loading: "reading names from the Forge…", ok: "names from the Forge", login: "log in to the Forge to read and send names",
      error: "the Forge did not give its names", unreachable: "the Forge could not be reached from this page" }[forgeState];
  }

  const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

  // ---------- links ----------
  const builtIn = Array.from({ length: N }, () => []);
  for (let k = 0; k < data.gates.length; k += 2) { builtIn[data.gates[k]].push(data.gates[k + 1]); builtIn[data.gates[k + 1]].push(data.gates[k]); }
  let maxGate = 1;   // longest built-in link, for the planner's estimate
  for (let k = 0; k < data.gates.length; k += 2) maxGate = Math.max(maxGate, dist(data.gates[k], data.gates[k + 1]));
  let myGates = load("gates", []);
  function playerLinks() {
    const out = Array.from({ length: N }, () => []);
    for (const g of [...(opts.extraLinks || []), ...myGates]) {
      const a = idx.get(+g.a), b = idx.get(+g.b);
      if (a == null || b == null) continue;
      out[a].push({ j: b, g }); out[b].push({ j: a, g });
    }
    return out;
  }

  // ---------- planner ----------
  let grid = null, gridR = 0;
  function buildGrid(R) {
    if (grid && gridR === R) return;
    grid = new Map(); gridR = R;
    for (let i = 0; i < N; i++) {
      const k = `${Math.floor(X[i] / R)},${Math.floor(Y[i] / R)},${Math.floor(Z[i] / R)}`;
      (grid.get(k) || grid.set(k, []).get(k)).push(i);
    }
  }
  let gridB = null, gridBR = 0;
  function buildGridB(G) {
    if (gridB && gridBR === G) return;
    gridB = new Map(); gridBR = G;
    for (let i = 0; i < N; i++) { const k = `${Math.floor(X[i] / G)},${Math.floor(Y[i] / G)},${Math.floor(Z[i] / G)}`; (gridB.get(k) || gridB.set(k, []).get(k)).push(i); }
  }
  // kind: 0 jump, 1 built-in gate, 2 player gate, 3 gate pair to build (only where a jump can't reach: R < d <= its range)
  function leg(from, to, R, mode, avoid, npc, pl, build) {
    const useGates = !!npc;
    buildGrid(R);
    if (build) buildGridB(build.ly);
    const g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), kind = new Uint8Array(N), via = new Array(N);
    const jumpCost = (d) => (mode === "dist" ? d / R + 0.001 : 1 + d / (R * 50));
    const gateCost = () => (mode === "dist" ? 0.002 : 0.35);
    // heuristic kept low when gates are on (they can cover a lot of ground cheaply), so it rarely misleads
    const hk = Math.min(pl || npc?.working ? 0.5 / R : 1 / R, npc && !npc.working ? npc.cost / maxGate : Infinity, build ? build.cost / build.ly : Infinity);
    const h = (i) => dist(i, to) * hk;
    const heap = [];
    const push = (f, i) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let c = 0; for (;;) { const a = 2 * c + 1, b = a + 1; let m = c; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return t; };
    g[from] = 0; push(h(from), from);
    const done = new Uint8Array(N);
    let steps = 0;
    while (heap.length) {
      const [, i] = pop();
      if (done[i]) continue;
      done[i] = 1;
      if (i === to) break;
      if (++steps > 2000000) return { tooBig: true };
      const relax = (j, c, k, gate) => {
        if (avoid.has(j) && j !== to) return;
        const ng = g[i] + c;
        if (ng < g[j]) { g[j] = ng; prev[j] = i; kind[j] = k; via[j] = gate; push(ng + h(j), j); }
      };
      if (useGates) for (const j of builtIn[i]) relax(j, npc.working ? gateCost() : npc.cost + (mode === "dist" ? dist(i, j) / R * 0.01 : dist(i, j) / (maxGate * 50)), 1);
      if (pl) for (const { j, g: gate } of pl[i]) relax(j, gateCost() + (gate.toll ? 0.05 : 0), 2, gate);
      if (build) {
        const G = build.ly, bx = Math.floor(X[i] / G), by = Math.floor(Y[i] / G), bz = Math.floor(Z[i] / G);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const cellList = gridB.get(`${bx + a},${by + b},${bz + c}`);
          if (!cellList) continue;
          for (const j of cellList) { if (done[j]) continue; const d = dist(i, j); if (d > R && d <= G) relax(j, build.cost + (mode === "dist" ? d / R * 0.01 : d / (G * 50)), 3, { build: build.name, d }); }
        }
      }
      const cx = Math.floor(X[i] / R), cy = Math.floor(Y[i] / R), cz = Math.floor(Z[i] / R);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cellList = grid.get(`${cx + a},${cy + b},${cz + c}`);
        if (!cellList) continue;
        for (const j of cellList) { if (j === i || done[j]) continue; const d = dist(i, j); if (d <= R) relax(j, jumpCost(d), 0); }
      }
    }
    if (from !== to && prev[to] < 0) return null;   // searched everything reachable: there is no route
    const path = [];
    for (let i = to; i !== -1; i = prev[i]) path.push({ i, kind: i === from ? -1 : kind[i], gate: via[i] });
    return path.reverse();
  }
  function plan() {
    const from = find($(".sm-from").value), to = find($(".sm-to").value);
    const R = Math.max(1, +$(".sm-range").value || 80), mode = $(".sm-mode").value;
    const bad = [];
    if (from == null) bad.push("From");
    if (to == null) bad.push("To");
    const vias = list($(".sm-via").value).map((v) => [v, find(v)]), avoidL = list($(".sm-avoid").value).map((v) => [v, find(v)]);
    for (const [v, i] of [...vias, ...avoidL]) if (i == null) bad.push(`"${v}"`);
    if (bad.length) return { error: `Can't find ${bad.join(", ")}. Use a system id (8 digits), a name you've saved, or click a star.` };
    const avoid = new Set(avoidL.map(([, i]) => i));
    if (avoid.has(from) || avoid.has(to)) return { error: "The start or the destination is on the avoid list." };
    const pl = $(".sm-pgates").checked ? playerLinks() : null;
    const bt = BUILD[$(".sm-btype").value] || BUILD.heavy;
    const bcost = Math.max(1, +$(".sm-bcost").value || 6), nv = $(".sm-npc").value;
    const build = $(".sm-build").checked ? { ...bt, cost: bcost } : null;
    const npc = nv === "off" ? null : { working: nv === "working", cost: bcost };
    const stops = [from, ...vias.map(([, i]) => i), to];
    let r = [];
    for (let k = 1; k < stops.length; k++) {
      const p = leg(stops[k - 1], stops[k], R, mode, avoid, npc, pl, build);
      if (p && p.tooBig) return { error: `That search got too big (${label(stops[k - 1])} to ${label(stops[k])}). Add a waypoint partway, or use a longer range.` };
      if (!p) return { error: `No route from ${label(stops[k - 1])} to ${label(stops[k])} within ${R} LY per jump${build ? ` or ${build.ly} LY per new gate` : ""}${avoid.size ? " while avoiding those systems" : ""}. Try a longer range.` };
      r = r.concat(k === 1 ? p : p.slice(1));
    }
    return { route: r, R, stops, build, npc };
  }

  // ---------- map view: 3D orbit camera (left-drag turns, right/shift-drag pans, wheel zooms to the cursor) ----------
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < N; i++) [X[i], Y[i], Z[i]].forEach((v, a) => { lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); });
  const mid = lo.map((v, a) => (v + hi[a]) / 2);
  const cam = { tx: mid[0], ty: mid[1], tz: mid[2], yaw: 0.6, pitch: 0.75, d: 1 };
  let W = 0, H = 0, F = 1, route = null, pick = null, spin = false, fly = null, queued = false;
  const PX = new Float32Array(N), PY = new Float32Array(N), PZ = new Float32Array(N);   // screen x, y and depth (<= 0: behind)
  let cyw, syw, cpt, spt;
  const basis = () => { cyw = Math.cos(cam.yaw); syw = Math.sin(cam.yaw); cpt = Math.cos(cam.pitch); spt = Math.sin(cam.pitch); };
  // world -> screen; pitch π/2 looks straight down (x right, z up: the old flat view)
  function proj(x, y, z, out, k) {
    const dx = x - cam.tx, dy = y - cam.ty, dz = z - cam.tz;
    const x1 = dx * cyw - dz * syw, z1 = dx * syw + dz * cyw;
    const y2 = dy * cpt + z1 * spt, zc = z1 * cpt - dy * spt + cam.d;
    if (zc < 0.5) { out[2][k] = 0; return; }
    out[0][k] = W / 2 + (x1 * F) / zc; out[1][k] = H / 2 - (y2 * F) / zc; out[2][k] = zc;
  }
  const P = [PX, PY, PZ], tmp = [new Float32Array(1), new Float32Array(1), new Float32Array(1)];
  const at = (x, y, z) => (proj(x, y, z, tmp, 0), tmp[2][0] ? [tmp[0][0], tmp[1][0], tmp[2][0]] : null);
  const right = () => [cyw, 0, -syw], up = () => [syw * spt, cpt, cyw * spt];
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  let last = 0;
  function frame(now) {
    queued = false;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / 650), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      for (const k in fly.to) cam[k] = fly.from[k] + (fly.to[k] - fly.from[k]) * e;
      if (t >= 1) fly = null;
    }
    if (spin) cam.yaw += dt * 0.12;
    draw();
    if (fly || spin) redraw(); else last = 0;
  }
  function flyTo(to) {
    if (to.yaw != null) { const tw = 2 * Math.PI; to.yaw = cam.yaw + ((((to.yaw - cam.yaw) % tw) + tw * 1.5) % tw) - tw / 2; }   // the short way round
    fly = { from: { ...cam }, to, t0: performance.now() }; redraw();
  }
  function fit(ids, extra = {}) {
    const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (const i of ids) [X[i], Y[i], Z[i]].forEach((v, k) => { a[k] = Math.min(a[k], v); b[k] = Math.max(b[k], v); });
    const r = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, 25);
    flyTo({ tx: (a[0] + b[0]) / 2, ty: (a[1] + b[1]) / 2, tz: (a[2] + b[2]) / 2, d: (r * 2.3 * F) / Math.min(W, H) + r * 0.3, ...extra });
  }
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    const first = !W;
    W = r.width; H = r.height; F = Math.min(W, H) * 1.1; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (first) cam.d = (Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2) * 2.1 * F / Math.min(W, H);
    redraw();
  }
  const seg = (a, b) => { if (PZ[a] && PZ[b]) { ctx.moveTo(PX[a], PY[a]); ctx.lineTo(PX[b], PY[b]); } };
  const ALPHA = [0.95, 0.72, 0.5, 0.3], SIZE = [2.4, 1.7, 1.25, 1];
  const buckets = [[], [], [], []];
  function draw() {
    if (!W) return;
    basis();
    ctx.clearRect(0, 0, W, H);
    // a faint disc grid on the galaxy's middle plane gives the depth something to hang on
    ctx.strokeStyle = `rgba(${th.star},0.07)`; ctx.lineWidth = 1; ctx.beginPath();
    const R0 = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2;
    for (let ring = 1; ring <= 4; ring++) {
      let pen = false;
      for (let s = 0; s <= 96; s++) {
        const p = at(mid[0] + Math.cos((s / 96) * 6.2832) * R0 * ring / 4, mid[1], mid[2] + Math.sin((s / 96) * 6.2832) * R0 * ring / 4);
        if (!p) { pen = false; continue; }
        pen ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); pen = true;
      }
    }
    ctx.stroke();
    // stars, brighter and bigger the nearer they are
    for (const b of buckets) b.length = 0;
    for (let i = 0; i < N; i++) {
      proj(X[i], Y[i], Z[i], P, i);
      const z = PZ[i];
      if (!z || PX[i] < -2 || PY[i] < -2 || PX[i] > W + 2 || PY[i] > H + 2) continue;
      const t = z / cam.d;
      buckets[t < 0.7 ? 0 : t < 1 ? 1 : t < 1.4 ? 2 : 3].push(i);
    }
    const zoomed = F / cam.d;   // pixels per LY at the camera's focus
    buckets.forEach((b, k) => {
      ctx.fillStyle = `rgba(${th.star},${ALPHA[k] * (zoomed > 0.5 ? 1 : 0.75)})`;
      const s = SIZE[k] * (zoomed > 0.5 ? 1.2 : 1);
      for (const i of b) ctx.fillRect(PX[i] - s / 2, PY[i] - s / 2, s, s);
    });
    if (!routeOff && $(".sm-npc").value !== "off") {
      ctx.strokeStyle = `rgba(${th.gate},${zoomed > 0.5 ? 0.3 : 0.14})`; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k < data.gates.length; k += 2) seg(data.gates[k], data.gates[k + 1]);
      ctx.stroke();
    }
    if (!routeOff && $(".sm-pgates").checked) {
      ctx.strokeStyle = `rgba(${th.pgate},0.8)`; ctx.lineWidth = 1.5; ctx.setLineDash([2, 3]); ctx.beginPath();
      for (const g of [...(opts.extraLinks || []), ...myGates]) { const a = idx.get(+g.a), b = idx.get(+g.b); if (a != null && b != null) seg(a, b); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.font = th.font;
    // labels only up close, nearest first, at most 300
    if (zoomed > 2.5) {
      ctx.fillStyle = th.dim;
      const near = [];
      for (let i = 0; i < N; i++) if (PZ[i] && F / PZ[i] > 2.5 && PX[i] > 0 && PY[i] > 0 && PX[i] < W && PY[i] < H) near.push(i);
      near.sort((a, b) => PZ[a] - PZ[b]).slice(0, 300).forEach((i) => ctx.fillText(short(i), PX[i] + 4, PY[i] - 3));
    }
    // jump range around the start: a sphere, so it draws as a circle from any angle
    const f = find($(".sm-from").value);
    if (f != null && PZ[f]) {
      ctx.strokeStyle = `rgba(${th.hot},0.3)`; ctx.fillStyle = `rgba(${th.hot},0.04)`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(PX[f], PY[f], ((+$(".sm-range").value || 80) * F) / PZ[f], 0, 6.283); ctx.fill(); ctx.stroke();
    }
    if (route) {
      ctx.lineWidth = 2;
      for (let k = 1; k < route.length; k++) {
        const a = route[k - 1].i, { i: b, kind } = route[k];
        ctx.strokeStyle = kind === 3 ? `rgba(${th.hot},1)` : kind === 2 ? `rgba(${th.pgate},1)` : kind === 1 ? `rgba(${th.gate},0.95)` : `rgba(${th.route},0.95)`;
        ctx.setLineDash(kind === 3 ? [2, 5] : kind ? [5, 4] : []);
        ctx.beginPath(); seg(a, b); ctx.stroke();
      }
      ctx.setLineDash([]);
      route.forEach(({ i }, k) => {
        if (!PZ[i]) return;
        const end = k === 0 || k === route.length - 1;
        ctx.fillStyle = `rgba(${th.hot},1)`;
        ctx.beginPath(); ctx.arc(PX[i], PY[i], end ? 5 : 3, 0, 6.283); ctx.fill();
        if (end || route.length < 14) { ctx.fillStyle = th.text; ctx.fillText(short(i), PX[i] + 7, PY[i] - 6); }
      });
    }
    if (opts.pins?.length) {
      const byStar = new Map();
      for (const p of opts.pins) { const i = pinIndex(p); if (i != null && PZ[i]) (byStar.get(i) || byStar.set(i, []).get(i)).push(p); }
      for (const [i, ps] of byStar) {
        const x = PX[i], y = PY[i];
        ctx.strokeStyle = `rgba(${th.hot},1)`; ctx.fillStyle = `rgba(${th.hot},0.25)`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = th.text;
        ctx.fillText(ps.length > 1 ? `${ps[0].label} +${ps.length - 1}` : ps[0].label, x + 10, y + 4);
      }
    }
    if (pick != null && PZ[pick]) {
      ctx.strokeStyle = `rgba(${th.hot},1)`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(PX[pick], PY[pick], 8, 0, 6.283); ctx.stroke();
    }
  }

  // ---------- system card: click a star ----------
  function showCard(i) {
    pick = i;
    if (i == null) { card.hidden = true; draw(); return; }
    card.hidden = false;
    card.innerHTML = `<div class="sm-cname">${label(i)}</div>
      <div class="sm-dim">id ${data.ids[i]} · ${builtIn[i].length} built-in gate${builtIn[i].length === 1 ? "" : "s"}</div>
      <div class="sm-cbtns"><button data-a="from">From</button><button data-a="to">To</button><button data-a="via">Via</button><button data-a="avoid">Avoid</button></div>
      <div class="sm-dim">${myNames[data.ids[i]] ? `name saved in this browser${forge ? ", not on the Forge yet" : ""}` : nameSrc[data.ids[i]] ? `name: ${nameSrc[data.ids[i]]}` : "no name known"}</div>
      <div class="sm-cname-row"><input class="sm-nm" placeholder="${forge ? "name it (sent to the Forge)" : "current name (saved here)"}" value="${myNames[data.ids[i]] || ""}"><button data-a="name">${forge ? "Chart it" : "Save name"}</button></div>
      ${opts.efMap !== false && known(i) && nameSrc[data.ids[i]] !== "EF-Map, confirmed" ? `<div class="sm-cbtns"><button data-a="ef" title="Copies the name as a game link for EF-Map's Submit system box">Send to EF-Map</button></div>` : ""}
      <div class="sm-dim sm-nmnote"></div>`;
    draw();
  }
  card.addEventListener("click", (e) => {
    const a = e.target.closest("button")?.dataset.a;
    if (!a || pick == null) return;
    const ref = known(pick) || String(data.ids[pick]);
    if (a === "from") $(".sm-from").value = ref;
    if (a === "to") $(".sm-to").value = ref;
    if (a === "via" || a === "avoid") { const box = $(`.sm-${a}`); box.value = [...list(box.value), ref].join(", "); }
    if (a === "ef") { sendToEf([[data.ids[pick], known(pick)]], card.querySelector(".sm-nmnote")); return; }
    if (a === "name") {
      const id = data.ids[pick], at = pick, v = card.querySelector(".sm-nm").value.trim().toUpperCase();
      if (v) myNames[id] = v; else delete myNames[id];
      save("names", myNames); rebuildList(); renderGates(); renderPins(); showCard(at);
      if (v && forge) {
        card.querySelector(".sm-nmnote").textContent = "sending to the Forge…";
        chartOnForge(id, v).then(async (res) => {
          if (res.ok && res.added) { delete myNames[id]; save("names", myNames); await loadForge(); }
          rebuildList(); renderGates(); if (pick === at) showCard(at); redraw();
          const note = pick === at && card.querySelector(".sm-nmnote");
          if (note) note.textContent = res.ok && res.added ? `${v} is charted on the Forge.` : `Kept in this browser: ${res.why}.`;
          sendBtn();
        });
      }
      return;
    }
    draw();
  });

  // ---------- player gates you add yourself ----------
  function renderGates() {
    const fixed = (opts.extraLinks || []).map((g) => ({ ...g, fixed: true }));
    const all = [...fixed, ...myGates];
    $(".sm-gcount").textContent = all.length ? `(${all.length})` : "";
    $(".sm-glist").innerHTML = all.map((g, k) => {
      const a = idx.get(+g.a), b = idx.get(+g.b);
      return `<li><b>${a != null ? short(a) : g.a}</b> ↔ <b>${b != null ? short(b) : g.b}</b>${g.label ? ` <span class="sm-dim">${g.label}</span>` : ""}
        <span class="sm-dim">· ${g.toll ? `${g.toll} EVE` : "free"} · ${g.access === "tribe" ? "tribe only" : g.access === "permit" ? "permit" : "anyone"}</span>
        ${g.fixed ? "" : `<button class="sm-gdel" data-k="${k - fixed.length}" title="remove">✕</button>`}</li>`;
    }).join("") || `<li class="sm-dim">No player gates yet. Add the ones you can use: each counts as one hop.</li>`;
  }
  $(".sm-gadd").addEventListener("click", () => {
    const a = find($(".sm-ga").value), b = find($(".sm-gb").value);
    if (a == null || b == null || a === b) { $(".sm-ga").focus(); return; }
    myGates.push({ a: data.ids[a], b: data.ids[b], label: $(".sm-gl").value.trim(), toll: +$(".sm-gt").value || 0, access: $(".sm-gacc").value });
    save("gates", myGates);
    for (const s of [".sm-ga", ".sm-gb", ".sm-gl", ".sm-gt"]) $(s).value = "";
    renderGates(); draw();
  });
  $(".sm-glist").addEventListener("click", (e) => {
    const k = e.target.closest(".sm-gdel")?.dataset.k;
    if (k == null) return;
    myGates.splice(+k, 1); save("gates", myGates); renderGates(); draw();
  });

  // ---------- run a plan ----------
  $(".sm-go").addEventListener("click", () => {
    Object.assign(settings, { range: +$(".sm-range").value || 80, fuel: $(".sm-fuel").value, mode: $(".sm-mode").value,
      npc: $(".sm-npc").value, pgates: $(".sm-pgates").checked, build: $(".sm-build").checked, btype: $(".sm-btype").value, bcost: +$(".sm-bcost").value || 6 });
    save("settings", settings);
    info.textContent = "Planning…";
    setTimeout(() => {
      const t0 = performance.now(), res = plan();
      if (res.error) { info.textContent = res.error; route = null; hopsEl.innerHTML = ""; $(".sm-copy").hidden = true; draw(); return; }
      route = res.route;
      const fuelPer = parseFloat($(".sm-fuel").value);
      let total = 0, jumps = 0, gates = 0, pgates = 0, toll = 0, builds = 0;
      hopsEl.innerHTML = route.map(({ i, kind, gate }, k) => {
        if (k === 0) return `<li><b>${label(i)}</b> <span class="sm-dim">start</span></li>`;
        const d = dist(route[k - 1].i, i);
        let what;
        if (kind === 0) { total += d; jumps++; what = `${d.toFixed(1)} LY jump${fuelPer ? ` · ${(d * fuelPer).toFixed(0)} fuel` : ""}`; }
        else if (kind === 1) { gates++; what = res.npc?.working ? "built-in gate" : `<b class="sm-build-hop">repair built-in gate</b> · ${d.toFixed(0)} LY`; }
        else if (kind === 3) { builds++; what = `<b class="sm-build-hop">build a ${gate.build} pair</b> · ${gate.d.toFixed(0)} LY`; }
        else { pgates++; toll += gate?.toll || 0; what = `player gate${gate?.label ? ` "${gate.label}"` : ""}${gate?.toll ? ` · ${gate.toll} EVE` : ""}${gate?.access === "permit" ? " · permit" : gate?.access === "tribe" ? " · tribe" : ""}`; }
        const stop = res.stops.includes(i) && k !== route.length - 1 ? " · waypoint" : "";
        return `<li><b>${label(i)}</b> <span class="sm-dim">${what}${stop}</span></li>`;
      }).join("");
      const a = route[0].i, b = route[route.length - 1].i;
      info.innerHTML = `<b>${jumps}</b> jump${jumps === 1 ? "" : "s"}${gates ? ` + <b>${gates}</b> ${res.npc?.working ? "" : "built-in "}gate${gates === 1 ? "" : "s"}${res.npc?.working ? "" : " to repair"}` : ""}${pgates ? ` + <b>${pgates}</b> player gate${pgates === 1 ? "" : "s"}` : ""}${builds ? ` + <b>${builds}</b> new gate pair${builds === 1 ? "" : "s"} to build` : ""}
        · ${total.toFixed(0)} LY jumped${fuelPer ? ` · about <b>${(total * fuelPer).toFixed(0)}</b> fuel` : ""}${toll ? ` · tolls <b>${toll}</b> EVE` : ""}
        ${builds ? `<br><span class="sm-dim">To build: ${builds * 2} ${res.build.name}s (a pair per link) = ${res.build.mats.map((m, k) => `${(m * builds * 2).toLocaleString()} ${MATS[k]}`).join(", ")}. Each end also needs a network node with power for it.</span>` : ""}
        <br><span class="sm-dim">straight line ${dist(a, b).toFixed(0)} LY · planned in ${(performance.now() - t0).toFixed(0)} ms</span>`;
      $(".sm-copy").hidden = false;
      fit(route.map((r) => r.i)); draw();
    }, 10);
  });

  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    const old = btn.textContent; btn.textContent = "Copied"; setTimeout(() => (btn.textContent = old), 1200);
  }
  $(".sm-copy-text").addEventListener("click", (e) => {
    if (!route) return;
    copy(route.map(({ i, kind }, k) => `${k}. ${label(i)}${k ? (kind === 0 ? ` (${dist(route[k - 1].i, i).toFixed(1)} LY)` : kind === 3 ? ` (BUILD gate pair, ${dist(route[k - 1].i, i).toFixed(0)} LY)` : kind === 1 && $(".sm-npc").value === "repair" ? ` (REPAIR built-in gate, ${dist(route[k - 1].i, i).toFixed(0)} LY)` : " (gate)") : ""}`).join("\n"), e.target);
  });
  // A link that loads the route on another map when pasted into a browser (the hub can't open tabs itself).
  //  EF-Map: ?from=&to= take a system name or id, ?jumpRange= the jump range in LY (read from ef-map.com's own deep-link code, 2026-12-06).
  //  opts.forge.map: <map>?sys=NAME&tool=route opens the start system with Routing unfolded; it takes no destination yet.
  const linkName = (i) => known(i) || String(data.ids[i]);
  $(".sm-copy-share")?.addEventListener("click", (e) => {
    if (!route) return;
    const a = route[0].i, b = route[route.length - 1].i, note = $(".sm-share-note");
    if (opts.share === "efmap") {
      const q = new URLSearchParams({ from: linkName(a), to: linkName(b) });
      const r = parseFloat($(".sm-range").value); if (r > 0) q.set("jumpRange", String(r));
      copy(`https://ef-map.com/?${q}`, e.target);
      note.textContent = "Paste it into a browser: EF-Map plans its own route between the same two systems. Fog of war: both need to be charted on EF-Map.";
    } else {
      copy(`${forge?.map || ""}?${new URLSearchParams({ sys: linkName(a), tool: "route" })}`, e.target);
      note.textContent = `Opens the Forge map at ${linkName(a)} with Routing open; set ${linkName(b)} as the destination there (the Forge's links don't carry one yet).`;
    }
  });
  // in-game chat links: solar systems are type 5, so <a href="showinfo:5//<id>">name</a> opens the system in game
  $(".sm-copy-links").addEventListener("click", (e) => {
    if (!route) return;
    copy(route.map(({ i }) => `<a href="showinfo:5//${data.ids[i]}">${short(i)}</a>`).join(" > "), e.target);
  });

  // ---------- turn / pan / zoom / click ----------
  let drag = null, moved = false;
  const pointers = new Map();
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    fly = null;
    drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey || pointers.size === 2, pinch: pointers.size === 2 ? null : undefined };
    moved = pointers.size > 1; cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drag || !pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) moved = true;
    if (pointers.size === 2) {   // two fingers: pinch to zoom, move together to pan
      const [p, q] = [...pointers.values()], span = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (drag.pinch) cam.d = Math.min(40000, Math.max(3, cam.d * (drag.pinch / span)));
      drag.pinch = span;
    }
    basis();
    if (drag.pan) {
      const k = cam.d / F, r = right(), u = up();
      cam.tx -= (r[0] * dx - u[0] * dy) * k; cam.ty -= (r[1] * dx - u[1] * dy) * k; cam.tz -= (r[2] * dx - u[2] * dy) * k;
    } else {
      cam.yaw -= dx * 0.006; cam.pitch = Math.min(1.5707, Math.max(-1.5707, cam.pitch + dy * 0.006));
    }
    redraw();
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    const was = drag;
    if (pointers.size) return;
    drag = null;
    if (!was || moved || e.type !== "pointerup") return;
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = null, bd = 12 * 12;
    for (let i = 0; i < N; i++) { if (!PZ[i]) continue; const d = (PX[i] - px) ** 2 + (PY[i] - py) ** 2; if (d < bd || (d === bd && best != null && PZ[i] < PZ[best])) { bd = d; best = i; } }
    showCard(best);
  };
  cv.addEventListener("pointerup", end);
  // double-click a star: fly to it and look around it
  cv.addEventListener("dblclick", () => { if (pick != null) flyTo({ tx: X[pick], ty: Y[pick], tz: Z[pick], d: Math.min(cam.d, 400) }); });
  cv.addEventListener("pointercancel", end);
  cv.addEventListener("wheel", (e) => {
    e.preventDefault(); fly = null; basis();
    // keep the point under the cursor (on the focus plane) where it is
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left - W / 2, py = -(e.clientY - r.top - H / 2);
    const R_ = right(), U = up(), k0 = cam.d / F;
    cam.d = Math.min(40000, Math.max(3, cam.d * Math.exp(e.deltaY * 0.0015)));
    const dk = k0 - cam.d / F;
    cam.tx += (R_[0] * px + U[0] * py) * dk; cam.ty += (R_[1] * px + U[1] * py) * dk; cam.tz += (R_[2] * px + U[2] * py) * dk;
    redraw();
  }, { passive: false });
  // view buttons
  $(".sm-vbtns").addEventListener("click", (e) => {
    const v = e.target.closest("button")?.dataset.v;
    if (!v) return;
    if (v === "top") flyTo({ pitch: 1.5707, yaw: 0 });
    if (v === "tilt") flyTo({ pitch: 0.75 });
    if (v === "side") flyTo({ pitch: 0 });
    if (v === "all") { fit(Array.from({ length: N }, (_, i) => i)); }
    if (v === "route" && route) fit(route.map((r) => r.i));
    if (v === "spin") { spin = !spin; e.target.classList.toggle("on", spin); redraw(); }
  });
  for (const s of [".sm-from", ".sm-range", ".sm-npc", ".sm-pgates", ".sm-build", ".sm-btype"]) $(s).addEventListener("change", redraw);

  new ResizeObserver(resize).observe(cv);
  // EF-Map: its "Submit system" box reads <a href="showinfo:5//ID">NAME</a> from a paste (the same text its own
  // "Copy system id" gives), up to 60 links at a time. We copy that; the pilot presses Submit system,
  // Ctrl+V and Submit there, signed in with their own character. Nothing is sent from here and no window is opened
  // (no secondary windows in our dapps: the game's browser blocks them). opts.efMap=false hides it.
  const EF_URL = "https://ef-map.com/", EF_MAX = 60;
  const efLink = (id, name) => `<a href="showinfo:5//${id}">${String(name).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</a>`;
  async function sendToEf(pairs, noteEl) {
    const text = pairs.slice(0, EF_MAX).map(([id, n]) => efLink(id, n)).join(" ");
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch {}
    const more = pairs.length > EF_MAX ? ` (first ${EF_MAX} of ${pairs.length}; press again after submitting for the rest)` : "";
    if (noteEl) noteEl.innerHTML = copied
      ? `Copied ${pairs.length > 1 ? `${Math.min(pairs.length, EF_MAX)} systems` : "the system"}${more}. Open <b>ef-map.com</b> in your browser, sign in, press <b>Submit system</b>, then Ctrl+V and <b>Submit</b>.`
      : `Couldn't reach the clipboard. Copy this into EF-Map's Submit system box:<br><textarea class="sm-eftext" readonly>${text.replace(/</g, "&lt;")}</textarea>`;
  }
  // names saved here that the Forge has not taken: one button sends them all
  function sendBtn() {
    const b = $(".sm-sendall"), n = Object.keys(myNames).length;
    if (!b) return;
    b.hidden = !(forge && forgeState === "ok" && n);
    b.textContent = `Send ${n} saved name${n === 1 ? "" : "s"} to the Forge`;
    const e = $(".sm-efall");
    if (e) { e.hidden = opts.efMap === false || !n; e.textContent = `Send ${n} saved name${n === 1 ? "" : "s"} to EF-Map`; }
  }
  async function welcome() {
    const named = data.ids.reduce((n, _, i) => n + (known(i) ? 1 : 0), 0);
    info.innerHTML = `${N.toLocaleString()} systems · ${routeOff ? "" : `${(data.gates.length / 2).toLocaleString()} built-in gate links · `}${named.toLocaleString()} with a known name${forge ? ` <span class="sm-dim">(${forgeText()})</span>` : ""}
    <button class="sm-sendall" hidden></button> <button class="sm-efall" hidden></button>
    <div class="sm-share-names"><span class="sm-dim">Share names:</span>
      <button class="sm-namecode" ${Object.keys(myNames).length ? "" : "hidden"}>Copy my ${Object.keys(myNames).length} name${Object.keys(myNames).length === 1 ? "" : "s"} as a code</button>
      <input class="sm-codein" placeholder="paste a name code" autocomplete="off" size="22"><button class="sm-codeload">Load names</button>
      <div class="sm-dim sm-codenote"></div></div>
    <br><span class="sm-dim">Map data: Cycle ${data.cycle || "?"}${opts.cycle && String(opts.cycle) !== String(data.cycle) ? ` <b>(the game is on Cycle ${opts.cycle}: this map may be out of date)</b>` : ""}.
    Systems without a known current name show their id. Drag to turn, right-drag or shift-drag to pan, scroll to zoom, click a star for its card, double-click to fly to it.</span>`;
    sendBtn();
    $(".sm-namecode").onclick = async () => {
      const code = nameCode(myNames), note = $(".sm-codenote");
      const ok = await navigator.clipboard?.writeText(code).then(() => true, () => false);
      note.innerHTML = ok ? `Copied. Paste it in tribe chat or Discord; others press <b>Load names</b> with it.`
        : `Couldn't reach the clipboard. Copy this:<br><textarea class="sm-eftext" readonly>${pesc(code)}</textarea>`;
    };
    $(".sm-codeload").onclick = () => {
      const note = $(".sm-codenote"), pairs = readCode($(".sm-codein").value);
      if (!pairs) { note.textContent = "That isn't a name code. It starts with SN1."; return; }
      let added = 0, same = 0, kept = 0, unknown = 0;
      for (const [id, nm] of pairs) {
        if (!idx.has(id)) { unknown++; continue; }
        const have = known(idx.get(id));
        if (have && have.toUpperCase() === nm.toUpperCase()) same++;
        else if (myNames[id]) kept++;   // your own name for it wins; clear it on the star's card to take theirs
        else { myNames[id] = nm; added++; }
      }
      save("names", myNames); pinAt.clear(); rebuildList(); renderGates(); renderPins(); redraw();
      welcome().then(() => { $(".sm-codenote").textContent = `${added} name${added === 1 ? "" : "s"} added${same ? `, ${same} already known` : ""}${kept ? `, ${kept} kept your own name` : ""}${unknown ? `, ${unknown} not on this map` : ""}. Saved in this browser.`; });
    };
    $(".sm-efall").onclick = () => { let note = info.querySelector(".sm-efnote"); if (!note) { info.insertAdjacentHTML("beforeend", `<div class="sm-dim sm-efnote"></div>`); note = info.querySelector(".sm-efnote"); }
      sendToEf(Object.entries(myNames), note); };
    $(".sm-sendall").onclick = async (e) => {
      e.target.disabled = true;
      const out = [];
      for (const [id, nm] of Object.entries(myNames)) { const r = await chartOnForge(+id, nm); out.push(r.ok && r.added ? `${nm}: charted` : `${nm}: ${r.why}`); }
      await loadForge(); rebuildList(); renderGates(); redraw(); await welcome();
      info.insertAdjacentHTML("beforeend", `<div class="sm-dim">${out.join("<br>")}</div>`);
    };
  }
  $(".sm-pins")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pin]");
    if (!b) return;
    const i = pinIndex(opts.pins[+b.dataset.pin]);
    if (i == null) return;
    if (b.dataset.pa === "to") { $(".sm-to").value = known(i) || String(data.ids[i]); }
    showCard(i); fit([i]);
  });
  if (routeOff) el.querySelectorAll(".sm-bar, .sm-gatebox, .sm-copy, [data-v=route]").forEach((x) => { x.hidden = true; x.style.display = "none"; });
  if (opts.from) $(".sm-from").value = opts.from;   // e.g. a freight haul's pickup
  if (opts.to) $(".sm-to").value = opts.to;   // e.g. "Route to" from an auction card
  rebuildList(); renderGates(); renderPins(); welcome(); resize();
  if (forge) loadForge().then(() => { rebuildList(); renderGates(); renderPins(); redraw(); if (!route) welcome(); });
}
