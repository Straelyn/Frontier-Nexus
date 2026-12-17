// Game id -> chain object id, with no libraries (the hubs are plain ES modules).
// The world keeps characters and structures as "derived objects" of its ObjectRegistry, keyed by
// TenantItemId { id: u64, tenant: "stillness" }. Sui derives such an id as
//   blake2b-256( 0xf0 || registry || len(key) as u64 || key || bcs(TypeTag DerivedObjectKey<TenantItemId>) )
// (same as @mysten/sui deriveObjectID, which our React dapps use in names.ts).
// Usage: await gameObjectId(registryId, worldPkg, 2112000001) -> "0x…"

const M = (1n << 64n) - 1n;
const IV = [0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];
const SIGMA = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4], [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13], [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11], [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5], [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0]];
const rotr = (x, n) => ((x >> n) | (x << (64n - n))) & M;

function compress(h, block, t, last) {
  const m = [];
  for (let i = 0; i < 16; i++) { let w = 0n; for (let b = 7; b >= 0; b--) w = (w << 8n) | BigInt(block[i * 8 + b]); m.push(w); }
  const v = [...h, ...IV];
  v[12] ^= t & M; v[13] ^= t >> 64n;
  if (last) v[14] ^= M;
  const G = (a, b, c, d, x, y) => {
    v[a] = (v[a] + v[b] + x) & M; v[d] = rotr(v[d] ^ v[a], 32n);
    v[c] = (v[c] + v[d]) & M; v[b] = rotr(v[b] ^ v[c], 24n);
    v[a] = (v[a] + v[b] + y) & M; v[d] = rotr(v[d] ^ v[a], 16n);
    v[c] = (v[c] + v[d]) & M; v[b] = rotr(v[b] ^ v[c], 63n);
  };
  for (let r = 0; r < 12; r++) {
    const s = SIGMA[r % 10];
    G(0, 4, 8, 12, m[s[0]], m[s[1]]); G(1, 5, 9, 13, m[s[2]], m[s[3]]); G(2, 6, 10, 14, m[s[4]], m[s[5]]); G(3, 7, 11, 15, m[s[6]], m[s[7]]);
    G(0, 5, 10, 15, m[s[8]], m[s[9]]); G(1, 6, 11, 12, m[s[10]], m[s[11]]); G(2, 7, 8, 13, m[s[12]], m[s[13]]); G(3, 4, 9, 14, m[s[14]], m[s[15]]);
  }
  for (let i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
}

export function blake2b256(bytes) {
  const h = [...IV];
  h[0] ^= 0x01010000n ^ 32n;   // no key, 32-byte digest
  let t = 0n, off = 0;
  while (bytes.length - off > 128) { t += 128n; compress(h, bytes.subarray(off, off + 128), t, false); off += 128; }
  const last = new Uint8Array(128); last.set(bytes.subarray(off));
  t += BigInt(bytes.length - off); compress(h, last, t, true);
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number((h[i >> 3] >> BigInt(8 * (i & 7))) & 0xffn);
  return out;
}

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const addr = (a) => { const s = a.replace(/^0x/, "").padStart(64, "0"); return Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16)); };
const uleb = (n) => { const o = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; o.push(b); } while (n); return o; };
const str = (s) => { const b = new TextEncoder().encode(s); return [...uleb(b.length), ...b]; };
const u64 = (n) => { let x = BigInt(n); const o = []; for (let i = 0; i < 8; i++) { o.push(Number(x & 0xffn)); x >>= 8n; } return o; };
const structTag = (a, mod, name, params = []) => [7, ...addr(a), ...str(mod), ...str(name), ...uleb(params.length), ...params.flat()];

export function gameObjectId(registryId, worldPkg, gameId, tenant = "stillness") {
  const key = [...u64(gameId), ...str(tenant)];
  const tag = structTag("0x2", "derived_object", "DerivedObjectKey", [structTag(worldPkg, "in_game_id", "TenantItemId")]);
  return `0x${hex(blake2b256(Uint8Array.from([0xf0, ...addr(registryId), ...u64(key.length), ...key, ...tag])))}`;
}

/** Cycle 8: an entity's object id from its in-game id (core object_registry, key EntityKey { id, tenant }),
 *  as CCP's dapp-kit getObjectId does. corePkg = the core package's ORIGINAL id (type origin). */
export function c8GameObjectId(registryId, corePkg, gameId, tenant = "stillness") {
  const key = [...u64(gameId), ...str(tenant)];
  const tag = structTag("0x2", "derived_object", "DerivedObjectKey", [structTag(corePkg, "entity_key", "EntityKey")]);
  return `0x${hex(blake2b256(Uint8Array.from([0xf0, ...addr(registryId), ...u64(key.length), ...key, ...tag])))}`;
}
