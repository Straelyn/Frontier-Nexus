// EF-Map hookup, waiting for API access. Nothing here calls EF-Map until EFMAP.url is filled in.
// Once you have the API: put the endpoint that answers "how many systems are reported" in `url`, and if the answer
// isn't a bare number, adjust `count(json)` to pull it out. A key in a page's code is readable by anyone who opens
// the page, so if EF-Map gives a secret key, put it behind a small proxy and point `url` at that instead.
export const EFMAP = {
  url: "",                                   // e.g. the stats endpoint from their API docs
  headers: {},                               // e.g. { "x-api-key": "…" } only if the key is meant to be public
  count: (json) => (typeof json === "number" ? json : json?.systems ?? json?.count ?? json?.total ?? null),
  ttlMs: 10 * 60e3,                          // ask at most every 10 minutes
};

let last = { at: 0, n: null }, pending = null;
/** Systems reported on EF-Map, or null when not set up / not answered yet. Never throws; refreshes in the background. */
export function efmapSystems() {
  if (!EFMAP.url) return null;
  if (Date.now() - last.at > EFMAP.ttlMs && !pending) {
    pending = fetch(EFMAP.url, { headers: EFMAP.headers }).then((r) => (r.ok ? r.json() : null))
      .then((j) => { const n = Number(EFMAP.count(j)); last = { at: Date.now(), n: Number.isFinite(n) && n > 0 ? n : last.n }; })
      .catch(() => { last.at = Date.now(); })
      .finally(() => { pending = null; });
  }
  return last.n;
}
