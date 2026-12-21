import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import { MAX_OVERLAYS_PER_CALL } from "../../sequence/invariants.js";
import { isHex } from "../../util/colour.js";
import { isListIndex } from "../refs.js";
import type { ArgSpec, BlockContext } from "../types.js";

/** Shortest item VN accepts (durationSec in add_clips, add_overlay, add_text). */
export const MIN_DURATION = 0.05;

/** The longest text VN on Windows takes in a title (UTF-16 units, as `.length` counts them). */
const MAX_TEXT_CHARS = 2000;

/** A text longer than VN on Windows takes is refused when the recipe is checked, not when the call runs. */
export function checkTextLength(content: unknown, where: string): void {
  if (typeof content === "string" && content.length > MAX_TEXT_CHARS) {
    throw new UsageError(`${where}: ${content.length} characters, at most ${MAX_TEXT_CHARS} (VN on Windows)`);
  }
}

/** add_clips takes at most this many clips per call. */
export const MAX_CLIPS_PER_CALL = 30;

/** The overlays as add_overlay calls of at most MAX_OVERLAYS_PER_CALL each, saved under the block's `as`. */
export function addOverlays(ctx: BlockContext, overlays: unknown[]): void {
  for (let i = 0; i < overlays.length; i += MAX_OVERLAYS_PER_CALL) {
    ctx.steps.add(
      "add_overlay",
      { projectId: PROJECT, overlays: overlays.slice(i, i + MAX_OVERLAYS_PER_CALL) },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  }
}

/** One path (a single file input) or a list of paths (a list input) as a list; a usage error otherwise. */
export function pathList(value: unknown, at: string): string[] {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list) || !list.every((p) => typeof p === "string")) {
    throw new UsageError(`${at}: must be a path or a list of paths`);
  }
  return list;
}

/** A reference to the index-th item saved under `ref` by an earlier step. */
export const item = (ref: string, index: number) => ({ $ref: ref, index });

/** The facts must hold exactly `count` ids under `ref`, or under several refs together (what the agent saved). */
export function requireItems(ctx: BlockContext, ref: string | string[], count: number): void {
  const refs = typeof ref === "string" ? [ref] : ref;
  if (refs.reduce((n, r) => n + (ctx.facts.items?.[r]?.length ?? 0), 0) !== count) {
    const what = refs.length === 1 ? `facts.items.${refs[0]}` : `facts.items of ${refs.join(", ")}`;
    throw new UsageError(`${what} with ${count} ids is required for stage ${ctx.stage}`);
  }
}

/** The facts must hold at least index+1 ids under `ref`. */
function requireIndex(ctx: BlockContext, ref: string, index: number): void {
  if ((ctx.facts.items?.[ref]?.length ?? 0) <= index) {
    const n = index + 1;
    throw new UsageError(`facts.items.${ref} needs at least ${n} ${n === 1 ? "id" : "ids"} for stage ${ctx.stage}`);
  }
}

export { round3, round5 } from "../../util/round.js";

/** A crop is never narrower or lower than this fraction of the picture. */
export const MIN_CROP = 0.05;

/** The indexes 0 .. n-1. */
export const range = (n: number) => Array.from({ length: n }, (_, k) => k);

/** One VN call per listed item saved under `ref`; each step names its item as target so later stages can rebase it. */
export function eachItem(
  ctx: BlockContext,
  tool: string,
  ref: string,
  indexes: number[],
  fields: Record<string, unknown>,
  extra: { rebase?: "safe" | "bound" } = {},
): void {
  for (const k of indexes) {
    ctx.steps.add(tool, { projectId: PROJECT, itemId: item(ref, k), ...fields }, { targets: [item(ref, k)], ...extra });
  }
}

import { inRange, MAX_SECONDS } from "../../util/numbers.js";

export { inRange, MAX_SECONDS };

const FRAME_FIELDS = new Set(["x", "y", "width", "height"]);

