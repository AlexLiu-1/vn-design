import { round2 } from "../util/round.js";
import { blurFit, flashFit, glitchFit, spinFit, whipFit, zoomFit } from "./moves.js";
import { correlation, mean, meanAbsDiff, std } from "./num.js";
/** What a run of changing frames between two steady pictures is: a fade, a dissolve, a wipe or a slide, and which way it moves. */
export type TransitionKind =
  | "fade"
  | "dissolve"
  | "wipe"
  | "slide"
  | "flash"
  | "zoom"
  | "spin"
  | "whip"
  | "glitch"
  | "blur"
  | "uncertain";
export type Direction =
  | "left"
  | "right"
  | "up"
  | "down"
  | "center_out"
  | "edges_in"
  | "diagonal"
  | "zoom_in"
  | "zoom_out";
/** How a slide moves its pictures: both together (push), the new one over the old (cover), the old one away from the new (reveal). */
export type SlideMode = "push" | "cover" | "reveal";

export interface Described {
  kind: TransitionKind;
  direction?: Direction;
  mode?: SlideMode;
  /** For a fade: the colour the picture passes through. */
  via?: "black" | "white";
  /** For a whip: the edge or corner the new picture comes in from (`left`, `top-right`, ...). */
  from?: string;
  /** For a spin: the largest angle in degrees, positive clockwise, and whether the picture also grows. */
  turn?: number;
  grows?: boolean;
  /** How well the reading explains the frames in between, 0 (not at all) to 1. */
  fit: number;
}

export interface Picture {
  width: number;
  height: number;
  gray: Float32Array;
}

/** A flat frame that is almost black or almost white: the middle of a fade through a colour. */
function fadeThrough(mids: Float32Array[]): "black" | "white" | null {
  // a flat first frame is a hard cut onto a flat picture, not the middle of a fade
  for (const m of mids.slice(1)) {
    if (std(m) > 8) continue;
    const l = mean(m);
    if (l < 25) return "black";
    if (l > 232) return "white";
  }
  return null;
}

/** Blend: every in-between frame is the first picture plus a share of the difference, and the share only grows. */
function dissolveFit(a: Float32Array, b: Float32Array, mids: Float32Array[]): number {
  const dab = meanAbsDiff(a, b);
  if (dab < 1e-6) return 0;
  let prev = -1;
  let resid = 0;
  let rises = 0;
  for (const m of mids) {
    let num = 0;
    let den = 0;
    for (let i = 0; i < a.length; i++) {
      const d = (b[i] as number) - (a[i] as number);
      num += ((m[i] as number) - (a[i] as number)) * d;
      den += d * d;
    }
    const alpha = Math.min(1, Math.max(0, den > 0 ? num / den : 0));
    let r = 0;
    for (let i = 0; i < a.length; i++)
      r += Math.abs((m[i] as number) - ((a[i] as number) + alpha * ((b[i] as number) - (a[i] as number))));
    resid += r / a.length / dab;
    if (alpha >= prev - 0.05) rises++;
    prev = alpha;
  }
  const avg = resid / mids.length;
  const monotonic = rises === mids.length;
  // compressed video leaves a residue on busy pictures, so the limit is loose; a blend still fits far better than a wipe
  return monotonic ? Math.max(0, 1 - avg / 0.5) : 0;
}

/** Whipping, turning, glitching and blurring are only read between pictures that differ by at least this (mean grey levels, of 255). */
const MIN_DIFFERENCE = 20;

const DIRECTIONS = ["left", "right", "up", "down"] as const;
const MODES = ["wipe", "push", "cover", "reveal"] as const;

/** The picture value at distance p along the entry axis and c across it; the new picture enters from the side the direction comes from. */
function at(pic: Picture, dir: (typeof DIRECTIONS)[number], p: number, c: number): number {
  const { width: w, height: h, gray } = pic;
  if (dir === "left") return gray[c * w + (w - 1 - p)] as number;
  if (dir === "right") return gray[c * w + p] as number;
  if (dir === "up") return gray[(h - 1 - p) * w + c] as number;
  return gray[p * w + c] as number;
}

