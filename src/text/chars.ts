/** A set of single characters from marks and code points: charSet(".", "?", 0x3002). Code points keep this repository's text English. */
export function charSet(...items: Array<string | number>): Set<string> {
  return new Set(items.map((m) => (typeof m === "number" ? String.fromCharCode(m) : m)));
}

/** Marks that close a quotation or a bracket after the end mark of a sentence. */
export const CLOSERS = charSet('"', "'", ")", "]", 0x201d, 0x2019, 0x300d, 0x300f, 0xff09, 0x3011, 0xff3d);

/** Marks that open a quotation or a bracket in Chinese, Japanese and Korean text, and curly quotes. */
export const OPENERS = charSet(0x300c, 0x300e, 0x300a, 0x3008, 0x3010, 0xff08, 0x201c, 0x2018);

/** Marks inside a sentence where a speaker pauses: commas, semicolons, colons. */
export const COMMA = charSet(",", ";", ":", 0x3001, 0xff0c, 0xff1b, 0xff1a);

/** Code point ranges of Chinese, Japanese and Korean characters (not the marks and full-width forms around them). */
const CJK_RANGES: [number, number][] = [
  [0x3040, 0x30ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xac00, 0xd7af],
];

export function isCjk(ch: string): boolean {
  const c = ch.codePointAt(0) as number;
  return CJK_RANGES.some(([a, b]) => c >= a && c <= b);
}

/**
 * The marks and forms of Chinese, Japanese and Korean text that are as wide as a character: CJK punctuation and the
 * full-width forms (not the half-width ones, such as half-width katakana, U+FF61 to U+FFDC).
 */
export function isFullWidth(ch: string): boolean {
  const c = ch.codePointAt(0) as number;
  return (c >= 0x3000 && c <= 0x303f) || (c >= 0xff01 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
}
