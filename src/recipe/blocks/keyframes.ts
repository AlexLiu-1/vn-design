import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import { KEYFRAME_SAME_TIME } from "../../sequence/invariants.js";
import { CALLOUT_KINDS, type PageFact } from "../../sequence/types.js";
import type { BlockSpec } from "../types.js";
import {
  adjustOf,
  checkFrame,
  colorOf,
  inRange,
  MAX_SECONDS,
  oneItem,
  oneOf,
  outline,
  round3,
  round5,
} from "./shared.js";
import { boxFrame, canvasOf, type Frame as RectFrame, shadowMargin, shadowOf } from "./svg.js";

/** set_keyframes takes at most this many keyframes per call. */
export const MAX_FRAMES = 50;
/** The most frames one keyframes block takes (in calls of MAX_FRAMES). */
const MAX_LIST_FRAMES = 500;
/** Two keyframes of one call must be more than this far apart (seconds). */
export const MIN_GAP = 0.05;
/** A custom curve has at most this many points, each at least this far (as a fraction of the stretch) from its neighbours. */
const MAX_CURVE_POINTS = 5;
const MIN_CURVE_GAP = 0.01;

/** The plain numbers a keyframe may set, with VN's ranges and the name VN uses. */
const VALUES: Record<string, { field: string; min: number; max: number; whole?: boolean }> = {
  opacity: { field: "opacity", min: 0, max: 1 },
  rotation: { field: "rotation", min: -3600, max: 3600 },
  scale: { field: "scale", min: 0.05, max: 20 },
  // The box of a plain svg overlay (add_svg), as fractions of the canvas, in place of scale.
  width: { field: "width", min: 0.001, max: 10 },
  height: { field: "height", min: 0.001, max: 10 },
  x: { field: "x", min: -2, max: 3 },
  y: { field: "y", min: -2, max: 3 },
  volume: { field: "volume", min: 0, max: 1 },
  filter_intensity: { field: "filterIntensity", min: 0, max: 1 },
  // Texts only.
  stroke_width: { field: "strokeWidth", min: 0, max: 20 },
  shadow_blur: { field: "shadowBlur", min: 0, max: 100, whole: true },
  letter_spacing: { field: "letterSpacing", min: -10, max: 100, whole: true },
  line_spacing: { field: "lineSpacing", min: -50, max: 200, whole: true },
};
/** The values only a text has. */
const TEXT_VALUES = ["stroke_width", "shadow_blur", "letter_spacing", "line_spacing"];
/** Colours of a text at a keyframe: #RRGGBB or #RRGGBBAA. */
const COLORS: Record<string, string> = {
  color: "color",
  stroke_color: "strokeColor",
  background_color: "backgroundColor",
  shadow_color: "shadowColor",
};
const OBJECTS = ["adjust", "blur", "border", "mask"];
const FRAME_KEYS = new Set(["at", "easing", "curve", ...Object.keys(VALUES), ...Object.keys(COLORS), ...OBJECTS]);
/** VN's curve presets (set_keyframes easing); custom draws a curve of its own. */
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
  "custom",
];

type Range = { field: string; min: number; max: number };

