import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockContext, BlockSpec } from "../types.js";
import { VN_BACKGROUND_TYPES, VN_SPEED_CURVES, VN_ZOOMS } from "../vn.js";
import {
  CREDIT_RULES,
  checkFrame,
  checkTrim,
  colorOf,
  eachItem,
  everyClip,
  exactlyOne,
  given,
  inRange,
  MAX_SECONDS,
  needAtLeastOne,
  oneItem,
  range,
  requireItems,
} from "./shared.js";

/** A free VN transition name: lower case words joined by hyphens (an AI style is `transitions` territory, it spends credits). */
const FREE_TRANSITION = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** What an AI transition style looks like: ai:custom, ai:<name>. */
const AI_STYLE = /^ai:[a-z0-9]+(-[a-z0-9]+)*$/;

/** The arguments that go with the style: an AI style takes a prompt (ai:custom) and an end; a free one takes neither. */
function checkStyleArgs(a: Record<string, unknown>, at: string, type: string): void {
  if (type.startsWith("ai:")) {
    if (type === "ai:custom" && a.prompt === undefined) throw new UsageError(`${at}.prompt: needed with ai:custom`);
    if (type !== "ai:custom" && a.prompt !== undefined) throw new UsageError(`${at}.prompt: only for ai:custom`);
    // VN counts the trimmed text in UTF-16 units: 3 to 2500.
    if (a.prompt !== undefined) {
      const length = String(a.prompt).trim().length;
      if (length < 3 || length > 2500) throw new UsageError(`${at}.prompt: must be 3 to 2500 characters`);
    }
    if (a.end_image !== undefined && a.end_picture !== undefined) {
      throw new UsageError(`${at}.end_picture: give end_image or end_picture, not both`);
    }
  } else {
    for (const k of ["prompt", "end_image", "end_picture"]) {
      if (a[k] !== undefined) throw new UsageError(`${at}.${k}: only for AI styles`);
    }
  }
}

/** The clips named in `only`: at least one, each once, from the first to the last that can take the style. */
function checkOnly(only: number[], at: string, type: string, count: number): void {
  if (only.length === 0) throw new UsageError(`${at}.only: needs at least one clip`);
  // An AI style may name the last clip of ref: whether a clip follows it on the main track is VN's to decide.
  const last = type.startsWith("ai:") ? count - 1 : count - 2;
  for (const [i, k] of only.entries()) {
    if (!Number.isInteger(k) || k < 0 || k > last) {
      throw new UsageError(`${at}.only: each must be a clip from 0 to ${last}`);
    }
    if (only.indexOf(k) !== i) throw new UsageError(`${at}.only: ${k} is listed twice`);
  }
}

/**
 * The transition that leaves each main-track clip but the last, or only the clips named in `only`. A free VN transition
 * by default; an AI style (ai:custom with a prompt, ai:<name>) is generated on VN's server: it spends credits and sends
 * frames of the clips, for each clip, so the clips must be named.
 */
