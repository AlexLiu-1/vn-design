import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { VN_COLORS } from "../vn.js";
import { pagesOf } from "./pages.js";
import { magnifierOf, mosaicOf } from "./patches.js";
import {
  addOverlays,
  checkFrame,
  checkTrim,
  colorOf,
  cropOf,
  exactlyOne,
  given,
  MAX_SECONDS,
  MIN_DURATION,
  needAtLeastOne,
  oneItem,
  pathList,
  round3,
} from "./shared.js";

/** update_overlay takes at most this many svgColors. */
const MAX_SVG_COLORS = 64;
/** VN wants a crop's width and height above 0; this is the smallest we check for. */
const TINY = 1e-6;
const isSvg = (path: string) => path.toLowerCase().endsWith(".svg");

/** What is wrong with a start time (a number of seconds from 0 to the longest VN takes), if anything. */
function timeProblem(t: unknown): string | undefined {
  if (typeof t !== "number" || !Number.isFinite(t)) return "must be a number";
  if (t < 0) return "must be 0 or more";
  if (t > MAX_SECONDS) return `must be at most ${MAX_SECONDS}`;
  return undefined;
}

/** Files or colour blocks on the overlay lanes (picture in picture), from a start time, all with one look. */
export const overlaysBlock: BlockSpec = {
  name: "overlays",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "any", fromInput: true },
    // true: nothing is added when there is no file (an input the user may leave out).
    optional: { type: "boolean" },
    color: { type: "string" },
    count: { type: "integer", min: 1, max: 100 },
    // When each overlay starts: one time, or one for each; or `pages`.
    at: { type: "any" },
    // The pages of the video (`$fact pages`): the overlays go on the pages, each from the start of its page for as long
    // as the page: the first file on the first page and so on (a page after the last file gets none, more files than
    // pages is refused); instead of `at` and `duration`.
    pages: { type: "array", ownLimit: true },
    // With pages and one file: that file on every page.
    repeat_media: { type: "boolean" },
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
    if (a.optional === true && a.paths === undefined && a.color === undefined) {
      ctx.notes.push("overlays: no file was given, so none is added.");
      return;
    }
    exactlyOne(ctx, "overlays", a, "paths", "color");
    if ((a.at === undefined) === (a.pages === undefined))
      throw new UsageError(`${at}: give at or pages (one of the two)`);
    if (a.pages !== undefined && (a.duration !== undefined || a.gap !== undefined || a.color !== undefined)) {
      throw new UsageError(`${at}.pages: goes with files only, and instead of at, gap and duration`);
    }
    const pages = a.pages === undefined ? undefined : pagesOf(a.pages, `${at}.pages`);
    let sources: Record<string, unknown>[];
    let svg = false;
    if (a.paths !== undefined) {
      const paths = pathList(a.paths, `${at}.paths`);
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
      colorOf(color, `${at}.color`, { names: VN_COLORS });
      if (a.duration === undefined) throw new UsageError(`${at}.duration: needed with color`);
      for (const k of ["trim_start", "trim_end"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: not with color`);
      }
      for (const k of ["crop", "fit"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: not with color`);
      }
      sources = Array.from({ length: (a.count as number | undefined) ?? 1 }, () => ({ color }));
    }
    // A file for each page (the first files on the first pages), or one file for all the pages.
    if (a.repeat_media !== undefined && !pages) throw new UsageError(`${at}.repeat_media: only with pages`);
    if (pages) {
      if (a.repeat_media === true) {
        if (sources.length !== 1) throw new UsageError(`${at}.repeat_media: needs one file, got ${sources.length}`);
        sources = pages.map(() => ({ ...(sources[0] as Record<string, unknown>) }));
      }
      if (sources.length > pages.length) {
        throw new UsageError(`${at}.paths: ${sources.length} files for ${pages.length} pages`);
      }
    }
    const n = sources.length;
    // One start time for all (spaced by gap), one per overlay, or the start of each page.
    let times: number[];
    if (pages) {
      times = pages.slice(0, n).map((p) => round3(p.startSec));
    } else if (Array.isArray(a.at)) {
      for (const [i, t] of a.at.entries()) {
        const problem = timeProblem(t);
        if (problem) throw new UsageError(`${at}.at[${i}]: ${problem}`);
      }
      if (a.at.length !== n) throw new UsageError(`${at}.at: needs ${n} times, got ${a.at.length}`);
      if (a.gap !== undefined) throw new UsageError(`${at}.gap: only with one start time`);
      times = a.at as number[];
    } else {
      if (typeof a.at !== "number") throw new UsageError(`${at}.at: must be a number or a list of numbers`);
      const problem = timeProblem(a.at);
      if (problem) throw new UsageError(`${at}.at: ${problem}`);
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
      cropOf(a.crop, `${at}.crop`, TINY);
      if (svg) throw new UsageError(`${at}.crop: not for an svg file`);
    }
    if (a.fit !== undefined) {
      if (a.frame === undefined) throw new UsageError(`${at}.fit: needs frame`);
      if (svg && a.fit === "fill") throw new UsageError(`${at}.fit: fill is not for an svg file (use fit)`);
    }
    const look = given(a, {
      duration: "durationSec",
      trim_start: "trimStartSec",
      trim_end: "trimEndSec",
      opacity: "opacity",
      rotation: "rotation",
      frame: "frame",
      fit: "fit",
      crop: "crop",
    });
    const list = sources.map((s, k) => ({
      ...s,
      atSec: times[k],
      ...(pages ? { durationSec: round3((pages[k] as { durationSec: number }).durationSec) } : {}),
      ...look,
    }));
    ctx.notes.push(
      "overlays: without VN's Sub-Track Extension an overlay must start inside the main track, so add the main-track clips first.",
    );
    addOverlays(ctx, list);
  },
};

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
      colorOf(v, `${here}.${k}`);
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
    at: { type: "number", min: 0, max: MAX_SECONDS },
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
    if (a.crop !== undefined) cropOf(a.crop, `${at}.crop`, TINY);
    const svgColors = a.svg_colors === undefined ? undefined : svgColorsOf(a.svg_colors, `${at}.svg_colors`);
    if (svgColors) {
      if (a.crop !== undefined) throw new UsageError(`${at}.crop: not with svg_colors (an svg keeps its shape)`);
      if (a.fit === "fill") throw new UsageError(`${at}.fit: fill is not with svg_colors (use fit)`);
    }
    const mosaic = a.mosaic === undefined ? undefined : mosaicOf(a.mosaic, `${at}.mosaic`);
    const magnifier = a.magnifier === undefined ? undefined : magnifierOf(a.magnifier, `${at}.magnifier`);
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "overlay_edit: a frame on an overlay with keyframes is refused (use keyframes); change its length with trim_clip and its look with clip_look.",
    );
    ctx.steps.add(
      "update_overlay",
      {
        projectId: PROJECT,
        itemId: target,
        ...given(a, { at: "atSec", frame: "frame", fit: "fit", crop: "crop", layer: "layer" }),
        ...(svgColors ? { svgColors } : {}),
        ...(mosaic ? { mosaic } : {}),
        ...(magnifier ? { magnifier } : {}),
      },
      // A new start is a time of the timeline: the step is bound to its stage.
      { targets: [target], rebase: a.at !== undefined ? "bound" : "safe" },
    );
  },
};

export const OVERLAY_BLOCKS: BlockSpec[] = [overlaysBlock, overlayEditBlock];
