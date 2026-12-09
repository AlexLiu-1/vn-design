import { round2, round3 } from "../util/round.js";
import type { Picture } from "./transitions.js";

/**
 * The shape of a wipe that no `set_transition` preset covers, measured from the frames in between: which way it travels, whether
 * the new picture arrives as a half plane (sweep) or as a band that grows to both sides, how rough its edge is, and where the
 * edge is in every frame. Enough to draw the same wipe as a cover in the new picture's colour (see `coverSvg`).
 */
export interface WipeShape {
  form: "sweep" | "band";
  /** Degrees, 0 = the front moves to the right, 90 = down; for a band the axis, 0 to 165. */
  angle: number;
  edge: "straight" | "jagged" | "stairs";
  /** Edge roughness as a share of the picture's shorter side; 0 for a straight edge. */
  jag: number;
  /** For stairs: the grid of steps. */
  block?: { cols: number; rows: number };
  /** Per in-between frame: where the new part starts and ends along the travel, -1 (far side) to 1 (near side). */
  steps: { lo: number; hi: number }[];
  /** The colour the new part has, `#rrggbb`. */
  color: string;
  /** Share of the changed pixels the measured front explains, 0 to 1. */
  fit: number;
}

/** A pixel is read as old or new only where the two steady pictures differ by this much (grey levels). */
const DIFF = 12;
const BINS = 64;
const MIN_ACCURACY = 0.85;
const MAX_JAG = 0.2;

interface Sample {
  x: number;
  y: number;
  isNew: boolean;
}

/** The pixels where the old and the new picture differ, each marked with the picture the in-between frame is closer to. */
function samples(a: Picture, b: Picture, m: Picture): Sample[] {
  const out: Sample[] = [];
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = y * a.width + x;
      if (Math.abs((a.gray[i] as number) - (b.gray[i] as number)) < DIFF) continue;
      const da = Math.abs((m.gray[i] as number) - (a.gray[i] as number));
      const db = Math.abs((m.gray[i] as number) - (b.gray[i] as number));
      out.push({ x, y, isNew: db < da });
    }
  }
  return out;
}

interface Axis {
  /** Half the extent of the picture along the direction: positions are divided by it. */
  half: number;
  cos: number;
  sin: number;
  cx: number;
  cy: number;
}

const axisOf = (w: number, h: number, deg: number): Axis => {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return { half: (Math.abs(w * cos) + Math.abs(h * sin)) / 2, cos, sin, cx: w / 2, cy: h / 2 };
};

/** Position of a sample along the axis, -1 to 1. */
const along = (s: Sample, ax: Axis): number => ((s.x - ax.cx) * ax.cos + (s.y - ax.cy) * ax.sin) / ax.half;

interface Fit {
  accuracy: number;
  lo: number;
  hi: number;
}

/** The best cut of the samples along an axis: new on one side (sweep) or new inside an interval (band). */
function bestCut(list: Sample[], ax: Axis, band: boolean): Fit {
  const nNew = new Float32Array(BINS);
  const nOld = new Float32Array(BINS);
  for (const s of list) {
    const bin = Math.min(BINS - 1, Math.max(0, Math.floor(((along(s, ax) + 1) / 2) * BINS)));
    if (s.isNew) nNew[bin] = (nNew[bin] as number) + 1;
    else nOld[bin] = (nOld[bin] as number) + 1;
  }
  const oldTotal = nOld.reduce((p, q) => p + q, 0);
  const toPos = (bin: number) => (bin / BINS) * 2 - 1;
  // the best run of bins that hold more new samples than old: a band starts a new run wherever the running gain drops to zero,
  // a sweep is a run pinned to the far side
  let run = 0;
  let from = 0;
  let best = 0;
  let lo = 0;
  let hi = 0;
  for (let k = 0; k < BINS; k++) {
    if (band && run <= 0) {
      run = 0;
      from = k;
    }
    run += (nNew[k] as number) - (nOld[k] as number);
    if (run > best) {
      best = run;
      lo = from;
      hi = k + 1;
    }
  }
  return { accuracy: (oldTotal + best) / Math.max(1, list.length), lo: toPos(lo), hi: toPos(hi) };
}

