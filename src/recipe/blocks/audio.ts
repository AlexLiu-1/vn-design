import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { BlockSpec } from "../types.js";
import { item, itemRefs, requireIndex } from "./shared.js";

/** set_beats takes at most this many beats per call. */
const MAX_BEATS = 5000;
/** Two beats must be at least this far apart (seconds). */
const MIN_BEAT_GAP = 0.05;
/** set_audio_denoise takes at most this many items per call. */
const MAX_DENOISED = 30;
const DENOISE_LEVELS = ["off", "low", "moderate", "high", "veryHigh"];

/**
 * Write the beat marks of a music item by hand: replace, add to or remove from its beats. The times are timeline
 * seconds inside the part of the music that is used, so the step is bound to its stage.
 */
export const beatsBlock: BlockSpec = {
  name: "beats",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    beats: { type: "number[]", required: true, ownLimit: true },
    mode: { type: "string", enum: ["replace", "add", "remove"] },
  },
  run(a, ctx) {
    const beats = a.beats as number[];
    if (beats.length > MAX_BEATS) throw new UsageError(`${ctx.where} beats.beats: at most ${MAX_BEATS} beats`);
    // Only a replacement must be a clean list: add skips beats that are too close and remove takes any times.
    const clean = a.mode === undefined || a.mode === "replace";
    for (const [i, t] of beats.entries()) {
      const at = `${ctx.where} beats.beats[${i}]`;
      if (t < 0) throw new UsageError(`${at}: must be 0 or more`);
      const before = beats[i - 1];
      if (before === undefined || !clean) continue;
      if (t <= before) throw new UsageError(`${at}: must be later than the beat before`);
      if (t - before < MIN_BEAT_GAP - 1e-9) {
        throw new UsageError(`${at}: must be at least ${MIN_BEAT_GAP} s after the beat before`);
      }
    }
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    ctx.notes.push(
      "beats: the times are timeline seconds inside the used part of the music (at least 0.05 s from its ends); set_beats is not an undo step and takes no expectedRevision.",
    );
    ctx.steps.add(
      "set_beats",
      {
        projectId: PROJECT,
        itemId: item(ref, index),
        beatsSec: beats,
        ...(a.mode !== undefined ? { mode: a.mode } : {}),
      },
      { targets: [item(ref, index)], rebase: "bound" },
    );
  },
};

/** Remove background noise from the sound of the listed items. VN works on it in the background. */
export const denoiseBlock: BlockSpec = {
  name: "denoise",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    level: { type: "string", required: true, enum: DENOISE_LEVELS },
  },
  run(a, ctx) {
    const refs = itemRefs(ctx, "denoise", a.items, MAX_DENOISED).map((r) => item(r.ref, r.index));
    ctx.notes.push(
      "denoise runs in the background: follow the call's job with get_job before the next stage; never repeat the call.",
    );
    ctx.steps.add("set_audio_denoise", { projectId: PROJECT, itemIds: refs, level: a.level }, { targets: refs });
  },
};

export const AUDIO_BLOCKS: BlockSpec[] = [beatsBlock, denoiseBlock];
