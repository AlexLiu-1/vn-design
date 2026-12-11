import { round2 } from "../util/round.js";
import { mean, meanAbsDiff, std } from "./num.js";
import type { Direction, Picture } from "./transitions.js";

/** A burst of light: the in-between frames climb to near white well above both pictures and fall back, with the picture still washed through. */
export function flashFit(a: Picture, b: Picture, mids: Picture[]): number {
  const level = Math.max(mean(a.gray), mean(b.gray));
  let peak = 0;
  let at = -1;
  mids.forEach((m, i) => {
    const v = mean(m.gray);
    if (v > peak) {
      peak = v;
      at = i;
    }
  });
  if (at < 0 || peak < 200 || peak - level < 50) return 0;
  // it must come back down: the last in-between frame is clearly darker than the peak, or the picture after it is
  const after = at === mids.length - 1 ? mean(b.gray) : mean((mids[mids.length - 1] as Picture).gray);
  return after < peak - 30 ? Math.min(1, (peak - level) / 120) : 0;
}

/** The picture scaled up about its centre by `s`, nearest neighbour. */
function zoomed(p: Picture, s: number): Float32Array {
  const { width: w, height: h } = p;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(h - 1, Math.max(0, Math.round((y - h / 2) / s + h / 2)));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, Math.round((x - w / 2) / s + w / 2)));
      out[y * w + x] = p.gray[sy * w + sx] as number;
    }
  }
  return out;
}

/** The scales tried, 1.0 to 2.6 in steps of 0.1. */
const SCALES = Array.from({ length: 17 }, (_, k) => 1 + k * 0.1);

/** The scale at which one of the `zooms` of the source (built once per source, one per scale) matches `m` best, and how much better that is than no zoom (0 to 1). */
function bestScale(zooms: Float32Array[], m: Picture): { scale: number; gain: number } {
  const base = meanAbsDiff(m.gray, zooms[0] as Float32Array);
  let scale = 1;
  let err = base;
  for (let k = 1; k < SCALES.length; k++) {
    const e = meanAbsDiff(m.gray, zooms[k] as Float32Array);
    if (e < err) {
      err = e;
      scale = SCALES[k] as number;
    }
  }
  return { scale, gain: base > 1e-6 ? 1 - err / base : 0 };
}

/**
 * A zoom: the in-between frames are the old picture growing about the centre ("zoom_in"), or the new picture settling from a larger size
 * ("zoom_out"). Each in-between frame is matched against the picture scaled by 1.0 to 2.6; the best scale must beat no zoom clearly and move
 * the same way from frame to frame.
 */
export function zoomFit(a: Picture, b: Picture, mids: Picture[]): { direction: Direction; fit: number } | null {
  if (mids.length < 2) return null;
  const read = (source: Picture, growing: boolean) => {
    // the source scaled by every scale, once: it does not depend on the in-between frame
    const zooms = SCALES.map((sc) => (sc === 1 ? source.gray : zoomed(source, sc)));
    const found = mids.map((m) => bestScale(zooms, m));
    const useful = found.filter((f) => f.scale >= 1.2 && f.gain >= 0.35);
    if (useful.length < Math.max(2, Math.ceil(mids.length * 0.6))) return 0;
    let moves = 0;
    for (let i = 1; i < found.length; i++) {
      const d = (found[i] as { scale: number }).scale - (found[i - 1] as { scale: number }).scale;
      if (growing ? d >= -0.1 : d <= 0.1) moves++;
    }
    return moves >= found.length - 2 ? mean(useful.map((f) => f.gain)) : 0;
  };
  const growing = read(a, true);
  const settling = read(b, false);
  if (growing === 0 && settling === 0) return null;
  return growing >= settling
    ? { direction: "zoom_in", fit: round2(growing) }
    : { direction: "zoom_out", fit: round2(settling) };
}

/** How much detail a picture has: the mean step between neighbouring pixels. */
function detail(p: Picture): number {
  const { width: w, height: h, gray } = p;
  let s = 0;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++)
      s +=
        Math.abs((gray[y * w + x] as number) - (gray[y * w + x + 1] as number)) +
        Math.abs((gray[y * w + x] as number) - (gray[(y + 1) * w + x] as number));
  return s / (w * h);
}

/** A blur: the in-between frames lose most of their detail although they are not flat, and both pictures have some. */
export function blurFit(a: Picture, b: Picture, mids: Picture[]): number {
  const keep = Math.min(detail(a), detail(b));
  if (keep < 2 || mids.length < 2) return 0;
  const ratios = mids.map((m) => detail(m) / keep);
  const low = ratios.filter((r) => r < 0.55).length;
  const lowest = Math.min(...ratios);
  const alive = mids.some((m) => std(m.gray) > 8);
  return low >= Math.max(1, Math.ceil(mids.length * 0.4)) && lowest < 0.45 && alive ? round2(1 - lowest) : 0;
}

