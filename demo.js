// Sample data is opt-in: add ?demo=1 to the link to see every panel filled with made-up pilots and items (for
// previewing features). Without it a panel shows only what the chain holds, or a plain line saying there's nothing yet.
export const DEMO = (() => { try { return new URLSearchParams(location.search).has("demo"); } catch { return false; } })();
export const NO_STRUCTURES = "No player structures in Cycle 8 yet, so there's nothing on chain to show here. This fills in by itself once structures can be built.";
export function emptyPanel(el, text = NO_STRUCTURES) {
  el.innerHTML = `<div class="c8"><div class="c8-head"><span class="tk-tag tk-c8">C8</span> ${text}</div></div>`;
}
