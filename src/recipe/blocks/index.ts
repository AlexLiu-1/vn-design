import type { BlockSpec } from "../types.js";
import { AUDIO_BLOCKS } from "./audio.js";
import { CLIP_BLOCKS } from "./clips.js";
import { COMPUTE_BLOCKS } from "./compute.js";
import { CREDIT_BLOCKS } from "./credits.js";
import { EDIT_BLOCKS } from "./edits.js";
import { KEYFRAME_BLOCKS } from "./keyframes.js";
import { LOOK_BLOCKS } from "./looks.js";
import { OUTPUT_BLOCKS } from "./output.js";
import { OVERLAY_BLOCKS } from "./overlays.js";
import { PAGE_BLOCKS } from "./pages.js";
import { PATCH_BLOCKS } from "./patches.js";
import { RIG_BLOCKS } from "./rig.js";
import { SVG_BLOCKS } from "./svg.js";
import { TIMELINE_BLOCKS } from "./timeline.js";
import { VOICE_BLOCKS } from "./voice.js";

/** Every block a recipe may use, by name. */
export const BLOCKS: Record<string, BlockSpec> = Object.fromEntries(
  [
    ...COMPUTE_BLOCKS,
    ...OUTPUT_BLOCKS,
    ...EDIT_BLOCKS,
    ...LOOK_BLOCKS,
    ...TIMELINE_BLOCKS,
    ...KEYFRAME_BLOCKS,
    ...VOICE_BLOCKS,
    ...CLIP_BLOCKS,
    ...AUDIO_BLOCKS,
    ...OVERLAY_BLOCKS,
    ...SVG_BLOCKS,
    ...PAGE_BLOCKS,
    ...PATCH_BLOCKS,
    ...CREDIT_BLOCKS,
    ...RIG_BLOCKS,
  ].map((b) => [b.name, b]),
);
