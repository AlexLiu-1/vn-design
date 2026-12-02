import { UsageError } from "../../cli/errors.js";
import { pickBeats } from "../../flows/beats.js";
import { gridCells, type RevealOrder, revealOrder } from "../../flows/geometry.js";
import { isObject } from "../../pack/types.js";
import { spanOf, startsOf } from "../../util/spans.js";
import type { BlockSpec } from "../types.js";
import { VN_ASPECT_RATIOS } from "../vn.js";
import { cropOf, MIN_CROP, round3 } from "./shared.js";

const gridSize = { type: "integer", required: true, min: 1, max: 6 } as const;

/** One picture cut into a grid that tiles the canvas: each cell's frame and crop. */
export const gridCellsBlock: BlockSpec = {
  name: "grid_cells",
  kind: "compute",
  needsAs: true,
  args: {
    rows: gridSize,
    cols: gridSize,
    aspect: { type: "string", required: true, enum: VN_ASPECT_RATIOS },
    image: { type: "object", required: true },
  },
  run(a, ctx) {
    const image = a.image as Record<string, unknown>;
    if (!(isObject(image) && Number(image.width) > 0 && Number(image.height) > 0)) {
      throw new UsageError(`${ctx.where} grid_cells.image: needs width and height`);
    }
    return gridCells({
      rows: a.rows as number,
      cols: a.cols as number,
      aspect: a.aspect as string,
      image: { width: Number(image.width), height: Number(image.height) },
    });
  },
};

/** The order in which grid cells appear. */
export const revealOrderBlock: BlockSpec = {
  name: "reveal_order",
  kind: "compute",
  needsAs: true,
  args: {
    rows: gridSize,
    cols: gridSize,
    order: { type: "string", required: true, enum: ["row-major", "column-major", "spiral"] },
  },
  run: (a) => revealOrder(a.rows as number, a.cols as number, a.order as RevealOrder),
};

/** Times for `count` items: on the music's beats when there are enough, otherwise at a fixed interval. */
export const beatTimesBlock: BlockSpec = {
  name: "beat_times",
  kind: "compute",
  needsAs: true,
  args: {
    beats: { type: "number[]", nullable: true },
    beat_source: { type: "string", nullable: true },
    count: { type: "integer", required: true, min: 1, max: 1000 },
    start: { type: "number", required: true, min: 0 },
    end: { type: "number", required: true },
    min_gap: { type: "number", required: true, min: 0.1 },
    fallback_interval: { type: "number", required: true, positive: true },
  },
  run(a, ctx) {
    const forced = a.beat_source === "interval";
    if (!forced && !Array.isArray(a.beats)) {
      throw new UsageError(`facts.music.beatsSec (or music.beatSource interval) is required for stage ${ctx.stage}`);
    }
    const count = a.count as number;
    const interval = a.fallback_interval as number;
    const pick = pickBeats({
      beatsSec: forced ? undefined : (a.beats as number[]),
      count,
      startSec: a.start as number,
      endSec: a.end as number,
      minGapSec: a.min_gap as number,
      fallbackIntervalSec: interval,
    });
    if (pick.source === "interval" && (pick.times[pick.times.length - 1] as number) > (a.end as number)) {
      throw new UsageError(
        `${ctx.where} beat_times: the last item would start after the end: start + (count - 1) x fallback_interval must be at most end`,
      );
    }
    ctx.notes.push(
      pick.source === "beats"
        ? "Placed on the music's beats."
        : forced
          ? `No beats used: placed every ${interval} s.`
          : `Not enough usable beats: placed every ${interval} s.`,
    );
    return pick.times;
  },
};

/** Some of a list of times (first, middle, last), shifted by an offset; used for preview times. */
export const pickTimesBlock: BlockSpec = {
  name: "pick_times",
  kind: "compute",
  needsAs: true,
  args: {
    times: { type: "number[]", required: true },
    at: { type: "string[]", required: true },
    offset: { type: "number" },
  },
  run(a, ctx) {
    const times = a.times as number[];
    if (times.length === 0) throw new UsageError(`${ctx.where} pick_times.times: must not be empty`);
    const index: Record<string, number> = {
      first: 0,
      middle: Math.floor((times.length - 1) / 2),
      last: times.length - 1,
    };
    return (a.at as string[]).map((which) => {
      const i = index[which];
      if (i === undefined) throw new UsageError(`${ctx.where} pick_times.at: must be first, middle or last`);
      return round3((times[i] as number) + ((a.offset as number | undefined) ?? 0));
    });
  },
};