const transitionsBlock: BlockSpec = {
  name: "transitions",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    type: { type: "string", required: true },
    duration: { type: "number", min: 0.2, max: 5 },
    // Clips (0 is the first) whose leaving transition is set; all but the last when left out. AI styles need it.
    only: { type: "number[]" },
    // AI styles only: ai:custom takes a prompt; the end of the transition is the next clip, nothing, or a picture.
    prompt: { type: "string" },
    end_image: { type: "string", enum: ["next", "none"] },
    end_picture: { type: "string", fromInput: true },
    // One clip has nothing to change into: do nothing and say so, instead of refusing (for a pack whose clips may be one).
    allow_single: { type: "boolean" },
  },
  run(a, ctx) {
    const at = `${ctx.where} transitions`;
    const type = a.type as string;
    const ai = type.startsWith("ai:");
    const count = a.count as number;
    if (ai) {
      if (!AI_STYLE.test(type)) throw new UsageError(`${at}.type: an AI style looks like ai:custom`);
      if (a.duration !== undefined) throw new UsageError(`${at}.duration: not for AI styles`);
      if (a.only === undefined) {
        throw new UsageError(`${at}.only: AI transitions cost credits for each clip: name the clips`);
      }
    } else if (!FREE_TRANSITION.test(type)) {
      throw new UsageError(`${at}.type: must be a transition name like dissolve`);
    }
    if (count < 2 && a.allow_single === true) {
      ctx.notes.push("transitions: there is one clip, which has nothing to change into, so no transition is set.");
      return;
    }
    if (count < 2) throw new UsageError(`${at}.count: needs at least 2 clips`);
    requireItems(ctx, a.ref as string, count);
    checkStyleArgs(a, at, type);
    const only = a.only as number[] | undefined;
    if (only) checkOnly(only, at, type, count);
    if (ai && only?.includes(count - 1)) {
      ctx.notes.push(
        "transitions: the last clip of ref is the last clip of the main track only if no clip follows it: then ai:custom ends the video (no end image) and the other AI styles are refused; with a clip after it VN makes the transition into that clip.",
      );
    }
    if (ai) {
      ctx.notes.push(
        `transitions ${type} spends credits and sends frames of the clips to VN's server, for each clip named. It adds a generated clip to the main track and pushes the later clips back, so the project gets longer: read the project and rebuild the later stages that use timeline times. ${CREDIT_RULES}`,
      );
    }
    const fields = ai
      ? {
          type,
          ...given(a, { prompt: "prompt", end_image: "endImage", end_picture: "endImage" }),
        }
      : { type, ...(a.duration === undefined ? {} : { durationSec: a.duration }) };
    // An AI transition is a new clip: later times move, so its steps are bound to the stage.
    eachItem(ctx, "set_transition", a.ref as string, only ?? range(count - 1), fields, {
      rebase: ai ? "bound" : "safe",
    });
  },
};

/**
 * A different free transition at each boundary of a run of main-track clips: `items` is a list of `{ at, type, duration? }`, where
 * `at` is the clip (0 is the first) whose leaving transition is set. For a reference that changes its way of cutting from boundary
 * to boundary (what `analyze video` lists); the other boundaries are left as they are. An AI style is not taken here: it spends
 * credits for each clip, so it goes through `transitions` with its credit rules.
 */
/** The fields of one entry of `transition_list.items`. */
const LIST_ITEM_FIELDS = new Set(["at", "type", "duration"]);

const transitionListBlock: BlockSpec = {
  name: "transition_list",
  kind: "output",
  args: {
    // one saved block, or several in playing order (a main track of colour clips and media added block by block)
    ref: { type: "any", required: true },
    count: { type: "integer", required: true, min: 2 },
    items: { type: "array", required: true, ownLimit: true },
  },
  run(a, ctx) {
    const at = `${ctx.where} transition_list`;
    const raw = a.items as unknown[];
    const count = a.count as number;
    if (raw.length === 0) throw new UsageError(`${at}.items: needs at least one entry`);
    if (raw.length > count - 1)
      throw new UsageError(`${at}.items: at most ${count - 1} entries, one for each boundary`);
    const clips = clipsOf(ctx, at, a.ref, count);
    const seen = new Set<number>();
    for (const [n, entry] of raw.entries()) {
      const where = `${at}.items[${n}]`;
      if (!isObject(entry)) throw new UsageError(`${where}: must be an object with at and type`);
      for (const k of Object.keys(entry)) {
        if (!LIST_ITEM_FIELDS.has(k)) throw new UsageError(`${where}.${k}: unknown field`);
      }
      const clip = entry.at as number;
      if (!Number.isInteger(clip) || clip < 0 || clip > count - 2) {
        throw new UsageError(`${where}.at: must be a clip from 0 to ${count - 2}`);
      }
      if (seen.has(clip)) throw new UsageError(`${where}.at: ${clip} is listed twice`);
      seen.add(clip);
      const type = entry.type;
      if (typeof type !== "string" || type.startsWith("ai:")) {
        throw new UsageError(
          `${where}.type: must be a free transition name like dissolve (AI styles go through transitions)`,
        );
      }
      if (!FREE_TRANSITION.test(type)) throw new UsageError(`${where}.type: must be a transition name like dissolve`);
      if (entry.duration !== undefined && !inRange(entry.duration, 0.2, 5)) {
        throw new UsageError(`${where}.duration: must be a number from 0.2 to 5`);
      }
      const [ref, index] = clips[clip] as [string, number];
      eachItem(
        ctx,
        "set_transition",
        ref,
        [index],
        { type, ...given(entry, { duration: "durationSec" }) },
        { rebase: "safe" },
      );
    }
  },
};