/** Energy of the steps between neighbouring pixels along one of four axes: across (x), down (y), and the two diagonals. */
function axisDetail(p: Picture): [number, number, number, number] {
  const { width: w, height: h, gray } = p;
  let gx = 0;
  let gy = 0;
  let d1 = 0;
  let d2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const c = gray[y * w + x] as number;
      gx += Math.abs(c - (gray[y * w + x + 1] as number));
      gy += Math.abs(c - (gray[(y + 1) * w + x] as number));
      d1 += Math.abs(c - (gray[(y + 1) * w + x + 1] as number));
      d2 += Math.abs(c - (gray[(y - 1) * w + x + 1] as number));
    }
  }
  const n = (w - 2) * (h - 2);
  return [gx / n, gy / n, d1 / n, d2 / n];
}

/** Which way a picture's content moved between `from` and `to`: the shift (in pixels, up to a third of the picture) that makes `from` match `to` best. */
function travel(from: Picture, to: Picture): [number, number] {
  const { width: w, height: h } = from;
  const reach = Math.floor(Math.min(w, h) / 3);
  let best: [number, number] = [0, 0];
  let err = Number.POSITIVE_INFINITY;
  for (let dy = -reach; dy <= reach; dy += 4) {
    for (let dx = -reach; dx <= reach; dx += 4) {
      let s = 0;
      let n = 0;
      for (let y = reach; y < h - reach; y += 2) {
        for (let x = reach; x < w - reach; x += 2) {
          s += Math.abs((to.gray[y * w + x] as number) - (from.gray[(y - dy) * w + (x - dx)] as number));
          n++;
        }
      }
      if (s / n < err) {
        err = s / n;
        best = [dx, dy];
      }
    }
  }
  return best;
}

/**
 * A whip: the frames in between are smeared along one direction (the detail across that direction stays while the detail along it
 * collapses) while the picture travels fast. The result names the edge the new picture comes in from, the way VN names
 * `shake-<side>` and `shake-<corner>`; null when the frames are not smeared along one axis.
 */
export type WhipEdge = "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

export function whipFit(a: Picture, b: Picture, mids: Picture[]): { from: WhipEdge; fit: number } | null {
  if (mids.length < 2) return null;
  const ra = axisDetail(a);
  const rb = axisDetail(b);
  const keep = ra.map((v, k) => Math.min(v, rb[k] as number));
  if (Math.min(...keep) < 1.5) return null;
  // for each axis: how far the detail along it falls, against the axis across it
  const across = [1, 0, 3, 2] as const;
  const votes = [0, 0, 0, 0];
  let strength = 0;
  for (const m of mids) {
    const g = axisDetail(m);
    const ratio = g.map((v, k) => v / (keep[k] as number));
    for (let k = 0; k < 4; k++) {
      if ((ratio[k] as number) < 0.5 && (ratio[across[k] as number] as number) >= 0.75) {
        votes[k] = (votes[k] as number) + 1;
        strength = Math.max(strength, 1 - (ratio[k] as number));
      }
    }
  }
  const axis = votes.indexOf(Math.max(...votes));
  if ((votes[axis] as number) < Math.max(2, Math.ceil(mids.length * 0.4))) return null;
  // the direction of travel from every in-between frame: the first half is the old picture moving away, the second half the new one
  // moving in (against its rest position, so the other way round); a frame smeared too far to match says little, so the sums are
  // weighted by how far each one moved
  let dx = 0;
  let dy = 0;
  // the search is the dearest part: every third frame (at least three of them) is enough for a sign
  const every = Math.max(1, Math.floor(mids.length / 3));
  mids.forEach((m, i) => {
    if (i % every !== 0) return;
    const early = i < mids.length / 2;
    const [mx, my] = travel(early ? a : b, m);
    dx += early ? mx : -mx;
    dy += early ? my : -my;
  });
  const sx = Math.abs(dx) >= 3 ? Math.sign(dx) : 0;
  const sy = Math.abs(dy) >= 3 ? Math.sign(dy) : 0;
  const horizontal = axis === 0;
  const vertical = axis === 1;
  let from: WhipEdge | null = null;
  if (horizontal && sx !== 0) from = sx > 0 ? "left" : "right";
  else if (vertical && sy !== 0) from = sy > 0 ? "top" : "bottom";
  else if (!horizontal && !vertical && sx !== 0 && sy !== 0)
    from = `${sy > 0 ? "top" : "bottom"}-${sx > 0 ? "left" : "right"}`;
  return from ? { from, fit: round2(strength) } : null;
}

/** How far (pixels) a row may be shifted sideways and still be matched. */
const GLITCH_REACH = 12;

