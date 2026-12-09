import { round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { boxOf, components } from "./grid.js";
import { evenSample, luma601, std } from "./num.js";

/** How much of each side of the picture is a bar that never changes, as shares of the full height or width (0 to 1). */
export interface Border {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A block that stays put and keeps its detail while the picture around it changes: a logo, a watermark, a lower third, a caption lane. */
export interface FrozenBlock {
  /** x, y, width, height as shares of the whole picture, 0 to 1. */
  box: [number, number, number, number];
}

export interface PictureLayout {
  /** Letterbox or pillarbox bars; null when the picture fills the frame. */
  border: Border | null;
  /** Candidates only: something frozen over changing footage may also be a still part of the design. */
  frozen: FrozenBlock[];
}

const MAX_SAMPLES = 60;
/** A bar's row or column must change less than this over time (grey levels, mean absolute deviation) and be this flat across (grey levels). */
const BAR_TIME = 2;
const BAR_FLAT = 6;
/** The bar is dark or light, not a mid-grey picture: below or above this mean brightness. */
const BAR_DARK = 28;
const BAR_LIGHT = 228;
/** At least this share of the side, at most this share. */
/** The picture next to a bar differs from it by at least this much (grey levels) in some frame. */
const BAR_EDGE = 20;
const MIN_BAR = 0.025;
const MAX_BAR = 0.3;
const CELL = 6;
/** A frozen cell changes less than this over time, has more detail than this inside it, and the picture around it must be changing. */
const FROZEN_TIME = 1.5;
const FROZEN_DETAIL = 14;
const MOVING_TIME = 6;
const MOVING_SHARE = 0.3;
const MAX_FROZEN = 6;

/** The brightness of every pixel of a frame. */
function grey(rgb: Uint8Array): Float32Array {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3] as number, rgb[i * 3 + 1] as number, rgb[i * 3 + 2] as number);
  return g;
}

/** Whether the row (or column) `line` of the grey frames is a flat bar that never changes. */
function isBar(greys: Float32Array[], w: number, h: number, line: number, byRow: boolean): boolean {
  const len = byRow ? w : h;
  const at = (g: Float32Array, k: number) => (byRow ? g[line * w + k] : g[k * w + line]) as number;
  let lumaSum = 0;
  let flat = 0;
  let drift = 0;
  const means = greys.map((g) => {
    const v: number[] = [];
    for (let k = 0; k < len; k++) v.push(at(g, k));
    return v;
  });
  for (const v of means) {
    lumaSum += v.reduce((s, x) => s + x, 0) / len;
    flat = Math.max(flat, std(v));
  }
  const light = lumaSum / means.length;
  for (let k = 0; k < len; k++) {
    const series = means.map((v) => v[k] as number);
    const m = series.reduce((s, x) => s + x, 0) / series.length;
    drift = Math.max(drift, series.reduce((s, x) => s + Math.abs(x - m), 0) / series.length);
  }
  return flat <= BAR_FLAT && drift <= BAR_TIME && (light <= BAR_DARK || light >= BAR_LIGHT);
}

/** The bars around a picture: contiguous rows or columns from each edge that stay flat and dark (or light) through the whole video, in pairs. */
function findBorder(greys: Float32Array[], w: number, h: number): Border | null {
  const lineMean = (g: Float32Array, line: number, byRow: boolean): number => {
    let s = 0;
    const len = byRow ? w : h;
    for (let k = 0; k < len; k++) s += byRow ? (g[line * w + k] as number) : (g[k * w + line] as number);
    return s / len;
  };
  const run = (from: number, to: number, step: number, byRow: boolean, max: number): number => {
    let n = 0;
    let line = from;
    for (; line !== to && n < max; line += step) {
      if (!isBar(greys, w, h, line, byRow)) break;
      n++;
    }
    // a bar that never ends is a plain background, and a bar must end against picture that is clearly different from it
    if (n === 0 || n >= max || line === to) return 0;
    const contrast = Math.max(
      ...greys.map((g) => Math.abs(lineMean(g, line, byRow) - lineMean(g, line - step, byRow))),
    );
    return contrast >= BAR_EDGE ? n : 0;
  };
  const top = run(0, h, 1, true, Math.floor(h * MAX_BAR));
  const bottom = run(h - 1, -1, -1, true, Math.floor(h * MAX_BAR));
  const left = run(0, w, 1, false, Math.floor(w * MAX_BAR));
  const right = run(w - 1, -1, -1, false, Math.floor(w * MAX_BAR));
  // letterbox and pillarbox bars come in pairs of about the same size; one bar next to plain background is just a layout
  const paired = (a: number, b: number): [number, number] =>
    a > 0 && b > 0 && a / b >= 0.5 && a / b <= 2 ? [a, b] : [0, 0];
  const [t, b] = paired(top, bottom);
  const [l, r] = paired(left, right);
  const border: Border = {
    top: t / h >= MIN_BAR ? round3(t / h) : 0,
    bottom: b / h >= MIN_BAR ? round3(b / h) : 0,
    left: l / w >= MIN_BAR ? round3(l / w) : 0,
    right: r / w >= MIN_BAR ? round3(r / w) : 0,
  };
  return border.top || border.bottom || border.left || border.right ? border : null;
}

