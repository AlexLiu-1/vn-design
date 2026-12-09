import { round1, round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { components } from "./grid.js";
import { luma601 } from "./num.js";

const CELL = 8;
/** A cell whose brightness moves less than this over the stretch is still. */
const MIN_RANGE = 3;
/** More than this is an object moving or appearing, which the motion events already cover. */
const MAX_RANGE = 45;
/** A step between two frames bigger than this is an edge going past, not a change of tone. */
const MAX_STEP = 14;
/** The move against the trend that counts as a reversal is this share of the range, at least `MIN_TURN` grey levels. */
const TURN_SHARE = 0.25;
const MIN_TURN = 1.5;
const MAX_TONES = 8;

export type ToneKind = "brighten" | "darken" | "flicker";

/**
 * A change of tone with no edge moving: a faint ghost fading in or out, a glow growing, a flicker. Contact sheets show these badly
 * (a few grey levels look the same, and the eye invents on and off), so they are read from the brightness of each part frame by frame.
 */
export interface ToneEvent {
  t0: number;
  t1: number;
  /** x, y, width, height as shares of the picture, 0 to 1. */
  box: [number, number, number, number];
  kind: ToneKind;
  /** Brightness (0 to 255) of the part at the start and at the end. */
  from: number;
  to: number;
  /** Brightness at up to eight evenly spaced frames from t0 to t1: a smooth rise is a fade, a zigzag a flicker. */
  curve: number[];
}

function cellSeries(frames: Frames, gw: number, gh: number): Float32Array[] {
  const { width: w, count: n } = frames;
  const out: Float32Array[] = [];
  for (let c = 0; c < gw * gh; c++) out.push(new Float32Array(n));
  for (let t = 0; t < n; t++) {
    const rgb = frames.data[t] as Uint8Array;
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        let s = 0;
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            const i = ((cy * CELL + y) * w + cx * CELL + x) * 3;
            s += luma601(rgb[i] as number, rgb[i + 1] as number, rgb[i + 2] as number);
          }
        }
        (out[cy * gw + cx] as Float32Array)[t] = s / (CELL * CELL);
      }
    }
  }
  return out;
}

/** How many times the series turns round by more than `turn`. */
function reversals(s: Float32Array, turn: number): number {
  let dir = 0;
  let extreme = s[0] as number;
  let count = 0;
  for (let i = 1; i < s.length; i++) {
    const v = s[i] as number;
    if (dir >= 0 && v > extreme) {
      extreme = v;
      if (dir === 0 && v - (s[0] as number) > turn) dir = 1;
    } else if (dir <= 0 && v < extreme) {
      extreme = v;
      if (dir === 0 && (s[0] as number) - v > turn) dir = -1;
    } else if (dir === 1 && extreme - v > turn) {
      count++;
      dir = -1;
      extreme = v;
    } else if (dir === -1 && v - extreme > turn) {
      count++;
      dir = 1;
      extreme = v;
    }
  }
  return count;
}

/** Changes of tone in a stretch of frames (about 180 px wide), biggest regions first, at most eight. */
export function toneEvents(frames: Frames): ToneEvent[] {
  const { width: w, height: h, count: n } = frames;
  if (n < 6) return [];
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  if (gw < 2 || gh < 2) return [];
  const series = cellSeries(frames, gw, gh);
  const kinds: (ToneKind | null)[] = [];
  const range: number[] = [];
  for (const s of series) {
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    let step = 0;
    for (let i = 0; i < s.length; i++) {
      const v = s[i] as number;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
      if (i > 0) step = Math.max(step, Math.abs(v - (s[i - 1] as number)));
    }
    const r = hi - lo;
    range.push(r);
    if (r < MIN_RANGE || r > MAX_RANGE || step > MAX_STEP) {
      kinds.push(null);
      continue;
    }
    const turns = reversals(s, Math.max(MIN_TURN, TURN_SHARE * r));
    const net = (s[s.length - 1] as number) - (s[0] as number);
    if (turns >= 3) kinds.push("flicker");
    else if (Math.abs(net) >= 0.6 * r) kinds.push(net > 0 ? "brighten" : "darken");
    else kinds.push(null);
  }
  const out: (ToneEvent & { rank: number })[] = [];
  for (const kind of ["brighten", "darken", "flicker"] as const) {
    const mask = new Uint8Array(gw * gh);
    kinds.forEach((k, c) => {
      if (k === kind) mask[c] = 1;
    });
    for (const group of components(mask, gw, gh, false)) {
      if (group.length < 2) continue;
      // when each cell starts and stops changing, then the middle of the group
      const starts: number[] = [];
      const ends: number[] = [];
      for (const c of group) {
        const s = series[c] as Float32Array;
        const r = range[c] as number;
        let a = 0;
        while (a < n - 1 && Math.abs((s[a] as number) - (s[0] as number)) < 0.1 * r) a++;
        let b = n - 1;
        while (b > 0 && Math.abs((s[b] as number) - (s[n - 1] as number)) < 0.1 * r) b--;
        starts.push(Math.max(0, a - 1));
        ends.push(Math.min(n - 1, Math.max(a, b + 1)));
      }
      const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)] as number;
      const f0 = med(starts);
      const f1 = Math.max(f0 + 1, med(ends));
      const curve: number[] = [];
      const points = Math.min(8, f1 - f0 + 1);
      for (let k = 0; k < points; k++) {
        const f = f0 + Math.round(((f1 - f0) * k) / Math.max(1, points - 1));
        let sum = 0;
        for (const c of group) sum += (series[c] as Float32Array)[f] as number;
        curve.push(round1(sum / group.length));
      }
      const xs = group.map((c) => c % gw);
      const ys = group.map((c) => Math.floor(c / gw));
      const x0 = Math.min(...xs);
      const y0 = Math.min(...ys);
      const bw = Math.max(...xs) - x0 + 1;
      const bh = Math.max(...ys) - y0 + 1;
      const meanRange = group.reduce((s, c) => s + (range[c] as number), 0) / group.length;
      out.push({
        t0: round3(frames.timeOf(f0)),
        t1: round3(frames.timeOf(f1)),
        box: [round3((x0 * CELL) / w), round3((y0 * CELL) / h), round3((bw * CELL) / w), round3((bh * CELL) / h)],
        kind,
        from: curve[0] as number,
        to: curve[curve.length - 1] as number,
        curve,
        rank: group.length * meanRange,
      });
    }
  }
  return out
    .sort((a, b) => b.rank - a.rank)
    .slice(0, MAX_TONES)
    .sort((a, b) => a.t0 - b.t0)
    .map(({ rank: _rank, ...e }) => e);
}
