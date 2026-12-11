import { round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { luma601, std } from "./num.js";

/**
 * What the camera does through a stretch, measured as one global move between pictures a fifth of a second apart (a similarity: scale
 * about the centre and a shift): a zoom, a pan, a shake, or nothing. Only the part of the change that one global move explains counts; a
 * stretch where things move on their own (no global move fits) says nothing.
 */
export interface CameraMove {
  kind: "zoom_in" | "zoom_out" | "pan" | "shake" | "zoom_pan";
  /** The way the picture's content travels, for a pan. */
  moves?: "left" | "right" | "up" | "down";
  /** Net scale over the stretch (above 1: the picture grew) and net shift as shares of the width and height (positive: right, down). */
  scale: number;
  dx: number;
  dy: number;
  /** Size of the fast jitter in the shift, as a share of the width. */
  shake: number;
  /** Share of the pairs that one global move explained. */
  fit: number;
  /** The path: scale and shift (shares) at up to eight times, to be copied into keyframes. */
  points: { t: number; scale: number; x: number; y: number }[];
}

const WIDTH = 60;
const BORDER = 0.1;

interface Small {
  w: number;
  h: number;
  g: Float32Array;
}

/** The frame as a small grey picture, by averaging blocks. */
function shrink(rgb: Uint8Array, w: number, h: number): Small {
  const f = Math.max(1, Math.round(w / WIDTH));
  const sw = Math.floor(w / f);
  const sh = Math.floor(h / f);
  const g = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let s = 0;
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const k = ((y * f + j) * w + x * f + i) * 3;
          s += luma601(rgb[k] as number, rgb[k + 1] as number, rgb[k + 2] as number);
        }
      g[y * sw + x] = s / (f * f);
    }
  }
  return { w: sw, h: sh, g };
}

const sampleAt = (p: Small, x: number, y: number): number => {
  const cx = Math.min(p.w - 1.001, Math.max(0, x));
  const cy = Math.min(p.h - 1.001, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const at = (xx: number, yy: number) => p.g[yy * p.w + xx] as number;
  return (
    at(x0, y0) * (1 - fx) * (1 - fy) +
    at(x0 + 1, y0) * fx * (1 - fy) +
    at(x0, y0 + 1) * (1 - fx) * fy +
    at(x0 + 1, y0 + 1) * fx * fy
  );
};

/** Mean difference over the middle of the picture between B and A moved by (s, dx, dy): B(q) against A(centre + (q - centre) / s - d). */
function error(a: Small, b: Small, s: number, dx: number, dy: number): number {
  const x0 = Math.floor(a.w * BORDER);
  const x1 = Math.ceil(a.w * (1 - BORDER));
  const y0 = Math.floor(a.h * BORDER);
  const y1 = Math.ceil(a.h * (1 - BORDER));
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const px = a.w / 2 + (x - a.w / 2) / s - dx;
      const py = a.h / 2 + (y - a.h / 2) / s - dy;
      sum += Math.abs((b.g[y * b.w + x] as number) - sampleAt(a, px, py));
      n++;
    }
  }
  return sum / n;
}

interface Step {
  s: number;
  dx: number;
  dy: number;
  /** How much better the move is than none, 0 to 1. */
  gain: number;
  still: boolean;
}

/** The global move that takes A to B, found by shrinking steps in shift and scale. */
function estimate(a: Small, b: Small): Step {
  const base = error(a, b, 1, 0, 0);
  if (base < 1.2) return { s: 1, dx: 0, dy: 0, gain: 0, still: true };
  let s = 1;
  let dx = 0;
  let dy = 0;
  let best = base;
  for (const step of [2, 1, 0.5, 0.25]) {
    let moved = true;
    for (let round = 0; moved && round < 6; round++) {
      moved = false;
      for (const [ddx, ddy, ds] of [
        [step, 0, 0],
        [-step, 0, 0],
        [0, step, 0],
        [0, -step, 0],
        [0, 0, step * 0.01],
        [0, 0, -step * 0.01],
      ] as const) {
        const e = error(a, b, s + ds, dx + ddx, dy + ddy);
        if (e < best - 1e-6) {
          best = e;
          s += ds;
          dx += ddx;
          dy += ddy;
          moved = true;
        }
      }
    }
  }
  return { s, dx, dy, gain: 1 - best / base, still: false };
}