/** The clips of one saved block or of several in order, as [ref, index] pairs; their number must be `count`. */
function clipsOf(ctx: BlockContext, at: string, ref: unknown, count: number): [string, number][] {
  const refs = typeof ref === "string" ? [ref] : ref;
  if (!Array.isArray(refs) || refs.length === 0 || !refs.every((r): r is string => typeof r === "string" && r !== "")) {
    throw new UsageError(`${at}.ref: must be a saved name, or a list of saved names in playing order`);
  }
  requireItems(ctx, refs, count);
  return refs.flatMap((r) => range(ctx.facts.items?.[r]?.length ?? 0).map((i): [string, number] => [r, i]));
}

/** A slow zoom or pan across each main-track clip (Ken Burns). */
const clipZoomBlock: BlockSpec = {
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

/** A custom speed curve as VN takes it: 2 to 20 points, from x 0 to x 1, x rising, speed 0.1 to 10. */
function curvePoints(raw: unknown, at: string): { x: number; speed: number }[] {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 20) throw new UsageError(`${at}: needs 2 to 20 points`);
  const points = raw.map((p, n) => {
    if (!isObject(p)) throw new UsageError(`${at}[${n}]: must be an object with x and speed`);
    for (const k of Object.keys(p)) {
      if (k !== "x" && k !== "speed") throw new UsageError(`${at}[${n}].${k}: unknown field`);
    }
    if (!inRange(p.x, 0, 1)) throw new UsageError(`${at}[${n}].x: must be a number from 0 to 1`);
    if (!inRange(p.speed, 0.1, 10)) throw new UsageError(`${at}[${n}].speed: must be a number from 0.1 to 10`);
    return { x: p.x as number, speed: p.speed as number };
  });
  if (points[0]?.x !== 0 || points[points.length - 1]?.x !== 1) {
    throw new UsageError(`${at}: must start at x 0 and end at x 1`);
  }
  if (points.some((p, n) => n > 0 && p.x <= (points[n - 1]?.x ?? 0))) throw new UsageError(`${at}: x must rise`);
  return points;
}

/** Whether a constant speed is one VN on Windows offers: 0.1 to 5 in steps of 0.1, whole numbers 6 to 10, then 20 to 100 in steps of 10. */
function onSpeedScale(speed: number): boolean {
  const tenths = Math.round(speed * 10);
  if (Math.abs(speed * 10 - tenths) > 1e-9) return false;
  if (speed <= 5) return tenths >= 1;
  if (speed <= 10) return Number.isInteger(speed) && speed >= 6;
  return speed >= 20 && speed <= 100 && speed % 10 === 0;
}

/** A constant speed or one of VN's preset speed curves on each video clip. */
const clipSpeedBlock: BlockSpec = {
  name: "clip_speed",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    speed: { type: "number", min: 0.1, max: 100 },
    curve: { type: "string", enum: VN_SPEED_CURVES },
    curve_points: { type: "array", ownLimit: true },
  },
  run(a, ctx) {
    exactlyOne(ctx, "clip_speed", a, "speed", "curve", "curve_points");
    ctx.notes.push(
      "clip_speed changes clip lengths and later clips move: run it before blocks that use timeline times.",
    );
    if (typeof a.speed === "number" && !onSpeedScale(a.speed)) {
      ctx.notes.push(
        `${ctx.where} clip_speed.speed ${a.speed} is not on VN's speed scale (0.1 to 5 in steps of 0.1, then 6 to 10, then 20 to 100 in steps of 10): VN on Windows may refuse or round it, so check the result.`,
      );
    }
    const custom =
      a.curve_points === undefined
        ? {}
        : { curvePoints: curvePoints(a.curve_points, `${ctx.where} clip_speed.curve_points`) };
    everyClip(ctx, "set_clip_speed", a, { ...given(a, { speed: "speed", curve: "curve" }), ...custom });
  },
};