/** An object of numbers at a keyframe (blur, mask): only the listed keys, each in its range. */
function numbersOf(value: unknown, at: string, ranges: Record<string, Range>): Record<string, number> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) if (!ranges[k]) throw new UsageError(`${at}.${k}: unknown field`);
  const out: Record<string, number> = {};
  for (const [k, range] of Object.entries(ranges)) {
    if (value[k] === undefined) continue;
    if (!inRange(value[k], range.min, range.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${range.min} to ${range.max}`);
    }
    out[range.field] = value[k] as number;
  }
  return out;
}

const BLUR: Record<string, Range> = {
  strength: { field: "strength", min: 0, max: 100 },
  x: { field: "x", min: 0, max: 1 },
  y: { field: "y", min: 0, max: 1 },
};
const MASK: Record<string, Range> = {
  x: { field: "x", min: -0.5, max: 1.5 },
  y: { field: "y", min: -0.5, max: 1.5 },
  size: { field: "size", min: 0, max: 2 },
  width: { field: "width", min: 0, max: 2 },
  height: { field: "height", min: 0, max: 2 },
  corner_radius: { field: "cornerRadius", min: 0, max: 100 },
  rotation: { field: "rotation", min: -3600, max: 3600 },
  feather: { field: "feather", min: 0, max: 100 },
};
/** What a custom mask outline does not use: it moves with its points. */
const MASK_PLACE = ["x", "y", "size", "width", "height", "corner_radius"];

function borderOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (k !== "width" && k !== "color") throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out: Record<string, unknown> = {};
  if (value.width !== undefined) {
    if (!inRange(value.width, 0, 50)) throw new UsageError(`${at}.width: must be a number from 0 to 50`);
    out.width = value.width;
  }
  if (value.color !== undefined) {
    colorOf(value.color, `${at}.color`, { alpha: true });
    out.color = value.color;
  }
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one of width, color`);
  return out;
}

function maskOf(value: unknown, at: string): Record<string, unknown> {
  if (isObject(value) && value.points !== undefined) {
    for (const k of MASK_PLACE) {
      if (value[k] !== undefined) throw new UsageError(`${at}.${k}: not used with points`);
    }
    const { points, ...rest } = value;
    return {
      points: outline(points, `${at}.points`),
      ...numbersOf(rest, at, { rotation: MASK.rotation as Range, feather: MASK.feather as Range }),
    };
  }
  const out = numbersOf(value, at, MASK);
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one value`);
  return out;
}

function blurOf(value: unknown, at: string): Record<string, number> {
  const out = numbersOf(value, at, BLUR);
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one of strength, x, y`);
  return out;
}

/** The curve of an easing custom: the progress from (0, 0) to (1, 1) through at most 5 points. */
function curveOf(value: unknown, at: string): { points: { x: number; y: number }[] } {
  if (!isObject(value) || !Array.isArray(value.points)) {
    throw new UsageError(`${at}: must be { "points": [{ x, y }] }`);
  }
  for (const k of Object.keys(value)) if (k !== "points") throw new UsageError(`${at}.${k}: unknown field`);
  if (value.points.length > MAX_CURVE_POINTS) throw new UsageError(`${at}.points: at most ${MAX_CURVE_POINTS} points`);
  const points = value.points.map((p, i) => {
    const here = `${at}.points[${i}]`;
    if (!isObject(p) || typeof p.x !== "number" || typeof p.y !== "number") {
      throw new UsageError(`${here}: must be { x, y }`);
    }
    for (const k of Object.keys(p)) if (k !== "x" && k !== "y") throw new UsageError(`${here}.${k}: unknown field`);
    if (!inRange(p.x, MIN_CURVE_GAP, 1 - MIN_CURVE_GAP)) {
      throw new UsageError(`${here}.x: must be from ${MIN_CURVE_GAP} to ${1 - MIN_CURVE_GAP}`);
    }
    if (!inRange(p.y, -0.25, 1.25)) throw new UsageError(`${here}.y: must be a number from -0.25 to 1.25`);
    return { x: p.x, y: p.y };
  });
  for (const [i, p] of points.entries()) {
    const before = points[i - 1];
    if (!before) continue;
    if (p.x <= before.x) throw new UsageError(`${at}.points[${i}].x: must be later than the point before`);
    if (p.x - before.x < MIN_CURVE_GAP - 1e-9) {
      throw new UsageError(`${at}.points[${i}].x: must be at least ${MIN_CURVE_GAP} after the point before`);
    }
  }
  return { points };
}

interface Frame {
  atSec: number;
  fields: Record<string, unknown>;
  /** What the frame uses that needs something on the item already, for the notes. */
  uses: Set<string>;
}

/** The plain numbers of a keyframe, each in VN's range, added to `fields` (and what they need, to `uses`). */
function valuesOf(raw: Record<string, unknown>, at: string, fields: Record<string, unknown>, uses: Set<string>): void {
  for (const [k, range] of Object.entries(VALUES)) {
    if (raw[k] === undefined) continue;
    if (!inRange(raw[k], range.min, range.max) || (range.whole && !Number.isInteger(raw[k]))) {
      throw new UsageError(
        `${at}.${k}: must be a ${range.whole ? "whole number" : "number"} from ${range.min} to ${range.max}`,
      );
    }
    fields[range.field] = raw[k];
    if (TEXT_VALUES.includes(k)) uses.add("text");
    if (k === "filter_intensity") uses.add("filter");
  }
}