function composeError(
  m: Picture,
  a: Picture,
  b: Picture,
  dir: (typeof DIRECTIONS)[number],
  mode: (typeof MODES)[number],
  d: number,
): number {
  const horiz = dir === "left" || dir === "right";
  const len = horiz ? m.width : m.height;
  const cross = horiz ? m.height : m.width;
  let err = 0;
  for (let p = 0; p < len; p++) {
    for (let c = 0; c < cross; c++) {
      let v: number;
      if (p < d) v = mode === "wipe" || mode === "reveal" ? at(b, dir, p, c) : at(b, dir, len - d + p, c);
      else v = mode === "wipe" || mode === "cover" ? at(a, dir, p, c) : at(a, dir, p - d, c);
      err += Math.abs(at(m, dir, p, c) - v);
    }
  }
  return err / (len * cross);
}

interface EdgeFit {
  dir: (typeof DIRECTIONS)[number];
  mode: (typeof MODES)[number];
  err: number;
}

/** Best straight-edge explanation of the in-between frames: a wipe, or a slide that pushes, covers or reveals. */
function edgeFit(a: Picture, b: Picture, mids: Picture[]): EdgeFit | null {
  let best: EdgeFit | null = null;
  for (const dir of DIRECTIONS) {
    const len = dir === "left" || dir === "right" ? a.width : a.height;
    for (const mode of MODES) {
      let total = 0;
      let last = -1;
      let monotonic = true;
      for (const m of mids) {
        let e = Number.POSITIVE_INFINITY;
        let at_ = 0;
        for (let d = 0; d <= len; d++) {
          const x = composeError(m, a, b, dir, mode, d);
          if (x < e) {
            e = x;
            at_ = d;
          }
        }
        if (at_ < last - 2) monotonic = false;
        last = at_;
        total += e;
        // a reading that has already lost to the best so far, or whose front goes back, cannot win: stop measuring it
        if (!monotonic || (best && total >= best.err * mids.length)) break;
      }
      const err = monotonic ? total / mids.length : Number.POSITIVE_INFINITY;
      if (!best || err < best.err) best = { dir, mode, err };
    }
  }
  return best;
}

const GRID_X = 8;
const GRID_Y = 6;

/** Mean absolute difference per block of a GRID_X by GRID_Y grid. */
function blockDiff(x: Picture, y: Picture): Float32Array {
  const out = new Float32Array(GRID_X * GRID_Y);
  const cnt = new Float32Array(GRID_X * GRID_Y);
  for (let py = 0; py < x.height; py++) {
    const gy = Math.min(GRID_Y - 1, Math.floor((py * GRID_Y) / x.height));
    for (let px = 0; px < x.width; px++) {
      const gx = Math.min(GRID_X - 1, Math.floor((px * GRID_X) / x.width));
      const k = gy * GRID_X + gx;
      out[k] =
        (out[k] as number) + Math.abs((x.gray[py * x.width + px] as number) - (y.gray[py * x.width + px] as number));
      cnt[k] = (cnt[k] as number) + 1;
    }
  }
  for (let k = 0; k < out.length; k++) out[k] = (out[k] as number) / Math.max(1, cnt[k] as number);
  return out;
}

