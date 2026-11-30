import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { VN_COLORS, VN_MAGNIFIER_SHAPES, VN_MOSAIC_SHAPES, VN_MOSAIC_STYLES } from "../vn.js";
import {
  checkFrame,
  checkTrim,
  exactlyOne,
  given,
  inRange,
  item,
  MIN_DURATION,
  needAtLeastOne,
  requireIndex,
} from "./shared.js";

/** add_overlay takes at most this many overlays per call. */
const MAX_OVERLAYS_PER_CALL = 30;
/** update_overlay takes at most this many svgColors. */
const MAX_SVG_COLORS = 64;
/** The longest length or latest time VN takes (seconds). */
const MAX_SECONDS = 360000;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const isSvg = (path: string) => path.toLowerCase().endsWith(".svg");
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** A crop {x, y, width, height} as fractions of the picture; anything else is a usage error at `at`. */
function checkCrop(c: unknown, at: string): void {
  const ok =
    isObject(c) &&
    Object.keys(c).every((k) => ["x", "y", "width", "height"].includes(k)) &&
    inRange(c.x, 0, 1) &&
    inRange(c.y, 0, 1) &&
    inRange(c.width, 1e-6, 1) &&
    inRange(c.height, 1e-6, 1);
  if (!ok) throw new UsageError(`${at}: needs x, y, width and height`);
}

/** Files or colour blocks on the overlay lanes (picture in picture), from a start time, all with one look. */
export const overlaysBlock: BlockSpec = {
  name: "overlays",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "any", fromInput: true },
    color: { type: "string" },
    count: { type: "integer", min: 1, max: 100 },
    at: { type: "any", required: true },
    gap: { type: "number", min: 0 },
    duration: { type: "number", min: MIN_DURATION, max: MAX_SECONDS },
    trim_start: { type: "number", min: 0, max: MAX_SECONDS },
    trim_end: { type: "number", positive: true, max: MAX_SECONDS },
    opacity: { type: "number", min: 0, max: 1 },
    rotation: { type: "number", min: -3600, max: 3600 },
    frame: { type: "object" },
    fit: { type: "string", enum: ["fill", "fit"] },
    crop: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} overlays`;
    exactlyOne(ctx, "overlays", a, "paths", "color");
    let sources: Record<string, unknown>[];
    let svg = false;
    if (a.paths !== undefined) {
      const raw = a.paths;
      const paths = typeof raw === "string" ? [raw] : raw;
      if (!Array.isArray(paths) || !paths.every((p) => typeof p === "string")) {
        throw new UsageError(`${at}.paths: must be a path or a list of paths`);
      }
      if (paths.length === 0) throw new UsageError(`${at}.paths: needs at least one file`);
      if (a.count !== undefined) throw new UsageError(`${at}.count: only with color`);
      if (paths.some((p) => p.toLowerCase().endsWith(".svgz"))) {
        throw new UsageError(`${at}.paths: .svgz is not available through VN MCP yet`);
      }
      checkTrim(ctx, "overlays", a);
      if (paths.length > 1) {
        for (const k of ["trim_start", "trim_end"]) {
          if (a[k] !== undefined) throw new UsageError(`${at}.${k}: only for one file`);
        }
      }
      svg = paths.some(isSvg);
      sources = paths.map((path) => ({ path }));
    } else {
      const color = a.color as string;
      if (!(VN_COLORS.includes(color) || HEX.test(color))) {
        throw new UsageError(`${at}.color: must be a VN colour name (${VN_COLORS.join(", ")}) or #RRGGBB`);
      }
      if (a.duration === undefined) throw new UsageError(`${at}.duration: needed with color`);
      for (const k of ["trim_start", "trim_end"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: not with color`);
      }
      for (const k of ["crop", "fit"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: not with color`);
      }
      sources = Array.from({ length: (a.count as number | undefined) ?? 1 }, () => ({ color }));
    }
    const n = sources.length;
    // One start time for all (spaced by gap), or one per overlay.
    let times: number[];
    if (Array.isArray(a.at)) {
      if (!a.at.every((t) => inRange(t, 0, 360000))) {
        throw new UsageError(`${at}.at: every time must be 0 or more`);
      }
      if (a.at.length !== n) throw new UsageError(`${at}.at: needs ${n} times, got ${a.at.length}`);
      if (a.gap !== undefined) throw new UsageError(`${at}.gap: only with one start time`);
      times = a.at as number[];
    } else {
      if (!inRange(a.at, 0, 360000)) throw new UsageError(`${at}.at: must be 0 or more`);
      const start = a.at as number;
      const gap = (a.gap as number | undefined) ?? 0;
      times = sources.map((_, k) => round3(start + k * gap));
    }
    if (times.some((t) => t > MAX_SECONDS)) {
      throw new UsageError(`${at}.at: every start time must be at most ${MAX_SECONDS}`);
    }
    if (a.frame !== undefined) checkFrame(a.frame, at);
    if (a.crop !== undefined) {
      if (a.frame === undefined) throw new UsageError(`${at}.crop: needs frame`);
      checkCrop(a.crop, `${at}.crop`);
      if (svg) throw new UsageError(`${at}.crop: not for an svg file`);
    }
    if (a.fit !== undefined) {
      if (a.frame === undefined) throw new UsageError(`${at}.fit: needs frame`);
      if (svg && a.fit === "fill") throw new UsageError(`${at}.fit: fill is not for an svg file (use fit)`);
    }
    const look = {
      ...given(a, {
        duration: "durationSec",
        trim_start: "trimStartSec",
        trim_end: "trimEndSec",
        opacity: "opacity",
        rotation: "rotation",
        frame: "frame",
        fit: "fit",
        crop: "crop",
      }),
    };
    const list = sources.map((s, k) => ({ ...s, atSec: times[k], ...look }));
    ctx.notes.push(
      "overlays: without VN's Sub-Track Extension an overlay must start inside the main track, so add the main-track clips first.",
    );
    for (let i = 0; i < list.length; i += MAX_OVERLAYS_PER_CALL) {
      ctx.steps.add(
        "add_overlay",
        { projectId: PROJECT, overlays: list.slice(i, i + MAX_OVERLAYS_PER_CALL) },
        { saveAs: ctx.as ?? null, rebase: "bound" },
      );
    }
  },
};

