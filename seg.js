// Button rows in place of dropdowns (user rule: no dropdown boxes, no secondary windows in our dapps).
// seg("sm-mode", [["jumps", "Fewest jumps"], ["dist", "Shortest distance"]], "jumps") gives a hidden input with that
// class (so code keeps reading .value) and a row of buttons; segs(root) wires every row under root once, and
// syncSegs(root) re-lights the buttons after code sets a value. A click fires "change" and "input" on the input.
export const seg = (cls, opts, def) =>
  `<input type="hidden" class="${cls}" value="${def}"><span class="seg" data-for="${cls}">${opts.map(([v, t]) => `<button type="button" data-sv="${v}" class="${v === def ? "on" : ""}">${t}</button>`).join("")}</span>`;
export function syncSegs(root) {
  root.querySelectorAll(".seg").forEach((box) => {
    const v = root.querySelector(`.${box.dataset.for}`)?.value;
    box.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.sv === v));
  });
}
export function segs(root) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest(".seg button");
    if (!b || !root.contains(b)) return;
    const inp = root.querySelector(`.${b.closest(".seg").dataset.for}`);
    if (!inp) return;
    inp.value = b.dataset.sv;
    syncSegs(root);
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
