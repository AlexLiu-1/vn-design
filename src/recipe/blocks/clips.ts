import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { BlockSpec } from "../types.js";
import { VN_CANVAS_RATIOS } from "../vn.js";
import { cropOf, everyClip, given, itemRefs, needAtLeastOne, oneItem, strokeOf } from "./shared.js";

/** set_locked takes at most this many items per call. */
const MAX_LOCKED = 100;
/** A crop is never narrower or lower than this fraction of the picture. */
const MIN_CROP = 0.05;
const STABILIZATION = ["off", "min-crop", "recommended", "max-stable"];
const FRAME_RATES = ["original", 30, 50, 60];

/** Freeze one frame of a main-track clip: the clip is split at the time and a 1.5 s picture of that frame goes between. */
export const freezeFrameBlock: BlockSpec = {
  name: "freeze_frame",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", required: true, min: 0 },
  },
  run(a, ctx) {
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "freeze_frame splits the clip and puts a 1.5 s picture in: the clip's id is gone and later clips move; read get_items again for the new ids. It is not repeatable (every call adds another picture): never repeat the call. Photos are refused: it is for video clips.",
    );
    ctx.steps.add(
      "freeze_frame",
      { projectId: PROJECT, itemId: target, atSec: a.at },
      { targets: [target], rebase: "bound" },
    );
  },
};

/** Play each clip backwards (reversed true) or forwards again (false). */
export const reverseClipBlock: BlockSpec = {
  name: "reverse_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    reversed: { type: "boolean", required: true },
  },
  run(a, ctx) {
    ctx.notes.push(
      "reverse_clip mutes a reversed clip and VN bakes a reversed copy in the background: the revision may change once more when that finishes, so read the project's revision again before the next edit.",
    );
    everyClip(ctx, "reverse_clip", a, { reversed: a.reversed });
  },
};

/** Move a clip between the main track and the overlay lanes; the clip may get a new id, saved under `as`. */
export const moveToTrackBlock: BlockSpec = {
  name: "move_to_track",
  kind: "output",
  needsAs: true,
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    target: { type: "string", required: true, enum: ["overlay", "main"] },
  },
  run(a, ctx) {
    const ref = a.ref as string;
    if (ctx.as === ref) {
      throw new UsageError(`${ctx.where} move_to_track.as: must differ from ref (the original id may be gone)`);
    }
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "move_to_track: the clip may get a new id (read newItemId and store it under the step's saveAs, not changedItemIds); moving to the overlay lanes drops its transition, and the clips after it on the main track close up unless the track keeps gaps. Keyframes that move or resize the picture travel with the clip but are relative to the track's base size: look at the result with preview_frames and adjust them with keyframes if the picture moved.",
    );
    ctx.steps.add(
      "move_to_track",
      { projectId: PROJECT, itemId: target, target: a.target },
      { saveAs: ctx.as ?? null, targets: [target], rebase: "bound" },
    );
  },
};

/** Lock the listed items so they cannot be moved by accident, or unlock them. */
export const lockItemsBlock: BlockSpec = {
  name: "lock_items",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    locked: { type: "boolean", required: true },
  },
  run(a, ctx) {
    const refs = itemRefs(ctx, "lock_items", a.items, MAX_LOCKED);
    ctx.notes.push(
      a.locked === true
        ? "lock_items: audio items cannot be locked."
        : "lock_items unlocks: only what the user asked to unlock.",
    );
    ctx.steps.add("set_locked", { projectId: PROJECT, itemIds: refs, locked: a.locked }, { targets: refs });
  },
};

/** Show only a part of each clip's picture; without `crop` the whole picture shows again. */
export const clipCropBlock: BlockSpec = {
  name: "clip_crop",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    crop: { type: "object" },
  },
  run(a, ctx) {
    const crop = a.crop === undefined ? undefined : cropOf(a.crop, `${ctx.where} clip_crop.crop`, MIN_CROP);
    ctx.notes.push(
      "clip_crop is for main-track clips (crop an overlay with overlay_edit: frame and crop); a clip with x, y or scale keyframes refuses a crop, so crop it first.",
    );
    everyClip(ctx, "set_crop", a, crop ? { crop } : {});
  },
};

/** The project's picture shape, from VN's menu (original follows the first clip). */
export const aspectRatioBlock: BlockSpec = {
  name: "aspect_ratio",
  kind: "output",
  args: { aspect: { type: "string", required: true, enum: VN_CANVAS_RATIOS } },
  run(a, ctx) {
    ctx.notes.push(
      "aspect_ratio clears the crops of the main-track clips: crop them again afterwards (clip_crop) and change the shape before cropping.",
    );
    ctx.steps.add("set_aspect_ratio", { projectId: PROJECT, aspectRatio: a.aspect }, { rebase: "bound" });
  },
};

/** Separate the sound of each video clip into an audio item (extracted true), or put it back. */
export const extractAudioBlock: BlockSpec = {
  name: "extract_audio",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    extracted: { type: "boolean", required: true },
  },
  run(a, ctx) {
    ctx.notes.push(
      "extract_audio is refused for photos, clips without sound, muted clips (turn the sound on with set_clip_audio first), speed-changed clips, reversed clips and clips already separated.",
    );
    everyClip(ctx, "set_clip_extract_audio", a, { extracted: a.extracted });
  },
};

/** Frame rate interpolation and stabilization of each video clip. VN works on it in the background. */
export const videoQualityBlock: BlockSpec = {
  name: "video_quality",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    frame_rate: { type: "string", enum: FRAME_RATES },
    stabilization: { type: "string", enum: STABILIZATION },
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "video_quality", a, ["frame_rate", "stabilization"]);
    ctx.notes.push(
      "video_quality runs in the background: follow each call's job with get_job before the next stage; never repeat the call.",
    );
    everyClip(ctx, "set_video_quality", a, given(a, { frame_rate: "frameRate", stabilization: "stabilization" }));
  },
};

/** Remove the background of each video clip (enabled true) or bring it back (false); local and free. */
export const cutoutVideoBlock: BlockSpec = {
  name: "cutout_video",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    enabled: { type: "boolean", required: true },
    expand: { type: "number", min: -20, max: 20 },
    feather: { type: "number", min: 0, max: 100 },
    stroke: { type: "object" },
  },
  run(a, ctx) {
    if (a.enabled === false) {
      for (const k of ["expand", "feather", "stroke"]) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} cutout_video.${k}: not used when enabled is false`);
      }
    }
    const stroke = a.stroke === undefined ? undefined : strokeOf(a.stroke, `${ctx.where} cutout_video.stroke`);
    ctx.notes.push(
      "cutout_video makes the masks in the background: follow each call's job with get_job; it is free and local.",
    );
    everyClip(ctx, "set_cutout_video", a, {
      enabled: a.enabled,
      ...given(a, { expand: "expand", feather: "feather" }),
      ...(stroke ? { stroke } : {}),
    });
  },
};

export const CLIP_BLOCKS: BlockSpec[] = [
  freezeFrameBlock,
  reverseClipBlock,
  moveToTrackBlock,
  lockItemsBlock,
  clipCropBlock,
  aspectRatioBlock,
  extractAudioBlock,
  videoQualityBlock,
  cutoutVideoBlock,
];