/** The text colours of a keyframe (#RRGGBB or #RRGGBBAA), added to `fields`. */
function colorsOf(raw: Record<string, unknown>, at: string, fields: Record<string, unknown>, uses: Set<string>): void {
  for (const [k, field] of Object.entries(COLORS)) {
    if (raw[k] === undefined) continue;
    colorOf(raw[k], `${at}.${k}`, { alpha: true });
    fields[field] = raw[k];
    uses.add("text");
    if (k !== "color") uses.add("textColor");
  }
}

/** The easing of a keyframe: a preset, or custom with the curve it draws; added to `fields`. */
function easingOf(raw: Record<string, unknown>, at: string, fields: Record<string, unknown>): void {
  if (raw.easing !== undefined) {
    oneOf(raw.easing, EASINGS, `${at}.easing`);
    fields.easing = raw.easing;
  }
  if (raw.easing === "custom" && raw.curve === undefined) {
    throw new UsageError(`${at}.curve: easing custom needs a curve`);
  }
  if (raw.curve !== undefined) {
    if (raw.easing !== "custom") throw new UsageError(`${at}.curve: only with easing custom`);
    fields.curve = curveOf(raw.curve, `${at}.curve`);
  }
}

function frameOf(raw: unknown, i: number, where: string): Frame {
  const at = `${where} keyframes.frames[${i}]`;
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) if (!FRAME_KEYS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  if (!inRange(raw.at, 0, MAX_SECONDS)) throw new UsageError(`${at}.at: must be a number from 0 to ${MAX_SECONDS}`);
  const fields: Record<string, unknown> = {};
  const uses = new Set<string>();
  valuesOf(raw, at, fields, uses);
  colorsOf(raw, at, fields, uses);
  if (raw.adjust !== undefined) fields.adjust = adjustOf(raw.adjust, `${at}.adjust`);
  if (raw.blur !== undefined) {
    fields.blur = blurOf(raw.blur, `${at}.blur`);
    uses.add("blur");
  }
  if (raw.border !== undefined) fields.border = borderOf(raw.border, `${at}.border`);
  if (raw.mask !== undefined) {
    fields.mask = maskOf(raw.mask, `${at}.mask`);
    uses.add("mask");
  }
  if (Object.keys(fields).length === 0) throw new UsageError(`${at}: give at least one value`);
  easingOf(raw, at, fields);
  return { atSec: raw.at as number, fields, uses };
}

