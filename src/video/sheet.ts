import { drawText, GLYPH_H, textWidth } from "./font.js";
import type { Frames } from "./frames.js";
import { encodePng } from "./png.js";

/** Longest side of a sheet, in pixels: about as much picture as an agent reads in one image (a bit over 1.5k tokens). */
const MAX_SHEET_SIDE = 1568;

const LABEL_SCALE = 2;
const LABEL_H = GLYPH_H * LABEL_SCALE + 6;

export interface SheetOptions {
  columns: number;
  /** Which frames to draw, by index; each gets its time written under it. */
  indices: number[];
}

/** The time as written under a frame: seconds with three decimals, for example `6.433`. */
export const timeLabel = (sec: number): string => sec.toFixed(3);

/** One picture holding the chosen frames in rows, each with its time under it. Frames are drawn at their own size. */
export function makeSheet(frames: Frames, opts: SheetOptions): { png: Buffer; width: number; height: number } {
  const cols = Math.max(1, Math.min(opts.columns, opts.indices.length));
  const rows = Math.ceil(opts.indices.length / cols);
  const gap = 4;
  const cellW = frames.width;
  const cellH = frames.height + LABEL_H;
  const width = cols * cellW + (cols + 1) * gap;
  const height = rows * cellH + (rows + 1) * gap;
  const px = new Uint8Array(width * height * 3).fill(24);
  opts.indices.forEach((frame, n) => {
    const x0 = gap + (n % cols) * (cellW + gap);
    const y0 = gap + Math.floor(n / cols) * (cellH + gap);
    const src = frames.data[frame] as Uint8Array;
    for (let y = 0; y < frames.height; y++) {
      px.set(src.subarray(y * cellW * 3, (y + 1) * cellW * 3), ((y0 + y) * width + x0) * 3);
    }
    const label = timeLabel(frames.timeOf(frame));
    drawText(
      px,
      width,
      label,
      x0 + Math.max(0, Math.floor((cellW - textWidth(label, LABEL_SCALE)) / 2)),
      y0 + frames.height + 3,
      LABEL_SCALE,
      [255, 235, 120],
    );
  });
  return { png: encodePng(px, width, height), width, height };
}

/** How many frames of this size fit in one sheet of at most MAX_SHEET_SIDE on its long side, and in how many columns. */
export function sheetCapacity(cellW: number, cellH: number): { columns: number; rows: number } {
  const gap = 4;
  const columns = Math.max(1, Math.floor((MAX_SHEET_SIDE - gap) / (cellW + gap)));
  const rows = Math.max(1, Math.floor((MAX_SHEET_SIDE - gap) / (cellH + LABEL_H + gap)));
  return { columns, rows };
}

/** Pairs of frames side by side (reference left, output right) in one picture, each pair labelled with the reference time. */
export function makePairSheet(
  left: Frames,
  right: Frames,
  pairs: { l: number; r: number }[],
  columns: number,
): { png: Buffer; width: number; height: number } {
  const w = left.width;
  const joined: Uint8Array[] = pairs.map(({ l, r }) => {
    const out = new Uint8Array((w * 2 + 2) * left.height * 3).fill(60);
    for (let y = 0; y < left.height; y++) {
      out.set((left.data[l] as Uint8Array).subarray(y * w * 3, (y + 1) * w * 3), y * (w * 2 + 2) * 3);
      out.set((right.data[r] as Uint8Array).subarray(y * w * 3, (y + 1) * w * 3), (y * (w * 2 + 2) + w + 2) * 3);
    }
    return out;
  });
  const frames: Frames = {
    width: w * 2 + 2,
    height: left.height,
    fps: left.fps,
    count: joined.length,
    startSec: 0,
    data: joined,
    timeOf: (i) => left.timeOf((pairs[i] as { l: number }).l),
  };
  return makeSheet(frames, { columns, indices: joined.map((_, i) => i) });
}
