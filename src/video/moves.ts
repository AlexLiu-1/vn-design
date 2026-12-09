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
