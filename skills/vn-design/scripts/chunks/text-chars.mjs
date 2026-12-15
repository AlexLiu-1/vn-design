// src/text/chars.ts
function charSet(...items) {
  return new Set(items.map((m) => typeof m === "number" ? String.fromCharCode(m) : m));
}
var CLOSERS = charSet('"', "'", ")", "]", 8221, 8217, 12301, 12303, 65289, 12305, 65341);
var OPENERS = charSet(12300, 12302, 12298, 12296, 12304, 65288, 8220, 8216);
var COMMA = charSet(",", ";", ":", 12289, 65292, 65307, 65306);
var CJK_RANGES = [
  [12352, 12543],
  [13312, 19903],
  [19968, 40959],
  [44032, 55215]
];
function isCjk(ch) {
  const c = ch.codePointAt(0);
  return CJK_RANGES.some(([a, b]) => c >= a && c <= b);
}
function isFullWidth(ch) {
  const c = ch.codePointAt(0);
  return c >= 12288 && c <= 12351 || c >= 65281 && c <= 65376 || c >= 65504 && c <= 65510;
}

export {
  charSet,
  CLOSERS,
  OPENERS,
  COMMA,
  isCjk,
  isFullWidth
};