const MIN_GAIN = 0.3;

/** The camera move through the frames, or null when the camera is still or no single global move explains the change. */
export function cameraMove(frames: Frames): CameraMove | null {
  if (frames.count < 6) return null;
  const gap = Math.max(1, Math.round(frames.fps * 0.2));
  // only every `gap`th frame is compared, so only those are shrunk
  const shrunk = new Map<number, Small>();
  const small = (i: number): Small => {
    let p = shrunk.get(i);
    if (!p) {
      p = shrink(frames.data[i] as Uint8Array, frames.width, frames.height);
      shrunk.set(i, p);
    }
    return p;
  };
  const w = small(0).w;
  const h = small(0).h;
  const steps: Step[] = [];
  for (let i = 0; i + gap < frames.count; i += gap) steps.push(estimate(small(i), small(i + gap)));
  const moving = steps.filter((s) => !s.still);
  if (!moving.length) return null;
  const explained = moving.filter((s) => s.gain >= MIN_GAIN);
  const fit = explained.length / moving.length;
  if (fit < 0.6) return null;
  // the path: chain the pairs that one move explained
  let scale = 1;
  let x = 0;
  let y = 0;
  const path = [{ t: frames.timeOf(0), scale: 1, x: 0, y: 0 }];
  steps.forEach((s, k) => {
    if (!s.still && s.gain >= MIN_GAIN) {
      scale *= s.s;
      x += s.dx / w;
      y += s.dy / h;
    }
    path.push({ t: frames.timeOf(Math.min(frames.count - 1, (k + 1) * gap)), scale, x, y });
  });
  const lnScale = Math.log(scale);
  // fast jitter: what is left of the shifts after a moving average, when it keeps changing sign
  const dxs = explained.map((s) => s.dx / w);
  const dys = explained.map((s) => s.dy / h);
  const rough = (v: number[]) => {
    const resid = v.map(
      (q, i) => q - (v[Math.max(0, i - 1)] as number) / 2 - (v[Math.min(v.length - 1, i + 1)] as number) / 2,
    );
    const flips = resid.slice(1).filter((q, i) => Math.sign(q) !== Math.sign(resid[i] as number)).length;
    return { rms: resid.length > 2 ? std(resid) : 0, flips: resid.length > 2 ? flips / (resid.length - 1) : 0 };
  };
  const rx = rough(dxs);
  const ry = rough(dys);
  const shake = Math.max(rx.flips >= 0.4 ? rx.rms : 0, ry.flips >= 0.4 ? ry.rms : 0);
  const zoomed = Math.abs(lnScale) >= 0.05;
  const panned = Math.max(Math.abs(x), Math.abs(y)) >= 0.04;
  if (!zoomed && !panned && shake < 0.006) return null;
  // up to eight points spread evenly, the first and the last included
  const count = Math.min(8, path.length);
  const points = Array.from(
    { length: count },
    (_, k) => path[Math.round((k * (path.length - 1)) / Math.max(1, count - 1))] as (typeof path)[number],
  ).map((p) => ({
    t: round3(p.t),
    scale: round3(p.scale),
    x: round3(p.x),
    y: round3(p.y),
  }));
  const kind: CameraMove["kind"] =
    zoomed && panned ? "zoom_pan" : zoomed ? (lnScale > 0 ? "zoom_in" : "zoom_out") : panned ? "pan" : "shake";
  const moves = panned ? (Math.abs(x) >= Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up") : undefined;
  return {
    kind,
    ...(moves ? { moves } : {}),
    scale: round3(scale),
    dx: round3(x),
    dy: round3(y),
    shake: round3(shake),
    fit: round3(fit),
    points,
  };
}
