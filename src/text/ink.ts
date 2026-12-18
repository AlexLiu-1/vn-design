/**
 * How far the letters of a word reach above and below its baseline, in ems, for Inter (measured in VN: x-height 0.55,
 * ascenders and the dots of i and j 0.76, a t 0.66, capitals and digits 0.72, descenders 0.2). VN puts the middle of a
 * text's ink, from its tallest letter to its deepest, on the text's y, so a word drawn as a text of its own sits off the
 * baseline its caption has unless it is moved by the difference of these middles.
 */
const X_HEIGHT = 0.55;
const ASCENDER = 0.76;
const T_STEM = 0.66;
const CAPITAL = 0.72;
const DESCENDER = 0.2;

/** The height above the baseline of one letter, in ems (0 for a mark). */
function heightOf(ch: string): number {
  if (/[bdfhklij]/.test(ch)) return ASCENDER;
  if (ch === "t") return T_STEM;
  if (/[\p{Lu}\p{N}]/u.test(ch)) return CAPITAL;
  return /\p{Ll}/u.test(ch) ? X_HEIGHT : 0;
}

/** The middle of a word's ink, in ems above its baseline. */
export function inkMiddle(text: string): { top: number; bottom: number; middle: number } {
  let top = 0;
  for (const ch of text) top = Math.max(top, heightOf(ch));
  const bottom = /[gjpqy]/.test(text) ? -DESCENDER : 0;
  return { top, bottom, middle: (top + bottom) / 2 };
}

/** The middle of the ink of several words set on one line: from the tallest of them to the deepest. */
export function inkMiddleOfLine(texts: string[]): number {
  const reaches = texts.map(inkMiddle);
  let top = 0;
  let bottom = 0;
  for (const r of reaches) {
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return (top + bottom) / 2;
}

/** The middle of the ink of a line with both an ascender and a descender: the reference line a baseline is measured from. */
export const FULL_LINE_MIDDLE = (ASCENDER - DESCENDER) / 2;
