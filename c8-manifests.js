// Manifests (Admin tab): the lists that say who besides the owner may use an assembly. Live on chain: the
// connected pilot's manifests, who is on each, and which of their assemblies follow which. Every change is a
// CCP-sponsored action (CCP pays the gas) sent through the wallet: create, add / remove characters, use on an
// assembly / stop using. Characters are added by their in-game character id or their wallet address.
// In the game the wallet can't connect (it freezes the dApp window), so editing needs a normal browser.
// Rules: no dropdowns or popups (button rows + inline confirms); character names over ids and wallets.
// Usage: mountC8Manifests(el, { prefix, wallet })
import { C8 } from "./c8-config.js?v=aaa64567";
import { c8Pilot, c8Owned, c8Entity, c8ManifestsOf } from "./c8-read.js?v=aaa64567";
import { c8GameObjectId } from "./game-ids.js?v=aaa64567";
import { sponsored, canSponsor, inGame } from "./wallet.js?v=aaa64567";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const head = (t) => `<div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${t}</div>`;

/** A character as { id, key, name } from its in-game id or wallet address; null if there is none. */
async function findCharacter(text) {
  const t = text.trim();
  if (/^0x[0-9a-f]{1,64}$/i.test(t)) {
    const p = await c8Pilot(t).catch(() => null);
    return p ? { id: p.id, key: String(p.key), name: p.name || `character ${p.key}` } : null;
  }
  if (!/^\d+$/.test(t)) return null;
  const id = c8GameObjectId(C8.shared.objectRegistry, C8.packages.core, BigInt(t));
  const e = await c8Entity(id).catch(() => null);
  return e ? { id, key: String(e.key), name: e.name || `character ${e.key}` } : null;
}

