// The numbers on the hubs' tab buttons, from the same data the tab's panels show (demo data until our package is
// published; the market and auction counts read the chain once it is).
//   Storage: item stacks in the armory slots you can take from · Market: shop listings in stock + open buy orders
//   Projects: open projects · Auction: live auctions + service lots taking bids · Turrets / Toll gates: yours
//   Nodes: network nodes · Bounties: pilots with a live bounty on their head
// A tab's number can be the sum of parts (Auction = auctions + service lots). They stay current without a page reload:
//   - each panel calls setCount(tab, part, n) when it redraws, so the badge follows what you just did;
//   - the chain parts are read again every minute once our package is published (nothing to re-read in the demo).
// Usage: loadCounts(); countOf("Storage"); addEventListener("tabcounts", renderTabs)

import { C8 } from "./c8-config.js?v=9dc70fd1";

const PARTS = {};   // tab -> { part: n }
const EVENT = "tabcounts";

/** A panel's own count, as it now shows it. Redraws the tab bar only when the number changed. */
export function setCount(tab, part, n) {
  const t = (PARTS[tab] ||= {});
  if (t[part] === n) return;
  t[part] = n;
  window.dispatchEvent(new Event(EVENT));
}

/** The number for a tab button ("" if there's none). */
export const countOf = (tab) => (PARTS[tab] ? Object.values(PARTS[tab]).reduce((a, b) => a + b, 0) || "" : "");

let loaded = false;
async function readAll() {
  // imported here, not at the top: the panels import setCount from this file
  const [P, M, J, S, T, L, B, N] = await Promise.all(["./c8-panels.js?v=9dc70fd1", "./c8-market.js?v=9dc70fd1", "./c8-projects.js?v=9dc70fd1", "./c8-service.js?v=9dc70fd1",
    "./turret-tab.js?v=9dc70fd1", "./toll-tab.js?v=9dc70fd1", "./bounty-tab.js?v=9dc70fd1", "./nodes-tab.js?v=9dc70fd1"].map((f) => import(f).catch(() => null)));   // a hub may not ship every tab (toll gates: NEXUS only)
  const [shops, orders, auctions] = await Promise.all([M.shopCount().catch(() => 0), M.orderCount().catch(() => 0), M.auctionCount().catch(() => 0)]);
  const first = !loaded;
  loaded = true;
  // chain parts every time; the demo parts only the first time (after that the panels keep them)
  setCount("Market", "shops", shops); setCount("Market", "orders", orders); setCount("Auction", "auctions", auctions);
  if (!first) return;
  if (P) setCount("Storage", "armory", P.armoryCount()); if (J) setCount("Projects", "projects", J.projectCount()); if (S) setCount("Auction", "service", S.serviceCount());
  if (T) setCount("Turrets", "turrets", T.turretCount()); if (L) setCount("Toll gates", "gates", L.tollCount()); if (N) setCount("Nodes", "nodes", N.nodeCount());
  if (B) setCount("Bounties", "wanted", B.bountyCount());
}

/** Fill every count once, then keep the chain ones fresh. */
export function loadCounts() {
  readAll();
  if (C8.ours.market) setInterval(() => { if (!document.hidden) readAll(); }, 60e3);
}
