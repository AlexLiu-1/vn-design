import { round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { luma601, meanAbsDiff } from "./num.js";

const GRID_X = 16;
const GRID_Y = 9;

/** Numbers that describe one frame well enough to compare it with another. */
interface Look {
  /** Mean brightness per block of a 16 by 9 grid. */
  blocks: Float32Array;
  /** Where the edges are: 1 where the picture changes sharply from its neighbour. */
  edges: Uint8Array;
  /** Colour distribution (4 by 4 by 4 bins). */
  hist: Float32Array;
}

function look(rgb: Uint8Array, w: number, h: number): Look {
  const gray = new Float32Array(w * h);
  const hist = new Float32Array(64);
  const blocks = new Float32Array(GRID_X * GRID_Y);
  const counts = new Float32Array(GRID_X * GRID_Y);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3] as number;
    const g = rgb[i * 3 + 1] as number;
    const b = rgb[i * 3 + 2] as number;
    gray[i] = luma601(r, g, b);
    const k = ((r >> 6) * 4 + (g >> 6)) * 4 + (b >> 6);
    hist[k] = (hist[k] as number) + 1 / (w * h);
    const gx = Math.min(GRID_X - 1, Math.floor(((i % w) * GRID_X) / w));
    const gy = Math.min(GRID_Y - 1, Math.floor((Math.floor(i / w) * GRID_Y) / h));
    blocks[gy * GRID_X + gx] = (blocks[gy * GRID_X + gx] as number) + (gray[i] as number);
    counts[gy * GRID_X + gx] = (counts[gy * GRID_X + gx] as number) + 1;
  }
  for (let k = 0; k < blocks.length; k++) blocks[k] = (blocks[k] as number) / Math.max(1, counts[k] as number);
  const edges = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const g = gray[y * w + x] as number;
      if (Math.abs(g - (gray[y * w + x + 1] as number)) + Math.abs(g - (gray[(y + 1) * w + x] as number)) > 24)
        edges[y * w + x] = 1;
    }
  }
  return { blocks, edges, hist };
}

/** How alike two frames are, from 0 to 1, as where the light is, where the edges are, and which colours there are. */
export interface Likeness {
  layout: number;
  detail: number;
  colour: number;
  score: number;
}

/** How alike the light of two frames is, 0 to 1, without the edge and colour parts (enough for lining two videos up in time). */
function layoutOf(a: Look, b: Look): number {
  return Math.max(0, 1 - meanAbsDiff(a.blocks, b.blocks) / 128);
}

function likeness(a: Look, b: Look): Likeness {
  const layout = layoutOf(a, b);
  let both = 0;
  let either = 0;
  for (let k = 0; k < a.edges.length; k++) {
    const x = a.edges[k] as number;
    const y = b.edges[k] as number;
    if (x && y) both++;
    if (x || y) either++;
  }
  // two frames with no edges at all (flat colour) agree on detail
  const detail = either === 0 ? 1 : both / either;
  let bc = 0;
  for (let k = 0; k < a.hist.length; k++) bc += Math.sqrt((a.hist[k] as number) * (b.hist[k] as number));
  const colour = Math.max(0, Math.min(1, bc));
  return {
    layout: round3(layout),
    detail: round3(detail),
    colour: round3(colour),
    score: round3(0.4 * layout + 0.4 * detail + 0.2 * colour),
  };
}

/** Nearest-neighbour resize of rgb24 pictures, so that two videos of different shapes can be laid on top of each other. */
export function resize(rgb: Uint8Array, w: number, h: number, nw: number, nh: number): Uint8Array {
  if (w === nw && h === nh) return rgb;
  const out = new Uint8Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, Math.floor((y * h) / nh));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, Math.floor((x * w) / nw));
      const from = (sy * w + sx) * 3;
      const to = (y * nw + x) * 3;
      out[to] = rgb[from] as number;
      out[to + 1] = rgb[from + 1] as number;
      out[to + 2] = rgb[from + 2] as number;
    }
  }
  return out;
}

/** The frame pairs in the order of the reference. */
function pairsOf(pairs: number[][]): { refIdx: number[]; outIdx: number[] } {
  const sorted = [...pairs].sort((a, b) => (a[0] as number) - (b[0] as number));
  return { refIdx: sorted.map((p) => p[0] as number), outIdx: sorted.map((p) => p[1] as number) };
}