/** Where along the axis the new part ends on one line across the front: the cut that splits that line best. */
function lineCut(list: Sample[], ax: Axis): number {
  let gain = 0;
  let best = 0;
  let at = -1;
  const sorted = [...list].sort((p, q) => along(p, ax) - along(q, ax));
  const base = sorted.filter((s) => !s.isNew).length;
  for (const s of sorted) {
    gain += s.isNew ? 1 : -1;
    if (gain + base > best) {
      best = gain + base;
      at = along(s, ax);
    }
  }
  return at;
}

/** How rough the edge is: the spread of the cut position line by line across the front, as a share of the shorter side. */
function roughness(list: Sample[], ax: Axis, w: number, h: number): number {
  const rows = new Map<number, Sample[]>();
  const step = Math.max(2, Math.round(Math.min(w, h) / 24));
  for (const s of list) {
    const c = Math.floor((-(s.x - ax.cx) * ax.sin + (s.y - ax.cy) * ax.cos) / step);
    const arr = rows.get(c);
    if (arr) arr.push(s);
    else rows.set(c, [s]);
  }
  const pts: [number, number][] = [];
  for (const [c, arr] of rows) {
    if (arr.length < 6 || !arr.some((s) => s.isNew) || !arr.some((s) => !s.isNew)) continue;
    pts.push([c, lineCut(arr, ax)]);
  }
  if (pts.length < 4) return 0;
  const n = pts.length;
  const mc = pts.reduce((s, p) => s + p[0], 0) / n;
  const mp = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const [c, p] of pts) {
    sxy += (c - mc) * (p - mp);
    sxx += (c - mc) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  // the median of the misses, not their mean: lines where the two pictures look alike give wild cuts that must not count
  const miss = pts.map(([c, p]) => Math.abs(p - mp - slope * (c - mc))).sort((p, q) => p - q);
  return (1.4826 * (miss[Math.floor(n / 2)] as number) * ax.half) / Math.min(w, h);
}

const GRIDS: [number, number][] = [
  [4, 8],
  [6, 12],
  [8, 16],
  [10, 20],
  [12, 24],
  [16, 32],
];

/** Whether the new part is made of whole blocks of one grid (steps), and which grid: the coarsest one that fits. */
function stairBlocks(list: Sample[], w: number, h: number): { cols: number; rows: number } | null {
  for (const [cols, rows] of GRIDS) {
    const tally = new Map<number, [number, number]>();
    for (const s of list) {
      const k =
        Math.min(rows - 1, Math.floor((s.y * rows) / h)) * cols + Math.min(cols - 1, Math.floor((s.x * cols) / w));
      const t = tally.get(k) ?? [0, 0];
      t[s.isNew ? 0 : 1]++;
      tally.set(k, t);
    }
    let pure = 0;
    let total = 0;
    for (const [n, o] of tally.values()) {
      if (n + o < 4) continue;
      total++;
      if (Math.min(n, o) <= 0.05 * (n + o)) pure++;
    }
    if (total >= 12 && pure / total >= 0.97) return { cols, rows };
  }
  return null;
}

/** The most common colour of a picture, `#rrggbb` (16 levels per channel to group near colours, then their mean). */
export function dominantColour(rgb: Uint8Array): string {
  const count = new Uint32Array(4096);
  const sums = [new Float64Array(4096), new Float64Array(4096), new Float64Array(4096)] as const;
  for (let i = 0; i + 2 < rgb.length; i += 3) {
    const r = rgb[i] as number;
    const g = rgb[i + 1] as number;
    const b = rgb[i + 2] as number;
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    count[k] = (count[k] as number) + 1;
    sums[0][k] = (sums[0][k] as number) + r;
    sums[1][k] = (sums[1][k] as number) + g;
    sums[2][k] = (sums[2][k] as number) + b;
  }
  let top = 0;
  for (let k = 1; k < 4096; k++) if ((count[k] as number) > (count[top] as number)) top = k;
  const n = Math.max(1, count[top] as number);
  const hex = (v: number) =>
    Math.round(v / n)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(sums[0][top] as number)}${hex(sums[1][top] as number)}${hex(sums[2][top] as number)}`;
}

/** `#rrggbb` as [r, g, b]. */
export const hexToRgb = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