/** The control values of a body effect: numbers by key, never with `none`. */
function checkFxParams(a: Record<string, unknown>, ctx: BlockContext): void {
  if (a.fx_id === "none") throw new UsageError(`${ctx.where} clip_fx.params: not with fx_id none`);
  for (const [k, v] of Object.entries(a.params as Record<string, unknown>)) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new UsageError(`${ctx.where} clip_fx.params.${k}: must be a number`);
    }
  }
  ctx.notes.push(
    "clip_fx params are for body effects only (a basic effect refuses them); the keys and ranges come from get_resource (kind fx) for the effect id.",
  );
}

/** One VN effect (an id from search_resources kind fx) on each clip; null skips until the preset is chosen. */
const clipFxBlock: BlockSpec = {
  name: "clip_fx",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    fx_id: { type: "string", required: true, nullable: true },
    start: { type: "number", min: 0 },
    duration: { type: "number", positive: true },
    params: { type: "object" },
  },
  run(a, ctx) {
    if (!a.fx_id) {
      ctx.notes.push("No effect preset: effects skipped.");
      return;
    }
    if (a.params !== undefined) checkFxParams(a, ctx);
    everyClip(ctx, "set_clip_fx", a, {
      fxId: a.fx_id,
      ...given(a, { start: "startSec", duration: "durationSec", params: "params" }),
    });
  },
};

/** The colours, stops and angle of a custom gradient: 2 to 16 colours, one stop each from 0 to 1 and not going back. */
function customGradient(a: Record<string, unknown>, at: string): Record<string, unknown> {
  const colors = a.gradient_colors as string[];
  if (colors.length < 2 || colors.length > 16) throw new UsageError(`${at}.gradient_colors: needs 2 to 16 colours`);
  for (const [n, c] of colors.entries()) colorOf(c, `${at}.gradient_colors[${n}]`);
  const stops = a.gradient_stops as number[] | undefined;
  if (stops !== undefined) {
    if (stops.length !== colors.length) throw new UsageError(`${at}.gradient_stops: needs one stop per colour`);
    if (stops.some((v, n) => v < 0 || v > 1 || (n > 0 && v < (stops[n - 1] ?? 0)))) {
      throw new UsageError(`${at}.gradient_stops: must be from 0 to 1 and not go back`);
    }
  }
  return { colors, ...given(a, { gradient_angle: "angle" }), ...(stops !== undefined ? { stops } : {}) };
}

/** What set_background gets besides the project and the type, checked for the chosen type. */
function backgroundFill(a: Record<string, unknown>, type: string, at: string): Record<string, unknown> {
  if (type === "color") {
    if (a.color === undefined) throw new UsageError(`${at}.color: needed for type color`);
    colorOf(a.color, `${at}.color`, { alpha: true });
    return { color: a.color };
  }
  if (type === "gradient") {
    const custom = a.gradient_colors !== undefined;
    if (a.gradient_preset === undefined && !custom)
      throw new UsageError(`${at}: give gradient_preset or gradient_colors`);
    if (a.gradient_preset !== undefined && custom) {
      throw new UsageError(`${at}: give gradient_preset or gradient_colors, not both`);
    }
    if (custom) return { gradient: customGradient(a, at) };
    for (const k of ["gradient_angle", "gradient_stops"]) {
      if (a[k] !== undefined) throw new UsageError(`${at}.${k}: needs gradient_colors`);
    }
    return { gradientPreset: a.gradient_preset };
  }
  if (type === "image") {
    if (a.image_path === undefined) throw new UsageError(`${at}.image_path: needed for type image`);
    return { imagePath: a.image_path, ...given(a, { blur: "blur" }) };
  }
  return given(a, { blur: "blur" });
}

