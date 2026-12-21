import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeEffectsPack } from "../../../../test/helpers/effects-pack.js";

const VARIANTS = [
  "spotlight",
  "anamorphic-flare",
  "neon-sign",
  "inflate",
  "snap-click",
  "bounce-logo",
  "collab-lockup",
  "introducing",
  "spell-out",
  "title-converge",
  "first-light",
  "giant-mark-backdrop",
  "liquid-fill",
  "accordion-unfold",
  "orbit-lock",
  "puzzle-snap",
  "light-signature",
  "bracket-index",
  "sequel-numeral",
  "ripple-mark",
  "transit-lines",
  "flood-sting",
  "ink-bloom",
  "bass-drop",
  "split-match",
  "glyph-matrix",
  "logo-construct",
  "paper-plane",
  "gravity-grid",
  "neural-pulse",
  "signal-resolve",
  "dynamic-letter",
];

describeEffectsPack(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), VARIANTS);