/**
 * Read the shape of a wipe from the steady old picture `a`, the steady new picture `b` and the frames in between.
 * `color` is the colour the new part has. Null when no half plane or band explains the frames (a disc, a blend, a busy change).
 */
export function wipeShape(a: Picture, b: Picture, mids: Picture[], color: string): WipeShape | null {
  if (mids.length < 2) return null;
  const { width: w, height: h } = a;
  const frames = mids.map((m) => samples(a, b, m));
  const usable = frames.map((s) => s.length);
  if (Math.min(...usable) < 0.3 * w * h) return null;
  const central = frames
    .map((s, i) => ({ s, i, share: s.filter((p) => p.isNew).length / s.length }))
    .filter((f) => f.share > 0.05 && f.share < 0.9);
  if (central.length < 1) return null;
  const score = (deg: number, band: boolean) =>
    central.reduce((t, f) => t + bestCut(f.s, axisOf(w, h, deg), band).accuracy, 0) / central.length;
  let sweep = { deg: 0, acc: -1 };
  let band = { deg: 0, acc: -1 };
  for (let deg = 0; deg < 360; deg += 15) {
    const s = score(deg, false);
    if (s > sweep.acc) sweep = { deg, acc: s };
    if (deg < 180) {
      const t = score(deg, true);
      if (t > band.acc) band = { deg, acc: t };
    }
  }
  // a band covers a sweep (an interval that reaches an edge), so it must win clearly and stay inside the picture
  const inside = (deg: number) =>
    central.every((f) => {
      const fit = bestCut(f.s, axisOf(w, h, deg), true);
      return fit.lo > -0.9 && fit.hi < 0.9;
    });
  const asBand = band.acc > sweep.acc + 0.05 && inside(band.deg);
  const form = asBand ? "band" : "sweep";
  const best = asBand ? band : sweep;
  if (best.acc < MIN_ACCURACY) return null;
  const ax = axisOf(w, h, best.deg);
  const steps = frames.map((s) => {
    const fit = bestCut(s, ax, asBand);
    return { lo: round3(fit.lo), hi: round3(fit.hi) };
  });
  // the front only moves on
  for (let i = 1; i < steps.length; i++) {
    const p = steps[i - 1] as { lo: number; hi: number };
    const q = steps[i] as { lo: number; hi: number };
    if (q.hi < p.hi - 0.15 || q.lo > p.lo + 0.15) return null;
  }
  const mid = central.reduce((p, f) => (Math.abs(f.share - 0.5) < Math.abs(p.share - 0.5) ? f : p));
  // for a band, one edge is enough: the samples past the middle of the band
  const edgeSamples = asBand
    ? (() => {
        const fit = bestCut(mid.s, ax, true);
        return mid.s.filter((p) => along(p, ax) >= (fit.lo + fit.hi) / 2);
      })()
    : mid.s;
  const jag = roughness(edgeSamples, ax, w, h);
  // an edge this ragged is not a wipe front (a zoom or a busy change)
  if (jag > MAX_JAG) return null;
  const blocks = jag > 0.012 ? stairBlocks(edgeSamples, w, h) : null;
  const edge = jag <= 0.012 ? "straight" : blocks ? "stairs" : "jagged";
  return {
    form,
    angle: best.deg,
    edge,
    jag: round3(jag),
    ...(blocks ? { block: blocks } : {}),
    steps,
    color,
    fit: round2(best.acc),
  };
}

/** A change that no other reading explained must fit better than one that is already known to be a wipe: a zoom or a push can pass for a band. */
const UNCERTAIN_FIT = 0.92;

/** Whether a measured shape is trusted enough to be used, given whether the change was a wipe of unknown shape or not read at all. */
export function usableShape(shape: WipeShape, wasUncertain: boolean): boolean {
  return shape.fit >= (wasUncertain ? UNCERTAIN_FIT : MIN_ACCURACY);
}

/** The direction of a straight sweep along an axis, which VN has a `set_transition` preset for; null for any other shape. */
export function presetDirection(shape: WipeShape): "right" | "down" | "left" | "up" | null {
  if (shape.form !== "sweep" || shape.edge !== "straight") return null;
  return ({ 0: "right", 90: "down", 180: "left", 270: "up" } as const)[shape.angle as 0 | 90 | 180 | 270] ?? null;
}