/** Wipes of any shape: block by block every in-between frame is the old picture or the new one, and the new part grows. */
function regionFit(a: Picture, b: Picture, mids: Picture[]): { direction: Direction | undefined; pure: number } | null {
  const dab = blockDiff(a, b);
  const sorted = [...dab].sort((p, q) => p - q);
  const med = sorted[Math.floor(sorted.length / 2)] as number;
  const sig: number[] = [];
  for (let k = 0; k < dab.length; k++) if ((dab[k] as number) > Math.max(10, 0.5 * med)) sig.push(k);
  if (sig.length / dab.length < 0.4 || mids.length < 2) return null;
  const pure: number[] = [];
  const share: number[] = [];
  const isNew: boolean[][] = [];
  for (const m of mids) {
    const da = blockDiff(m, a);
    const db = blockDiff(m, b);
    let p = 0;
    let n = 0;
    const flags: boolean[] = [];
    for (const k of sig) {
      if (Math.min(da[k] as number, db[k] as number) < 0.4 * (dab[k] as number)) p++;
      const isN = (db[k] as number) < (da[k] as number);
      if (isN) n++;
      flags.push(isN);
    }
    pure.push(p / sig.length);
    share.push(n / sig.length);
    isNew.push(flags);
  }
  const central = pure.filter((_, i) => (share[i] as number) > 0.2 && (share[i] as number) < 0.8);
  const useCentral = central.length ? central : pure;
  const sortedPure = [...pure].sort((p, q) => p - q);
  if (Math.min(...useCentral) < 0.6 || (sortedPure[Math.floor(pure.length * 0.2)] as number) < 0.7) return null;
  if ((share[share.length - 1] as number) - (share[0] as number) < 0.3) return null;
  // block turns once and stays
  for (let j = 0; j < sig.length; j++) {
    let flips = 0;
    for (let i = 1; i < mids.length; i++) if ((isNew[i - 1] as boolean[])[j] && !(isNew[i] as boolean[])[j]) flips++;
    if (flips > 0 && flips / sig.length > 0.2) return null;
  }
  const when: number[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  const rad: number[] = [];
  for (let j = 0; j < sig.length; j++) {
    const k = sig[j] as number;
    let w = mids.length;
    for (let i = 0; i < mids.length; i++) {
      if ((isNew[i] as boolean[])[j]) {
        w = i;
        break;
      }
    }
    const gx = k % GRID_X;
    const gy = Math.floor(k / GRID_X);
    when.push(w);
    xs.push(gx);
    ys.push(gy);
    rad.push(Math.hypot((gx - (GRID_X - 1) / 2) / GRID_X, (gy - (GRID_Y - 1) / 2) / GRID_Y));
  }
  const cx = correlation(when, xs);
  const cy = correlation(when, ys);
  const cr = correlation(when, rad);
  let direction: Direction | undefined;
  if (Math.max(Math.abs(cx), Math.abs(cy), Math.abs(cr)) >= 0.55) {
    if (Math.abs(cr) >= Math.max(Math.abs(cx), Math.abs(cy))) direction = cr > 0 ? "center_out" : "edges_in";
    else if (Math.min(Math.abs(cx), Math.abs(cy)) >= 0.45) direction = "diagonal";
    else if (Math.abs(cx) > Math.abs(cy)) direction = cx > 0 ? "right" : "left";
    else direction = cy > 0 ? "down" : "up";
  }
  const sp = [...pure].sort((p, q) => p - q);
  return { direction, pure: sp[Math.floor(sp.length / 2)] as number };
}

/** How well the marked pixels form one round patch near the middle of the picture: 0 when they do not. */
function discScore(mask: Uint8Array, w: number, h: number): number {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    area++;
    cx += i % w;
    cy += Math.floor(i / w);
  }
  if (area === 0) return 0;
  cx /= area;
  cy /= area;
  if (Math.hypot(cx - w / 2, cy - h / 2) > 0.2 * Math.max(w, h)) return 0;
  const r = Math.sqrt(area / Math.PI);
  let inside = 0;
  let disc = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (Math.hypot(x - cx, y - cy) <= r) {
        disc++;
        if (mask[y * w + x]) inside++;
      }
    }
  }
  return inside / (disc + area - inside);
}

/**
 * A disc that opens or closes: in each in-between frame the pixels that already show the new picture form one round patch
 * (opening), or the pixels that still show the old one do (closing). Works with a single in-between frame, so it also reads
 * the few-frame circle wipes that block counting cannot; frames that are almost all old or all new say nothing and are skipped.
 */
