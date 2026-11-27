import { UsageError } from "../../cli/errors.js";
import { pickBeats } from "../../flows/beats.js";
import { gridCells, type RevealOrder, revealOrder } from "../../flows/geometry.js";
import { isObject } from "../../pack/types.js";
import type { BlockSpec } from "../types.js";
import { VN_ASPECT_RATIOS } from "../vn.js";

const round3 = (n: number) => Math.round(n * 1000) / 1000;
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

export const COMPUTE_BLOCKS: BlockSpec[] = [gridCellsBlock, revealOrderBlock, beatTimesBlock, pickTimesBlock];
