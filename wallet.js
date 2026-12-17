// Real wallet connect for the hubs (Sui wallet standard, e.g. EVE Vault in the game's browser). The hub only reads
// the address, to show your own ships and assets; nothing here signs anything. Your pilot's name is shown, never the
// wallet. The last wallet you used is remembered and reconnected quietly next time.
// Rules: no dropdowns or popups: picking a wallet is a row of buttons in the header.
// Usage: mountWallet(el, { prefix }); walletAddress(); onWallet(fn) (called on connect and disconnect)
import { c8Pilot } from "./c8-read.js?v=aaa64567";

const KEY = "hub:wallet";
const S = { wallets: [], wallet: null, acct: null, name: "", picking: false, msg: "" };
const subs = new Set();
let P = null;   // the wallet-standard bundle shared with the Freight tab, loaded on first use
const lib = async () => (P ||= await import("./vendor/pelusium-live.js?v=aaa64567"));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

// Connect log: each step is saved, so if the game greys the window mid-connect, the next open shows how far it got.
const LOG = "hub:walletlog";
const logs = () => { try { return JSON.parse(localStorage.getItem(LOG)) || []; } catch { return []; } };
function log(t) { const l = [...logs(), `${new Date().toLocaleTimeString([], { hour12: false })} ${t}`].slice(-12); localStorage.setItem(LOG, JSON.stringify(l)); testDraw(); }
// ?wallettest: a box at the bottom that lists the game's wallets WITHOUT connecting, then connects only when asked,
// pausing 2 s after each step so the step is saved even if the window freezes right after.
const TEST = (() => { try { return new URLSearchParams(location.search).has("wallettest") || /wallet-test\.html$/.test(location.pathname); } catch { return false; } })();
// In the game, the dApp tab is a frame on CCP's base dApp, and the game's wallet freezes the window (grey) when a page
// in that frame asks it to connect (seen 2026-12-17, every way of asking). So in game the hub never asks; the test page still can.
const IN_GAME = (() => { try { return window.top !== window && (/evefrontier\.com/.test(document.referrer) || new URLSearchParams(location.search).has("itemId")); } catch { return true; } })();
const GAME_NOTE = "In the game, the wallet freezes this window when a dApp asks it to connect (a game bug). Your ship still shows on the Assets tab. To connect, open this hub in a normal browser with EVE Vault.";
const pause = () => (TEST ? new Promise((ok) => setTimeout(ok, 2000)) : Promise.resolve());
let testBox = null, testExtra = "";
function testDraw() {
  if (!TEST || !testBox) return;
  testBox.querySelector("pre").textContent = `page: ${location.href}\n${testExtra}\n--- saved log (also kept from the last try) ---\n${logs().join("\n") || "(empty)"}`;
}
const timeout = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what}: no answer after ${ms / 1000} s`)), ms))]);

addEventListener("error", (e) => { if (logs().length) log(`page error: ${e.message}`); });
addEventListener("unhandledrejection", (e) => { if (logs().length) log(`page error: ${e.reason?.message || e.reason}`); });

if (TEST) {   // does the page get replaced or hidden during a connect?
  addEventListener("pagehide", () => log("page is being closed or replaced"));
  addEventListener("beforeunload", () => log("page is about to unload"));
  document.addEventListener("visibilitychange", () => log(`page ${document.visibilityState}`));
  addEventListener("blur", () => log("window lost focus"));
}

export const walletAddress = () => S.acct?.address || "";
export const onWallet = (fn) => { subs.add(fn); return () => subs.delete(fn); };

export function mountWallet(el, { prefix: p = "nx" } = {}) {
  function draw() {
    if (S.acct) {
      el.innerHTML = `<span title="${esc(S.acct.address)}">${esc(S.name || short(S.acct.address))}</span><button data-w-off>Disconnect</button>`;
    } else if (S.picking) {
      el.innerHTML = S.wallets.length
        ? `${S.wallets.map((w, i) => `<button data-w-pick="${i}">${esc(w.name)}</button>`).join("")}<button data-w-cancel>Cancel</button>`
        : `<span>No wallet found. Open the hub in the game, or install EVE Vault.</span><button data-w-cancel>OK</button>`;
    } else {
      const l = logs(), done = /connected as|disconnected/.test(l[l.length - 1] || "");
      el.innerHTML = `${S.msg ? `<span style="max-width:360px;white-space:normal;line-height:1.35">${esc(S.msg)}</span>` : ""}${!S.msg && l.length && !done && (!IN_GAME || TEST) ? `<details class="w-log"><summary>Last connect stopped: ${esc(l[l.length - 1])}</summary><pre style="white-space:pre-wrap;font-size:11px;max-width:420px">${esc(l.join("\n"))}</pre></details>` : ""}<button data-w-on>Connect</button>`;
    }
  }
  async function find() {
    log("loading the wallet library");
    await pause();
    const { getWallets } = await timeout(lib(), 20000, "wallet library");
    const reg = getWallets(), pick = () => { S.wallets = reg.get().filter((w) => w.features["standard:connect"] && (w.chains || []).some((c) => c.startsWith("sui:"))); };
    pick();
    log(`found ${S.wallets.length} wallet(s): ${S.wallets.map((w) => `${w.name} [${(w.chains || []).join(",")}]`).join("; ") || "none"}`);
    if (!S.listening) { S.listening = true; reg.on("register", () => { pick(); if (S.picking) draw(); const last = localStorage.getItem(KEY), w = !S.acct && S.wallets.find((x) => x.name === last); if (w) use(w, true); }); }
  }
  async function use(w, silent, loud = false) {
    try {
      log(`${silent ? "quiet reconnect" : "asking"} ${w.name} to connect`);
      await pause();
      const r = await timeout(w.features["standard:connect"].connect(silent ? { silent: true } : undefined), silent ? 10000 : 60000, `${w.name} connect`);
      const acct = (r?.accounts || w.accounts || [])[0];
      log(acct ? `account ${short(acct.address)}` : "the wallet shared no account");
      if (!acct) { if (!silent) { S.msg = "The wallet shared no account."; } return draw(); }
      S.wallet = w; S.acct = acct; S.picking = false; S.msg = "";
      localStorage.setItem(KEY, w.name);
      draw();
      S.name = (await c8Pilot(acct.address).catch(() => null))?.name || "";
      draw();
      log(`connected as ${S.name || short(acct.address)}`);
      subs.forEach((f) => f(acct.address));
    } catch (e) { log(`error: ${e.message || e}`); if (!silent || loud) { S.msg = `Didn't connect: ${e.message || e}`; S.picking = false; draw(); } }
  }
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.wOn != null && IN_GAME && !TEST) { S.msg = GAME_NOTE; return draw(); }
    if (b.dataset.wOn != null) { localStorage.removeItem(LOG); S.picking = true; S.msg = ""; try { await find(); } catch (err) { log(`error: ${err.message || err}`); S.picking = false; S.msg = String(err.message || err); return draw(); } draw(); if (S.wallets.length === 1) use(S.wallets[0]); }
    else if (b.dataset.wPick != null) use(S.wallets[+b.dataset.wPick]);
    else if (b.dataset.wCancel != null) { S.picking = false; draw(); }
    else if (b.dataset.wOff != null) {
      try { await S.wallet?.features["standard:disconnect"]?.disconnect(); } catch { /* the wallet may not support it */ }
      localStorage.removeItem(KEY); log("disconnected");
      S.wallet = S.acct = null; S.name = "";
      draw();
      subs.forEach((f) => f(""));
    }
  });
  draw();
  if (TEST && !testBox) {
    testBox = document.createElement("div");
    testBox.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#000d;border:1px solid #888;padding:8px;font:12px monospace;color:#ddd;max-height:45vh;overflow:auto";
    testBox.innerHTML = `<b>Wallet test</b> <button data-t="list">1. List wallets (no connect)</button> <button data-t="go">2. Try connect</button> <button data-t="silent">3. Quiet connect</button> <button data-t="onload">4. Connect on next open</button><pre style="white-space:pre-wrap;margin:6px 0 0"></pre>`;
    document.body.append(testBox);
    testBox.addEventListener("click", async (e) => {
      const t = e.target.closest("[data-t]")?.dataset.t;
      if (t === "list") {
        try { await find(); } catch (err) { log(`error: ${err.message || err}`); }
        let top = "unknown"; try { top = window.top === window ? "no (top window)" : `yes, inside ${document.referrer || "a frame"}`; } catch { top = "yes (cross-site frame)"; }
        testExtra = `in a frame: ${top}\nwallets offered to this page: ${S.wallets.length}\n` + S.wallets.map((w) => `- ${w.name} v${w.version}\n  chains: ${(w.chains || []).join(", ")}\n  features: ${Object.keys(w.features).join(", ")}\n  accounts already shared: ${(w.accounts || []).length}`).join("\n");
        testDraw();
      } else if (t === "silent") {
        if (!S.wallets.length) { testExtra += "\n(press 1 first)"; return testDraw(); }
        use(S.wallets[0], true, true);
      } else if (t === "onload") {
        localStorage.setItem("hub:wallettest:onload", "1"); log("set: connect as soon as the page opens next time (close and reopen now)");
      } else if (t === "go") {
        if (!S.wallets.length) { testExtra += "\n(press 1 first)"; return testDraw(); }
        use(S.wallets[0]);
      }
    });
    testDraw();
    if (localStorage.getItem("hub:wallettest:onload")) {   // like CCP's autoConnect: connect on load, no click
      localStorage.removeItem("hub:wallettest:onload");
      log("page opened: connecting on load, no click");
      find().then(() => S.wallets[0] && use(S.wallets[0])).catch((err) => log(`error: ${err.message || err}`));
    }
  }
  // quiet reconnect to the wallet used last time (no prompt; if the wallet wants one, the pilot presses Connect)
  const last = localStorage.getItem(KEY);
  if (last && !S.acct && !IN_GAME) find().then(() => { const w = S.wallets.find((x) => x.name === last); if (w) use(w, true); }).catch(() => {});
}

/** Whether the connected wallet can send CCP-sponsored actions (EVE Vault and the game's wallet can). */
export const canSponsor = () => !!S.wallet?.features["evefrontier:sponsoredTransaction"]?.signSponsoredTransaction;
export const inGame = () => IN_GAME;
/** Send one CCP-sponsored action (CCP pays the gas): manifest create / add / remove / attach / detach, metadata, power.
 *  input as in @evefrontier/wallet-core SponsoredTransactionInput, e.g. { txAction: "manifest-create", name }. */
export async function sponsored(input) {
  const f = S.wallet?.features["evefrontier:sponsoredTransaction"];
  if (!S.acct) throw new Error("connect your wallet first");
  if (!f?.signSponsoredTransaction) throw new Error("this wallet can't send sponsored actions (EVE Vault can)");
  const r = await f.signSponsoredTransaction(input);
  if (r?.executionStatus && r.executionStatus !== "success") throw new Error(r.executionErrorMessage || r.executionStatus);
  return r;
}
