import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { VN_BACKGROUND_TYPES, VN_SPEED_CURVES, VN_ZOOMS } from "../vn.js";
import {
  checkFrame,
  checkTrim,
  eachItem,
  everyClip,
  exactlyOne,
  given,
  inRange,
  needAtLeastOne,
  range,
  requireIndex,
  requireItems,
} from "./shared.js";

/** The transition that leaves each main-track clip but the last (a free VN transition; AI styles spend credits). */
export const transitionsBlock: BlockSpec = {
  name: "transitions",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    type: { type: "string", required: true },
    duration: { type: "number", min: 0.2, max: 5 },
  },
  run(a, ctx) {
    const type = a.type as string;
    if (type.startsWith("ai:")) {
      throw new UsageError(`${ctx.where} transitions.type: AI transitions spend credits and are not supported here`);
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(type)) {
      throw new UsageError(`${ctx.where} transitions.type: must be a transition name like dissolve`);
    }
    const count = a.count as number;
    if (count < 2) throw new UsageError(`${ctx.where} transitions.count: needs at least 2 clips`);
    requireItems(ctx, a.ref as string, count);
    const duration = a.duration === undefined ? {} : { durationSec: a.duration };
    eachItem(ctx, "set_transition", a.ref as string, range(count - 1), { type, ...duration });
  },
};

/** A slow zoom or pan across each main-track clip (Ken Burns). */
export const clipZoomBlock: BlockSpec = {
  name: "clip_zoom",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    zoom: { type: "string", required: true, enum: VN_ZOOMS },
  },
  run(a, ctx) {
    everyClip(ctx, "set_clip_zoom", a, { zoom: a.zoom });
  },
};

/** A constant speed or one of VN's preset speed curves on each video clip. */
export const clipSpeedBlock: BlockSpec = {
  name: "clip_speed",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    speed: { type: "number", min: 0.1, max: 100 },
    curve: { type: "string", enum: VN_SPEED_CURVES },
  },
  run(a, ctx) {
    exactlyOne(ctx, "clip_speed", a, "speed", "curve");
    ctx.notes.push(
      "clip_speed changes clip lengths and later clips move: run it before blocks that use timeline times.",
    );
    everyClip(ctx, "set_clip_speed", a, given(a, { speed: "speed", curve: "curve" }));
  },
};

/** One VN effect (an id from search_resources kind fx) on each clip; null skips until the preset is chosen. */
export const clipFxBlock: BlockSpec = {
  name: "clip_fx",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    fx_id: { type: "string", required: true, nullable: true },
    start: { type: "number", min: 0 },
    duration: { type: "number", positive: true },
  },
  run(a, ctx) {
    if (!a.fx_id) {
      ctx.notes.push("No effect preset: effects skipped.");
      return;
    }
    everyClip(ctx, "set_clip_fx", a, { fxId: a.fx_id, ...given(a, { start: "startSec", duration: "durationSec" }) });
  },
};

/** The fill behind main-track clips that do not cover the canvas: a colour, a preset gradient or a blurred copy. */
export const backgroundBlock: BlockSpec = {
  name: "background",
  kind: "output",
  args: {
    type: { type: "string", required: true, enum: VN_BACKGROUND_TYPES },
    color: { type: "string" },
    gradient_preset: { type: "integer", min: 1, max: 28 },
    blur: { type: "number", min: 0, max: 100 },
  },
  run(a, ctx) {
    const type = a.type as string;
    const used: Record<string, string[]> = { color: ["color"], gradient: ["gradient_preset"], blur: ["blur"] };
    for (const arg of ["color", "gradient_preset", "blur"]) {
      if (a[arg] !== undefined && !used[type]?.includes(arg)) {
        throw new UsageError(`${ctx.where} background.${arg}: not used by type ${type}`);
      }
    }
    if (type === "color") {
      if (a.color === undefined) throw new UsageError(`${ctx.where} background.color: needed for type color`);
      if (!/^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(a.color as string)) {
        throw new UsageError(`${ctx.where} background.color: must be #RRGGBB or #RRGGBBAA`);
      }
      ctx.steps.add("set_background", { projectId: PROJECT, type, color: a.color });
    } else if (type === "gradient") {
      if (a.gradient_preset === undefined) {
        throw new UsageError(`${ctx.where} background.gradient_preset: needed for type gradient`);
      }
      ctx.steps.add("set_background", { projectId: PROJECT, type, gradientPreset: a.gradient_preset });
    } else {
      ctx.steps.add("set_background", { projectId: PROJECT, type, ...(a.blur !== undefined ? { blur: a.blur } : {}) });
    }
  },
};

const AUDIO_EDIT_FIELDS = ["volume", "fade_in", "fade_out", "start", "trim_start", "trim_end", "duration"];

/** Volume, fades, place and the part that plays of one music or sound-effect item saved under `ref`. */
export const audioEditBlock: BlockSpec = {
  name: "audio_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 },
    start: { type: "number", min: 0 },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    duration: { type: "number", min: 0.05 },
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "audio_edit", a, AUDIO_EDIT_FIELDS);
    checkTrim(ctx, "audio_edit", a);
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    const fields = given(a, {
      volume: "volume",
      fade_in: "fadeInSec",
      fade_out: "fadeOutSec",
      start: "atSec",
      trim_start: "trimStartSec",
      trim_end: "trimEndSec",
      duration: "durationSec",
    });
    eachItem(ctx, "update_audio", ref, [index], fields);
  },
};

