import type { BlockSpec } from "../types.js";
import { COMPUTE_BLOCKS } from "./compute.js";
import { EDIT_BLOCKS } from "./edits.js";
import { LOOK_BLOCKS } from "./looks.js";
import { OUTPUT_BLOCKS } from "./output.js";
import { TIMELINE_BLOCKS } from "./timeline.js";

/** Every block a recipe may use, by name. */
export const BLOCKS: Record<string, BlockSpec> = Object.fromEntries(
  [...COMPUTE_BLOCKS, ...OUTPUT_BLOCKS, ...EDIT_BLOCKS, ...LOOK_BLOCKS, ...TIMELINE_BLOCKS].map((b) => [b.name, b]),
);
