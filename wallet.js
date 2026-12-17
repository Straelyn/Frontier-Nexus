// Real wallet connect for the hubs (Sui wallet standard, e.g. EVE Vault in the game's browser). The hub only reads
// the address, to show your own ships and assets; nothing here signs anything. Your pilot's name is shown, never the
// wallet. The last wallet you used is remembered and reconnected quietly next time.
// Rules: no dropdowns or popups: picking a wallet is a row of buttons in the header.
// Usage: mountWallet(el, { prefix }); walletAddress(); onWallet(fn) (called on connect and disconnect)
import { c8Pilot } from "./c8-read.js?v=9dc70fd1";

const KEY = "hub:wallet";
const S = { wallets: [], wallet: null, acct: null, name: "", picking: false, msg: "" };
const subs = new Set();
let P = null;   // the wallet-standard bundle shared with the Freight tab, loaded on first use
const lib = async () => (P ||= await import("./vendor/pelusium-live.js?v=9dc70fd1"));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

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
      el.innerHTML = `${S.msg ? `<span>${esc(S.msg)}</span>` : ""}<button data-w-on>Connect</button>`;
    }
  }
  async function find() {
    const { getWallets } = await lib();
    const reg = getWallets(), pick = () => { S.wallets = reg.get().filter((w) => w.features["standard:connect"] && (w.chains || []).some((c) => c.startsWith("sui:"))); };
    pick();
    if (!S.listening) { S.listening = true; reg.on("register", () => { pick(); if (S.picking) draw(); const last = localStorage.getItem(KEY), w = !S.acct && S.wallets.find((x) => x.name === last); if (w) use(w, true); }); }
  }
  async function use(w, silent) {
    try {
      const r = await w.features["standard:connect"].connect(silent ? { silent: true } : undefined);
      const acct = (r?.accounts || w.accounts || [])[0];
      if (!acct) { if (!silent) { S.msg = "The wallet shared no account."; } return draw(); }
      S.wallet = w; S.acct = acct; S.picking = false; S.msg = "";
      localStorage.setItem(KEY, w.name);
      draw();
      S.name = (await c8Pilot(acct.address).catch(() => null))?.name || "";
      draw();
      subs.forEach((f) => f(acct.address));
    } catch (e) { if (!silent) { S.msg = `Didn't connect: ${e.message || e}`; S.picking = false; draw(); } }
  }
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.wOn != null) { S.picking = true; S.msg = ""; await find(); draw(); if (S.wallets.length === 1) use(S.wallets[0]); }
    else if (b.dataset.wPick != null) use(S.wallets[+b.dataset.wPick]);
    else if (b.dataset.wCancel != null) { S.picking = false; draw(); }
    else if (b.dataset.wOff != null) {
      try { await S.wallet?.features["standard:disconnect"]?.disconnect(); } catch { /* the wallet may not support it */ }
      localStorage.removeItem(KEY);
      S.wallet = S.acct = null; S.name = "";
      draw();
      subs.forEach((f) => f(""));
    }
  });
  draw();
  // quiet reconnect to the wallet used last time (no prompt; if the wallet wants one, the pilot presses Connect)
  const last = localStorage.getItem(KEY);
  if (last && !S.acct) find().then(() => { const w = S.wallets.find((x) => x.name === last); if (w) use(w, true); }).catch(() => {});
}