/** A frame {x, y, width, height} as VN takes it; anything else (including other keys) is a usage error at `where`. */
export function checkFrame(f: unknown, where: string): void {
  if (isObject(f)) {
    for (const k of Object.keys(f)) {
      if (!FRAME_FIELDS.has(k)) throw new UsageError(`${where}.frame.${k}: unknown field`);
    }
  }
  const ok =
    isObject(f) &&
    inRange(f.x, -1000, 1000) &&
    inRange(f.y, -1000, 1000) &&
    inRange(f.width, 1e-6, 10) &&
    inRange(f.height, 1e-6, 10);
  if (!ok) throw new UsageError(`${where}.frame: needs x, y, width and height`);
}

type Args = Record<string, unknown>;

/** The arguments that were given (not undefined, not null), under the names VN uses: { fade_in: "fadeInSec" }. */
export function given(a: Args, names: Record<string, string>): Args {
  const out: Args = {};
  for (const [arg, field] of Object.entries(names)) {
    const v = a[arg];
    if (v !== undefined && v !== null) out[field] = v;
  }
  return out;
}

/** The string argument when it is given and not empty (a preset id left empty or null counts as not chosen yet). */
export function nonEmpty(a: Args, key: string): string | undefined {
  const v = a[key];
  return typeof v === "string" && v !== "" ? v : undefined;
}

/** { [name]: fields } when there is any field, nothing otherwise (VN takes a group such as border only when set). */
export function group(name: string, fields: Args): Args {
  return Object.keys(fields).length > 0 ? { [name]: fields } : {};
}

/** At least one of the listed arguments must be given. */
export function needAtLeastOne(ctx: BlockContext, block: string, a: Args, keys: string[]): void {
  if (!keys.some((k) => a[k] !== undefined)) {
    throw new UsageError(`${ctx.where} ${block}: give at least one of ${keys.join(", ")}`);
  }
}

/** Exactly one of two arguments must be given. */
export function exactlyOne(ctx: BlockContext, block: string, a: Args, ...names: string[]): void {
  const n = names.filter((k) => a[k] !== undefined).length;
  const list = names.length === 2 ? names.join(" or ") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
  if (n === 0) throw new UsageError(`${ctx.where} ${block}: give ${list}`);
  if (n > 1) {
    throw new UsageError(
      names.length === 2
        ? `${ctx.where} ${block}: give ${list}, not both`
        : `${ctx.where} ${block}: give only one of ${names.join(", ")}`,
    );
  }
}

/** The rules every trim shares: a length or in/out points but not both, and an out point after the in point. */
export function checkTrim(ctx: BlockContext, block: string, a: Args): void {
  const { duration, trim_start: from, trim_end: to } = a as Record<string, number | undefined>;
  if (duration !== undefined && (from !== undefined || to !== undefined)) {
    throw new UsageError(`${ctx.where} ${block}: use duration or trim_start/trim_end, not both`);
  }
  if (to !== undefined && to <= (from ?? 0)) {
    throw new UsageError(`${ctx.where} ${block}.trim_end: must be after trim_start`);
  }
}

/** The same call on every clip saved under a.ref (a.count of them). */
export function everyClip(ctx: BlockContext, tool: string, a: Args, fields: Args): void {
  requireItems(ctx, a.ref as string, a.count as number);
  eachItem(ctx, tool, a.ref as string, range(a.count as number), fields);
}

/** Look of VN text (titles, imported captions): where it sits, how big, aligned, outlined. */
export const TEXT_LOOK_ARGS = {
  font: { type: "string", nullable: true },
  color: { type: "string", nullable: true },
  x: { type: "number", min: 0, max: 1 },
  y: { type: "number", min: 0, max: 1 },
  font_size: { type: "number", min: 1, max: 400 },
  alignment: { type: "string", enum: ["left", "center", "right"] },
  stroke_color: { type: "string" },
  stroke_width: { type: "number", min: 0, max: 20 },
  letter_spacing: { type: "integer", min: -10, max: 100 },
  line_spacing: { type: "integer", min: -50, max: 200 },
  text_case: { type: "string", enum: ["original", "upper", "lower", "title"] },
  shadow_color: { type: "string" },
  shadow_blur: { type: "integer", min: 0, max: 100 },
  background_color: { type: "string" },
} as const satisfies Record<string, ArgSpec>;

