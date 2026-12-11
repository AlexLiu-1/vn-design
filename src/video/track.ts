import type { Frames } from "./frames.js";
import { luma601, mean, std } from "./num.js";

/** Per-frame change numbers of a video, from small pictures: how much each frame differs from the one before. */
export interface Track {
  count: number;
  fps: number;
  /** Gray copies of the frames, 0 to 255. */
  gray: Float32Array[];
  /** Mean absolute difference to the previous frame, 0 to 1. */
  pix: Float32Array;
  /** Distance between the colour distributions of two neighbouring frames, 0 to 1 (Bhattacharyya). */
  hist: Float32Array;
  /** Share of pixels that changed noticeably since the previous frame. */
  changed: Float32Array;
  /** Mean brightness, 0 to 255. */
  luma: Float32Array;
  /** One number per frame that combines the above: how likely a boundary sits before this frame, 0 to 1. */
  score: Float32Array;
}

const BINS = 4;

function toGray(rgb: Uint8Array): Float32Array {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3] as number, rgb[i * 3 + 1] as number, rgb[i * 3 + 2] as number);
  return g;
}

function histogram(rgb: Uint8Array): Float32Array {
  const h = new Float32Array(BINS * BINS * BINS);
  const n = rgb.length / 3;
  for (let i = 0; i < n; i++) {
    const r = Math.min(BINS - 1, Math.floor(((rgb[i * 3] as number) * BINS) / 256));
    const g = Math.min(BINS - 1, Math.floor(((rgb[i * 3 + 1] as number) * BINS) / 256));
    const b = Math.min(BINS - 1, Math.floor(((rgb[i * 3 + 2] as number) * BINS) / 256));
    h[(r * BINS + g) * BINS + b] = (h[(r * BINS + g) * BINS + b] as number) + 1 / n;
  }
  return h;
}

function bhattacharyya(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.sqrt((a[i] as number) * (b[i] as number));
  return Math.sqrt(Math.max(0, 1 - s));
}

/** Build the track of a video's frames. */
export function buildTrack(frames: Frames): Track {
  const n = frames.count;
  const gray = frames.data.map(toGray);
  const hists = frames.data.map(histogram);
  const pix = new Float32Array(n);
  const hist = new Float32Array(n);
  const changed = new Float32Array(n);
  const luma = new Float32Array(n);
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const g = gray[i] as Float32Array;
    luma[i] = mean(g);
    if (i === 0) continue;
    const p = gray[i - 1] as Float32Array;
    // a change counts when it is clear against how busy the picture is; a flat card needs only a small step
    const thr = Math.max(6, 0.35 * Math.min(std(g), std(p)));
    let sum = 0;
    let c = 0;
    for (let k = 0; k < g.length; k++) {
      const d = Math.abs((g[k] as number) - (p[k] as number));
      sum += d;
      if (d > thr) c++;
    }
    pix[i] = sum / g.length / 255;
    changed[i] = c / g.length;
    hist[i] = bhattacharyya(hists[i - 1] as Float32Array, hists[i] as Float32Array);
    score[i] = 0.6 * (hist[i] as number) + 0.4 * Math.min(1, (pix[i] as number) * 4);
  }
  return { count: n, fps: frames.fps, gray, pix, hist, changed, luma, score };
}

/** The median of the values around index i (not including i itself), `radius` frames each way. */
export function localMedian(x: Float32Array, i: number, radius: number): number {
  const w: number[] = [];
  for (let k = Math.max(0, i - radius); k <= Math.min(x.length - 1, i + radius); k++)
    if (k !== i) w.push(x[k] as number);
  if (!w.length) return 0;
  w.sort((a, b) => a - b);
  return w[Math.floor(w.length / 2)] as number;
}
