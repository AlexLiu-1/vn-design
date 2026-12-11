import { round1, round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { colourGap, evenSample, INK_GAP } from "./num.js";
import { dominantColour, hexToRgb } from "./wipe-shape.js";

/** How something arrives or leaves. */
export type CueChange = "cut" | "fade" | "pop" | "slide" | "reveal";

/** A caption, title or sticker in one place: when it is there, how it enters and leaves, and how it is drawn. Read without OCR, from a box and a rough time. */
export interface CueReading {
  /** First and last second (in the file) at which something is drawn in the box. */
  t0: number;
  t1: number;
  enter: CueChange;
  exit: CueChange;
  /** For a slide or a reveal, the way it travels or grows. */
  enterFrom?: "left" | "right" | "up" | "down";
  exitTo?: "left" | "right" | "up" | "down";
  /** A dip in how much is drawn in the middle of the cue (a keyword bounce or a flicker), seconds, or null. */
  dipAt: number | null;
  /** How the drawn part looks at the middle of the cue. */
  style: {
    /** Main colour of the drawn part. */
    fill: string;
    /** Colour just outside the drawn part, when it differs from the box (a stroke or a shadow); null when the drawn part sits straight on the box. */
    stroke: string | null;
    /** Colour behind the drawn part. */
    box: string;
    /** Height of the drawn part, in pixels of the picture the frames came from. */
    inkHeightPx: number;
    /** Share of the box's height. */
    inkHeight: number;
  };
}

const far = (p: Uint8Array, i: number, bg: [number, number, number]): number => colourGap(p.subarray(i, i + 3), bg);

interface Shape {
  cover: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** How far the drawn colour is from the box colour, on average. */
  strength: number;
}

function shapeOf(p: Uint8Array, w: number, h: number, bg: [number, number, number]): Shape {
  let n = 0;
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  let strength = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = far(p, (y * w + x) * 3, bg);
      if (d < INK_GAP) continue;
      n++;
      strength += d;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { cover: n / (w * h), x0, x1, y0, y1, strength: n ? strength / n : 0 };
}

/** The most common of the given colours, `#rrggbb` (16 levels a channel). */
function modeColour(pixels: number[][]): string {
  const flat = new Uint8Array(pixels.length * 3);
  for (const [i, p] of pixels.entries()) flat.set(p, i * 3);
  return pixels.length ? dominantColour(flat) : "#000000";
}

/** How one end of the cue looks: the frames from `from` going `dir` for up to six steps. */
function readEnd(
  shapes: Shape[],
  from: number,
  dir: 1 | -1,
  w: number,
  h: number,
): { change: CueChange; way?: "left" | "right" | "up" | "down" } {
  const run: Shape[] = [];
  for (let k = 0, i = from; k < 7 && i >= 0 && i < shapes.length; k++, i += dir) run.push(shapes[i] as Shape);
  // frames with nothing drawn at the outer end say nothing
  while (run.length && (run[0] as Shape).cover === 0) run.shift();
  // the run goes from the state at the edge of the cue inwards (the first frame at the edge may be only just there)
  const full = run[run.length - 1] as Shape;
  if (run.length < 3 || full.cover === 0) return { change: "cut" };
  const reach = run.findIndex((s) => s.cover >= 0.85 * full.cover);
  // the same shape that starts weak and gets stronger is a fade, whatever else it does
  if ((run[0] as Shape).strength < 0.7 * full.strength && reach <= 2) return { change: "fade" };
  const cx = (s: Shape) => (s.x0 + s.x1) / 2 / w;
  const cy = (s: Shape) => (s.y0 + s.y1) / 2 / h;
  // how far the drawn part travels over the whole run, and how much it grows until it reaches its size
  const first = run[0] as Shape;
  const dx = cx(full) - cx(first);
  const dy = cy(full) - cy(first);
  const last = run[reach] as Shape;
  const width = (s: Shape) => (s.x1 - s.x0 + 1) / w;
  const height = (s: Shape) => (s.y1 - s.y0 + 1) / h;
  const grew = { w: width(last) / Math.max(1e-6, width(first)), h: height(last) / Math.max(1e-6, height(first)) };
  // the move in forward time: the run of an exit is read backwards
  const fx = dir === 1 ? dx : -dx;
  const fy = dir === 1 ? dy : -dy;
  const opposite = { left: "right", right: "left", up: "down", down: "up" } as const;
  if (Math.max(Math.abs(dx), Math.abs(dy)) >= 0.08 && grew.w < 1.25 && grew.h < 1.25) {
    const travel = Math.abs(fx) >= Math.abs(fy) ? (fx > 0 ? "right" : "left") : fy > 0 ? "down" : "up";
    // an entrance names the side it comes from, an exit the side it goes to
    return { change: "slide", way: dir === 1 ? opposite[travel] : travel };
  }
  if (grew.w >= 1.4 !== grew.h >= 1.4 && Math.max(grew.w, grew.h) >= 1.4) {
    // it grows along one axis from the edge that stays where it is
    const along =
      grew.w >= 1.4
        ? Math.abs(last.x0 - first.x0) <= Math.abs(last.x1 - first.x1)
          ? "right"
          : "left"
        : Math.abs(last.y0 - first.y0) <= Math.abs(last.y1 - first.y1)
          ? "down"
          : "up";
    // named by the edge it is anchored to: the side it comes from, or retreats to
    return { change: "reveal", way: opposite[along] };
  }
  if (grew.w >= 1.3 && grew.h >= 1.3 && Math.abs(dx) < 0.04 && Math.abs(dy) < 0.04) return { change: "pop" };
  return { change: "cut" };
}

/**
 * Read one cue from frames of its box, at the file's own rate: when something is drawn there, how it comes in and goes out (cut, fade,
 * pop, slide, reveal), whether it dips in the middle, and how the drawn part looks. Null when nothing is drawn in the box.
 */
export function readCue(frames: Frames, pixelsPerBoxHeight = 1): CueReading | null {
  const { width: w, height: h, count } = frames;
  if (count < 4) return null;
  // the box colour: the most common colour over the frames
  const per = evenSample(frames.data, 9).map((p) => dominantColour(p));
  const tally = new Map<string, number>();
  for (const c of per) tally.set(c, (tally.get(c) ?? 0) + 1);
  const boxColour = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000";
  const bg = hexToRgb(boxColour);
  const shapes = frames.data.map((p) => shapeOf(p, w, h, bg));
  const peak = Math.max(...shapes.map((s) => s.cover));
  if (peak < 0.005) return null;
  const on = shapes.map((s) => s.cover >= Math.max(0.004, 0.2 * peak));
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  if (first < 0) return null;
  const middle = shapes.slice(first, last + 1);
  // the read starts one frame outside the cue: the first frames of a pop or a fade are too faint to count as drawn
  const entry = readEnd(shapes, Math.max(0, first - 1), 1, w, h);
  const leave = readEnd(shapes, Math.min(count - 1, last + 1), -1, w, h);
  // a dip: a stretch in the middle third where the cover falls under 70 percent of the cue's typical cover
  const sorted = middle.map((s) => s.cover).sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * 0.75)] ?? 0;
  let dip: number | null = null;
  const lo = first + Math.floor((last - first) * 0.25);
  const hi = first + Math.ceil((last - first) * 0.75);
  for (let i = lo; i <= hi; i++)
    if ((shapes[i] as Shape).cover < 0.7 * typical && on[i]) dip = round3(frames.timeOf(i));
  // style at the frame where the most is drawn
  const mid = shapes.indexOf(shapes.slice(first, last + 1).reduce((best, s) => (s.cover > best.cover ? s : best)));
  const p = frames.data[mid] as Uint8Array;
  const s = shapes[mid] as Shape;
  const inkPixels: number[][] = [];
  const edgePixels: number[][] = [];
  const isInk = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (far(p, i * 3, bg) >= INK_GAP) isInk[i] = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!isInk[i]) continue;
      const px = [p[i * 3] as number, p[i * 3 + 1] as number, p[i * 3 + 2] as number];
      inkPixels.push(px);
      // an ink pixel on the outside of the drawn part, next to the box
      const outer = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => {
        const nx = x + (dx as number);
        const ny = y + (dy as number);
        return nx < 0 || ny < 0 || nx >= w || ny >= h || isInk[ny * w + nx] === 0;
      });
      if (outer) edgePixels.push(px);
    }
  }
  const fill = modeColour(inkPixels);
  const edge = edgePixels.length ? modeColour(edgePixels) : fill;
  const ring = edge !== fill ? edge : null;
  const heightShare = (s.y1 - s.y0 + 1) / h;
  return {
    t0: round3(frames.timeOf(first)),
    t1: round3(frames.timeOf(last)),
    enter: entry.change,
    exit: leave.change,
    ...(entry.way ? { enterFrom: entry.way } : {}),
    ...(leave.way ? { exitTo: leave.way } : {}),
    dipAt: dip,
    style: {
      fill,
      stroke: ring,
      box: boxColour,
      inkHeightPx: round1((s.y1 - s.y0 + 1) * pixelsPerBoxHeight),
      inkHeight: round3(heightShare),
    },
  };
}
