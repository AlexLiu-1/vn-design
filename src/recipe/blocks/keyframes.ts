import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { inRange, requireIndex } from "./shared.js";

/** set_keyframes takes at most this many keyframes per call. */
const MAX_FRAMES = 50;
/** Two keyframes of one call must be more than this far apart (seconds). */
const MIN_GAP = 0.05;

/** The values a keyframe may set, with VN's ranges. */
const VALUES: Record<string, { min: number; max: number }> = {
  opacity: { min: 0, max: 1 },
  rotation: { min: -3600, max: 3600 },
  scale: { min: 0.05, max: 20 },
  x: { min: -2, max: 3 },
  y: { min: -2, max: 3 },
  volume: { min: 0, max: 1 },
};
const FRAME_KEYS = new Set(["at", "easing", ...Object.keys(VALUES)]);
/** VN's curve presets (set_keyframes easing, without `custom`, which needs a drawn curve). */
const EASINGS = [
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "cubic",
  "cubic-in",
  "cubic-out",
  "quart",
  "quart-in",
  "quart-out",
  "circ",
  "circ-in",
  "circ-out",
  "back",
  "back-in",
  "back-out",
  "stutter-1",
  "stutter-2",
  "stutter-3",
  "damp-1",
  "damp-2",
  "damp-3",
  "damp-4",
  "damp-5",
  "damp-6",
];

function frameOf(raw: unknown, i: number, where: string): { atSec: number; fields: Record<string, unknown> } {
  const at = `${where} keyframes.frames[${i}]`;
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) if (!FRAME_KEYS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  if (!inRange(raw.at, 0, 360000)) throw new UsageError(`${at}.at: must be a number from 0 to 360000`);
  const fields: Record<string, unknown> = {};
  for (const [k, range] of Object.entries(VALUES)) {
    if (raw[k] === undefined) continue;
    if (!inRange(raw[k], range.min, range.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${range.min} to ${range.max}`);
    }
    fields[k] = raw[k];
  }
  if (Object.keys(fields).length === 0) throw new UsageError(`${at}: give at least one value`);
  if (raw.easing !== undefined) {
    if (typeof raw.easing !== "string" || !EASINGS.includes(raw.easing)) {
      throw new UsageError(`${at}.easing: must be one of ${EASINGS.join(", ")}`);
    }
    fields.easing = raw.easing;
  }
  return { atSec: raw.at as number, fields };
}

/** Keyframes of a saved clip, overlay, text or audio item: opacity, rotation, size, place and volume over time, with easing. */
export const keyframesBlock: BlockSpec = {
  name: "keyframes",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    frames: { type: "array" },
    remove: { type: "number[]" },
    replace: { type: "boolean" },
  },
  run(a, ctx) {
    if (a.frames === undefined && a.remove === undefined) {
      throw new UsageError(`${ctx.where} keyframes: give frames or remove`);
    }
    if (a.replace === true && a.remove !== undefined) {
      throw new UsageError(`${ctx.where} keyframes: replace cannot go with remove`);
    }
    const list = (a.frames ?? []) as unknown[];
    if (list.length > MAX_FRAMES) throw new UsageError(`${ctx.where} keyframes.frames: at most ${MAX_FRAMES} frames`);
    if (Array.isArray(a.remove) && a.remove.length > MAX_FRAMES) {
      throw new UsageError(`${ctx.where} keyframes.remove: at most ${MAX_FRAMES} times`);
    }
    if (Array.isArray(a.remove) && !a.remove.every((t) => inRange(t, 0, 360000))) {
      throw new UsageError(`${ctx.where} keyframes.remove: every time must be a number from 0 to 360000`);
    }
    const frames = list.map((raw, i) => frameOf(raw, i, ctx.where));
    for (const [i, f] of frames.entries()) {
      const before = frames[i - 1];
      if (!before) continue;
      const at = `${ctx.where} keyframes.frames[${i}].at`;
      if (f.atSec <= before.atSec) throw new UsageError(`${at}: must be later than the frame before`);
      if (f.atSec - before.atSec <= MIN_GAP) {
        throw new UsageError(`${at}: must be more than ${MIN_GAP} s after the frame before`);
      }
    }
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    ctx.notes.push(
      "keyframes: a clip with keyframes refuses most of set_clip_appearance (opacity, rotation, border, blur, adjust, filter), set_clip_audio, set_mask, set_crop and move_to_track; run those first.",
    );
    // The times are seconds of the timeline: if the user moved clips before this one they no longer fit, so the stage is rebuilt.
    const item = { $ref: ref, index };
    ctx.steps.add(
      "set_keyframes",
      {
        projectId: PROJECT,
        itemId: item,
        ...(a.frames !== undefined ? { keyframes: frames.map((f) => ({ atSec: f.atSec, ...f.fields })) } : {}),
        ...(a.remove !== undefined ? { remove: a.remove } : {}),
        ...(a.replace !== undefined ? { replace: a.replace } : {}),
      },
      { targets: [item], rebase: "bound" },
    );
  },
};

export const KEYFRAME_BLOCKS: BlockSpec[] = [keyframesBlock];
