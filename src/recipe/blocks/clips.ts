import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { VN_CANVAS_RATIOS } from "../vn.js";
import { everyClip, given, inRange, item, itemRefs, needAtLeastOne, requireIndex } from "./shared.js";

/** set_locked takes at most this many items per call. */
const MAX_LOCKED = 100;
/** The crop VN takes: the part of the picture to keep, in fractions of the picture. */
const CROP_FIELDS = ["x", "y", "width", "height"];
/** A crop is never narrower or lower than this fraction of the picture. */
const MIN_CROP = 0.05;
const STABILIZATION = ["off", "min-crop", "recommended", "max-stable"];
const FRAME_RATES = ["original", 30, 50, 60];
/** Outline styles of set_cutout_video (paper and dotted are not in VN). */
const STROKE_STYLES = ["none", "outline", "solid", "offset", "glow", "solid-glow", "outline-glow", "shadow"];
/** The size and distance each outline style takes, with VN's ranges. */
const STROKE_RANGES: Record<string, Record<string, [number, number]>> = {
  outline: { size: [0, 100] },
  solid: { size: [0, 100], distance: [0, 100] },
  "solid-glow": { size: [0, 100], distance: [0, 100] },
  "outline-glow": { size: [0, 100] },
  glow: { size: [0, 60] },
  offset: { size: [-50, 50], distance: [-50, 50] },
};
const STROKE_FIELDS = ["color", "distance", "opacity", "size", "style"];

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
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    ctx.notes.push(
      "freeze_frame splits the clip and puts a 1.5 s picture in: the clip's id is gone and later clips move; read get_items again for the new ids.",
    );
    ctx.steps.add(
      "freeze_frame",
      { projectId: PROJECT, itemId: item(ref, index), atSec: a.at },
      { targets: [item(ref, index)], rebase: "bound" },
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

/** Move a clip between the main track and the overlay lanes; the clip may get a new id, saved under `as` if given. */
export const moveToTrackBlock: BlockSpec = {
  name: "move_to_track",
  kind: "output",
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
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    ctx.notes.push(
      "move_to_track: the clip may get a new id (read newItemId and store it under the step's saveAs, not changedItemIds); moving to the overlay lanes drops its transition, and the clips after it on the main track close up unless the track keeps gaps.",
    );
    ctx.steps.add(
      "move_to_track",
      { projectId: PROJECT, itemId: item(ref, index), target: a.target },
      { saveAs: ctx.as ?? null, targets: [item(ref, index)], rebase: "bound" },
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
    const refs = itemRefs(ctx, "lock_items", a.items, MAX_LOCKED).map((r) => item(r.ref, r.index));
    ctx.notes.push(
      a.locked === true
        ? "lock_items: audio items cannot be locked."
        : "lock_items unlocks: only what the user asked to unlock.",
    );
    ctx.steps.add("set_locked", { projectId: PROJECT, itemIds: refs, locked: a.locked }, { targets: refs });
  },
};

/** The crop as VN takes it, checked; every field is a fraction of the picture. */
function cropOf(value: unknown, where: string): Record<string, number> {
  const at = `${where} clip_crop.crop`;
  if (!isObject(value)) throw new UsageError(`${at}: must be { x, y, width, height }`);
  for (const k of Object.keys(value)) {
    if (!CROP_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (CROP_FIELDS.some((k) => value[k] === undefined)) {
    throw new UsageError(`${at}: needs x, y, width and height`);
  }
  for (const k of CROP_FIELDS) {
    const min = k === "width" || k === "height" ? MIN_CROP : 0;
    if (!inRange(value[k], min, 1)) throw new UsageError(`${at}.${k}: must be a number from ${min} to 1`);
  }
  const c = value as { x: number; y: number; width: number; height: number };
  if (c.x + c.width > 1 + 1e-9 || c.y + c.height > 1 + 1e-9) {
    throw new UsageError(`${at}: must lie inside the picture`);
  }
  return { x: c.x, y: c.y, width: c.width, height: c.height };
}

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
    const crop = a.crop === undefined ? undefined : cropOf(a.crop, ctx.where);
    ctx.notes.push("clip_crop: a clip with x, y or scale keyframes refuses a crop; crop it first.");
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

/** The outline around a cut-out subject as VN takes it, checked. */
function strokeOf(value: unknown, where: string): Record<string, unknown> {
  const at = `${where} cutout_video.stroke`;
  if (!isObject(value)) throw new UsageError(`${at}: must be an object with a style`);
  for (const k of Object.keys(value)) {
    if (!STROKE_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (typeof value.style !== "string" || !STROKE_STYLES.includes(value.style)) {
    throw new UsageError(`${at}.style: must be one of ${STROKE_STYLES.join(", ")}`);
  }
  if (value.color !== undefined && (typeof value.color !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(value.color))) {
    throw new UsageError(`${at}.color: must be #RRGGBB`);
  }
  if (value.opacity !== undefined && !inRange(value.opacity, 0, 100)) {
    throw new UsageError(`${at}.opacity: must be a number from 0 to 100`);
  }
  // Size and distance exist only for some styles, each with its own range (the panel's units).
  const ranges = STROKE_RANGES[value.style] ?? {};
  for (const k of ["size", "distance"]) {
    if (value[k] === undefined) continue;
    const range = ranges[k];
    if (!range) throw new UsageError(`${at}.${k}: not used with the style ${value.style}`);
    if (!inRange(value[k], range[0], range[1])) {
      throw new UsageError(`${at}.${k}: must be a number from ${range[0]} to ${range[1]}`);
    }
  }
  return value;
}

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
    const stroke = a.stroke === undefined ? undefined : strokeOf(a.stroke, ctx.where);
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