/** The look of a mosaic overlay, checked. */
function mosaicOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["style", "shape", "strength"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.style !== undefined && !VN_MOSAIC_STYLES.includes(value.style as string)) {
    throw new UsageError(`${at}.style: must be one of ${VN_MOSAIC_STYLES.join(", ")}`);
  }
  if (value.shape !== undefined && !VN_MOSAIC_SHAPES.includes(value.shape as string)) {
    throw new UsageError(`${at}.shape: must be one of ${VN_MOSAIC_SHAPES.join(", ")}`);
  }
  if (value.strength !== undefined && (!inRange(value.strength, 0, 100) || !Number.isInteger(value.strength))) {
    throw new UsageError(`${at}.strength: must be an integer from 0 to 100`);
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of style, shape, strength`);
  return value;
}

/** The look of a magnifier overlay, checked. */
function magnifierOf(value: unknown, at: string): Record<string, unknown> {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["shape", "zoom", "border"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.shape !== undefined && !VN_MAGNIFIER_SHAPES.includes(value.shape as string)) {
    throw new UsageError(`${at}.shape: must be one of ${VN_MAGNIFIER_SHAPES.join(", ")}`);
  }
  if (value.zoom !== undefined && !inRange(value.zoom, 1, 5)) {
    throw new UsageError(`${at}.zoom: must be a number from 1 to 5`);
  }
  if (value.border !== undefined) {
    const border = value.border;
    if (!isObject(border)) throw new UsageError(`${at}.border: must be an object`);
    for (const k of Object.keys(border)) {
      if (k !== "width" && k !== "color") throw new UsageError(`${at}.border.${k}: unknown field`);
    }
    if (Object.keys(border).length === 0) throw new UsageError(`${at}.border: give at least one of width, color`);
    if (border.width !== undefined && !inRange(border.width, 0, 200)) {
      throw new UsageError(`${at}.border.width: must be a number from 0 to 200`);
    }
    if (border.color !== undefined && (typeof border.color !== "string" || !HEX.test(border.color))) {
      throw new UsageError(`${at}.border.color: must be #RRGGBB`);
    }
    if (value.shape === "style-1" || value.shape === "style-2") {
      throw new UsageError(`${at}.border: not for style-1 and style-2`);
    }
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of shape, zoom, border`);
  return value;
}

/** The colours of an svg overlay to show as other colours, checked. */
function svgColorsOf(value: unknown, at: string): { original: string; color: string }[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_SVG_COLORS) {
    throw new UsageError(`${at}: needs 1 to ${MAX_SVG_COLORS} colours`);
  }
  return value.map((raw, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(raw)) throw new UsageError(`${here}: must be { "original": "#RRGGBB", "color": "#RRGGBB" }`);
    for (const k of Object.keys(raw)) {
      if (k !== "original" && k !== "color") throw new UsageError(`${here}.${k}: unknown field`);
    }
    for (const k of ["original", "color"] as const) {
      const v = raw[k];
      if (typeof v !== "string" || !HEX.test(v)) throw new UsageError(`${here}.${k}: must be #RRGGBB`);
    }
    return { original: raw.original as string, color: raw.color as string };
  });
}

