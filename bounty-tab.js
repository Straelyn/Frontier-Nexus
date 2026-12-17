// Bounties tab for the hub mockups: the Bounty Board / Imperial Restitution Index (bounty/app/src/Bounty.tsx).
// Wanted (grouped by pilot, "Add to it"), Post a bounty, My bounties ("On your head" + yours with refunds),
// Claim (match your killmails against open bounties), Activity, and Board admin (share link, fee, minimum,
// pause, cancel early, hand over). Boards: pick one or open a new one.
// Rules as on the live board: EVE only; min bounty and fee set per board; 1-30 days; not on yourself or your tribe;
// a kill claims a bounty when it falls between posting and expiry; the poster can take it back 3 days after expiry.
// In Cycle 8 the claim reads the new killmails (record::KillmailCreated: pilots, loss type, system).
// Mock data in memory; buttons say what the real hub would sign.
// Usage: mountBounties(el, { prefix })

import { DEMO, emptyPanel } from "./demo.js?v=806e9521";
import * as LL from "./longlist.js?v=806e9521";
import { setCount } from "./tab-counts.js?v=806e9521";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const nb = (n) => `${n} ${n === 1 ? "bounty" : "bounties"}`;
const eve = (n) => `${(+n).toLocaleString(undefined, { maximumFractionDigits: 2 })} EVE`;
const D = 864e5, H = 36e5, GRACE = 3 * D;
const left = (ms) => { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
const ME = { id: 2112000001, name: "Nyra Vale", tribe: 98000500 };
const PILOTS = { 2112000001: ["Nyra Vale", 98000500], 2112000003: ["Ash Corvin", 98000500], 2112000666: ["Demo Pilot E", 98000777], 2112000201: ["Kerrigan Vex", 98000777], 2112000202: ["Oda Brand", 98000888], 2112000203: ["Rook Mallory", 98000888], 2112000102: ["Demo Pilot C", 98000111] };
const nm = (id) => PILOTS[id]?.[0] || `pilot ${id}`;

function demo() {
  const now = Date.now();
  const b = (id, target, poster, amount, created, days) => ({ id, target, poster, amount, created: now - created, expires: now - created + days * D });
  let bounties = [
    b("b1", 2112000666, 2112000003, 250, 2 * D, 5), b("b2", 2112000666, 2112000001, 100, 1 * D, 7),
    b("b3", 2112000201, 2112000102, 400, 3 * D, 14), b("b4", 2112000202, 2112000001, 150, 9 * D, 7),
    b("b5", 2112000001, 2112000203, 80, 1 * D, 10), b("b6", 2112000203, 2112000001, 60, 14 * D, 7),
  ];
  bounties = LL.many(bounties, 6, (x, i) => ({ ...x, id: `${x.id}-${i}`, target: i ? x.target + i * 1000 : x.target }));
  for (const x of bounties) if (!PILOTS[x.target]) PILOTS[x.target] = [`${nm(x.target - Math.floor((x.target % 10000) / 1000) * 1000)} ${Math.floor((x.target % 10000) / 1000)}`, 98000999];
  const kills = [
    { key: "k1", victim: 2112000666, ts: now - 5 * H, where: "QX4|707", loss: "SHIP" },
    { key: "k2", victim: 2112000202, ts: now - 10 * D, where: "TJ2|909", loss: "SHIP" },
    { key: "k3", victim: 2112000201, ts: now - 2 * H, where: "E.ZQX.7K2", loss: "STRUCTURE" },
  ];
  const activity = [
    { ts: now - 1 * D, text: `${nm(2112000001)} posted <b>${eve(100)}</b> on ${nm(2112000666)}` },
    { ts: now - 2 * D, text: `${nm(2112000003)} posted <b>${eve(250)}</b> on ${nm(2112000666)}` },
    { ts: now - 4 * D, text: `${nm(2112000003)} collected <b>${eve(300)}</b> for killing ${nm(2112000202)}` },
    { ts: now - 6 * D, text: `${nm(2112000102)} took back <b>${eve(50)}</b> (bounty on ${nm(2112000201)})` },
  ];
  return { boards: [{ id: "0x506b…1d1f", name: "Main board", mine: true, paused: false, fee: 5, min: 50 }, { id: "0x77c2…a90e", name: "Allied board", mine: false, paused: false, fee: 2, min: 25 }], bounties, kills, activity };
}

/** "showinfo:1376//2112000101", a bare id or a known name -> id. */
function parsePilot(text) {
  const m = text.match(/showinfo:\d+\/\/(\d+)/) ?? text.match(/\b(\d{6,10})\b/);
  if (m) return Number(m[1]);
  const hit = Object.entries(PILOTS).find(([, [n]]) => n.toLowerCase() === text.trim().toLowerCase());
  return hit ? Number(hit[0]) : null;
}

/** Tab count: pilots with a live bounty on their head. */
const wantedCount = (list) => new Set(list.filter((b) => b.expires > Date.now()).map((b) => b.target)).size;
export const bountyCount = () => (DEMO ? wantedCount(demo().bounties) : 0);

export function mountBounties(el, { prefix: p } = {}) {
  if (!DEMO) return emptyPanel(el, "The bounty board isn't on the Cycle 8 chain yet. It comes back once it's rebuilt for Cycle 8.");
  const S = demo();
  let board = S.boards[0], tab = "wanted", open = "", note = "", form = { target: "", amount: "", days: "7" }, matches = null, confirm = "", handTo = "", opening = false;
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const now = () => Date.now();
  const active = () => S.bounties.filter((b) => b.expires > now());

  function wanted() {
    const groups = new Map();
    for (const b of S.bounties) { if (b.expires + GRACE < now()) continue; const g = groups.get(b.target) || { target: b.target, list: [], total: 0, active: 0 }; g.list.push(b); g.total += b.amount; if (b.expires > now()) g.active++; groups.set(b.target, g); }
    const list = [...groups.values()].filter((g) => g.active).sort((a, b) => b.total - a.total);
    return LL.list(`bt:${p}:wanted`, list, { empty: "No bounties yet. Post the first one.", textOf: (g) => nm(g.target), placeholder: "Find a pilot",
      row: (g) => `<div class="bt-row"><button class="bt-target" data-open="${g.target}"><b>${esc(nm(g.target))}</b> <span class="aa-dim">${nb(g.active)} active${g.list.length > g.active ? ` · ${g.list.length - g.active} expired, still claimable for earlier kills` : ""}</span></button>
        <span class="bt-sum">${eve(g.total)}</span><button data-addto="${g.target}">Add to it</button></div>
        ${open === String(g.target) ? `<div class="bt-sub">${g.list.map((b) => `<div class="c8-line"><span>${eve(b.amount)} from ${esc(nm(b.poster))}</span><span class="aa-dim">${b.expires > now() ? `expires in ${left(b.expires - now())}` : `expired ${left(now() - b.expires)} ago`}</span></div>`).join("")}</div>` : ""}` });
  }

  function post() {
    return `<div class="c8-sell"><div class="aa-dim">Whoever destroys their ship collects it, checked against the game's own killmail. The board takes ${board.fee}% from the payout. Minimum ${eve(board.min)}. Not on yourself or your own tribe. If nobody collects, you can take it back 3 days after it expires (the delay allows for late killmails).</div>
      <div class="c8-row"><label>Target <input class="bt-in" data-f="target" value="${esc(form.target)}" placeholder="paste their chat link or character id" size="30"></label></div>
      <div class="c8-row"><label>Amount (EVE) <input class="bt-in" data-f="amount" value="${esc(form.amount || board.min)}" inputmode="decimal" size="8"></label>
        <span class="aa-dim">Lasts</span>${["1", "3", "7", "14", "30"].map((d) => `<button data-days="${d}" class="${form.days === d ? "on" : ""}">${d} day${d === "1" ? "" : "s"}</button>`).join("")}</div>
      <div><button class="primary" data-post="1">Post bounty</button></div></div>`;
  }

  function mine() {
    const onMe = active().filter((b) => b.target === ME.id), posted = S.bounties.filter((b) => b.poster === ME.id);
    return `${onMe.length ? `<div class="bt-head bad"><b>On your head</b> ${eve(onMe.reduce((n, b) => n + b.amount, 0))} in ${nb(onMe.length)}</div>` : ""}
      <h4 class="tu-h">Bounties you posted</h4>
      ${LL.list(`bt:${p}:mine`, posted, { empty: "You haven't posted any open bounties.", row: (b) => {
        const refundAt = b.expires + GRACE, can = now() >= refundAt;
        return `<div class="bt-row"><span><b>${eve(b.amount)}</b> on ${esc(nm(b.target))}</span>
          <span class="aa-dim">${b.expires > now() ? `active · expires in ${left(b.expires - now())}` : can ? "expired · you can take it back" : `expired · can be refunded in ${left(refundAt - now())} (until then a late killmail can still claim it; to cancel sooner, ask the board admin)`}</span>
          <button data-refund="${b.id}" ${can ? "" : "disabled"}>Refund</button></div>`; } })}`;
  }

  function claim() {
    return `<div class="aa-dim">Looks through the recent killmails for yours that match an open bounty: your kill of their ship, between when it was posted and when it expired.</div>
      <div class="c8-row"><button class="primary" data-scan="1">Find my kills</button></div>
      ${matches === null ? "" : matches.length ? matches.map((m) => `<div class="bt-row"><span>You destroyed <b>${esc(nm(m.kill.victim))}</b>'s ship at ${esc(m.kill.where)} <span class="aa-dim">${left(now() - m.kill.ts)} ago</span></span>
          <span class="bt-sum">${eve(m.b.amount * (1 - board.fee / 100))}</span><button class="primary" data-claim="${m.b.id}">Claim</button></div>`).join("")
        : `<div class="aa-dim">No qualifying kills found. If you just made the kill, wait a minute for the killmail and try again.</div>`}`;
  }

  function admin() {
    const link = `${location.origin}${location.pathname}?board=${board.id}`;
    return `<div class="c8-row"><span class="aa-dim">Share link</span><code class="bt-link">${esc(link)}</code><button data-copy="${esc(link)}">Copy link</button></div>
      <div class="c8-row"><label>Fee (% of each payout, 0–10) <input class="bt-in" data-f="fee" value="${board.fee}" size="4"></label><button data-save="fee">Save fee</button></div>
      <div class="c8-row"><label>Minimum bounty (EVE) <input class="bt-in" data-f="min" value="${board.min}" size="6"></label><button data-save="min">Save minimum</button></div>
      <div class="c8-row"><button data-pause="1">${board.paused ? "Reopen the board" : "Pause the board"}</button></div>
      <h4 class="tu-h">Cancel a bounty early</h4>
      <div class="aa-dim">Only you can do this. The whole amount goes back to whoever posted it, no fee. It works even while the board is paused.</div>
      ${LL.list(`bt:${p}:cancel`, active(), { empty: "No open bounties.", textOf: (b) => `${nm(b.target)} ${nm(b.poster)}`, placeholder: "Find a pilot", row: (b) => `<div class="bt-row"><span><b>${eve(b.amount)}</b> on ${esc(nm(b.target))} <span class="aa-dim">posted by ${esc(nm(b.poster))}</span></span>
        ${confirm === b.id ? `<span>Send it back to ${esc(nm(b.poster))}?</span><button class="primary" data-cancel="${b.id}">Yes, cancel it</button><button data-ask="">No</button>` : `<button data-ask="${b.id}">Cancel</button>`}</div>` })}
      <h4 class="tu-h">Hand the board to another wallet</h4>
      <div class="c8-row"><input class="bt-in" data-f="to" value="${esc(handTo)}" placeholder="wallet address 0x…" size="34"><button data-hand="1">Hand over</button></div>`;
  }

  function render() {
    setCount("Bounties", "wanted", wantedCount(S.bounties));
    const body = { wanted, post, mine, claim, activity: () => LL.list(`bt:${p}:act`, S.activity, { empty: "Nothing has happened on this board yet.", row: (a) => `<div class="c8-line"><span class="aa-dim">${left(now() - a.ts)} ago</span> <span>${a.text}</span></div>` }), admin }[tab]();
    const tabs = [["wanted", "Wanted"], ["post", "Post a bounty"], ["mine", "My bounties"], ["claim", "Claim"], ["activity", "Activity"], ...(board.mine ? [["admin", "Board admin"]] : [])];
    el.innerHTML = `<div class="c8 bt"><div class="c8-head"><span class="aa-demo">DEMO</span> Put EVE on a pilot's head; whoever kills them claims it, checked against the game's own killmail.</div>
      <div class="c8-row"><span class="aa-dim">Board</span>${S.boards.map((b) => `<button data-board="${b.id}" class="${b === board ? "on" : ""}">${esc(b.name)} <span class="aa-dim">${b.paused ? "paused" : "open"} · fee ${b.fee}% · min ${eve(b.min)}</span></button>`).join("")}
        <button data-newboard="1">Open a new board</button></div>
      ${opening ? `<div class="c8-row bt-sub"><span>You become its admin and collect its fee. Anyone with its link can post and claim.</span><button class="primary" data-opened="1">Open it</button><button data-newboard="">Cancel</button></div>` : ""}
      ${board.paused ? `<div class="nd-alert"><span>This board is paused: no new bounties or claims. Refunds still work.</span></div>` : ""}
      <div class="c8-row bt-tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${t}${k === "wanted" ? ` (${new Set(active().map((b) => b.target)).size})` : ""}</button>`).join("")}</div>
      ${note ? `<div class="nd-note">${note}</div>` : ""}${body}</div>`;
  }

  LL.bind(el, render);
  el.addEventListener("input", (e) => { const f = e.target.dataset?.f; if (!f) return; if (f === "to") handTo = e.target.value; else if (f in form) form[f] = e.target.value; });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    note = "";
    if (d.tab) { tab = d.tab; matches = tab === "claim" ? matches : null; }
    else if (d.board) { board = S.boards.find((x) => x.id === d.board); if (tab === "admin" && !board.mine) tab = "wanted"; }
    else if (d.newboard !== undefined) opening = !!d.newboard;
    else if (d.opened) { const nb2 = { id: `0x${Math.random().toString(16).slice(2, 6)}…new`, name: `Board ${S.boards.length + 1}`, mine: true, paused: false, fee: 5, min: 50 }; S.boards.push(nb2); board = nb2; opening = false; tab = "admin"; note = "Mockup: board opened; you're its admin. Share its link so others can post and claim."; }
    else if (d.open) open = open === d.open ? "" : d.open;
    else if (d.addto) { tab = "post"; form.target = nm(+d.addto); }
    else if (d.days) form.days = d.days;
    else if (d.post) {
      const t = parsePilot(form.target), amt = parseFloat(form.amount || board.min);
      if (board.paused) note = "This board is paused.";
      else if (!t) note = "Paste their chat link or character id.";
      else if (t === ME.id) note = "Not on yourself.";
      else if (PILOTS[t]?.[1] === ME.tribe) note = "Not on your own tribe.";
      else if (!(amt >= board.min)) note = `The minimum is ${eve(board.min)}.`;
      else { S.bounties.push({ id: `b${Date.now()}`, target: t, poster: ME.id, amount: amt, created: now(), expires: now() + +form.days * D }); S.activity.unshift({ ts: now(), text: `${nm(ME.id)} posted <b>${eve(amt)}</b> on ${esc(nm(t))}` });
        note = `Mockup: ${eve(amt)} posted on ${esc(nm(t))} for ${plural(+form.days, "day")}; the EVE waits in the board until someone claims it.`; form = { target: "", amount: "", days: form.days }; tab = "wanted"; }
    }
    else if (d.refund) { const x = S.bounties.find((y) => y.id === d.refund); S.bounties = S.bounties.filter((y) => y !== x); S.activity.unshift({ ts: now(), text: `${nm(ME.id)} took back <b>${eve(x.amount)}</b> (bounty on ${esc(nm(x.target))})` }); note = `Mockup: ${eve(x.amount)} back in your wallet.`; }
    else if (d.scan) matches = S.kills.filter((k) => k.loss === "SHIP").flatMap((k) => S.bounties.filter((x) => x.target === k.victim && k.ts >= x.created && k.ts <= x.expires).map((x) => ({ kill: k, b: x })));
    else if (d.claim) { const m = matches.find((x) => x.b.id === d.claim); S.bounties = S.bounties.filter((y) => y !== m.b); matches = matches.filter((x) => x !== m);
      S.activity.unshift({ ts: now(), text: `${nm(ME.id)} collected <b>${eve(m.b.amount * (1 - board.fee / 100))}</b> for killing ${esc(nm(m.b.target))}` });
      note = `Mockup: claimed with the killmail; ${eve(m.b.amount * (1 - board.fee / 100))} to you, ${eve(m.b.amount * board.fee / 100)} board fee, paid straight to the board admin.`; }
    else if (d.copy) { navigator.clipboard?.writeText(d.copy).then(() => { note = "Link copied."; render(); }, () => {}); return; }
    else if (d.save === "fee") { const v = parseFloat(el.querySelector('[data-f="fee"]').value); if (v >= 0 && v <= 10) { board.fee = v; note = `Mockup: fee set to ${v}%.`; } else note = "The fee is 0 to 10%."; }
    else if (d.save === "min") { const v = parseFloat(el.querySelector('[data-f="min"]').value); if (v > 0) { board.min = v; note = `Mockup: minimum set to ${eve(v)}.`; } else note = "The minimum must be above 0."; }
    else if (d.pause) { board.paused = !board.paused; note = board.paused ? "Mockup: board paused. Refunds still work." : "Mockup: board reopened."; }
    else if (d.ask !== undefined) confirm = d.ask;
    else if (d.cancel) { const x = S.bounties.find((y) => y.id === d.cancel); S.bounties = S.bounties.filter((y) => y !== x); confirm = ""; note = `Mockup: cancelled. ${eve(x.amount)} went back to ${esc(nm(x.poster))}.`; }
    else if (d.hand) note = /^0x[0-9a-f]{64}$/i.test(handTo.trim()) ? "Mockup: the board's admin key goes to that wallet; you lose admin here." : "Paste a full wallet address (0x and 64 characters).";
    else return;
    render();
  });
  render();
}
