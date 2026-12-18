import {
  isCjk,
  isFullWidth
} from "./text-chars.mjs";

// src/text/faces.ts
var FACES = {
  "Inter-Regular": {
    "0": 625,
    "1": 464,
    "2": 605,
    "3": 636,
    "4": 642,
    "5": 608,
    "6": 624,
    "7": 571,
    "8": 616,
    "9": 624,
    " ": 281,
    "!": 278,
    '"': 403,
    "#": 631,
    $: 638,
    "%": 813,
    "&": 639,
    "'": 222,
    "(": 362,
    ")": 362,
    "*": 500,
    "+": 659,
    ",": 280,
    "-": 460,
    ".": 276,
    "/": 357,
    ":": 276,
    ";": 280,
    "<": 659,
    "=": 659,
    ">": 659,
    "?": 507,
    "@": 936,
    A: 676,
    B: 651,
    C: 727,
    D: 719,
    E: 598,
    F: 587,
    G: 743,
    H: 740,
    I: 264,
    J: 543,
    K: 652,
    L: 563,
    M: 889,
    N: 753,
    O: 761,
    P: 635,
    Q: 761,
    R: 639,
    S: 638,
    T: 642,
    U: 741,
    V: 676,
    W: 949,
    X: 642,
    Y: 665,
    Z: 625,
    "[": 362,
    "\\": 357,
    "]": 362,
    "^": 469,
    _: 452,
    "`": 497,
    a: 564,
    b: 621,
    c: 558,
    d: 621,
    e: 582,
    f: 361,
    g: 609,
    h: 591,
    i: 237,
    j: 237,
    k: 544,
    l: 237,
    m: 869,
    n: 585,
    o: 597,
    p: 609,
    q: 609,
    r: 372,
    s: 523,
    t: 364,
    u: 581,
    v: 557,
    w: 813,
    x: 540,
    y: 558,
    z: 541,
    "{": 362,
    "|": 327,
    "}": 362,
    "~": 659,
    "\u2022": 563,
    "\u2013": 500,
    "\u2014": 1e3,
    "\u2019": 185,
    "\u201C": 381,
    "\u201D": 381,
    "\u2026": 821
  },
  "Inter-SemiBold": {
    "0": 667,
    "1": 481,
    "2": 621,
    "3": 652,
    "4": 666,
    "5": 632,
    "6": 648,
    "7": 587,
    "8": 646,
    "9": 648,
    " ": 248,
    "!": 309,
    '"': 396,
    "#": 643,
    $: 649,
    "%": 844,
    "&": 663,
    "'": 213,
    "(": 393,
    ")": 393,
    "*": 543,
    "+": 673,
    ",": 295,
    "-": 466,
    ".": 290,
    "/": 379,
    ":": 290,
    ";": 294,
    "<": 673,
    "=": 673,
    ">": 673,
    "?": 544,
    "@": 999,
    A: 724,
    B: 657,
    C: 744,
    D: 724,
    E: 608,
    F: 586,
    G: 755,
    H: 744,
    I: 275,
    J: 561,
    K: 677,
    L: 566,
    M: 906,
    N: 741,
    O: 775,
    P: 643,
    Q: 776,
    R: 651,
    S: 649,
    T: 660,
    U: 734,
    V: 724,
    W: 1007,
    X: 690,
    Y: 705,
    Z: 653,
    "[": 393,
    "\\": 379,
    "]": 393,
    "^": 481,
    _: 468,
    "`": 497,
    a: 575,
    b: 630,
    c: 577,
    d: 630,
    e: 593,
    f: 377,
    g: 625,
    h: 613,
    i: 261,
    j: 261,
    k: 569,
    l: 261,
    m: 898,
    n: 610,
    o: 608,
    p: 625,
    q: 625,
    r: 397,
    s: 549,
    t: 380,
    u: 608,
    v: 576,
    w: 837,
    x: 563,
    y: 577,
    z: 562,
    "{": 393,
    "|": 358,
    "}": 393,
    "~": 673,
    "\u2022": 496,
    "\u2013": 500,
    "\u2014": 1e3,
    "\u2019": 214,
    "\u201C": 408,
    "\u201D": 407,
    "\u2026": 806
  }
};
function faceWidths(font) {
  return font === void 0 ? void 0 : FACES[font];
}

// src/text/width.ts
var LOWER = "a.5 b.5 c.44 d.5 e.44 f.28 g.5 h.5 i.28 j.28 k.44 l.28 m.72 n.5 o.5 p.5 q.5 r.39 s.39 t.28 u.5 v.44 w.67 x.44 y.44 z.39";
var UPPER = "A.61 B.61 C.67 D.72 E.61 F.61 G.72 H.72 I.33 J.44 K.67 L.56 M.83 N.67 O.72 P.61 Q.72 R.61 S.5 T.56 U.72 V.61 W.83 X.61 Y.56 Z.56";
var WIDTH = new Map(
  [...LOWER.split(" "), ...UPPER.split(" ")].map((p) => [p.charAt(0), Number(p.slice(1))])
);
var SPACE = 0.25;
var MARK = 0.28;
var DIGIT = 0.5;
var OTHER = 0.5;
var CJK = 0.87;
function charUnits(ch) {
  const known = WIDTH.get(ch);
  if (known !== void 0) return known;
  if (isCjk(ch) || isFullWidth(ch)) return CJK;
  if (ch === " ") return SPACE;
  if (/\d/.test(ch)) return DIGIT;
  if (/[.,;:!?'"()\-‘’“”]/.test(ch)) return MARK;
  return OTHER;
}
var LETTER_SPACING_UNIT = 268e-5;
var VN_EM = 265e-5;
var DEFAULT_EM = 29e-4;
function estimateWidth(text, look) {
  const shown = look.textCase === "upper" ? text.toUpperCase() : look.textCase === "lower" ? text.toLowerCase() : text;
  const gap = (look.letterSpacing ?? 0) * LETTER_SPACING_UNIT;
  const face = look.monospaced ? void 0 : faceWidths(look.font);
  const em = face ? VN_EM : look.em ?? DEFAULT_EM;
  const unitsOf = (ch) => look.monospaced ? 1 : face?.[ch] !== void 0 ? face[ch] / 1e3 : charUnits(ch);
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

export {
  faceWidths,
  VN_EM,
  estimateWidth
};