export function discFit(a: Picture, b: Picture, mids: Picture[]): { direction: Direction; fit: number } | null {
  const { width: w, height: h } = a;
  let opening = 0;
  let closing = 0;
  let fits = 0;
  for (const m of mids) {
    const isNew = new Uint8Array(w * h);
    const isOld = new Uint8Array(w * h);
    let usable = 0;
    let nNew = 0;
    for (let i = 0; i < w * h; i++) {
      if (Math.abs((a.gray[i] as number) - (b.gray[i] as number)) < 12) continue;
      usable++;
      const da = Math.abs((m.gray[i] as number) - (a.gray[i] as number));
      const db = Math.abs((m.gray[i] as number) - (b.gray[i] as number));
      if (db < da) {
        isNew[i] = 1;
        nNew++;
      } else isOld[i] = 1;
    }
    if (usable < 0.3 * w * h || nNew < 0.03 * usable || nNew > 0.97 * usable) continue;
    const o = discScore(isNew, w, h);
    const c = discScore(isOld, w, h);
    if (o >= 0.7 && o >= c) {
      opening++;
      fits += o;
    } else if (c >= 0.7) {
      closing++;
      fits += c;
    } else return null;
  }
  const n = opening + closing;
  if (n === 0 || (opening > 0 && closing > 0)) return null;
  return { direction: opening > 0 ? "center_out" : "edges_in", fit: round2(fits / n) };
}

/**
 * Describe the frames between a steady old picture `a` and a steady new picture `b`.
 * `mids` are the frames in between, in order. A reading the frames do not support is "uncertain", never a guess.
 */
export function describeTransition(a: Picture, b: Picture, mids: Picture[]): Described {
  if (!mids.length) return { kind: "uncertain", fit: 0 };
  const via = fadeThrough(mids.map((m) => m.gray));
  if (via) return { kind: "fade", via, fit: 1 };
  const flash = flashFit(a, b, mids);
  if (flash >= 0.5) return { kind: "flash", via: "white", fit: round2(flash) };
  const dis = dissolveFit(
    a.gray,
    b.gray,
    mids.map((m) => m.gray),
  );
  const dab = meanAbsDiff(a.gray, b.gray);
  const edge = edgeFit(a, b, mids);
  const edgeScore = edge && dab > 0 ? Math.max(0, 1 - edge.err / (0.3 * dab)) : 0;
  const asEdge = (): Described | null => {
    if (!edge || edgeScore <= 0.4) return null;
    if (edge.mode === "wipe") return { kind: "wipe", direction: edge.dir, fit: round2(edgeScore) };
    return { kind: "slide", direction: edge.dir, mode: edge.mode, fit: round2(edgeScore) };
  };
  // a clean straight edge first; then wipes of any shape (every block is the old or the new picture, which a blend is not);
  // then a blend; then a rough straight edge
  if (edgeScore >= 0.75) return asEdge() as Described;
  const disc = discFit(a, b, mids);
  if (disc) return { kind: "wipe", direction: disc.direction, fit: disc.fit };
  const region = regionFit(a, b, mids);
  if (region)
    return { kind: "wipe", ...(region.direction ? { direction: region.direction } : {}), fit: round2(region.pure) };
  if (dis >= 0.4) return { kind: "dissolve", fit: round2(dis) };
  const zoom = zoomFit(a, b, mids);
  if (zoom) return { kind: "zoom", direction: zoom.direction, fit: zoom.fit };
  // the pictures before and after must differ clearly: a small change is something moving inside one shot, not a transition that smears or turns it
  if (dab >= MIN_DIFFERENCE) {
    const spin = spinFit(a, b, mids);
    if (spin) return { kind: "spin", turn: spin.turn, grows: spin.grows, fit: spin.fit };
    const whip = whipFit(a, b, mids);
    if (whip) return { kind: "whip", from: whip.from, fit: whip.fit };
    const glitch = glitchFit(a, b, mids);
    if (glitch > 0) return { kind: "glitch", fit: glitch };
    const blur = blurFit(a, b, mids);
    if (blur > 0) return { kind: "blur", fit: blur };
  }
  return asEdge() ?? { kind: "uncertain", fit: 0 };
}