const EDIT_FIELDS = ["at", "frame", "crop", "svg_colors", "layer", "mosaic", "magnifier"];

/** Change an overlay saved earlier: its start, rectangle, crop, layer, svg colours, or a mosaic or magnifier look. */
export const overlayEditBlock: BlockSpec = {
  name: "overlay_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", min: 0, max: 360000 },
    frame: { type: "object" },
    fit: { type: "string", enum: ["fill", "fit"] },
    crop: { type: "object" },
    svg_colors: { type: "array" },
    layer: { type: "integer", min: 0, max: 1000 },
    mosaic: { type: "object" },
    magnifier: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} overlay_edit`;
    if (a.fit !== undefined && a.frame === undefined) throw new UsageError(`${at}.fit: needs frame`);
    needAtLeastOne(ctx, "overlay_edit", a, EDIT_FIELDS);
    for (const k of ["mosaic", "magnifier"]) {
      if (a[k] !== undefined && [...EDIT_FIELDS, "fit"].some((o) => o !== k && a[o] !== undefined)) {
        throw new UsageError(`${at}.${k}: give it on its own`);
      }
    }
    if (a.frame !== undefined) checkFrame(a.frame, at);
    if (a.crop !== undefined) checkCrop(a.crop, `${at}.crop`);
    const svgColors = a.svg_colors === undefined ? undefined : svgColorsOf(a.svg_colors, `${at}.svg_colors`);
    if (svgColors) {
      if (a.crop !== undefined) throw new UsageError(`${at}.crop: not with svg_colors (an svg keeps its shape)`);
      if (a.fit === "fill") throw new UsageError(`${at}.fit: fill is not with svg_colors (use fit)`);
    }
    const mosaic = a.mosaic === undefined ? undefined : mosaicOf(a.mosaic, `${at}.mosaic`);
    const magnifier = a.magnifier === undefined ? undefined : magnifierOf(a.magnifier, `${at}.magnifier`);
    const ref = a.ref as string;
    const index = (a.index as number | undefined) ?? 0;
    requireIndex(ctx, ref, index);
    ctx.notes.push(
      "overlay_edit: a frame on an overlay with keyframes is refused (use keyframes); change its length with trim_clip and its look with clip_look.",
    );
    ctx.steps.add(
      "update_overlay",
      {
        projectId: PROJECT,
        itemId: item(ref, index),
        ...given(a, { at: "atSec", frame: "frame", fit: "fit", crop: "crop", layer: "layer" }),
        ...(svgColors ? { svgColors } : {}),
        ...(mosaic ? { mosaic } : {}),
        ...(magnifier ? { magnifier } : {}),
      },
      // A new start is a time of the timeline: the step is bound to its stage.
      { targets: [item(ref, index)], rebase: a.at !== undefined ? "bound" : "safe" },
    );
  },
};

export const OVERLAY_BLOCKS: BlockSpec[] = [overlaysBlock, overlayEditBlock];