/**
 * VN's text effects, for a plain text (not a caption, a text template or a default text style): a glow, soft or radial, and a
 * curve that arches the letters. Either is an object, or the text none to take it off (the object is checked by textEffects).
 */
export const TEXT_EFFECT_ARGS = {
  glow: { type: "any" },
  curve: { type: "any" },
} as const satisfies Record<string, ArgSpec>;

const GLOW_FIELDS = ["type", "strength", "range", "color", "x", "y"];

/** A number inside a range, or a usage error naming the field. */
function numberIn(v: unknown, min: number, max: number, at: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new UsageError(`${at}: must be a number from ${min} to ${max}`);
  }
  return v;
}

/**
 * The glow and the curve the block was given, as add_text and update_text take them. A text that already has a glow may be given
 * only the fields that change (no type); a new glow needs its type.
 */
export function textEffects(
  a: Record<string, unknown>,
  where: string,
  block: string,
  opts: { existingText?: boolean } = {},
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (a.glow !== undefined && a.glow !== null) {
    const at = `${where} ${block}.glow`;
    if (a.glow === "none") out.glow = "none";
    else if (!isObject(a.glow)) throw new UsageError(`${at}: must be an object or none`);
    else {
      for (const k of Object.keys(a.glow)) {
        if (!GLOW_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
      }
      const g = a.glow;
      if (g.type !== undefined && g.type !== "soft" && g.type !== "radial") {
        throw new UsageError(`${at}.type: must be soft or radial`);
      }
      if (g.type === undefined && !opts.existingText) throw new UsageError(`${at}: a new glow needs a type`);
      for (const k of ["strength", "range"]) if (g[k] !== undefined) numberIn(g[k], 0, 100, `${at}.${k}`);
      for (const k of ["x", "y"]) {
        if (g[k] === undefined) continue;
        if (g.type === "soft") throw new UsageError(`${at}.${k}: only with the radial type`);
        numberIn(g[k], -50, 50, `${at}.${k}`);
      }
      if (g.color !== undefined && !(typeof g.color === "string" && /^#[0-9a-fA-F]{6}$/.test(g.color))) {
        throw new UsageError(`${at}.color: must be #RRGGBB`);
      }
      out.glow = g;
    }
  }
  if (a.curve !== undefined && a.curve !== null) {
    const at = `${where} ${block}.curve`;
    if (a.curve === "none") out.curve = "none";
    else if (!isObject(a.curve)) throw new UsageError(`${at}: must be an object or none`);
    else {
      for (const k of Object.keys(a.curve)) if (k !== "degrees") throw new UsageError(`${at}.${k}: unknown field`);
      if (a.curve.degrees !== undefined) numberIn(a.curve.degrees, -360, 360, `${at}.degrees`);
      out.curve = a.curve;
    }
  }
  return out;
}

/** The text look arguments the block was given, as VN's field names. */
export function textLook(
  a: Record<string, unknown>,
  where: string,
  block: string,
  opts: { existingText?: boolean } = {},
): Record<string, unknown> {
  if (a.color) colorOf(a.color, `${where} ${block}.color`, { alpha: true });
  if (a.stroke_color) colorOf(a.stroke_color, `${where} ${block}.stroke_color`, { alpha: true, none: true });
  for (const k of ["shadow_color", "background_color"]) {
    if (a[k]) colorOf(a[k], `${where} ${block}.${k}`, { alpha: true, none: true });
  }
  // A text that already has a stroke or a shadow may get a new width or blur alone; a new text needs the colour too.
  if (a.shadow_blur !== undefined && (!a.shadow_color || a.shadow_color === "none") && !opts.existingText) {
    throw new UsageError(`${where} ${block}.shadow_blur: needs shadow_color`);
  }
  // A text that already has a stroke may get a new width alone; a new text needs the colour too.
  if (a.stroke_width !== undefined && (!a.stroke_color || a.stroke_color === "none") && !opts.existingText) {
    throw new UsageError(`${where} ${block}.stroke_width: needs stroke_color`);
  }
  return {
    ...(a.font ? { font: a.font } : {}),
    ...(a.color ? { color: a.color } : {}),
    ...(a.x !== undefined ? { x: a.x } : {}),
    ...(a.y !== undefined ? { y: a.y } : {}),
    ...(a.font_size !== undefined ? { fontSize: a.font_size } : {}),
    ...(a.alignment ? { alignment: a.alignment } : {}),
    ...(a.stroke_color ? { strokeColor: a.stroke_color } : {}),
    ...(a.stroke_width !== undefined ? { strokeWidth: a.stroke_width } : {}),
    ...given(a, {
      letter_spacing: "letterSpacing",
      line_spacing: "lineSpacing",
      text_case: "textCase",
      shadow_blur: "shadowBlur",
    }),
    ...(a.shadow_color ? { shadowColor: a.shadow_color } : {}),
    ...(a.background_color ? { backgroundColor: a.background_color } : {}),
  };
}

/**
 * The entries of a list argument such as `items: [{ ref: "shots", index: 1 }]` as references to the saved items,
 * checked: no other keys, ids recorded in the facts, between 1 and `max` entries.
 */
export function itemRefs(ctx: BlockContext, block: string, value: unknown, max: number): ReturnType<typeof item>[] {
  const at = `${ctx.where} ${block}.items`;
  if (!Array.isArray(value) || value.length === 0) throw new UsageError(`${at}: needs at least one item`);
  if (value.length > max) throw new UsageError(`${at}: at most ${max} items`);
  const seen = new Set<string>();
  return value.map((raw, i) => {
    if (!isObject(raw) || typeof raw.ref !== "string" || raw.ref === "") {
      throw new UsageError(`${at}[${i}]: must be { "ref": name, "index": number }`);
    }
    for (const k of Object.keys(raw)) {
      if (k !== "ref" && k !== "index") throw new UsageError(`${at}[${i}].${k}: unknown field`);
    }
    const index = raw.index === undefined ? 0 : raw.index;
    if (!isListIndex(index)) {
      throw new UsageError(`${at}[${i}].index: must be a whole number of at least 0`);
    }
    requireIndex(ctx, raw.ref, index);
    const key = `${raw.ref}#${index}`;
    if (seen.has(key)) throw new UsageError(`${at}[${i}]: ${raw.ref}[${index}] is listed twice`);
    seen.add(key);
    return item(raw.ref, index);
  });
}

/** The Adjust panel sliders a recipe may set: the argument name, the name VN uses and VN's range. */
export const ADJUST_FIELDS: Record<string, { field: string; min: number; max: number }> = {
  brightness: { field: "brightness", min: -100, max: 100 },
  contrast: { field: "contrast", min: -100, max: 100 },
  saturation: { field: "saturation", min: -100, max: 100 },
  exposure: { field: "exposure", min: -100, max: 100 },
  temperature: { field: "temperature", min: -100, max: 100 },
  vignette: { field: "vignette", min: -100, max: 100 },
  hue: { field: "hue", min: -100, max: 100 },
  vibrance: { field: "vibrance", min: -100, max: 100 },
  highlight: { field: "highlight", min: 0, max: 100 },
  shadow: { field: "shadow", min: 0, max: 100 },
  sharpness: { field: "sharpness", min: 0, max: 100 },
  noise_reduction: { field: "noiseReduction", min: 0, max: 100 },
};
/** The hues of the HSL panel, and the three values each has. */
const HSL_HUES = ["red", "orange", "yellow", "green", "cyan", "blue", "violet", "crimson"];
const HSL_VALUES = ["hue", "saturation", "lightness"];

/** The HSL values to change per hue, as VN takes them, checked; `at` names the argument in messages. */
export function hslOf(value: unknown, at: string): Record<string, Record<string, number>> {
  if (!isObject(value) || Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one hue`);
  const out: Record<string, Record<string, number>> = {};
  for (const [hue, raw] of Object.entries(value)) {
    if (!HSL_HUES.includes(hue)) throw new UsageError(`${at}.${hue}: unknown hue (${HSL_HUES.join(", ")})`);
    if (!isObject(raw)) throw new UsageError(`${at}.${hue}: must be an object`);
    for (const k of Object.keys(raw)) {
      if (!HSL_VALUES.includes(k)) throw new UsageError(`${at}.${hue}.${k}: unknown field`);
    }
    if (Object.keys(raw).length === 0) {
      throw new UsageError(`${at}.${hue}: give at least one of ${HSL_VALUES.join(", ")}`);
    }
    const values: Record<string, number> = {};
    for (const k of HSL_VALUES) {
      if (raw[k] === undefined) continue;
      if (!inRange(raw[k], -100, 100)) throw new UsageError(`${at}.${hue}.${k}: must be a number from -100 to 100`);
      values[k] = raw[k] as number;
    }
    out[hue] = values;
  }
  return out;
}

/** An adjust object (sliders and hsl) as VN takes it, checked; `at` names the argument in messages. */
export function adjustOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === "hsl") {
      out.hsl = hslOf(v, `${at}.hsl`);
      continue;
    }
    const spec = ADJUST_FIELDS[k];
    if (!spec) throw new UsageError(`${at}.${k}: unknown field`);
    if (!inRange(v, spec.min, spec.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${spec.min} to ${spec.max}`);
    }
    out[spec.field] = v;
  }
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one slider`);
  return out;
}

/** The most corners VN takes in a custom mask outline. */
const MAX_MASK_POINTS = 64;

/** The corners of a custom mask outline, as VN takes them ({ x, y } in -0.5 to 1.5 of the picture); `at` names the argument. */
export function outline(value: unknown, at: string): { x: number; y: number }[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_MASK_POINTS) {
    throw new UsageError(`${at}: needs 3 to ${MAX_MASK_POINTS} points`);
  }
  return value.map((raw, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(raw)) throw new UsageError(`${here}: must be { "x": number, "y": number }`);
    for (const k of Object.keys(raw)) if (k !== "x" && k !== "y") throw new UsageError(`${here}.${k}: unknown field`);
    for (const k of ["x", "y"] as const) {
      if (!inRange(raw[k], -0.5, 1.5)) throw new UsageError(`${here}.${k}: must be a number from -0.5 to 1.5`);
    }
    return { x: raw.x as number, y: raw.y as number };
  });
}

const CROP_FIELDS = ["x", "y", "width", "height"];

/**
 * A crop {x, y, width, height} as fractions of the picture, checked: only those fields, all given, inside the picture, and
 * the width and height at least `min` (0.05 for set_crop; a tiny value where VN only wants them above 0). `at` names it.
 */
export function cropOf(
  value: unknown,
  at: string,
  min: number,
): { x: number; y: number; width: number; height: number } {
  if (!isObject(value)) throw new UsageError(`${at}: must be { x, y, width, height }`);
  for (const k of Object.keys(value)) {
    if (!CROP_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (CROP_FIELDS.some((k) => value[k] === undefined)) throw new UsageError(`${at}: needs x, y, width and height`);
  for (const k of CROP_FIELDS) {
    const size = k === "width" || k === "height";
    if (!inRange(value[k], size ? min : 0, 1)) {
      const range = size && min < 0.01 ? "above 0 and at most 1" : `from ${size ? min : 0} to 1`;
      throw new UsageError(`${at}.${k}: must be a number ${range}`);
    }
  }
  const c = value as { x: number; y: number; width: number; height: number };
  if (c.x + c.width > 1 + 1e-9 || c.y + c.height > 1 + 1e-9) throw new UsageError(`${at}: must lie inside the picture`);
  return { x: c.x, y: c.y, width: c.width, height: c.height };
}

/** The one saved item a block names with `ref` and `index` (0 when left out), as a reference too; its id must be in the facts. */
export function oneItem(ctx: BlockContext, a: Args): { ref: string; index: number; target: ReturnType<typeof item> } {
  const ref = a.ref as string;
  const index = (a.index as number | undefined) ?? 0;
  requireIndex(ctx, ref, index);
  return { ref, index, target: item(ref, index) };
}

/** v must be one of the listed texts; `at` names the argument in the message. */
export function oneOf(v: unknown, list: readonly string[], at: string): void {
  if (typeof v !== "string" || !list.includes(v)) throw new UsageError(`${at}: must be one of ${list.join(", ")}`);
}

/**
 * v must be a colour: #RRGGBB, and as asked #RRGGBBAA (`alpha`), the word none (`none`) or one of VN's colour `names`.
 * The message lists what is taken; `at` names the argument.
 */
export function colorOf(
  v: unknown,
  at: string,
  opts: { alpha?: boolean; none?: boolean; names?: readonly string[] } = {},
): void {
  const ok =
    isHex(v, opts.alpha) ||
    (opts.none === true && v === "none") ||
    (typeof v === "string" && (opts.names?.includes(v) ?? false));
  if (ok) return;
  const parts = [
    ...(opts.names ? [`a VN colour name (${opts.names.join(", ")})`] : []),
    "#RRGGBB",
    ...(opts.alpha ? ["#RRGGBBAA"] : []),
    ...(opts.none ? ["none"] : []),
  ];
  const last = parts.pop();
  throw new UsageError(`${at}: must be ${parts.length > 0 ? `${parts.join(", ")} or ${last}` : last}`);
}

/** Outline styles of the cut-out tools (dotted and paper came with the VN of 2026-12-02; older builds refuse them). */
const STROKE_STYLES = [
  "none",
  "outline",
  "solid",
  "offset",
  "glow",
  "solid-glow",
  "outline-glow",
  "shadow",
  "dotted",
  "paper",
];
/** The size and distance each outline style takes, with VN's ranges. */
const STROKE_RANGES: Record<string, Record<string, [number, number]>> = {
  outline: { size: [0, 100] },
  solid: { size: [0, 100], distance: [0, 100] },
  "solid-glow": { size: [0, 100], distance: [0, 100] },
  "outline-glow": { size: [0, 100] },
  glow: { size: [0, 60] },
  offset: { size: [-50, 50], distance: [-50, 50] },
  // dotted: size is the dashes, distance how far out they run; paper: size is the torn rim, distance how much of the
  // background shows inside it, texture the grain of the paper.
  dotted: { size: [0, 100], distance: [0, 100] },
  paper: { size: [0, 100], distance: [0, 100], texture: [0, 100] },
};
const STROKE_FIELDS = ["color", "distance", "opacity", "size", "style", "texture"];
/** The paper has its own colour and opacity. */
const OWN_COLOUR = ["paper"];

/** The outline around a cut-out subject (set_cutout_video, set_cutout_image) as VN takes it, checked; `at` names it. */
export function strokeOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object with a style`);
  for (const k of Object.keys(value)) {
    if (!STROKE_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  oneOf(value.style, STROKE_STYLES, `${at}.style`);
  for (const k of ["color", "opacity"]) {
    if (value[k] !== undefined && OWN_COLOUR.includes(value.style as string)) {
      throw new UsageError(`${at}.${k}: not used with the style ${String(value.style)}`);
    }
  }
  if (value.color !== undefined) colorOf(value.color, `${at}.color`);
  if (value.opacity !== undefined && !inRange(value.opacity, 0, 100)) {
    throw new UsageError(`${at}.opacity: must be a number from 0 to 100`);
  }
  // Size and distance exist only for some styles, each with its own range (the panel's units).
  const ranges = STROKE_RANGES[value.style as string] ?? {};
  for (const k of ["size", "distance", "texture"]) {
    if (value[k] === undefined) continue;
    const range = ranges[k];
    if (!range) throw new UsageError(`${at}.${k}: not used with the style ${value.style}`);
    if (!inRange(value[k], range[0], range[1])) {
      throw new UsageError(`${at}.${k}: must be a number from ${range[0]} to ${range[1]}`);
    }
  }
  return value;
}

/** How an agent runs a step that spends credits: ask first, quote without maxCredits, then follow the job. */
export const CREDIT_RULES =
  "Ask the user first: call without maxCredits to get the price (credits_confirmation_required: requiredCredit and remainCredit), tell them the numbers, and call again with maxCredits at least requiredCredit only after they agree. It runs as a job: follow it with get_job and never repeat the call (it would charge again).";
