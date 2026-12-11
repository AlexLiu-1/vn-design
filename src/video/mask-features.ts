import { round2 } from "../util/round.js";
import { correlation, mean, std } from "./num.js";
import type { Picture } from "./transitions.js";

/**
 * What a transition between two pictures looks like, in numbers that do not depend on what the pictures show: where the new picture
 * starts, which way it spreads, how ragged and how soft the front is, whether it passes through black or a glow. The measured side of
 * the descriptions VN's transition guide gives for its masks and basic transitions.
 */
export interface MaskFeatures {
  /** Where the first cells turn to the new picture, as shares of the width and the height. */
  origin: [number, number];
  /** Degrees the new picture spreads towards, 0 right, 90 down; null when there is no one direction. */
  angle: number | null;
  /** How much of the order of the cells one straight front explains, and how much a front spreading out from the origin does (0 to 1). */
  linear: number;
  radial: number;
  /** Raggedness of the front: spread of the cells' turn times around the best fit (share of the whole transition). */
  ragged: number;
  /** How much the turn times vary from column to column and from row to row once the trend is taken out: bars and tiles. */
  barsX: number;
  barsY: number;
  /** The top and the bottom half spread in opposite horizontal directions (two sections that slide the other way). */
  opposed: boolean;
  /** Share of changed pixels that are neither the old nor the new picture at the softest moment. */
  soft: number;
  /** The darkest middle frame over the darker of the two pictures (below 0.3: it passes through black). */
  dark: number;
  /** How far the brightest middle frame rises above both pictures, in grey levels. */
  glow: number;
  /** The middle frames are made of flat blocks (coarse pixels). */
  blocky: boolean;
}

const GX = 8;
const GY = 12;
/** A cell takes part when the two pictures differ by at least this much in it (grey levels). */
const DIFF = 10;

const lum = (p: Picture): number => mean(p.gray);

interface Cell {
  x: number;
  y: number;
  /** When the cell turns to the new picture, 0 (first in-between frame) to 1 (never, or last). */
  t: number;
}

/** Fit t = c0 + c1 x + c2 y by least squares; returns the coefficients and how much of the variation they explain. */
function fitPlane(cells: Cell[]): { c: [number, number, number]; r2: number; resid: number[] } {
  let sx = 0;
  let sy = 0;
  let st = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let sxt = 0;
  let syt = 0;
  const n = cells.length;
  for (const c of cells) {
    sx += c.x;
    sy += c.y;
    st += c.t;
    sxx += c.x * c.x;
    syy += c.y * c.y;
    sxy += c.x * c.y;
    sxt += c.x * c.t;
    syt += c.y * c.t;
  }
  // normal equations, solved by Cramer's rule
  const at = (m: number[][], i: number, j: number): number => (m[i] as number[])[j] as number;
  const det3 = (m: number[][]): number =>
    at(m, 0, 0) * (at(m, 1, 1) * at(m, 2, 2) - at(m, 1, 2) * at(m, 2, 1)) -
    at(m, 0, 1) * (at(m, 1, 0) * at(m, 2, 2) - at(m, 1, 2) * at(m, 2, 0)) +
    at(m, 0, 2) * (at(m, 1, 0) * at(m, 2, 1) - at(m, 1, 1) * at(m, 2, 0));
  const m = [
    [n, sx, sy],
    [sx, sxx, sxy],
    [sy, sxy, syy],
  ];
  const rhs = [st, sxt, syt];
  const d = det3(m);
  if (Math.abs(d) < 1e-9) return { c: [st / n, 0, 0], r2: 0, resid: cells.map((c) => c.t - st / n) };
  // the matrix with column k replaced by the right-hand side
  const col = (k: number): number[][] => m.map((row, i) => row.map((v, j) => (j === k ? (rhs[i] as number) : v)));
  const c: [number, number, number] = [det3(col(0)) / d, det3(col(1)) / d, det3(col(2)) / d];
  const meanT = st / n;
  let ssRes = 0;
  let ssTot = 0;
  const resid = cells.map((cell) => {
    const e = cell.t - (c[0] + c[1] * cell.x + c[2] * cell.y);
    ssRes += e * e;
    ssTot += (cell.t - meanT) ** 2;
    return e;
  });
  return { c, r2: ssTot > 1e-9 ? Math.max(0, 1 - ssRes / ssTot) : 0, resid };
}

/** How much of the variation of `t` a straight line in `x` explains, 0 to 1. */
function lineFit(x: number[], t: number[]): number {
  return correlation(x, t) ** 2;
}

/** The mean of the values grouped by key, spread of those means around their own straight-line trend. */
function groupSpread(cells: Cell[], key: (c: Cell) => number, resid: number[]): number {
  const groups = new Map<number, number[]>();
  cells.forEach((c, i) => {
    const k = key(c);
    const g = groups.get(k);
    if (g) g.push(resid[i] as number);
    else groups.set(k, [resid[i] as number]);
  });
  const means = [...groups.values()].filter((g) => g.length >= 3).map((g) => mean(g));
  if (means.length < 4) return 0;
  return std(means);
}

