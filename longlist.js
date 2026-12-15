// Long lists, one way everywhere in the hubs:
//   box(html)                 a scroll box (max ~360px / 45% of the window) with pinned table headers
//   search(key, total)        a search box once a list passes 15 entries; filter(key, items, textOf) applies it
//   page(key, items, step)    the first `step` (20) entries; more(key, left) = "Show 20 more · N left" + "Show all"
//   picker(key, options, ...) a row of buttons that turns into search + the top 12 once it gets long
// State (how many shown, what's typed) lives here per key, so a panel's own render() just calls these again.
// bind(root, rerender) once per mount: handles the more/all buttons and the search boxes (focus survives re-renders).
// No popups, no dropdowns (seg-style buttons and inline boxes only).

const SHOWN = new Map(), QUERY = new Map();
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const SEARCH_AT = 15, PICK_MAX = 12, STEP = 20;

export const box = (html, cls = "") => `<div class="ll-box ${cls}">${html}</div>`;

/** Search box html, only once the list is long (or something is already typed). */
export function search(key, total, { at = SEARCH_AT, placeholder = "Search this list" } = {}) {
  const q = QUERY.get(key) || "";
  if (total <= at && !q) return "";
  return `<div class="ll-search"><input class="ll-q" data-llq="${esc(key)}" value="${esc(q)}" placeholder="${esc(placeholder)}" autocomplete="off">
    ${q ? `<button type="button" data-llclear="${esc(key)}">Clear</button>` : ""}</div>`;
}
/** Items matching what's typed in `key`'s search box. textOf(item) -> words to match. */
export function filter(key, items, textOf) {
  const q = (QUERY.get(key) || "").trim().toLowerCase();
  if (!q) return items;
  const words = q.split(/\s+/);
  return items.filter((x) => { const t = String(textOf(x) ?? "").toLowerCase(); return words.every((w) => t.includes(w)); });
}
export const query = (key) => QUERY.get(key) || "";

/** The first page of items: { items, left, more } where `more` is the html of the show-more row ("" when all shown). */
export function page(key, items, step = STEP) {
  const n = SHOWN.get(key) || step;
  const left = Math.max(0, items.length - n);
  return { items: items.slice(0, n), left, more: more(key, left, step) };
}
export function more(key, left, step = STEP) {
  if (left <= 0) return "";
  return `<div class="ll-more"><button type="button" data-llmore="${esc(key)}" data-llstep="${step}">Show ${Math.min(step, left)} more</button>
    ${left > step ? `<button type="button" data-llall="${esc(key)}">Show all</button>` : ""}<span class="aa-dim">${left.toLocaleString()} more not shown</span></div>`;
}
export const reset = (key) => SHOWN.delete(key);

/** Whole list in one go: search + scroll box + paging. row(item) -> html; wrap(rowsHtml) -> html inside the box. */
export function list(key, items, { row, textOf, wrap = (h) => h, empty = "Nothing here.", step = STEP, at = SEARCH_AT, placeholder, boxed = true } = {}) {
  const hits = textOf ? filter(key, items, textOf) : items;
  const pg = page(key, hits, step);
  const body = pg.items.length ? wrap(pg.items.map(row).join("")) : `<div class="aa-dim">${query(key) ? "Nothing matches." : empty}</div>`;
  return (textOf ? search(key, items.length, { at, placeholder }) : "") + (boxed && pg.items.length ? box(body) : body) + pg.more;
}

/** Button row that stays usable when long: all buttons up to `max`; past that a search box and the first `max`
 *  matches (the current one always kept). options: [{ id, html, text }]; attr: the data attribute the panel listens to. */
export function picker(key, options, current, { attr = "pick", max = PICK_MAX, placeholder = "Find…" } = {}) {
  const btn = (o) => `<button class="${String(o.id) === String(current) ? "on" : ""}" data-${attr}="${esc(o.id)}">${o.html}</button>`;
  if (options.length <= max) return `<div class="c8-row">${options.map(btn).join("")}</div>`;
  const hits = filter(key, options, (o) => o.text);
  let shown = hits.slice(0, max);
  const cur = options.find((o) => String(o.id) === String(current));
  if (cur && !shown.includes(cur)) shown = [cur, ...shown.slice(0, max - 1)];
  const rest = hits.length - shown.filter((o) => hits.includes(o)).length;
  return `<div class="c8-row ll-pick">${search(key, options.length, { at: 0, placeholder })}${shown.map(btn).join("")}
    ${rest > 0 ? `<span class="aa-dim">+${rest} more · type to find them</span>` : hits.length ? "" : `<span class="aa-dim">nothing matches</span>`}</div>`;
}

/** Wire the buttons and search boxes inside `root` (once per mount). rerender() redraws the panel or list. */
export function bind(root, rerender) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-llmore],[data-llall],[data-llclear]");
    if (!b || !root.contains(b)) return;
    e.stopPropagation();
    const d = b.dataset;
    if (d.llmore) SHOWN.set(d.llmore, (SHOWN.get(d.llmore) || +d.llstep) + +d.llstep);
    else if (d.llall) SHOWN.set(d.llall, Infinity);
    else if (d.llclear) { QUERY.delete(d.llclear); SHOWN.delete(d.llclear); }
    rerender();
  }, true);
  root.addEventListener("input", (e) => {
    const t = e.target.closest("[data-llq]");
    if (!t || !root.contains(t)) return;
    e.stopPropagation();
    const key = t.dataset.llq, at = t.selectionStart;
    QUERY.set(key, t.value); SHOWN.delete(key);
    rerender();
    const again = root.querySelector(`[data-llq="${CSS.escape(key)}"]`);
    if (again) { again.focus(); try { again.setSelectionRange(at, at); } catch {} }
  }, true);
}

/** Test switch: open a hub with ?long to blow the demo lists up (n copies of each entry, mapped by fn(copy, i)). */
export const LONG = typeof location !== "undefined" && new URLSearchParams(location.search).has("long");
export const many = (arr, n, fn) => (LONG ? Array.from({ length: n }, (_, i) => arr.map((x) => fn(x, i))).flat() : arr);
