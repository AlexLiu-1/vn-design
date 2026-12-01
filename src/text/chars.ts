/** A set of single characters from marks and code points: charSet(".", "?", 0x3002). Code points keep this repository's text English. */
export function charSet(...items: Array<string | number>): Set<string> {
  return new Set(items.map((m) => (typeof m === "number" ? String.fromCharCode(m) : m)));
}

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