/** Read the features of a transition from the steady old picture `a`, the steady new picture `b` and the frames in between. */
export function maskFeatures(a: Picture, b: Picture, mids: Picture[]): MaskFeatures | null {
  const { width: w, height: h } = a;
  if (mids.length < 3 || w < GX * 2 || h < GY * 2) return null;
  const n = mids.length;
  // when each cell turns to the new picture: the first in-between frame that is closer to the new one than to the old one
  const cells: Cell[] = [];
  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const x0 = Math.floor((gx * w) / GX);
      const x1 = Math.floor(((gx + 1) * w) / GX);
      const y0 = Math.floor((gy * h) / GY);
      const y1 = Math.floor(((gy + 1) * h) / GY);
      let ab = 0;
      let count = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          ab += Math.abs((a.gray[y * w + x] as number) - (b.gray[y * w + x] as number));
          count++;
        }
      if (ab / count < DIFF) continue;
      let first = n;
      for (let i = 0; i < n && first === n; i++) {
        const m = mids[i] as Picture;
        let da = 0;
        let db = 0;
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            da += Math.abs((m.gray[y * w + x] as number) - (a.gray[y * w + x] as number));
            db += Math.abs((m.gray[y * w + x] as number) - (b.gray[y * w + x] as number));
          }
        if (db < da) first = i;
      }
      cells.push({ x: (gx + 0.5) / GX, y: (gy + 0.5) / GY, t: first / n });
    }
  }
  if (cells.length < 0.4 * GX * GY) return null;
  // the origin: the middle of the earliest cells
  const order = [...cells].sort((p, q) => p.t - q.t);
  const early = order.slice(0, Math.max(3, Math.floor(order.length * 0.15)));
  const origin: [number, number] = [mean(early.map((c) => c.x)), mean(early.map((c) => c.y))];
  const plane = fitPlane(cells);
  const slope = Math.hypot(plane.c[1], plane.c[2]);
  const angle =
    plane.r2 >= 0.25 && slope > 0.15 ? ((Math.atan2(plane.c[2], plane.c[1]) * 180) / Math.PI + 360) % 360 : null;
  // a front spreading out from the origin
  const radial = lineFit(
    cells.map((c) => Math.hypot(c.x - origin[0], c.y - origin[1])),
    cells.map((c) => c.t),
  );
  const ragged = Math.sqrt(mean(plane.resid.map((e) => e * e)));
  // opposed halves
  const top = fitPlane(cells.filter((c) => c.y < 0.5));
  const bottom = fitPlane(cells.filter((c) => c.y >= 0.5));
  const opposed =
    top.c[1] * bottom.c[1] < 0 &&
    Math.min(Math.abs(top.c[1]), Math.abs(bottom.c[1])) > 0.4 &&
    Math.min(top.r2, bottom.r2) > 0.3;
  // softness, darkness, glow and blockiness from the middle frames
  let soft = 0;
  let dark = 1;
  let glow = -255;
  let blocky = false;
  const endsLum = Math.max(1, Math.min(lum(a), lum(b)));
  const endsMax = Math.max(lum(a), lum(b));
  for (const m of mids) {
    let mixed = 0;
    let changed = 0;
    for (let i = 0; i < m.gray.length; i++) {
      const gap = Math.abs((a.gray[i] as number) - (b.gray[i] as number));
      if (gap < 12) continue;
      changed++;
      if (
        Math.abs((m.gray[i] as number) - (a.gray[i] as number)) > 0.25 * gap &&
        Math.abs((m.gray[i] as number) - (b.gray[i] as number)) > 0.25 * gap
      )
        mixed++;
    }
    if (changed > 0) soft = Math.max(soft, mixed / changed);
    dark = Math.min(dark, lum(m) / endsLum);
    glow = Math.max(glow, lum(m) - endsMax);
  }
  // blocks: a middle frame close to its own 6x6 block averages while the old picture is not
  const blockError = (p: Picture): number => {
    let e = 0;
    let c = 0;
    for (let by = 0; by + 6 <= h; by += 6)
      for (let bx = 0; bx + 6 <= w; bx += 6) {
        let s = 0;
        for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) s += p.gray[(by + y) * w + bx + x] as number;
        const avg = s / 36;
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 6; x++) {
            e += Math.abs((p.gray[(by + y) * w + bx + x] as number) - avg);
            c++;
          }
      }
    return e / c;
  };
  const ref = Math.min(blockError(a), blockError(b));
  // flat blocks, but not a frame that is flat all over (a glow burnt out to one grey)
  if (ref > 2) blocky = mids.some((m) => blockError(m) < 0.3 * ref && lum(m) > 0.4 * endsLum && std(m.gray) > 1.5);
  return {
    origin: [round2(origin[0]), round2(origin[1])],
    angle: angle === null ? null : Math.round(angle),
    linear: round2(plane.r2),
    radial: round2(radial),
    ragged: round2(ragged),
    barsX: round2(groupSpread(cells, (c) => Math.round(c.x * GX), plane.resid)),
    barsY: round2(groupSpread(cells, (c) => Math.round(c.y * GY), plane.resid)),
    opposed,
    soft: round2(soft),
    dark: round2(dark),
    glow: Math.round(glow),
    blocky,
  };
}