/** The fill behind main-track clips that do not cover the canvas: a colour, a preset gradient or a blurred copy. */
const backgroundBlock: BlockSpec = {
  name: "background",
  kind: "output",
  args: {
    type: { type: "string", required: true, enum: VN_BACKGROUND_TYPES },
    color: { type: "string" },
    gradient_preset: { type: "integer", min: 1, max: 28 },
    gradient_colors: { type: "string[]" },
    gradient_angle: { type: "number" },
    gradient_stops: { type: "number[]" },
    image_path: { type: "string", fromInput: true },
    blur: { type: "number", min: 0, max: 100 },
  },
  run(a, ctx) {
    const type = a.type as string;
    const used: Record<string, string[]> = {
      color: ["color"],
      gradient: ["gradient_preset", "gradient_colors", "gradient_angle", "gradient_stops"],
      blur: ["blur"],
      image: ["image_path", "blur"],
    };
    for (const arg of Object.values(used).flat()) {
      if (a[arg] !== undefined && !used[type]?.includes(arg)) {
        throw new UsageError(`${ctx.where} background.${arg}: not used by type ${type}`);
      }
    }
    ctx.steps.add("set_background", {
      projectId: PROJECT,
      type,
      ...backgroundFill(a, type, `${ctx.where} background`),
    });
  },
};

const AUDIO_EDIT_FIELDS = ["volume", "fade_in", "fade_out", "start", "trim_start", "trim_end", "duration"];

/** Volume, fades, place and the part that plays of one music or sound-effect item saved under `ref`. */
const audioEditBlock: BlockSpec = {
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
    const { ref, index } = oneItem(ctx, a);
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
const clipAudioBlock: BlockSpec = {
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
const STICKER_FIELDS = new Set(["id", "at", "duration", "frame", "opacity", "rotation", "media_path"]);

/** One sticker entry of the recipe as VN's add_sticker takes it; null when its preset id is not chosen yet. */
function stickerEntry(raw: unknown, at: string): Record<string, unknown> | null {
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) {
    if (!STICKER_FIELDS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (raw.id === null) return null;
  if (typeof raw.id !== "string" || raw.id === "") throw new UsageError(`${at}.id: must be text`);
  if (!inRange(raw.at, 0, MAX_SECONDS)) throw new UsageError(`${at}.at: must be a number of at least 0`);
  if (raw.duration !== undefined && !inRange(raw.duration, 0.05, MAX_SECONDS)) {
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
  if ("media_path" in raw && (typeof raw.media_path !== "string" || raw.media_path === "")) {
    throw new UsageError(
      `${at}.media_path: ${Array.isArray(raw.media_path) ? "the input is a list: one file only" : "the input has no file"}`,
    );
  }
  return {
    id: raw.id,
    ...(raw.media_path !== undefined ? { mediaPath: raw.media_path } : {}),
    atSec: raw.at,
    ...(raw.duration !== undefined ? { durationSec: raw.duration } : {}),
    ...(f !== undefined ? { frame: f } : {}),
    ...(raw.opacity !== undefined ? { opacity: raw.opacity } : {}),
    ...(raw.rotation !== undefined ? { rotation: raw.rotation } : {}),
  };
}

/** Stickers, shapes and frames from VN's element library (ids from search_resources); never a file of the pack's own. */
const stickersBlock: BlockSpec = {
  name: "stickers",
  kind: "output",
  needsAs: true,
  args: { stickers: { type: "array", required: true, itemInputs: ["media_path"] } },
  run(a, ctx) {
    const list = a.stickers as unknown[];
    if (list.some((s) => isObject(s) && "media_path" in s)) {
      ctx.notes.push("sticker media_path is for shape frames and device frames only: a sticker or a shape refuses it.");
    }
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
const trimClipBlock: BlockSpec = {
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
    const { ref, index } = oneItem(ctx, a);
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
const soundEffectBlock: BlockSpec = {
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
  transitionListBlock,
  clipZoomBlock,
  clipSpeedBlock,
  clipFxBlock,
  backgroundBlock,
];