/** The part of a wide picture that fills a 9:16 canvas: a window as high as `height_frac` of the picture, centred on `cx`. */
export const cropWindowBlock: BlockSpec = {
  name: "crop_window",
  kind: "compute",
  needsAs: true,
  args: {
    src_width: { type: "number", required: true, positive: true },
    src_height: { type: "number", required: true, positive: true },
    cx: { type: "number", required: true, min: 0, max: 1 },
    height_frac: { type: "number", required: true, min: 0.05, max: 1 },
    y: { type: "number", required: true, min: 0, max: 1 },
  },
  run(a, ctx) {
    const heightFrac = a.height_frac as number;
    const width = ((9 / 16) * heightFrac * (a.src_height as number)) / (a.src_width as number);
    if (width > 1) {
      throw new UsageError(`${ctx.where} crop_window: the picture is too narrow for a 9:16 window at that height`);
    }
    // Round the width down and keep x + width inside the picture after rounding (VN refuses a crop that is not).
    const down = (n: number) => Math.floor(n * 1e6) / 1e6;
    const w6 = down(width);
    const x = Math.min(down(Math.max((a.cx as number) - width / 2, 0)), down(1 - w6));
    return cropOf({ x, y: a.y, width: w6, height: heightFrac }, `${ctx.where} crop_window`, MIN_CROP);
  },
};

/** Where each part starts when the parts play one after another: [0, d1, d1 + d2, ...]. */
export const offsetsBlock: BlockSpec = {
  name: "offsets",
  kind: "compute",
  needsAs: true,
  // Give the lengths (durations) or the clips of facts.clips, each { startSec, endSec }.
  args: { durations: { type: "number[]" }, clips: { type: "array" } },
  run(a, ctx) {
    if ((a.durations === undefined) === (a.clips === undefined)) {
      throw new UsageError(`${ctx.where} offsets: give exactly one of durations and clips`);
    }
    const lengths =
      (a.durations as number[] | undefined) ??
      (a.clips as unknown[]).map((clip, i) => {
        const span = spanOf(clip, `${ctx.where} offsets.clips[${i}]`);
        return span.endSec - span.startSec;
      });
    if (lengths.length === 0 || lengths.some((d) => !(d > 0))) {
      throw new UsageError(`${ctx.where} offsets: needs a list of lengths above 0`);
    }
    return startsOf(lengths);
  },
};

/** How many items a list has: for a block that works on every item of a list the facts hold (every page, every clip). */
export const lengthOfBlock: BlockSpec = {
  name: "length_of",
  kind: "compute",
  needsAs: true,
  args: {
    list: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    // true: a list the facts may not have counts as 0 (a block sized by it then does nothing).
    optional: { type: "boolean" },
  },
  run: (a) => (a.list === undefined ? 0 : (a.list as unknown[]).length),
};

/**
 * Where the last of a list of time ranges ends: the length of a video made of pages, with or without narration, for a
 * block that runs over the whole video (a rule, a music track, the half-way preview).
 */
export const spanOfBlock: BlockSpec = {
  name: "span_of",
  kind: "compute",
  needsAs: true,
  args: { list: { type: "array", required: true, ownLimit: true } },
  run(a, ctx) {
    const list = a.list as unknown[];
    const at = `${ctx.where} span_of.list`;
    if (list.length === 0) throw new UsageError(`${at}: needs at least one item`);
    return Math.max(...list.map((item, i) => spanOf(item, `${at}[${i}]`).endSec));
  },
};

export const COMPUTE_BLOCKS: BlockSpec[] = [
  gridCellsBlock,
  revealOrderBlock,
  beatTimesBlock,
  pickTimesBlock,
  cropWindowBlock,
  offsetsBlock,
  lengthOfBlock,
  spanOfBlock,
];
