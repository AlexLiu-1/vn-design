import { isCjk, isFullWidth } from "./chars.js";
import { faceWidths } from "./faces.js";

/**
 * How wide each Latin letter is, in ems, in a proportional italic serif face (narrow i, l, t; wide m, w). Measured: for
 * four titles set in one such face in VN, the width of a title divided by its size and its width here came out within
 * 1.5% of the same number for all four.
 */
const LOWER =
  "a.5 b.5 c.44 d.5 e.44 f.28 g.5 h.5 i.28 j.28 k.44 l.28 m.72 n.5 o.5 p.5 q.5 r.39 s.39 t.28 u.5 v.44 w.67 x.44 y.44 z.39";
const UPPER =
  "A.61 B.61 C.67 D.72 E.61 F.61 G.72 H.72 I.33 J.44 K.67 L.56 M.83 N.67 O.72 P.61 Q.72 R.61 S.5 T.56 U.72 V.61 W.83 X.61 Y.56 Z.56";

const WIDTH = new Map<string, number>(
  [...LOWER.split(" "), ...UPPER.split(" ")].map((p) => [p.charAt(0), Number(p.slice(1))] as [string, number]),
);
const SPACE = 0.25;
const MARK = 0.28;
const DIGIT = 0.5;
const OTHER = 0.5;
/**
 * A Chinese, Japanese or Korean character (and a full-width mark), in Latin ems. Measured in VN on Windows: a character
 * of its Chinese face is 0.26% of the picture's width for a unit of font size (two texts at sizes 50 and 27), where the
 * Latin faces take 0.29 to 0.30% for an em.
 */
const CJK = 0.87;

function charUnits(ch: string): number {
  const known = WIDTH.get(ch);
  if (known !== undefined) return known;
  if (isCjk(ch) || isFullWidth(ch)) return CJK;
  if (ch === " ") return SPACE;
  if (/\d/.test(ch)) return DIGIT;
  if (/[.,;:!?'"()\-‘’“”]/.test(ch)) return MARK;
  return OTHER;
}

/** The width of a one-line text, in ems. An estimate: it does not know the face, so it can be a few percent off. */
export function textUnits(text: string): number {
  let n = 0;
  for (const ch of text) n += charUnits(ch);
  return n;
}

/**
 * VN's letter spacing, as a fraction of the picture's width for each step of the setting, between two letters. It is the
 * same at every font size: measured on Windows (a text of 15 letters at size 3 and at size 6 grew by the same 29 px of
 * a 1080 px wide picture for a step of 10).
 */
export const LETTER_SPACING_UNIT = 0.00268;

/**
 * How much of the picture's width one em takes for one unit of VN's font size, for a face whose glyph widths are known.
 * Measured in VN for Windows 0.7.0.300: four texts in Inter at sizes 5 and 6 gave 0.00264 to 0.00266, and JetBrains Mono
 * (0.6 em a letter) gives 0.0016 a letter.
 */
export const VN_EM = 0.00265;

/** The em of the letter estimate when a text gives none: about 0.0029 for the italic serif face of the film pack. */
export const DEFAULT_EM = 0.0029;

type WidthLook = {
  /** VN's font size. */
  size: number;
  /**
   * How much of the picture's width one em takes for one unit of size (about 0.0029 for the italic serif of the film pack).
   * For the letter estimate only (DEFAULT_EM when left out): a face whose glyph widths are known is measured with VN_EM.
   */
  em?: number;
  /** The face's PostScript name: when its glyph widths are known (Inter), they replace the estimate of each letter. */
  font?: string;
  letterSpacing?: number;
  /** A face whose letters are all as wide: each letter is one unit, and `em` is the width of one letter for one unit of size. */
  monospaced?: boolean;
  textCase?: string;
};

/** The width of a text, as a fraction of the picture's width: its widest line. An estimate, a few percent off. */
export function estimateWidth(text: string, look: WidthLook): number {
  const shown = look.textCase === "upper" ? text.toUpperCase() : look.textCase === "lower" ? text.toLowerCase() : text;
  const gap = (look.letterSpacing ?? 0) * LETTER_SPACING_UNIT;
  const face = look.monospaced ? undefined : faceWidths(look.font);
  // a known face is measured with VN's own em: an em given was tuned for the letter estimate
  const em = face ? VN_EM : (look.em ?? DEFAULT_EM);
  // a letter the face has no width for (an accent, a CJK character) falls back to the letter estimate
  const unitsOf = (ch: string): number =>
    look.monospaced ? 1 : face?.[ch] !== undefined ? face[ch] / 1000 : charUnits(ch);
  let widest = 0;
  for (const line of shown.split("\n")) {
    let letters = 0;
    let units = 0;
    for (const ch of line) {
      letters++;
      units += unitsOf(ch);
    }
    widest = Math.max(widest, units * look.size * em + Math.max(0, letters - 1) * gap);
  }
  return widest;
}