/** A glitch: rows of the in-between frames are shifted sideways by different amounts, so that scan lines and streaks break up the picture. */
export function glitchFit(a: Picture, b: Picture, mids: Picture[]): number {
  const { width: w, height: h } = a;
  if (mids.length < 2) return 0;
  let glitched = 0;
  for (const m of mids) {
    const shifts: number[] = [];
    let helped = 0;
    let rows = 0;
    for (let y = 2; y < h - 2; y += 3) {
      rows++;
      let best = 0;
      let bestErr = Number.POSITIVE_INFINITY;
      let zeroErr = Number.POSITIVE_INFINITY;
      for (const ref of [a, b]) {
        for (let s = -GLITCH_REACH; s <= GLITCH_REACH; s++) {
          let e = 0;
          for (let x = GLITCH_REACH; x < w - GLITCH_REACH; x++)
            e += Math.abs((m.gray[y * w + x] as number) - (ref.gray[y * w + x - s] as number));
          if (s === 0) zeroErr = Math.min(zeroErr, e);
          if (e < bestErr) {
            bestErr = e;
            best = s;
          }
        }
      }
      shifts.push(best);
      if (Math.abs(best) >= 2 && bestErr < 0.6 * zeroErr) helped++;
    }
    const spread = std(shifts);
    if (helped / rows >= 0.25 && spread >= 2.5) glitched++;
  }
  return glitched >= Math.max(2, Math.ceil(mids.length * 0.4)) ? round2(glitched / mids.length) : 0;
}

/** The angles (degrees, -180 to 180 in steps of 15, not 0) and the scales a turn is matched with. */
const SPIN_ANGLES = Array.from({ length: 25 }, (_, k) => -180 + k * 15).filter((d) => d !== 0);
const SPIN_SCALES = [0.8, 1, 1.3, 1.7];

/** The picture turned by `deg` degrees about its centre and scaled by `s`, nearest neighbour. */
function turned(p: Picture, deg: number, s: number): Float32Array {
  const { width: w, height: h } = p;
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x - w / 2) / s;
      const v = (y - h / 2) / s;
      const sx = Math.round(w / 2 + u * cos + v * sin);
      const sy = Math.round(h / 2 - u * sin + v * cos);
      out[y * w + x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? (p.gray[sy * w + sx] as number) : 0;
    }
  }
  return out;
}

/**
 * A turn: the in-between frames are the old picture (or the new one) rotated about the centre, by more each frame in the same direction.
 * `turn` is the largest angle seen, positive clockwise, and `grows` tells whether the picture also gets larger.
 */
export function spinFit(a: Picture, b: Picture, mids: Picture[]): { turn: number; grows: boolean; fit: number } | null {
  if (mids.length < 2) return null;
  const read = (source: Picture) => {
    // the source turned by every angle and scale, once: it does not depend on the in-between frame
    const tries = SPIN_ANGLES.flatMap((deg) => SPIN_SCALES.map((s) => ({ deg, s, gray: turned(source, deg, s) })));
    const gainCache = new Map<number, { deg: number; s: number; gain: number }>();
    const gainOf = (i: number) => {
      let g = gainCache.get(i);
      if (!g) {
        const m = mids[i] as Picture;
        const base = meanAbsDiff(m.gray, source.gray);
        let best = { deg: 0, s: 1, err: base };
        for (const t of tries) {
          const e = meanAbsDiff(m.gray, t.gray);
          if (e < best.err) best = { deg: t.deg, s: t.s, err: e };
        }
        g = { deg: best.deg, s: best.s, gain: base > 1e-6 ? 1 - best.err / base : 0 };
        gainCache.set(i, g);
      }
      return g;
    };
    // most transitions are no turn: three frames (first, middle, last) show it before every frame is matched
    const turns = (g: { deg: number; gain: number }) => g.deg !== 0 && g.gain >= 0.3;
    if (![0, Math.floor(mids.length / 2), mids.length - 1].some((i) => turns(gainOf(i)))) return null;
    const found = mids.map((_, i) => gainOf(i));
    const useful = found.filter(turns);
    if (useful.length < Math.max(2, Math.ceil(mids.length * 0.6))) return null;
    const sign = Math.sign(useful.reduce((s, f) => s + f.deg, 0));
    if (useful.some((f) => Math.sign(f.deg) !== sign)) return null;
    const turn = useful.reduce((best, f) => (Math.abs(f.deg) > Math.abs(best) ? f.deg : best), 0);
    return { turn, grows: mean(useful.map((f) => f.s)) > 1.05, fit: round2(mean(useful.map((f) => f.gain))) };
  };
  const old = read(a);
  const fresh = read(b);
  if (old && fresh) return old.fit >= fresh.fit ? old : fresh;
  return old ?? fresh;
}
