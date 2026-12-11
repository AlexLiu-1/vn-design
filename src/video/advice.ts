import { round1, round3 } from "../util/round.js";
import { colourGap, INK_GAP } from "./num.js";
import { dominantColour, hexToRgb } from "./wipe-shape.js";

/** What is drawn on a frame, read as everything that differs from the frame's main colour: where it is, how widely it is spread, how much of the frame it fills. */
interface Ink {
  background: [number, number, number];
  cx: number;
  cy: number;
  /** Root mean square distance from the centre of the ink, as a share of the frame's diagonal. */
  spread: number;
  cover: number;
  colour: [number, number, number];
}

/** Below this share of the frame there is too little drawn to compare. */
const MIN_COVER = 0.004;

function readInk(rgb: Uint8Array, w: number, h: number): Ink {
  const background = hexToRgb(dominantColour(rgb));
  let n = 0;
  let sx = 0;
  let sy = 0;
  const sum: [number, number, number] = [0, 0, 0];
  const points: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3] as number;
    const g = rgb[i * 3 + 1] as number;
    const b = rgb[i * 3 + 2] as number;
    if (colourGap([r, g, b], background) < INK_GAP) continue;
    n++;
    sx += i % w;
    sy += Math.floor(i / w);
    sum[0] += r;
    sum[1] += g;
    sum[2] += b;
    points.push(i);
  }
  if (n === 0) return { background, cx: 0.5, cy: 0.5, spread: 0, cover: 0, colour: background };
  const cx = sx / n;
  const cy = sy / n;
  let d2 = 0;
  for (const i of points) d2 += ((i % w) - cx) ** 2 + (Math.floor(i / w) - cy) ** 2;
  return {
    background,
    cx: cx / w,
    cy: cy / h,
    spread: Math.sqrt(d2 / n) / Math.hypot(w, h),
    cover: n / (w * h),
    colour: [sum[0] / n, sum[1] / n, sum[2] / n],
  };
}

/** One frame of the output against the reference, as corrections: which way and how much it is off. */
export interface FrameAdvice {
  /** Output minus reference, as shares of the frame width and height (positive: the output is further right, further down). */
  shiftX: number;
  shiftY: number;
  /** Output over reference. */
  spread: number;
  cover: number;
  /** Output minus reference, per channel, of the mean ink colour and of the background. */
  inkColour: [number, number, number];
  background: [number, number, number];
  /** Set when one of the two frames has nothing drawn on it: the shift and the ratios mean nothing then. */
  missing?: "output" | "reference";
  /** The same as short sentences, largest problem first. */
  lines: string[];
}

const pct = (v: number): string => `${Math.round(Math.abs(v) * 100)}%`;
const sub = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [
  Math.round(a[0] - b[0]),
  Math.round(a[1] - b[1]),
  Math.round(a[2] - b[2]),
];
const lightness = (c: [number, number, number]): number => c[0] + c[1] + c[2];

function colourLine(what: string, d: [number, number, number]): string | null {
  const size = Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
  if (size < 12) return null;
  const tone = lightness(d) > 0 ? "too light" : "too dark";
  const hueShift = Math.max(...d) - Math.min(...d) > 18;
  return `${what} is off by ${size}: ${hueShift ? `wrong hue (r ${d[0]}, g ${d[1]}, b ${d[2]})` : tone}`;
}

/**
 * What to change so that an output frame matches its reference frame: the output's ink is too far left or right, up or down, spread
 * wider or narrower, fills too much or too little of the frame, or has the wrong colour. Null when neither frame has enough drawn on it.
 */
export function frameAdvice(ref: Uint8Array, out: Uint8Array, w: number, h: number): FrameAdvice | null {
  const a = readInk(ref, w, h);
  const b = readInk(out, w, h);
  if (a.cover < MIN_COVER || b.cover < MIN_COVER) {
    if (a.cover < MIN_COVER && b.cover < MIN_COVER) return null;
    // nothing drawn on one side: no centre or spread to compare, only that
    const missing = b.cover < MIN_COVER ? "output" : "reference";
    return {
      shiftX: 0,
      shiftY: 0,
      spread: 0,
      cover: 0,
      inkColour: [0, 0, 0],
      background: sub(b.background, a.background),
      missing,
      lines: [
        missing === "output"
          ? "nothing is drawn in the output where the reference has something"
          : "the output draws something where the reference has nothing",
      ],
    };
  }
  const inkColour = sub(b.colour, a.colour);
  const background = sub(b.background, a.background);
  const lines: { size: number; text: string }[] = [];
  if (a.cover >= MIN_COVER || b.cover >= MIN_COVER) {
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    if (Math.abs(dx) >= 0.03)
      lines.push({ size: Math.abs(dx), text: `drawn too far ${dx > 0 ? "right" : "left"} by ${pct(dx)} of the width` });
    if (Math.abs(dy) >= 0.03)
      lines.push({ size: Math.abs(dy), text: `drawn too far ${dy > 0 ? "down" : "up"} by ${pct(dy)} of the height` });
    const spread = a.spread > 0 ? b.spread / a.spread : b.spread > 0 ? 9 : 1;
    if (spread < 0.8 || spread > 1.25)
      lines.push({ size: Math.abs(Math.log(spread)), text: `spread ${round1(spread)}x the reference` });
    const cover = a.cover > 0 ? b.cover / a.cover : 9;
    if (cover < 0.7 || cover > 1.4)
      lines.push({ size: Math.abs(Math.log(cover)) * 0.5, text: `${round1(cover)}x as much drawn as the reference` });
    if (a.cover >= MIN_COVER && b.cover >= MIN_COVER) {
      const text = colourLine("ink colour", inkColour);
      if (text) lines.push({ size: Math.max(...inkColour.map(Math.abs)) / 255, text });
    }
  }
  const bg = colourLine("background", background);
  if (bg) lines.push({ size: Math.max(...background.map(Math.abs)) / 255, text: bg });
  if (!lines.length && a.cover < MIN_COVER && b.cover < MIN_COVER) return null;
  return {
    shiftX: round3(b.cx - a.cx),
    shiftY: round3(b.cy - a.cy),
    spread: a.spread > 0 ? round3(b.spread / a.spread) : 0,
    cover: a.cover > 0 ? round3(b.cover / a.cover) : 0,
    inkColour,
    background,
    lines: lines.sort((p, q) => q.size - p.size).map((l) => l.text),
  };
}
