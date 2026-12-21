import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeEffectsPack } from "../../../../test/helpers/effects-pack.js";

const VARIANTS = [
  "line-boil",
  "riso-print",
  "blueprint",
  "comic-panels",
  "long-shadow",
  "synthwave",
  "brick-mosaic",
  "x-ray-scan",
];

describeEffectsPack(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), VARIANTS);
