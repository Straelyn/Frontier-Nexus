// Notices strip under the hub's tabs: things that need you, in the page (no popups, no browser notifications).
// Outbid, auction ending while you're ahead, lot won and waiting for your claim, your shop sold, fuel low, storage
// unpowered (a shop or auction there can't hand anything over). Each has a Go button to its tab and a Dismiss
// (remembered in this browser); the strip shows the 3 most urgent and folds the rest.
// Chain path once our C8 package is live and a pilot is connected: c8MyBids + c8Auctions/c8ShipAuctions (bids),
// c8Listings Sold counts (shop), c8Entity grids of c8Owned (fuel, power). Until then: demo notices, tagged DEMO.
// Usage: mountNotices(el, { prefix, onGo: (tab) => ... })

import { DEMO, emptyPanel } from "./demo.js?v=390b5477";
import { C8 } from "./c8-config.js?v=390b5477";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const H = 3600e3, M = 60e3;
const RANK = { act: 0, warn: 1, info: 2 };
const LABEL = { act: "ACT NOW", warn: "HEADS UP", info: "FYI" };

function left(ms) {
  const s = Math.max(0, Math.floor((ms - Date.now()) / 1000));
  if (!s) return "now";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

// Fixed times for the demo, so a reload doesn't re-arm dismissed ones (ids stay the same).
function demoNotices() {
  const day0 = new Date(); day0.setMinutes(0, 0, 0);
  const t = day0.getTime();
  return [
    { id: "demo-outbid-alloys", level: "act", tab: "Auction", text: "Outbid on 500 Reinforced Alloys at QX4|707 · Trade Post: top bid is now 520 EVE (your 480 EVE is back in your wallet)." },
    { id: "demo-ending-lcc", level: "act", tab: "Auction", ends: t + 75 * M, text: "Large Cargo Container ×2 ends in {left}. You're ahead at 260 EVE." },
    { id: "demo-won-eu40", level: "act", tab: "Auction", text: "You won 3,000 EU-40 Fuel at Fuel Exchange. Dock there and claim it within 7 days, or your 1,180 EVE goes back to you." },
    { id: "demo-desk-approved", level: "act", tab: "Storage", text: "Ash Corvin approved 250 of your 300 Reinforced Alloys at QX4|707 · Vault (“250 for now, rest next week”). Dock there and collect within 7 days." },
    { id: "demo-desk-waiting", level: "info", tab: "Storage", text: "3 vault requests are waiting for an auditor at QX4|707 · Vault (shows for auditors only)." },
    { id: "demo-fuel-home", level: "warn", tab: "Nodes", text: "Home Repository: fuel bay at 6% (about 9 h left at the current draw)." },
    { id: "demo-power-shop", level: "warn", tab: "Nodes", text: "QX4|707 · Trade Post: the Shop stock slot is switched off. Listings there can't sell until it's back on." },
    { id: "demo-bo-filled", level: "info", tab: "Market", text: "Your buy order at Home Repository got 120 Thermal Composites (1,800 EVE paid from its escrow); 280 still wanted." },
    { id: "demo-sold-cw", level: "info", tab: "Market", text: "Your shop sold 1 lot of Carbon Weave ×100 for 1,400 EVE." },
  ];
}

export function mountNotices(el, { prefix: p, onGo } = {}) {
  const KEY = `hub:notices:${p}:gone`;
  let gone = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")), open = false;
  const list = DEMO ? demoNotices() : [], demo = !C8.ours.market;
  function render() {
    const live = list.filter((n) => !gone.has(n.id)).sort((a, b) => RANK[a.level] - RANK[b.level] || (a.ends || Infinity) - (b.ends || Infinity));
    const shown = open ? live : live.slice(0, 3);
    if (!live.length) {
      el.innerHTML = gone.size ? `<div class="nt-bar nt-empty"><span class="aa-dim">Nothing needs you.</span> <button data-restore>Show ${gone.size} dismissed</button></div>` : "";
      return;
    }
    el.innerHTML = `<div class="nt-bar">
      ${shown.map((n) => `<div class="nt nt-${n.level}"><span class="nt-tag">${LABEL[n.level]}</span>${demo ? `<span class="aa-demo">DEMO</span>` : ""}
        <span class="nt-text">${esc(n.text).replace("{left}", `<b data-ends="${n.ends}">${left(n.ends)}</b>`)}</span>
        <span class="nt-btns">${n.tab ? `<button data-go="${esc(n.tab)}">Go</button>` : ""}<button data-gone="${esc(n.id)}" title="Dismiss">Dismiss</button></span></div>`).join("")}
      ${live.length > 3 || gone.size ? `<div class="nt-more">${live.length > 3 ? `<button data-open>${open ? "Show fewer" : `${live.length - 3} more`}</button>` : ""}${gone.size ? `<button data-restore>Show ${gone.size} dismissed</button>` : ""}</div>` : ""}</div>`;
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.go) onGo?.(b.dataset.go);
    else if (b.dataset.gone) { gone.add(b.dataset.gone); localStorage.setItem(KEY, JSON.stringify([...gone])); render(); }
    else if (b.dataset.restore != null) { gone.clear(); localStorage.removeItem(KEY); render(); }
    else if (b.dataset.open != null) { open = !open; render(); }
  });
  render();
  const tick = setInterval(() => {
    if (!el.isConnected) { clearInterval(tick); return; }
    el.querySelectorAll("[data-ends]").forEach((x) => { x.textContent = left(+x.dataset.ends); });
  }, 15e3);
}
