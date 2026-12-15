import { round2 } from "../util/round.js";
import type { PresetMatch } from "./presets.js";
import { VN_LOOK_DATA, VN_LOOK_LENGTH, VN_LOOK_TYPES } from "./vn-transition-looks-data.js";

/**
 * How a transition looks while it runs, in numbers that depend little on the two pictures: at eight points of its progress,
 * its brightness and sharpness against a plain blend of the two sides (a fade through black or a flash, a blur or a whip), how
 * far a blend has gone and how badly a blend explains the frame (a dissolve has no error, a moving picture has a lot), and in a
 * 4 x 4 grid where the new picture already shows (wipes and masks).
 *
 * Only VN's transitions are covered, not its masks, effects or filters. The library is measured from exports of VN projects
 * that join two still pictures with each transition (`scripts/vn-transition-looks.mjs`), not taken from VN's guides, which
 * describe the transitions in words only.
 */
export const LOOK_POINTS = 8;
const GRID = 4;

/** How much each number counts in the distance, by its place in a point. */
const WEIGHTS = { brightness: 2, sharpness: 1.5, blend: 1, error: 2, grid: 0.7 };

/** Mean absolute Laplacian: how much fine detail the picture has. */
function sharpness(g: Float32Array, width: number, height: number): number {
  let s = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      s += Math.abs(
        4 * (g[i] as number) -
          (g[i - 1] as number) -
          (g[i + 1] as number) -
          (g[i - width] as number) -
          (g[i + width] as number),
      );
      n++;
    }
  return n ? s / n : 0;
}

const meanOf = (g: Float32Array): number => {
  let s = 0;
  for (let i = 0; i < g.length; i++) s += g[i] as number;
  return s / g.length;
};

/**
 * The look of the frames `mids` between the old picture `a` and the new picture `b` (gray, `width` x `height`).
 * Null when there are fewer than two frames in between: a cut has no look.
 */
export function transitionLook(
  a: Float32Array,
  b: Float32Array,
  mids: Float32Array[],
  width: number,
  height: number,
): number[] | null {
  if (mids.length < 2) return null;
  const la = meanOf(a);
  const lb = meanOf(b);
  const sa = sharpness(a, width, height);
  const sb = sharpness(b, width, height);
  let dd = 1e-6;
  let dab = 0;
  for (let i = 0; i < a.length; i++) {
    const d = (b[i] as number) - (a[i] as number);
    dd += d * d;
    dab += Math.abs(d);
  }
  dab = dab / a.length + 1;
  const out: number[] = [];
  for (let q = 0; q < LOOK_POINTS; q++) {
    const p = (q + 0.5) / LOOK_POINTS;
    const m = mids[Math.min(mids.length - 1, Math.floor(p * mids.length))] as Float32Array;
    let dot = 0;
    for (let i = 0; i < a.length; i++)
      dot += ((m[i] as number) - (a[i] as number)) * ((b[i] as number) - (a[i] as number));
    const alpha = Math.min(1, Math.max(0, dot / dd));
    let err = 0;
    const near = new Float32Array(GRID * GRID);
    const count = new Float32Array(GRID * GRID);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const av = a[i] as number;
        const bv = b[i] as number;
        const mv = m[i] as number;
        err += Math.abs(mv - ((1 - alpha) * av + alpha * bv));
        const cell =
          Math.min(GRID - 1, Math.floor((y * GRID) / height)) * GRID +
          Math.min(GRID - 1, Math.floor((x * GRID) / width));
        count[cell] = (count[cell] as number) + 1;
        if (Math.abs(mv - bv) < Math.abs(mv - av)) near[cell] = (near[cell] as number) + 1;
      }
    out.push(
      (WEIGHTS.brightness * (meanOf(m) - ((1 - p) * la + p * lb))) / 64,
      WEIGHTS.sharpness * Math.log((sharpness(m, width, height) + 1) / ((1 - p) * sa + p * sb + 1)),
      WEIGHTS.blend * alpha,
      (WEIGHTS.error * err) / a.length / dab,
    );
    for (let c = 0; c < GRID * GRID; c++)
      out.push((WEIGHTS.grid * (near[c] as number)) / Math.max(1, count[c] as number));
  }
  return out.map(round2);
}

export interface VnMatch {
  /** A `set_transition` type. */
  type: string;
  /** Distance to its nearest look in the library: small is close. */
  distance: number;
}

let library: Int16Array | null = null;

/** The library, decoded once: thousandths in 16-bit integers. */
function looks(): Int16Array {
  if (!library) {
    const bytes = Buffer.from(VN_LOOK_DATA, "base64");
    library = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  }
  return library;
}

/** How much a description's score (0 to 1) pulls a transition nearer, against the distance of its look. */
const DESCRIPTION_PULL = 0.5;
/** The score given to a transition that has no description. */
const NO_DESCRIPTION = 0.3;

/**
 * VN's transitions nearest to a change, closest first, one entry per type: by the distance of its look to the looks measured
 * from VN, pulled a little nearer by how well it meets the description in VN's guide (`presetScores`), which tells apart some that
 * look alike. On transitions the library was not built from this is a small gain over the looks alone (about one point), so
 * the looks decide and the descriptions only break ties.
 */
export function matchVnLooks(fp: number[], descriptions: PresetMatch[], count = 3): VnMatch[] {
  if (fp.length !== VN_LOOK_LENGTH) return [];
  const lib = looks();
  const described = new Map(descriptions.map((d) => [d.type, d.score]));
  const best = new Map<string, number>();
  VN_LOOK_TYPES.forEach((type, row) => {
    let s = 0;
    for (let i = 0; i < fp.length; i++) s += ((fp[i] as number) - (lib[row * fp.length + i] as number) / 1000) ** 2;
    const d = Math.sqrt(s) - DESCRIPTION_PULL * (described.get(type) ?? NO_DESCRIPTION);
    if (d < (best.get(type) ?? Number.POSITIVE_INFINITY)) best.set(type, d);
  });
  return [...best]
    .sort((x, y) => x[1] - y[1])
    .slice(0, count)
    .map(([type, distance]) => ({ type, distance: round2(distance) }));
}