/** The own sound of each video clip: volume, mute and fades (photos and silent videos have none). */
export const clipAudioBlock: BlockSpec = {
  name: "clip_audio",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    volume: { type: "number", min: 0, max: 1 },
    muted: { type: "boolean" },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 },
    // One of VN's local voice effects (an id from search_resources kind audio_effect); "none" brings the original back.
    voice_effect: { type: "string" },
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "clip_audio", a, ["volume", "muted", "fade_in", "fade_out", "voice_effect"]);
    everyClip(
      ctx,
      "set_clip_audio",
      a,
      given(a, {
        volume: "volume",
        muted: "muted",
        fade_in: "fadeInSec",
        fade_out: "fadeOutSec",
        voice_effect: "voiceEffect",
      }),
    );
  },
};

/** add_sticker takes at most this many elements per call. */
const MAX_STICKERS_PER_CALL = 30;
const STICKER_FIELDS = new Set(["id", "at", "duration", "frame", "opacity", "rotation"]);

/** One sticker entry of the recipe as VN's add_sticker takes it; null when its preset id is not chosen yet. */
function stickerEntry(raw: unknown, at: string): Record<string, unknown> | null {
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) {
    if (!STICKER_FIELDS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (raw.id === null) return null;
  if (typeof raw.id !== "string" || raw.id === "") throw new UsageError(`${at}.id: must be text`);
  if (!inRange(raw.at, 0, 360000)) throw new UsageError(`${at}.at: must be a number of at least 0`);
  if (raw.duration !== undefined && !inRange(raw.duration, 0.05, 360000)) {
    throw new UsageError(`${at}.duration: must be a number of at least 0.05`);
  }
  if (raw.opacity !== undefined && !inRange(raw.opacity, 0, 1)) {
    throw new UsageError(`${at}.opacity: must be a number from 0 to 1`);
  }
  if (raw.rotation !== undefined && !inRange(raw.rotation, -3600, 3600)) {
    throw new UsageError(`${at}.rotation: must be a number from -3600 to 3600`);
  }
  const f = raw.frame;
  if (f !== undefined) checkFrame(f, at);
  return {
    id: raw.id,
    atSec: raw.at,
    ...(raw.duration !== undefined ? { durationSec: raw.duration } : {}),
    ...(f !== undefined ? { frame: f } : {}),
    ...(raw.opacity !== undefined ? { opacity: raw.opacity } : {}),
    ...(raw.rotation !== undefined ? { rotation: raw.rotation } : {}),
  };
}

/** Stickers, shapes and frames from VN's element library (ids from search_resources); never a file of the pack's own. */
export const stickersBlock: BlockSpec = {
  name: "stickers",
  kind: "output",
  needsAs: true,
  args: { stickers: { type: "array", required: true } },
  run(a, ctx) {
    const list = a.stickers as unknown[];
    const entries = list.map((raw, i) => stickerEntry(raw, `${ctx.where} stickers[${i}]`));
    const chosen = entries.filter((e): e is Record<string, unknown> => e !== null);
    const skipped = entries.length - chosen.length;
    if (skipped > 0) {
      ctx.notes.push(`${skipped} sticker${skipped === 1 ? "" : "s"} without a preset id skipped.`);
    }
    for (let i = 0; i < chosen.length; i += MAX_STICKERS_PER_CALL) {
      ctx.steps.add(
        "add_sticker",
        { projectId: PROJECT, stickers: chosen.slice(i, i + MAX_STICKERS_PER_CALL) },
        { saveAs: ctx.as ?? null, rebase: "bound" },
      );
    }
  },
};

/** Trims one video or photo clip saved under `ref`: new in and out points in source seconds, or a new length. */
export const trimClipBlock: BlockSpec = {
  name: "trim_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    duration: { type: "number", min: 0.05 },
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "trim_clip", a, ["trim_start", "trim_end", "duration"]);
    checkTrim(ctx, "trim_clip", a);
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    eachItem(
      ctx,
      "trim_clip",
      ref,
      [index],
      given(a, { trim_start: "trimStartSec", trim_end: "trimEndSec", duration: "durationSec" }),
    );
  },
};

/** A sound effect at a time: one of VN's built-in effects (a preset id) or a file the user brings. */
export const soundEffectBlock: BlockSpec = {
  name: "sound_effect",
  kind: "output",
  needsAs: true,
  args: {
    sound_effect_id: { type: "string", nullable: true },
    own_path: { type: "string", fromInput: true },
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.05 },
    volume: { type: "number", min: 0, max: 1 },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 },
  },
  run(a, ctx) {
    const own = a.own_path as string | undefined;
    const builtIn = a.sound_effect_id as string | null | undefined;
    if (own === undefined && builtIn === undefined) {
      throw new UsageError(`${ctx.where} sound_effect: give sound_effect_id or own_path`);
    }
    if (own !== undefined && builtIn) {
      throw new UsageError(`${ctx.where} sound_effect: give sound_effect_id or own_path, not both`);
    }
    if (own === undefined && !builtIn) {
      ctx.notes.push("No sound effect preset: the sound effect is skipped.");
      return;
    }
    ctx.steps.add(
      "add_audio",
      {
        projectId: PROJECT,
        kind: "sound-effect",
        ...(own !== undefined ? { path: own } : { soundEffectId: builtIn }),
        atSec: a.at,
        ...given(a, { duration: "durationSec", volume: "volume", fade_in: "fadeInSec", fade_out: "fadeOutSec" }),
      },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

export const EDIT_BLOCKS: BlockSpec[] = [
  soundEffectBlock,
  trimClipBlock,
  audioEditBlock,
  clipAudioBlock,
  stickersBlock,
  transitionsBlock,
  clipZoomBlock,
  clipSpeedBlock,
  clipFxBlock,
  backgroundBlock,
];