export interface VideoComparison {
  everySec: number;
  score: number;
  layout: number;
  detail: number;
  colour: number;
  /** When the output runs later (+) or earlier (-) than the reference, in seconds; 0 when lining it up gains nothing. */
  offsetSec: number;
  frames: { t: number; score: number }[];
  /** Times (in the reference) of the frames that agree least, worst first. */
  worst: number[];
}

/**
 * Compare a recreation with its reference frame by frame at the same rate. Both are first lined up in time (the lag within
 * `maxLagSec` that makes them most alike, if that is clearly better than none) and the output is laid over the reference.
 */
export function compareVideos(
  reference: Frames,
  output: Frames,
  maxLagSec = 3,
  worstCount = 8,
): { result: VideoComparison; refIdx: number[]; outIdx: number[] } {
  const w = reference.width;
  const h = reference.height;
  const refLooks = reference.data.map((f) => look(f, w, h));
  const outLooks = output.data.map((f) => look(resize(f, output.width, output.height, w, h), w, h));
  const meanAt = (lag: number): number => {
    let s = 0;
    let n = 0;
    for (let i = 0; i < refLooks.length; i++) {
      const j = i + lag;
      if (j < 0 || j >= outLooks.length) continue;
      s += layoutOf(refLooks[i] as Look, outLooks[j] as Look);
      n++;
    }
    return n >= 3 ? s / n : -1;
  };
  const maxLag = Math.round(maxLagSec * reference.fps);
  let bestLag = 0;
  const atZero = meanAt(0);
  let best = atZero;
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    const m = meanAt(lag);
    if (m > best) {
      best = m;
      bestLag = lag;
    }
  }
  const lag = best - atZero >= 0.03 ? bestLag : 0;
  const frames: { t: number; score: number }[] = [];
  const refIdx: number[] = [];
  const outIdx: number[] = [];
  let layout = 0;
  let detail = 0;
  let colour = 0;
  for (let i = 0; i < refLooks.length; i++) {
    const j = i + lag;
    if (j < 0 || j >= outLooks.length) continue;
    const l = likeness(refLooks[i] as Look, outLooks[j] as Look);
    frames.push({ t: round3(reference.timeOf(i)), score: l.score });
    refIdx.push(i);
    outIdx.push(j);
    layout += l.layout;
    detail += l.detail;
    colour += l.colour;
  }
  const n = Math.max(1, frames.length);
  const r = (x: number) => Math.round(x * 1000) / 1000;
  const order = frames
    .map((f, k) => ({ f, k }))
    .sort((a, b) => a.f.score - b.f.score)
    .slice(0, worstCount);
  return {
    result: {
      everySec: Math.round((1 / reference.fps) * 1000) / 1000,
      score: r(frames.reduce((s, f) => s + f.score, 0) / n),
      layout: r(layout / n),
      detail: r(detail / n),
      colour: r(colour / n),
      offsetSec: r(lag / reference.fps),
      frames,
      worst: order.map((o) => o.f.t).sort((a, b) => a - b),
    },
    ...pairsOf(order.map((o) => [refIdx[o.k] as number, outIdx[o.k] as number])),
  };
}

/**
 * Times of single frames of the output that drop out: the output tracks the reference closely on both sides of the frame, but this one
 * is far off (a picture that vanished for a frame shows as a flash). Both videos need every frame, not a sample; `lagFrames` is how many
 * frames the output runs late. Busy stretches where the output is far from the reference anyway say nothing.
 */
export function droppedFrames(reference: Frames, output: Frames, lagFrames = 0): number[] {
  const err = (i: number): number => {
    const r = reference.data[i];
    const o = output.data[i + lagFrames];
    return r && o && r.length === o.length ? meanAbsDiff(r, o) : Number.NaN;
  };
  const out: number[] = [];
  for (let i = 1; i < reference.count - 1; i++) {
    const here = err(i);
    const near = Math.max(err(i - 1), err(i + 1));
    if (here > 1.8 * near + 3) out.push(round3(reference.timeOf(i)));
  }
  return out;
}
