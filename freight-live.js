// Freight tab, live part: post a real haul on Pelusium (C7, Stillness / Sui testnet) and cancel your open ones.
// Flow: connect wallet → your Character and storage units read from chain → Pelusium intent (wallet proof, not a
// transaction) → OUR check of the job Pelusium's server built against what you asked for → chain simulation →
// you sign create_haul_job → second proof confirms it and Pelusium gives the flight number.
// The transaction is built here from the live contract's own signature (read from chain), not with the SDK's
// builder: @pelusium/sdk 0.1.4 sends 13 arguments, live C7 create_haul_job takes 12 (checked 2026-12-09).
// Rules: no dropdowns or popups (button rows + inline confirms); character names over wallets; nothing signs
// without the user pressing Sign in their own wallet.
// Usage: mountFreightLive(el, { prefix, names, icon }) — el is emptied and owned by this module.
import { seg } from "./seg.js?v=ef736e09";

const API = "https://api.pelusium.world";
const GQL = "https://graphql.testnet.sui.io/graphql";
const CHAIN = "sui:testnet";
const WORLD = "0x7be18d6294e533bedd9a5d70a96ce8d9d4b87a7c74188ba65d3fe966bbed9d92";   // C7 world (Stillness)
// Pelusium C7, read on chain 2026-12-09: UpgradeCap 0x6254…4aa9 at version 1, so these are the live ids.
const KNOWN = {
  pkg: "0x4ea02c65db1296557a940532a68f964029f2c1c1271df8077e0f527c1ae43c57",
  pc: "0x8cedae4b7b7f54abfddb534b8acde69e4efa5c2a3a3a8ee4eca44ec50000d3ee",
  hc: "0xc47cd6d4cdaeb610a40193e6d9921a4616916cfd52b34c2b5fbdcc3c2c39055c",
};
const MAX_FEE = 10_000_000n;   // refuse a posting fee above 0.01 SUI (live: 0.001)
const QUICK = [[84210, "Carbon Weave"], [84182, "Reinforced Alloys"], [88561, "Thermal Composites"]];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—");
const norm = (a) => (a ? "0x" + a.toLowerCase().replace(/^0x/, "").padStart(64, "0") : a);
const sui = (mist) => (Number(mist) / 1e9).toLocaleString(undefined, { maximumFractionDigits: 4 });
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };

async function gql(query, variables = {}) {
  const r = await fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, variables }) }).then((x) => x.json());
  if (r.errors?.length) throw new Error(r.errors[0].message);
  return r.data;
}

let P = null;   // the bundle, loaded on first use (330 KB)
const lib = async () => (P ||= await import("./vendor/pelusium-live.js?v=ef736e09"));

// One state object for the page's life: the Freight tab re-renders, this survives it.
const S = { wallets: [], wallet: null, acct: null, charId: null, charName: "", units: [], mine: [],
  pickup: "", dropoff: "", typeId: "84210", qty: "1", freight: "0.01", sla: "24", courierMode: "open", courier: "",
  msg: "", busy: false, pending: null, result: null, confirmCancel: "" };

