// NEXUS colour schemes, applied at load by rewriting neon-look.css's colours into a <style> (neon-look.css stays the one
// source, written in violet).
//   drifter (the look, user 2026-12-06): from the user's Drifter references (design document + the Argo battleship):
//            near-black slate-teal surfaces, steel-teal lines, cyan running-light glow with a pale white core.
//   violet:  neon-look.css as written. Saved for later.
//   umber:   from a Drifter-in-nebula screenshot: umber near-black, khaki-olive accents, amber lines, teal lights. Saved for later.
// Open a saved one with ?look=violet or ?look=umber (remembered in this browser); ?look=drifter goes back.
// Usage: import { LOOK, LOOK_PALETTE, applyLook } from "./look.js?v=ef736e09"; await applyLook(); palette = LOOK_PALETTE[LOOK]

const KEY = "hub:nx:look";
const asked = new URLSearchParams(location.search).get("look");
if (asked) localStorage.setItem(KEY, asked);
const SCHEMES = {
  violet: null,
  // violet colour -> scheme colour (hex keeps its alpha suffix; rgb triples in both comma and space form)
  drifter: {
    hex: {
      "07050c": "030506", "0d0a14": "070b0c", "120e1c": "0a1011", "0a0812": "050809", "08060e": "030506",
      "e4dccb": "d2dcda", "f0dfb4": "dcf6f3", "fff3d6": "eefdfb", "b9b2c4": "a2afac", "7c7590": "62706d",
      "b48cff": "5ad8d3", "4a3478": "1d4644", "c9b07a": "5f7c79", "efe2ff": "e2fbf9",
      "8fe0b8": "8fe0b8", "ff7a9a": "ff7a7a", "7ad8f0": "c4f2ff", "6e6884": "52605d",
      "241842": "0f2121", "3a2964": "163332", "3a2766": "163231", "2e2050": "122929", "241a40": "0f2020",
      "20163c": "0d1c1c", "1a1230": "0b1717", "140e24": "091212",
    },
    rgb: { "180, 140, 255": "90, 216, 211", "180 140 255": "90 216 211", "122, 216, 240": "196, 242, 255", "240, 223, 180": "220, 246, 243", "200 170 255": "150 236 232" },
  },
  umber: {
    hex: {
      "07050c": "050403", "0d0a14": "0a0806", "120e1c": "0e0b08", "0a0812": "070605", "08060e": "050403",
      "e4dccb": "d6cfbb", "f0dfb4": "e2d3a8", "fff3d6": "f2e6c8", "b9b2c4": "aaa48f", "7c7590": "6f6857",
      "b48cff": "aaa273", "4a3478": "37331f", "c9b07a": "a07e48", "efe2ff": "efe8d2",
      "8fe0b8": "a9cf8a", "ff7a9a": "e0704e", "7ad8f0": "8ccdd2", "6e6884": "5e574a",
      "241842": "1a1610", "3a2964": "2c2718", "3a2766": "2b2617", "2e2050": "231f14", "241a40": "1c1810",
      "20163c": "18140d", "1a1230": "13100b", "140e24": "0f0c08",
    },
    rgb: { "180, 140, 255": "170, 162, 115", "180 140 255": "170 162 115", "122, 216, 240": "140, 205, 210", "240, 223, 180": "226, 211, 168", "200 170 255": "196 186 140" },
  },
};
export const LOOK = Object.hasOwn(SCHEMES, localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : "drifter";
export const LOOK_PALETTE = {
  violet: [[180, 140, 255], [240, 223, 180], [122, 216, 240]],
  drifter: [[90, 216, 211], [220, 246, 243], [196, 242, 255]],   // the cyan running-light glow, its pale white core, a cold blue-white
  umber: [[170, 162, 115], [214, 166, 90], [140, 205, 210]],     // hull khaki, the nebula's amber, small teal lights
};

function recolour(css, { hex, rgb }) {
  let out = css.replace(/#([0-9a-fA-F]{6})/g, (m, h) => (hex[h.toLowerCase()] ? `#${hex[h.toLowerCase()]}` : m));
  for (const [a, b] of Object.entries(rgb)) out = out.split(a).join(b);
  return out;
}

/** Swap neon-look.css for its recoloured copy (nothing to do for violet). */
export async function applyLook() {
  document.documentElement.dataset.look = LOOK;
  const scheme = SCHEMES[LOOK];
  if (!scheme) return;
  const link = document.querySelector('link[href^="neon-look.css"]');
  if (!link) return;
  const css = await fetch(link.href).then((r) => r.text()).catch(() => "");
  if (!css) return;
  const st = document.createElement("style");
  st.id = "look-css";
  st.textContent = recolour(css, scheme);
  link.after(st);
  link.disabled = true;
}
