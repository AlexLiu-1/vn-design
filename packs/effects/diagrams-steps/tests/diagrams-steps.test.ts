import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeEffectsPack } from "../../../../test/helpers/effects-pack.js";

const VARIANTS = ["grid-priority", "split-triptych", "row-spotlight", "pan-trail", "clip-sampler"];

// Every scene says in its verification what it did not check.
describeEffectsPack(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), VARIANTS, {
  allowPartial: true,
});