export async function mountFreightLive(el, { prefix: p, names = {}, icon }) {
  const chip = (cls, t) => `<span class="${p}-chip ${cls}">${t}</span>`;
  const stars = await fetch("data/stars.json?v=ef736e09").then((r) => r.json()).catch(() => ({ ids: [] }));
  const starIds = new Set(stars.ids);
  const sysNames = ls.get("starmap:names", {});   // names saved on the Map tab, { id: name }
  const sysLabel = (id) => (id ? `${sysNames[id] || "system"} · ${id}` : "not set");
  const unitSys = (u) => ls.get("freight:sys", {})[u] || "";
  const setUnitSys = (u, id) => { const m = ls.get("freight:sys", {}); m[u] = id; ls.set("freight:sys", m); };
  let sysQuery = { pickup: "", dropoff: "" };

  const say = (m) => { S.msg = m; draw(); };

  // ---------- wallet ----------
  async function findWallets() {
    const { getWallets } = await lib();
    const reg = getWallets(), pick = () => { S.wallets = reg.get().filter((w) => w.features["standard:connect"] && (w.chains || []).some((c) => c.startsWith("sui:"))); };
    pick();
    if (!S.listening) { S.listening = true; reg.on("register", () => { pick(); if (!S.wallet && el.isConnected) draw(); }); }
    draw();
  }
  async function connect(i) {
    const w = S.wallets[i];
    try {
      await w.features["standard:connect"].connect();
      S.wallet = w; S.acct = w.accounts[0] || null;
      if (!S.acct) return say("The wallet connected but shared no account.");
      await loadMe();
    } catch (e) { say(`Wallet didn't connect: ${esc(e.message || e)}`); }
  }
  async function loadMe() {
    S.msg = "Reading your character and units from chain…"; draw();
    const me = S.acct.address;
    const d = await gql(`query($o:SuiAddress!,$t:String!){address(address:$o){objects(first:5,filter:{type:$t}){nodes{contents{json}}}}}`, { o: me, t: `${WORLD}::character::PlayerProfile` });
    S.charId = d.address?.objects.nodes[0]?.contents.json.character_id || null;
    if (!S.charId) { S.units = []; return say("This wallet has no Frontier character on Stillness. Pelusium needs one to post a haul."); }
    const c = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}}}`, { id: S.charId });
    S.charName = c.object?.asMoveObject?.contents.json?.metadata?.name || short(S.charId);
    const caps = await gql(`query($o:SuiAddress!,$t:String!){address(address:$o){objects(first:50,filter:{type:$t}){nodes{contents{json}}}}}`,
      { o: S.charId, t: `${WORLD}::access::OwnerCap<${WORLD}::storage_unit::StorageUnit>` });
    const ids = caps.address?.objects.nodes.map((n) => n.contents.json.authorized_object_id) || [];
    S.units = (await Promise.all(ids.map(async (id) => {
      const o = (await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{json}}}}`, { id })).object?.asMoveObject?.contents.json;
      return o ? { id, name: o.metadata?.name || "", online: o.status?.status?.["@variant"] === "ONLINE" } : null;
    }))).filter(Boolean);
    S.msg = ""; await loadMine();
  }
  async function loadMine() {
    try {
      const r = await fetch(`${API}/api/logistics/jobs/?shipper=${S.acct.address}&limit=50`).then((x) => x.json());
      S.mine = (r.jobs || []).filter((j) => j.status === "open");
    } catch { S.mine = []; }
    draw();
  }

  // ---------- proofs (a signed message, not a transaction) ----------
  async function proof(action) {
    const { buildWalletProofMessage } = await lib();
    const message = buildWalletProofMessage({ address: S.acct.address, action, issuedAt: new Date().toISOString(), nonce: crypto.randomUUID().replace(/-/g, "") });
    const f = S.wallet.features["sui:signPersonalMessage"];
    if (!f) throw new Error("this wallet can't sign messages");
    const r = await f.signPersonalMessage({ message: new TextEncoder().encode(message), account: S.acct, chain: CHAIN });
    return { address: S.acct.address, message, signature: r.signature };
  }

  // ---------- the request, and our check of what Pelusium's server built ----------
  function request() {
    const freight = BigInt(Math.round(Number(S.freight) * 1e9));
    const couriers = S.courierMode === "one" && S.courier.trim() ? [norm(S.courier.trim())] : [];
    return { pickup: S.pickup, dropoff: S.dropoff, pickupSys: Number(unitSys(S.pickup)), dropoffSys: Number(unitSys(S.dropoff)),
      typeId: S.typeId.trim(), qty: Number(S.qty), freight, slaMs: BigInt(Number(S.sla) * 3_600_000), couriers };
  }
  function problems(q) {
    const out = [];
    if (!q.pickup || !q.dropoff) out.push("pick both units");
    else if (q.pickup === q.dropoff) out.push("pickup and drop-off are the same unit");
    if (!starIds.has(q.pickupSys)) out.push("set the pickup unit's system");
    if (!starIds.has(q.dropoffSys)) out.push("set the drop-off unit's system");
    if (!/^\d+$/.test(q.typeId)) out.push("item type id must be a number");
    if (!(q.qty >= 1 && Number.isInteger(q.qty))) out.push("quantity must be a whole number");
    if (!(q.freight >= 10_000_000n)) out.push("freight is at least 0.01 SUI");
    if (S.courierMode === "one" && !/^0x[0-9a-fA-F]{1,64}$/.test(S.courier.trim())) out.push("courier must be a wallet address (0x…)");
    return out;
  }
  // Every field of buildArgs against the request. Anything off and we don't sign.
  function checkArgs(b, q) {
    const rows = [], row = (label, ok, got) => rows.push({ label, ok, got });
    row("Contract", b.packageId === KNOWN.pkg, short(b.packageId));
    row("Pelusium config", norm(b.protocolConfigId) === KNOWN.pc, short(b.protocolConfigId));
    row("Haul config", norm(b.haulConfigId) === KNOWN.hc, short(b.haulConfigId));
    row("Freight", BigInt(b.freightPaymentMist) === q.freight, `${sui(b.freightPaymentMist)} SUI`);
    row("Goods pay", BigInt(b.goodsPaymentMist || 0) === 0n && !b.goodsSellerAddress, `${sui(b.goodsPaymentMist || 0)} SUI`);
    row("Pickup unit", norm(b.pickupSsU) === norm(q.pickup), short(b.pickupSsU));
    row("Drop-off unit", norm(b.dropoffSsU) === norm(q.dropoff), short(b.dropoffSsU));
    row("Item", String(b.typeId) === q.typeId && Number(b.quantity) === q.qty, `${esc(names[b.typeId] || b.typeId)} × ${b.quantity}`);
    row("Deliver within", BigInt(b.slaDurationMs) === q.slaMs, `${Number(b.slaDurationMs) / 3_600_000} h`);
    const got = (b.designatedCourierAddresses?.length ? b.designatedCourierAddresses : b.designatedCourierAddress ? [b.designatedCourierAddress] : []).map(norm);
    row("Courier", got.length === q.couriers.length && got.every((a) => q.couriers.includes(a)), got.length ? got.map(short).join(", ") : "open to any");
    row("Courier bond", BigInt(b.requiredBondMist || 0) === 0n, `${sui(b.requiredBondMist || 0)} SUI`);
    row("Posting fee", BigInt(b.creationFeeMist || 0) <= MAX_FEE, `${sui(b.creationFeeMist || 0)} SUI (not refunded)`);
    return rows;
  }
  // create_haul_job built from the live function's own parameter list.
  async function buildTx(b, q) {
    const { Transaction } = await lib();
    const d = await gql(`query($p:SuiAddress!){package(address:$p){module(name:"haul_contract"){function(name:"create_haul_job"){parameters{repr}}}}}`, { p: b.packageId });
    const params = d.package?.module?.function?.parameters?.map((x) => x.repr) || [];
    if (!params.length) throw new Error("couldn't read create_haul_job from chain");
    const tx = new Transaction(); tx.setSender(S.acct.address);
    const fee = BigInt(b.creationFeeMist || 0), freight = BigInt(b.freightPaymentMist), goods = BigInt(b.goodsPaymentMist || 0);
    const [coin] = tx.splitCoins(tx.gas, [freight + goods + fee]);   // exact: anything extra would become goods escrow
    const args = [tx.object(b.protocolConfigId), tx.object(b.haulConfigId), coin, tx.pure.u64(freight), tx.pure.option("address", b.goodsSellerAddress || null),
      tx.pure.id(b.pickupSsU), tx.pure.id(b.dropoffSsU), tx.pure.u64(BigInt(b.typeId)), tx.pure.u32(Number(b.quantity)), tx.pure.u64(BigInt(b.slaDurationMs))];
    const cp = params[10] || "";
    if (cp.includes("option::Option<address>")) {
      if (q.couriers.length > 1) throw new Error("this contract takes one courier at most");
      args.push(tx.pure.option("address", q.couriers[0] || null));
    } else if (cp.startsWith("vector<address>")) {
      args.push(tx.pure.vector("address", q.couriers));
      if ((params[11] || "").startsWith("vector<u32>")) args.push(tx.pure.vector("u32", []));
    } else throw new Error(`unexpected courier parameter on chain: ${cp}`);
    args.push(tx.pure.u64(BigInt(b.requiredBondMist || 0)));
    if (args.length !== params.length - 1) throw new Error(`contract wants ${params.length - 1} arguments, built ${args.length}`);
    tx.moveCall({ target: `${b.packageId}::haul_contract::create_haul_job`, arguments: args });
    return tx;
  }
  async function simulate(tx) {
    const { SuiGraphQLClient } = await lib();
    const client = new SuiGraphQLClient({ url: GQL, network: "testnet" });
    const r = await client.core.simulateTransaction({ transaction: tx, include: { effects: true } });
    const t = r.Transaction ?? r.FailedTransaction;
    return t.status.success ? null : (t.status.error?.message || JSON.stringify(t.status.error));
  }
  async function execute(tx) {
    const f2 = S.wallet.features["sui:signAndExecuteTransaction"], f1 = S.wallet.features["sui:signAndExecuteTransactionBlock"];
    if (f2) return (await f2.signAndExecuteTransaction({ transaction: tx, account: S.acct, chain: CHAIN })).digest;
    if (f1) return (await f1.signAndExecuteTransactionBlock({ transactionBlock: tx, account: S.acct, chain: CHAIN })).digest;
    throw new Error("this wallet can't sign transactions");
  }

  // ---------- steps ----------
  async function ask(dryRun) {
    const q = request(), bad = problems(q);
    if (bad.length) return say(`Before asking Pelusium: ${bad.join(", ")}.`);
    S.busy = true; S.pending = null; S.result = null; say(`Your wallet will ask you to sign a message (a proof, it can't move funds)…`);
    try {
      const P2 = await lib();
      const pr = await proof(P2.PELUSIUM_WALLET_PROOF_ACTIONS.logisticsIntentCreate);
      say("Asking Pelusium to build the haul…");
      const created = await P2.createHaulIntent(API, { proof: pr, wallet: S.acct.address, characterId: S.charId, pickupSsuId: q.pickup, dropoffSsuId: q.dropoff,
        pickupSystemId: q.pickupSys, dropoffSystemId: q.dropoffSys, typeId: q.typeId, quantity: q.qty, freightMist: String(q.freight),
        slaDurationMs: String(q.slaMs), designatedCouriers: q.couriers, source: "frontier-nexus", dryRun });
      const ready = created.status === "processing" ? await P2.waitForLogisticsIntent(API, created.intentId) : created;
      if (ready.status === "failed" || !ready.buildArgs) throw new Error(ready.error || ready.message || `Pelusium answered "${ready.status}"`);
      const rows = checkArgs(ready.buildArgs, q);
      S.pending = { intent: ready, q, rows, dryRun, simErr: undefined };
      if (!dryRun && rows.every((r) => r.ok)) {
        say("Pelusium's job matches your request. Simulating it on chain…");
        try { S.pending.tx = await buildTx(ready.buildArgs, q); S.pending.simErr = await simulate(S.pending.tx); }
        catch (e) { S.pending.simErr = e.message || String(e); }
      }
      S.msg = "";
    } catch (e) { S.msg = `Pelusium step failed: ${esc(e.message || e)}`; }
    S.busy = false; draw();
  }
  async function sign() {
    const pd = S.pending;
    if (!pd?.tx || pd.simErr || !pd.rows.every((r) => r.ok)) return;
    S.busy = true; say("Sign the haul in your wallet. This one moves SUI into escrow…");
    try {
      const digest = await execute(pd.tx);
      say("Signed. One more message proof so Pelusium can give the flight number…");
      const P2 = await lib();
      let flight = "", jobId = "";
      try {
        const pr = await proof(P2.PELUSIUM_WALLET_PROOF_ACTIONS.logisticsIntentConfirm);
        const c = await P2.confirmLogisticsIntent(API, pd.intent.intentId, digest, S.acct.address, pr);
        flight = c.flightNumber || ""; jobId = c.jobId || "";
      } catch (e) { S.result = { digest, err: `Posted on chain, but Pelusium's confirm failed: ${esc(e.message || e)}` }; }
      S.result ||= { digest, flight, jobId };
      S.pending = null; S.msg = "";
      await loadMine();
    } catch (e) { S.msg = `Not signed: ${esc(e.message || e)}`; }
    S.busy = false; draw();
  }
  async function cancel(jobId) {
    S.busy = true; S.confirmCancel = ""; say("Sign the cancel in your wallet. The freight comes back to you…");
    try {
      const { Transaction } = await lib();
      const o = await gql(`query($id:SuiAddress!){object(address:$id){asMoveObject{contents{type{repr}}}}}`, { id: jobId });
      const type = o.object?.asMoveObject?.contents.type.repr || "";
      if (!type.startsWith(`${KNOWN.pkg}::haul_contract::HaulJob`)) throw new Error("that job isn't on the contract this hub knows");
      const tx = new Transaction(); tx.setSender(S.acct.address);
      tx.moveCall({ target: `${KNOWN.pkg}::haul_contract::cancel_haul_job`, arguments: [tx.object(jobId)] });
      const digest = await execute(tx);
      S.msg = `Cancelled. Digest <code>${esc(digest)}</code>.`;
      S.mine = S.mine.filter((j) => j.job_id !== jobId);
    } catch (e) { S.msg = `Not cancelled: ${esc(e.message || e)}`; }
    S.busy = false; draw();
  }

  // ---------- view ----------
  function unitButtons(which) {
    return `<div class="fr-items">${S.units.map((u) => `<button type="button" class="fr-item${S[which] === u.id ? " on" : ""}" data-lv-unit="${which}" data-id="${u.id}">
      <span>${esc(u.name || short(u.id))}</span><span class="aa-dim">${u.online ? "online" : "offline"} · ${esc(sysLabel(unitSys(u.id)))}</span></button>`).join("")}</div>`;
  }
  function sysPicker(which) {
    const u = S[which]; if (!u) return "";
    const qv = sysQuery[which].trim().toLowerCase();
    const hits = !qv ? [] : /^\d+$/.test(qv) ? (starIds.has(Number(qv)) ? [[Number(qv), sysNames[qv] || "system"]] : [])
      : Object.entries(sysNames).filter(([, n]) => n.toLowerCase().includes(qv)).slice(0, 6).map(([id, n]) => [Number(id), n]);
    return `<div class="fr-grid"><label>${which === "pickup" ? "Pickup" : "Drop-off"} system: <b>${esc(sysLabel(unitSys(u)))}</b>
        <input data-lv-sysq="${which}" value="${esc(sysQuery[which])}" placeholder="system id, or a name saved on the Map tab" autocomplete="off"></label></div>
      <div class="aa-btns">${hits.map(([id, n]) => `<button type="button" data-lv-sys="${which}" data-id="${id}">${esc(n)} · ${id}</button>`).join("") || (qv ? `<span class="aa-dim">no match</span>` : "")}</div>`;
  }
  function pendingView() {
    const pd = S.pending; if (!pd) return "";
    const ok = pd.rows.every((r) => r.ok), it = pd.intent;
    return `<div class="fr-note"><b>${pd.dryRun ? "Dry run" : "Pelusium built this job"}</b>${it.flightNumber ? ` · ${esc(it.flightNumber)}` : ""}${it.route?.summary ? ` · ${esc(it.route.summary)}` : ""}
        ${it.needsAuthorize ? `<br>${chip("warn", "needs Pelusium authorized on a unit")}` : ""}</div>
      ${pd.rows.map((r) => `<div class="nd-row"><span class="nd-type">${r.label}</span><span>${r.got}</span>${chip(r.ok ? "good" : "bad", r.ok ? "matches" : "DIFFERENT")}</div>`).join("")}
      ${!ok ? `<div class="fr-note">${chip("bad", "Not signing")} Pelusium's job differs from what you asked for. Nothing was sent.</div>`
        : pd.dryRun ? `<div class="fr-note">Dry run only: nothing on chain, no SUI moved. It shows on Pelusium's board as a dry run for about a day.</div>`
        : pd.simErr === undefined ? "" : pd.simErr ? `<div class="fr-note">${chip("bad", "Chain says no")} ${esc(pd.simErr)}</div>`
        : `<div class="fr-note">${chip("good", "Simulation passed")} You'll pay ${sui(BigInt(it.buildArgs.freightPaymentMist) + BigInt(it.buildArgs.creationFeeMist || 0))} SUI plus gas.
            The freight comes back if you cancel before a courier accepts; the posting fee doesn't.${pd.q.couriers.length ? "" : " <b>Open to any courier:</b> anyone can accept it until you cancel."}</div>
          <div class="aa-btns"><button class="primary" data-lv="sign"${S.busy ? " disabled" : ""}>Sign and post</button><button data-lv="drop">Discard</button></div>`}`;
  }
  function draw() {
    if (!S.wallet) {
      el.innerHTML = `<div class="${p}-label">Post a live haul</div>
        <div class="fr-note">Real SUI on Stillness (Sui testnet) through Pelusium. Connect the wallet that holds your character.</div>
        <div class="aa-btns">${S.wallets.length ? S.wallets.map((w, i) => `<button class="primary" data-lv-wallet="${i}">Connect ${esc(w.name)}</button>`).join("")
          : `<span class="aa-dim">No Sui wallet found in this browser. Open this page in the browser that has EVE Vault.</span> <button data-lv="find">Look again</button>`}</div>
        <div class="nd-note"${S.msg ? "" : " hidden"}>${S.msg}</div>`;
      return;
    }
    const multi = S.wallet.accounts.length > 1;
    el.innerHTML = `<div class="${p}-label">Post a live haul</div>
      <div class="nd-row"><span class="nd-type">Signed in</span><span>${esc(S.charName || short(S.acct.address))} · ${short(S.acct.address)}</span>
        ${multi ? S.wallet.accounts.map((a, i) => `<button data-lv-acct="${i}"${a.address === S.acct.address ? ' class="on"' : ""}>${short(a.address)}</button>`).join("") : ""}</div>
      ${S.mine.length ? `<div class="${p}-label">Your open hauls</div>${S.mine.map((j) => `<div class="nd-row"><span class="nd-type">${esc(j.flightNumber || short(j.job_id))}</span>
          <span>${esc(names[j.type_id] || `Item ${j.type_id}`)} × ${j.quantity} · ${sui(j.freight_mist)} SUI${j.designatedCourier ? ` · courier ${short(j.designatedCourier)}` : " · open to any courier"}</span>
          ${S.confirmCancel === j.job_id ? `<button class="primary" data-lv-cancel="${j.job_id}">Yes, cancel it</button><button data-lv="keep">Keep</button>`
            : `<button data-lv-ask="${j.job_id}"${S.busy ? " disabled" : ""}>Cancel</button>`}</div>`).join("")}` : ""}
      ${S.units.length ? `<div class="${p}-label">Pickup unit</div>${unitButtons("pickup")}${sysPicker("pickup")}
        <div class="${p}-label">Drop-off unit</div>${unitButtons("dropoff")}${sysPicker("dropoff")}`
        : `<div class="aa-dim">No storage units found for this character.</div>`}
      <div class="${p}-label">Item</div>
      <div class="aa-btns">${QUICK.map(([id, n]) => `<button type="button" data-lv-type="${id}"${S.typeId === String(id) ? ' class="on"' : ""}>${icon ? icon(id) : ""}${esc(n)}</button>`).join("")}</div>
      <div class="fr-grid">
        <label>Item type id <input data-lv-f="typeId" value="${esc(S.typeId)}" inputmode="numeric"> <span class="aa-dim">${esc(names[S.typeId] || "")}</span></label>
        <label>Quantity <input data-lv-f="qty" type="number" min="1" value="${esc(S.qty)}"></label>
        <label>Freight pay (SUI) <input data-lv-f="freight" type="number" min="0.01" step="0.01" value="${esc(S.freight)}"></label>
      </div>
      <div class="${p}-label">Deliver within</div>${seg("lv-sla", [["12", "12 h"], ["24", "24 h"], ["72", "3 days"], ["168", "7 days"]], S.sla)}
      <div class="${p}-label">Courier</div>${seg("lv-courier", [["open", "Open to any courier"], ["one", "One courier only"]], S.courierMode)}
      ${S.courierMode === "one" ? `<div class="fr-grid"><label>Courier wallet <input data-lv-f="courier" value="${esc(S.courier)}" placeholder="0x…" autocomplete="off"></label></div>
        <div class="aa-dim">Jobs for one courier stay off Pelusium's public board; that courier sees them under "Designated to me".</div>` : ""}
      <div class="aa-btns" style="margin-top:12px"><button data-lv="dry"${S.busy ? " disabled" : ""}>Check with Pelusium (dry run)</button>
        <button class="primary" data-lv="post"${S.busy ? " disabled" : ""}>Prepare the haul</button></div>
      <div class="nd-note"${S.msg ? "" : " hidden"}>${S.msg}</div>
      ${pendingView()}
      ${S.result ? `<div class="fr-note">${S.result.err ? S.result.err : `${chip("good", "Posted")} Flight <b>${esc(S.result.flight || "not given")}</b>`}
        <br>Digest <code>${esc(S.result.digest)}</code>${S.result.jobId ? `<br>Job <code>${esc(S.result.jobId)}</code>` : ""}</div>` : ""}`;
  }

  // ---------- events (this module's own; data-lv* so the mockup's handler ignores them) ----------
  el.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t || S.busy && !t.dataset.lv) return;
    const d = t.dataset;
    if (d.lvWallet) return connect(Number(d.lvWallet));
    if (d.lvAcct) { S.acct = S.wallet.accounts[Number(d.lvAcct)]; return loadMe(); }
    if (d.lvUnit) { S[d.lvUnit] = d.id; S.pending = null; return draw(); }
    if (d.lvSys) { setUnitSys(S[d.lvSys], Number(d.id)); sysQuery[d.lvSys] = ""; S.pending = null; return draw(); }
    if (d.lvType) { S.typeId = d.lvType; S.pending = null; return draw(); }
    if (d.lvAsk) { S.confirmCancel = d.lvAsk; return draw(); }
    if (d.lvCancel) return cancel(d.lvCancel);
    if (d.lv === "find") return findWallets();
    if (d.lv === "dry") return ask(true);
    if (d.lv === "post") return ask(false);
    if (d.lv === "sign") return sign();
    if (d.lv === "drop") { S.pending = null; return draw(); }
    if (d.lv === "keep") { S.confirmCancel = ""; return draw(); }
  });
  el.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.lvF) { S[t.dataset.lvF] = t.value; S.pending = null; return; }   // no redraw: keep the caret
    if (t.dataset.lvSysq) { sysQuery[t.dataset.lvSysq] = t.value; const at = t.selectionStart; draw();
      const n = el.querySelector(`[data-lv-sysq="${t.dataset.lvSysq}"]`); n?.focus(); n?.setSelectionRange(at, at); return; }
    if (t.matches(".lv-sla")) { S.sla = t.value; S.pending = null; }
    if (t.matches(".lv-courier")) { S.courierMode = t.value; S.pending = null; draw(); }
  });

  draw();
  if (!S.wallets.length) findWallets();
}
