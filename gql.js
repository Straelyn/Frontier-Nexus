// One shared door to Sui's public GraphQL for every hub panel. The service rate-limits (HTTP 429), and a hub page
// fires many small queries at once (each creation is several), so requests go out a few at a time and a refused
// one waits and tries again instead of failing the panel.
// Usage: import { gql } from "./gql.js?v=aaa64567"; const data = await gql(query, variables)
const GQL = "https://graphql.testnet.sui.io/graphql";
const MAX = 3;
let active = 0;
const waiting = [];
const take = () => (active < MAX ? (active++, Promise.resolve()) : new Promise((ok) => waiting.push(ok)));
const give = () => { const next = waiting.shift(); if (next) next(); else active--; };   // hand the slot straight on
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function gqlRaw(body) {
  for (let i = 0; ; i++) {
    await take();
    let r = null, err = null;
    try { r = await fetch(GQL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); }
    catch (e) { err = e; }   // a 429 comes without CORS headers, so the browser reports it as a network error
    finally { give(); }
    if ((err || r.status === 429 || r.status >= 500) && i < 5) { await sleep(1000 * 2 ** i + Math.random() * 500); continue; }
    if (err) throw new Error("the chain service didn't answer (busy or offline)");
    if (!r.ok) throw new Error(`chain service answered ${r.status}`);
    return r.json();
  }
}
export async function gql(query, variables = {}) {
  const r = await gqlRaw({ query, variables });
  if (r.errors?.length) throw new Error(r.errors[0].message);
  return r.data;
}
