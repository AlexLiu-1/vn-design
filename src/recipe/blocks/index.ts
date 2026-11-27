import type { BlockSpec } from "../types.js";
import { COMPUTE_BLOCKS } from "./compute.js";
import { OUTPUT_BLOCKS } from "./output.js";

/** Every block a recipe may use, by name. */
export const BLOCKS: Record<string, BlockSpec> = Object.fromEntries(
  [...COMPUTE_BLOCKS, ...OUTPUT_BLOCKS].map((b) => [b.name, b]),
);