/**
 * Keyframes of a saved clip, overlay, text or audio item: opacity, rotation, size, place, volume, adjust, blur, border,
 * filter intensity, mask and the look of a text over time, with easing (a preset or a drawn curve).
 */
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
    if (list.length > MAX_LIST_FRAMES) {
      throw new UsageError(`${ctx.where} keyframes.frames: at most ${MAX_LIST_FRAMES} frames`);
    }
    if (Array.isArray(a.remove) && a.remove.length > MAX_FRAMES) {
      throw new UsageError(`${ctx.where} keyframes.remove: at most ${MAX_FRAMES} times`);
    }
    if (Array.isArray(a.remove) && !a.remove.every((t) => inRange(t, 0, MAX_SECONDS))) {
      throw new UsageError(`${ctx.where} keyframes.remove: every time must be a number from 0 to ${MAX_SECONDS}`);
    }
    const frames = list.map((raw, i) => frameOf(raw, i, ctx.where));
    // VN refuses a call that removes and writes the same keyframe (times within its tolerance).
    if (
      Array.isArray(a.remove) &&
      frames.some((f) => (a.remove as number[]).some((r) => Math.abs(r - f.atSec) <= KEYFRAME_SAME_TIME))
    ) {
      throw new UsageError(`${ctx.where} keyframes.remove: a time cannot be both removed and written in one call`);
    }
    for (const [i, f] of frames.entries()) {
      const before = frames[i - 1];
      if (!before) continue;
      const at = `${ctx.where} keyframes.frames[${i}].at`;
      if (f.atSec <= before.atSec) throw new UsageError(`${at}: must be later than the frame before`);
      if (f.atSec - before.atSec <= MIN_GAP) {
        throw new UsageError(`${at}: must be more than ${MIN_GAP} s after the frame before`);
      }
    }
    const has = (test: (f: Frame) => boolean) => frames.some(test);
    const uses = (what: string) => has((f) => f.uses.has(what));
    // VN allows the text look only on a text, and the picture effects never on a text.
    if (uses("text") && has((f) => ["adjust", "blur", "border", "filterIntensity"].some((k) => k in f.fields))) {
      throw new UsageError(
        `${ctx.where} keyframes: the text look cannot go with adjust, blur, border or filter_intensity`,
      );
    }
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "keyframes: a clip with keyframes refuses most of set_clip_appearance (opacity, rotation, border, blur; adjust only with overwriteKeyframes once the user chose the whole clip), the volume and mute of set_clip_audio and set_mask, and with x, y or scale keyframes also set_crop; run those first.",
    );
    if (uses("blur")) {
      ctx.notes.push(
        "keyframes: blur keyframes need a clip that already has a blur (add it with set_clip_appearance first).",
      );
    }
    if (uses("mask")) {
      ctx.notes.push(
        "keyframes: mask keyframes need an item that already has a mask (add it with set_mask before any keyframes, a text too: set_mask refuses an item that has keyframes); x, y and scale keyframes go with a mask, but VN can refuse mask keyframes on an item whose earlier keyframes already move it, so write them in one block; only a plain outline of straight points can be keyframed (not one from an svg or with curves), and every keyframe needs as many points as the mask has.",
      );
    }
    if (uses("filter")) {
      ctx.notes.push(
        "keyframes: filter_intensity needs a clip that already has a filter (add it with set_clip_appearance first).",
      );
    }
    if (uses("text")) {
      ctx.notes.push("keyframes: the text look fields are for texts only (not for a text template's texts).");
    }
    if (uses("textColor")) {
      ctx.notes.push(
        "keyframes: a stroke, shadow or background colour turns it on for the whole text: give it in every keyframe.",
      );
    }
    // The times are seconds of the timeline: if the user moved clips before this one they no longer fit, so the stage is rebuilt.
    // VN takes at most MAX_FRAMES keyframes in a call: more go in the calls after it (replace and remove go with the first).
    const all = frames.map((f) => ({ atSec: f.atSec, ...f.fields }));
    for (let i = 0; i === 0 || i < all.length; i += MAX_FRAMES) {
      ctx.steps.add(
        "set_keyframes",
        {
          projectId: PROJECT,
          itemId: target,
          ...(a.frames !== undefined ? { keyframes: all.slice(i, i + MAX_FRAMES) } : {}),
          ...(i === 0 && a.remove !== undefined ? { remove: a.remove } : {}),
          ...(i === 0 && a.replace !== undefined ? { replace: a.replace } : {}),
        },
        { targets: [target], rebase: "bound" },
      );
    }
  },
};

type Place = { x: number; y: number; scale: number };