/** Cells that stay the same and keep their detail while a good part of the rest of the picture changes. */
function findFrozen(greys: Float32Array[], w: number, h: number, border: Border | null): FrozenBlock[] {
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  const moving = new Float32Array(gw * gh);
  const detail = new Float32Array(gw * gh);
  const frozenCell = new Uint8Array(gw * gh);
  let movingCells = 0;
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const k = cy * gw + cx;
      let dev = 0;
      let count = 0;
      const mean = new Float32Array(CELL * CELL);
      for (const g of greys) {
        for (let y = 0; y < CELL; y++)
          for (let x = 0; x < CELL; x++)
            mean[y * CELL + x] =
              (mean[y * CELL + x] as number) + (g[(cy * CELL + y) * w + cx * CELL + x] as number) / greys.length;
      }
      for (const g of greys) {
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            dev += Math.abs((g[(cy * CELL + y) * w + cx * CELL + x] as number) - (mean[y * CELL + x] as number));
            count++;
          }
        }
      }
      moving[k] = dev / count;
      detail[k] = std(mean);
      if (moving[k] > MOVING_TIME) movingCells++;
    }
  }
  if (movingCells / (gw * gh) < MOVING_SHARE) return [];
  const bx0 = (border?.left ?? 0) * w;
  const bx1 = (1 - (border?.right ?? 0)) * w;
  const by0 = (border?.top ?? 0) * h;
  const by1 = (1 - (border?.bottom ?? 0)) * h;
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const k = cy * gw + cx;
      const x = cx * CELL;
      const y = cy * CELL;
      if (x < bx0 || x + CELL > bx1 || y < by0 || y + CELL > by1) continue;
      if ((moving[k] as number) <= FROZEN_TIME && (detail[k] as number) >= FROZEN_DETAIL) frozenCell[k] = 1;
    }
  }
  return components(frozenCell, gw, gh, true)
    .filter((g) => g.length >= 3)
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_FROZEN)
    .map((g) => ({ box: boxOf(g, gw, CELL, w, h) }));
}

/** The bars around the picture and the blocks that stay frozen over changing footage, read from frames spread over the whole video. */
export function pictureLayout(frames: Frames): PictureLayout {
  if (frames.count < 8) return { border: null, frozen: [] };
  const rgbs = evenSample(frames.data, MAX_SAMPLES);
  const greys = rgbs.map(grey);
  const border = findBorder(greys, frames.width, frames.height);
  return { border, frozen: findFrozen(greys, frames.width, frames.height, border) };
}

/** The same frames without the bars: every picture cut down to the part inside the border. */
export function cropFrames(frames: Frames, border: Border): Frames {
  const x0 = Math.round(border.left * frames.width);
  const x1 = frames.width - Math.round(border.right * frames.width);
  const y0 = Math.round(border.top * frames.height);
  const y1 = frames.height - Math.round(border.bottom * frames.height);
  const w = x1 - x0;
  const h = y1 - y0;
  const data = frames.data.map((rgb) => {
    const out = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++)
      out.set(rgb.subarray(((y0 + y) * frames.width + x0) * 3, ((y0 + y) * frames.width + x1) * 3), y * w * 3);
    return out;
  });
  return { ...frames, width: w, height: h, data };
}
