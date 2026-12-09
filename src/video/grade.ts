import { round1 } from "../util/round.js";
import { luma601 } from "./num.js";

/** The look of a picture's colour in a few numbers, for matching a grade by measuring both and adjusting until they agree. */
export interface Grade {
  /** Mean colourfulness of the lit pixels, 0 to 100 (how far the channels are from grey). */
  saturation: number;
  /** Spread of brightness (standard deviation, 0 to 128). */
  contrast: number;
  /** Brightness (0 to 255) below which 2 percent of the pixels lie, and above which 2 percent lie. */
  black: number;
  white: number;
  /** Warm (positive) or cool (negative) tint of the darkest and of the lightest fifth of the near-neutral pixels: red minus blue. */
  shadowTint: number;
  highlightTint: number;
}

/** A pixel is near-neutral when its channels are within this of each other, so that a coloured object cannot fake a tint. */
const NEUTRAL = 40;
/** A pixel counts as lit above this brightness. */
const LIT = 20;
/** The darkest and the lightest fifth of the near-neutral pixels give the shadow and highlight tints. */
const TAIL = 0.2;
/** Brightness is counted in quarter grey levels: precise enough for every threshold the advice uses, with no list of pixels to sort. */
const BINS = 1024;

/** The grade of the frames given (their pictures are pooled). */
export function gradeOf(pictures: Uint8Array[]): Grade {
  const count = new Uint32Array(BINS);
  // near-neutral pixels by brightness: how many, and the sum of red minus blue
  const neutralCount = new Uint32Array(BINS);
  const neutralTint = new Float64Array(BINS);
  let total = 0;
  let sum = 0;
  let sumSq = 0;
  let satSum = 0;
  let lit = 0;
  let neutral = 0;
  for (const rgb of pictures) {
    for (let i = 0; i < rgb.length; i += 3) {
      const r = rgb[i] as number;
      const g = rgb[i + 1] as number;
      const b = rgb[i + 2] as number;
      const l = luma601(r, g, b);
      const bin = Math.min(BINS - 1, Math.floor(l * 4));
      count[bin] = (count[bin] as number) + 1;
      total++;
      sum += l;
      sumSq += l * l;
      const hi = Math.max(r, g, b);
      const lo = Math.min(r, g, b);
      if (l >= LIT) {
        satSum += (hi - lo) / Math.max(1, hi);
        lit++;
      }
      if (hi - lo <= NEUTRAL) {
        neutralCount[bin] = (neutralCount[bin] as number) + 1;
        neutralTint[bin] = (neutralTint[bin] as number) + (r - b);
        neutral++;
      }
    }
  }
  /** Brightness below which the share `q` of all pixels lie. */
  const quantile = (q: number): number => {
    let seen = 0;
    for (let k = 0; k < BINS; k++) {
      seen += count[k] as number;
      if (seen >= q * total) return k / 4;
    }
    return (BINS - 1) / 4;
  };
  /** Mean tint of the darkest (or the lightest) `TAIL` of the near-neutral pixels. */
  const tint = (darkest: boolean): number => {
    const want = Math.ceil(neutral * TAIL);
    let taken = 0;
    let sumTint = 0;
    for (let n = 0; n < BINS && taken < want; n++) {
      const k = darkest ? n : BINS - 1 - n;
      const c = neutralCount[k] as number;
      if (!c) continue;
      const use = Math.min(c, want - taken);
      sumTint += ((neutralTint[k] as number) / c) * use;
      taken += use;
    }
    return taken ? sumTint / taken : 0;
  };
  const mean = total ? sum / total : 0;
  return {
    saturation: round1((lit ? satSum / lit : 0) * 100),
    contrast: round1(total ? Math.sqrt(Math.max(0, sumSq / total - mean * mean)) : 0),
    black: round1(total ? quantile(0.02) : 0),
    white: round1(total ? quantile(0.98) : 0),
    shadowTint: round1(tint(true)),
    highlightTint: round1(tint(false)),
  };
}

/** Output minus reference, field by field, and a few words for the differences that matter. */
export function gradeAdvice(reference: Grade, output: Grade): string[] {
  const out: string[] = [];
  const d = (k: keyof Grade) => round1(output[k] - reference[k]);
  const note = (text: string, v: number, limit: number) => {
    if (Math.abs(v) >= limit) out.push(text.replace("{v}", String(Math.abs(v))));
  };
  note(
    d("saturation") > 0 ? "colours are {v} points too saturated" : "colours are {v} points too flat",
    d("saturation"),
    5,
  );
  note(d("contrast") > 0 ? "contrast is {v} too high" : "contrast is {v} too low", d("contrast"), 6);
  note(d("black") > 0 ? "blacks are {v} too lifted" : "blacks are {v} too crushed", d("black"), 8);
  note(d("white") > 0 ? "whites are {v} too bright" : "whites are {v} too dull", d("white"), 8);
  note(d("shadowTint") > 0 ? "shadows are {v} too warm" : "shadows are {v} too cool", d("shadowTint"), 6);
  note(d("highlightTint") > 0 ? "highlights are {v} too warm" : "highlights are {v} too cool", d("highlightTint"), 6);
  return out;
}