export async function mountC8Manifests(el, { prefix: p = "nx", wallet = "" } = {}) {
  const S = { pilot: null, lists: [], owned: [], sel: "", note: "", busy: false, confirm: null, adding: [], newName: "", addText: "" };
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;

  if (inGame() && !wallet) {
    el.innerHTML = `<div class="c8">${head("Editing manifests needs your wallet, and the game's wallet freezes the dApp window when asked to connect (a game bug). Open this hub in a normal browser with EVE Vault to make and edit manifests. Changes are sponsored by CCP, so they cost no gas.")}</div>`;
    return;
  }
  if (!wallet) {
    el.innerHTML = `<div class="c8">${head("Connect your wallet (top right) to make and edit manifests: the lists of characters who may use your assemblies. Changes are sponsored by CCP, so they cost no gas.")}</div>`;
    return;
  }

  async function load() {
    el.innerHTML = `<div class="c8">${head("Reading your manifests from the chain…")}</div>`;
    S.pilot = await c8Pilot(wallet);
    if (!S.pilot) { el.innerHTML = `<div class="c8">${head("This wallet has no Cycle 8 character.")}</div>`; return false; }
    const found = [...(await c8ManifestsOf(wallet).catch(() => [])), ...(await c8ManifestsOf(S.pilot.id).catch(() => []))].filter(Boolean);
    const seen = new Set();
    S.lists = [];
    for (const m of found) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      const members = await Promise.all(m.characters.map(async (cid) => {
        const e = await c8Entity(cid).catch(() => null);
        return { id: cid, key: e ? String(e.key) : "", name: e?.name || (e ? `character ${e.key}` : "unknown character") };
      }));
      S.lists.push({ id: m.id, name: m.name || "unnamed manifest", members });
    }
    const owned = await c8Owned(S.pilot.id).catch(() => []);
    S.owned = (await Promise.all(owned.map(async (o) => {
      const e = await c8Entity(o.id).catch(() => null);
      return e ? { id: e.id, key: String(e.key), name: e.name || `assembly ${e.key}`, manifest: e.policy?.manifest || "" } : null;
    }))).filter(Boolean);
    if (!S.lists.some((l) => l.id === S.sel)) S.sel = S.lists[0]?.id || "";
    return true;
  }

  // Send one sponsored action, then re-read (the chain index can lag a few seconds behind).
  async function act(input, done, check) {
    S.busy = true; S.note = "Waiting for your wallet…"; S.confirm = null; draw();
    try {
      const r = await sponsored(input);
      S.note = `${done} <span class="aa-dim">tx ${esc(r?.digest?.slice(0, 10) || "")}…</span>`;
      for (let i = 0; i < 5; i++) { await sleep(1500); await load(); if (!check || check()) break; }
    } catch (e) { S.note = `<span class="bad">Didn't go through: ${esc(e.message || e)}</span>`; }
    S.busy = false; draw();
  }

  function draw() {
    const l = S.lists.find((x) => x.id === S.sel);
    const using = (m) => S.owned.filter((a) => a.manifest === m.id);
    const dis = S.busy ? "disabled" : "";
    el.innerHTML = `<div class="c8">
      ${head(`Manifests say who besides you may use an assembly. Changes are sponsored by CCP (no gas).${canSponsor() ? "" : ` <b class="bad">This wallet can't send sponsored actions; use EVE Vault.</b>`}`)}
      <div class="c8-row aa-dim">You're <b>${esc(S.pilot.name || "your character")}</b>, character id <b>${esc(S.pilot.key)}</b>: give this number to anyone adding you to their manifest.</div>
      <div class="c8-row">${S.lists.map((m) => `<button class="${m.id === S.sel ? "on" : ""}" data-sel="${m.id}" ${dis}>${esc(m.name)} <span class="aa-dim">${m.members.length}</span></button>`).join("") || `<span class="aa-dim">You have no manifests yet.</span>`}</div>
      <div class="c8-row"><input class="mf-new" placeholder="New manifest name (max 64 letters)" maxlength="64" value="${esc(S.newName)}" size="30"><button data-create="1" ${dis}>Make manifest</button></div>
      ${l ? `<div class="c8-card">
        <div class="c8-row"><b>${esc(l.name)}</b> <span class="aa-dim">${l.members.length} character${l.members.length === 1 ? "" : "s"}</span></div>
        <div class="c8-row">${l.members.map((c) => `<span class="ad-pilot">${esc(c.name)} <span class="aa-dim">${esc(c.key)}</span> ${S.confirm?.rm === c.key
          ? `<button data-rm-yes="${esc(c.key)}" ${dis}>Remove ${esc(c.name)}?</button><button data-no="1">Keep</button>`
          : c.key ? `<button data-rm="${esc(c.key)}" title="Remove" ${dis}>×</button>` : ""}</span>`).join(" ") || `<span class="aa-dim">Nobody on it yet.</span>`}</div>
        <div class="c8-row"><input class="mf-add" placeholder="character ids or wallet addresses, comma separated" size="44" value="${esc(S.addText)}"><button data-find="1" ${dis}>Find</button></div>
        ${S.adding.length ? `<div class="c8-row">${S.adding.map((c) => c.err ? chip("off", esc(c.err)) : chip("on", `${esc(c.name)} · ${esc(c.key)}`)).join(" ")}
          ${S.adding.some((c) => !c.err) ? `<button class="primary" data-add="1" ${dis}>Add ${S.adding.filter((c) => !c.err).length} to ${esc(l.name)}</button>` : ""}<button data-clear="1">Clear</button></div>` : ""}
        <div class="c8-sell"><div class="aa-dim">Use this manifest on your assemblies: everyone on it may then use the assembly like you can (switch power, and whatever its rules allow). One manifest per assembly.</div>
          <div class="c8-row">${S.owned.map((a) => {
            const on = a.manifest === l.id, ask = S.confirm?.as === a.key;
            if (ask) return `<span class="ad-pilot">${on ? `Stop using it on ${esc(a.name)}?` : `Use on ${esc(a.name)}${a.manifest ? " (replaces its manifest)" : ""}?`} <button class="primary" data-as-yes="${esc(a.key)}" ${dis}>Yes</button><button data-no="1">No</button></span>`;
            return `<button class="${on ? "on" : ""}" data-as="${esc(a.key)}" ${dis}>${on ? "✓ " : ""}${esc(a.name)}</button>`;
          }).join("") || `<span class="aa-dim">You own no assemblies on chain.</span>`}</div>
          ${using(l).length ? `<div class="aa-dim">Used on: ${using(l).map((a) => esc(a.name)).join(", ")}. Press one to stop.</div>` : ""}</div>
      </div>` : ""}
      <div class="aa-dim c8-note">${S.note}</div></div>`;
  }

  el.addEventListener("input", (e) => {
    if (e.target.matches(".mf-new")) S.newName = e.target.value;
    if (e.target.matches(".mf-add")) S.addText = e.target.value;
  });
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || S.busy) return;
    const d = b.dataset, l = S.lists.find((x) => x.id === S.sel);
    if (d.sel) { S.sel = d.sel; S.adding = []; S.confirm = null; S.note = ""; return draw(); }
    if (d.no) { S.confirm = null; return draw(); }
    if (d.clear) { S.adding = []; S.addText = ""; return draw(); }
    if (d.create) {
      const name = S.newName.trim();
      if (!name) { S.note = "Give the manifest a name first."; return draw(); }
      if (new TextEncoder().encode(name).length > 64) { S.note = "That name is too long (64 bytes at most)."; return draw(); }
      const before = new Set(S.lists.map((x) => x.id));
      S.newName = "";
      await act({ txAction: "manifest-create", name }, `Made <b>${esc(name)}</b>.`, () => S.lists.some((x) => !before.has(x.id)));
      const made = S.lists.find((x) => !before.has(x.id));
      if (made) { S.sel = made.id; draw(); }
      return;
    }
    if (d.find && l) {
      const parts = [...new Set(S.addText.split(/[\s,;]+/).filter(Boolean))].slice(0, 30);
      if (!parts.length) return;
      S.note = "Looking them up…"; draw();
      S.adding = await Promise.all(parts.map(async (t) => {
        const c = await findCharacter(t);
        if (!c) return { err: `${t}: no character found` };
        if (!/^\d+$/.test(c.key) || Number(c.key) >= 2 ** 32) return { err: `${c.name}: id ${c.key} can't go on a manifest` };
        if (l.members.some((m) => m.key === c.key)) return { err: `${c.name} is already on it` };
        return c;
      }));
      const keys = new Set();   // the same pilot typed twice (id and wallet) only once
      S.adding = S.adding.filter((c) => c.err || (!keys.has(c.key) && keys.add(c.key)));
      S.note = ""; return draw();
    }
    if (d.add && l) {
      const add = S.adding.filter((c) => !c.err);
      S.adding = []; S.addText = "";
      return act({ txAction: "manifest-add-characters", manifestId: l.id, characterIds: add.map((c) => Number(c.key)) },
        `Added ${add.map((c) => esc(c.name)).join(", ")} to <b>${esc(l.name)}</b>.`, () => add.every((c) => S.lists.find((x) => x.id === l.id)?.members.some((m) => m.key === c.key)));
    }
    if (d.rm) { S.confirm = { rm: d.rm }; return draw(); }
    if (d.rmYes && l) {
      const c = l.members.find((m) => m.key === d.rmYes);
      return act({ txAction: "manifest-remove-characters", manifestId: l.id, characterIds: [Number(d.rmYes)] },
        `Removed ${esc(c?.name || d.rmYes)} from <b>${esc(l.name)}</b>.`, () => !S.lists.find((x) => x.id === l.id)?.members.some((m) => m.key === d.rmYes));
    }
    if (d.as) { S.confirm = { as: d.as }; return draw(); }
    if (d.asYes && l) {
      const a = S.owned.find((x) => x.key === d.asYes);
      if (!a) return;
      return a.manifest === l.id
        ? act({ txAction: "manifest-detach", entityId: a.key }, `${esc(a.name)} no longer uses a manifest.`, () => !S.owned.find((x) => x.key === a.key)?.manifest)
        : act({ txAction: "manifest-attach", entityId: a.key, manifestId: l.id }, `${esc(a.name)} now uses <b>${esc(l.name)}</b>.`, () => S.owned.find((x) => x.key === a.key)?.manifest === l.id);
    }
  });

  try { if (await load()) draw(); }
  catch (e) { el.innerHTML = `<div class="c8">${head(`Couldn't read the chain just now (${esc(e.message || e)}). Open the tab again in a minute.`)}</div>`; }
}