/** A place of a picture: its centre as fractions of the canvas and its size (1 = the size it was added at). */
function placeOf(value: unknown, at: string): Place {
  if (!isObject(value)) throw new UsageError(`${at}: must be { "x", "y", "scale" }`);
  for (const k of Object.keys(value)) {
    if (k !== "x" && k !== "y" && k !== "scale") throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out: Record<string, number> = {};
  for (const k of ["x", "y", "scale"] as const) {
    const range = VALUES[k] as { min: number; max: number };
    if (!inRange(value[k], range.min, range.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${range.min} to ${range.max}`);
    }
    out[k] = value[k] as number;
  }
  return out as Place;
}

/** Keyframes of one picture that make it move to a new place at each callout of the facts, as the layout asks. */
const followCalloutsBlock: BlockSpec = {
  name: "follow_callouts",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    // Where the picture starts (and stays until the first callout), as { x, y, scale }.
    start: { type: "object", required: true },
    // For each kind of callout, the places the picture goes to, one for each callout of the kind in turn (a list that
    // is shorter than the callouts is used over again); a kind that is not here does not move the picture.
    states: { type: "object", required: true },
    // For a plain svg overlay (add_svg) that follows a picture: the frame of that picture (as its overlay has it). The
    // overlay's box is then keyframed with width and height in place of scale, as large as the frame at scale 1.
    box_frame: { type: "object" },
    // With box_frame, for the drop shadow of rounded_frame: its { dy, blur, ... }; the box is the frame and the margin
    // rounded_frame gives the shadow, so the two stay in step.
    box_shadow: { type: "object" },
    // The canvas in pixels (default 1920 x 1080), for box_shadow's margin.
    canvas: { type: "object" },
    // How long a move takes, and its easing (a preset of keyframes).
    move_sec: { type: "number", min: MIN_GAP + 0.01 },
    easing: { type: "string" },
    // Where the picture goes when the last callout is over.
    end: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} follow_callouts`;
    const start = placeOf(a.start, `${at}.start`);
    const end = a.end === undefined ? undefined : placeOf(a.end, `${at}.end`);
    const states = new Map<string, Place[]>();
    for (const [kind, list] of Object.entries(a.states as Record<string, unknown>)) {
      if (!(CALLOUT_KINDS as readonly string[]).includes(kind)) {
        throw new UsageError(`${at}.states.${kind}: not a kind of callout (${CALLOUT_KINDS.join(", ")})`);
      }
      if (!Array.isArray(list) || list.length === 0) {
        throw new UsageError(`${at}.states.${kind}: needs at least one place`);
      }
      states.set(
        kind,
        list.map((p, i) => placeOf(p, `${at}.states.${kind}[${i}]`)),
      );
    }
    if (a.box_frame === undefined) {
      for (const k of ["box_shadow", "canvas"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: needs box_frame`);
      }
    }
    let box: { width: number; height: number } | undefined;
    if (a.box_frame !== undefined) {
      checkFrame(a.box_frame, `${at}.box_frame`);
      const margin = a.box_shadow === undefined ? 0 : shadowMargin(shadowOf(a.box_shadow, `${at}.box_shadow`));
      box = boxFrame(a.box_frame as RectFrame, canvasOf(a.canvas, `${at}.canvas`), margin);
    }
    // The keyframe values of a place: a picture is sized by scale, an svg overlay by its box.
    const placeFields = (p: Place) =>
      box
        ? { x: p.x, y: p.y, width: round5(box.width * p.scale), height: round5(box.height * p.scale) }
        : { x: p.x, y: p.y, scale: p.scale };
    const move = (a.move_sec as number | undefined) ?? 0.25;
    const easing = a.easing === undefined ? {} : { easing: a.easing };
    // Every callout of a kind that has places, in order of time; the places of its kind are used in turn.
    const turns = new Map<string, number>();
    const callouts = [...states.keys()]
      .flatMap((kind) =>
        ((ctx.facts.callouts?.[kind as (typeof CALLOUT_KINDS)[number]] ?? []) as PageFact[]).map((c) => ({ kind, c })),
      )
      .sort((x, y) => x.c.startSec - y.c.startSec);
    const gap = MIN_GAP + 0.01;
    const frames: Array<Record<string, unknown>> = [{ at: 0, ...placeFields(start) }];
    let now = start;
    let last = 0;
    const goTo = (from: number, place: Place) => {
      const hold = Math.max(from, last + gap);
      const arrive = round3(hold + move);
      frames.push({ at: round3(hold), ...placeFields(now) }, { at: arrive, ...placeFields(place), ...easing });
      now = place;
      last = arrive;
    };
    for (const { kind, c } of callouts) {
      const places = states.get(kind) as Place[];
      const turn = turns.get(kind) ?? 0;
      turns.set(kind, turn + 1);
      goTo(c.startSec, places[turn % places.length] as Place);
    }
    if (end && callouts.length > 0) goTo(Math.max(...callouts.map(({ c }) => c.endSec)), end);
    if (frames.length > MAX_FRAMES) {
      throw new UsageError(
        `${at}: ${callouts.length} callouts make ${frames.length} keyframes, at most ${MAX_FRAMES} in one set_keyframes call: use fewer callouts of the kinds in states`,
      );
    }
    keyframesBlock.run({ ref: a.ref, index: a.index, frames }, ctx);
  },
};

export const KEYFRAME_BLOCKS: BlockSpec[] = [keyframesBlock, followCalloutsBlock];
