import { toHex } from "../media/ffmpeg.js";
import { round3 } from "../util/round.js";
import { luma601 } from "./num.js";

/** What a solid block of colour in a picture looks like. */
export type ShapeKind = "rectangle" | "ellipse" | "triangle" | "diamond" | "irregular";

export type Side = "top" | "bottom" | "left" | "right";

export interface ShapeBlock {
  shape: ShapeKind;
  /** x, y, width, height as shares of the picture. */
  box: [number, number, number, number];
  colour: string;
  /** The share of the picture it covers, 0 to 1. */
  area: number;
  /** The sides of the picture it runs off: a half shape on an edge is the rest of a shape that is centred outside. */
  cut: Side[];
}

/** A block must cover this share of the picture to be named. */
const MIN_AREA = 0.015;
/** The blocks of a colour that covers more than this share of the picture is the background, not a shape. */
const BACKGROUND = 0.6;
/** Share of the area of a shape and a block that overlap, from which the block is that shape. */
const MATCH = 0.86;
/** Levels a channel is rounded to when colours are told apart: shading and compression leave a block a few levels off. */
const LEVELS = 24;

interface Component {
  cells: number[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The 4-connected groups of set cells of a mask. */
function groups(mask: Uint8Array, w: number, h: number): Component[] {
  const seen = new Uint8Array(mask.length);
  const out: Component[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const comp: Component = { cells: [], x0: w, y0: h, x1: 0, y1: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop() as number;
      const x = i % w;
      const y = (i - x) / w;
      comp.cells.push(i);
      comp.x0 = Math.min(comp.x0, x);
      comp.x1 = Math.max(comp.x1, x);
      comp.y0 = Math.min(comp.y0, y);
      comp.y1 = Math.max(comp.y1, y);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    out.push(comp);
  }
  return out;
}

/** Whether the point (u, v), each from 0 to 1 across the box of a block, lies inside a template of a shape. */
type Template = (u: number, v: number) => boolean;

const TEMPLATES: { shape: Exclude<ShapeKind, "irregular">; inside: Template }[] = [
  { shape: "rectangle", inside: () => true },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + (2 * v - 1) ** 2 <= 1 },
  // a half ellipse that sits on an edge of the picture: the other half is outside (a cap)
  { shape: "ellipse", inside: (u, v) => u * u + (2 * v - 1) ** 2 <= 1 },
  { shape: "ellipse", inside: (u, v) => (1 - u) ** 2 + (2 * v - 1) ** 2 <= 1 },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + v * v <= 1 },
  { shape: "ellipse", inside: (u, v) => (2 * u - 1) ** 2 + (1 - v) ** 2 <= 1 },
  { shape: "diamond", inside: (u, v) => Math.abs(2 * u - 1) + Math.abs(2 * v - 1) <= 1 },
  // a diamond that sits on an edge: half of it is a triangle
  { shape: "triangle", inside: (u, v) => Math.abs(2 * u - 1) <= v },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * u - 1) <= 1 - v },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * v - 1) <= u },
  { shape: "triangle", inside: (u, v) => Math.abs(2 * v - 1) <= 1 - u },
];

/** The shape whose template covers the block best, with how well (0 to 1). */
function classify(c: Component, w: number): { shape: ShapeKind; score: number } {
  const bw = c.x1 - c.x0 + 1;
  const bh = c.y1 - c.y0 + 1;
  const set = new Set(c.cells);
  let best: { shape: ShapeKind; score: number } = { shape: "irregular", score: 0 };
  for (const t of TEMPLATES) {
    let both = 0;
    let either = 0;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const inTemplate = t.inside((x + 0.5) / bw, (y + 0.5) / bh);
        const inBlock = set.has((c.y0 + y) * w + c.x0 + x);
        if (inTemplate && inBlock) both++;
        if (inTemplate || inBlock) either++;
      }
    }
    const score = either ? both / either : 0;
    if (score > best.score) best = { shape: t.shape, score };
  }
  return best.score >= MATCH ? best : { shape: "irregular", score: best.score };
}

/**
 * The solid blocks of colour in one picture (rgb24, `w` x `h`) and their shapes. Only a block that covers enough of the picture is
 * named, and the colour that fills most of it is the background. A block is told from a shape by how much of its box a template
 * of the shape covers; a block that runs off the picture is matched against half shapes too.
 */
export function blockShapes(rgb: Uint8Array, w: number, h: number): ShapeBlock[] {
  const total = w * h;
  const step = 256 / LEVELS;
  const classOf = new Int32Array(total);
  const count = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    const k =
      (Math.floor((rgb[i * 3] as number) / step) * LEVELS + Math.floor((rgb[i * 3 + 1] as number) / step)) * LEVELS +
      Math.floor((rgb[i * 3 + 2] as number) / step);
    classOf[i] = k;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  const out: ShapeBlock[] = [];
  for (const [k, n] of count) {
    if (n < MIN_AREA * total || n > BACKGROUND * total) continue;
    const mask = new Uint8Array(total);
    for (let i = 0; i < total; i++) if (classOf[i] === k) mask[i] = 1;
    for (const c of groups(mask, w, h)) {
      if (c.cells.length < MIN_AREA * total) continue;
      const { shape } = classify(c, w);
      const mid = c.cells[Math.floor(c.cells.length / 2)] as number;
      const cut: Side[] = [];
      if (c.y0 === 0) cut.push("top");
      if (c.y1 === h - 1) cut.push("bottom");
      if (c.x0 === 0) cut.push("left");
      if (c.x1 === w - 1) cut.push("right");
      out.push({
        shape,
        box: [round3(c.x0 / w), round3(c.y0 / h), round3((c.x1 - c.x0 + 1) / w), round3((c.y1 - c.y0 + 1) / h)],
        colour: toHex([rgb[mid * 3] as number, rgb[mid * 3 + 1] as number, rgb[mid * 3 + 2] as number]),
        area: round3(c.cells.length / total),
        cut,
      });
    }
  }
  return out.sort((a, b) => b.area - a.area);
}

/** A set of thin dark lines that run across a picture. */
export interface ThinLines {
  direction: "vertical" | "horizontal";
  /** Positions as shares of the picture across (vertical) or down (horizontal). */
  at: number[];
  /** Width of a line in pixels of the picture read. */
  widthPx: number;
}

/** A line is this much darker than its two sides, in gray levels. */
const LINE_DEPTH = 25;
/** A line must be darker than its sides along this share of its length. */
const LINE_RUN = 0.6;
/** Lines wider than this many pixels are bars, not thin lines. */
const MAX_LINE_PX = 4;

/**
 * Thin dark lines of one gray picture of `w` x `h` (read at the size the lines are to be measured at: a line of 2 px in a frame
 * of 1080 px is under a pixel at 96 px, so the picture must be big). A line is a column or a row that is darker than the pixels a few
 * steps to both sides along most of its length; neighbouring ones are one line.
 */
export function thinLines(gray: Float32Array, w: number, h: number): ThinLines[] {
  const out: ThinLines[] = [];
  const scan = (direction: "vertical" | "horizontal") => {
    const along = direction === "vertical" ? h : w;
    const across = direction === "vertical" ? w : h;
    const at = (a: number, c: number) => (direction === "vertical" ? gray[a * w + c] : gray[c * w + a]) as number;
    const lines: { from: number; to: number }[] = [];
    for (const d of [MAX_LINE_PX + 1]) {
      let run: { from: number; to: number } | null = null;
      for (let c = d; c < across - d; c++) {
        let dark = 0;
        let counted = 0;
        for (let a = 0; a < along; a++) {
          const here = at(a, c);
          const sides = Math.min(at(a, c - d), at(a, c + d));
          // a flat background has no sides to compare with
          if (Math.abs(at(a, c - d) - at(a, c + d)) > 80 && Math.max(at(a, c - d), at(a, c + d)) - here < LINE_DEPTH)
            continue;
          counted++;
          if (sides - here >= LINE_DEPTH) dark++;
        }
        const isLine = counted >= 0.5 * along && dark >= LINE_RUN * counted;
        if (isLine) {
          if (run) run.to = c;
          else run = { from: c, to: c };
        } else if (run) {
          lines.push(run);
          run = null;
        }
      }
      if (run) lines.push(run);
    }
    const thin = lines.filter((l) => l.to - l.from + 1 <= MAX_LINE_PX);
    if (thin.length)
      out.push({
        direction,
        at: thin.map((l) => round3((l.from + l.to + 1) / 2 / across)),
        widthPx: Math.round(thin.reduce((s, l) => s + (l.to - l.from + 1), 0) / thin.length),
      });
  };
  scan("vertical");
  scan("horizontal");
  return out;
}

/** The brightness of an rgb24 picture, for `thinLines`. */
export function grayOf(rgb: Uint8Array): Float32Array {
  const g = new Float32Array(rgb.length / 3);
  for (let i = 0; i < g.length; i++)
    g[i] = luma601(rgb[i * 3] as number, rgb[i * 3 + 1] as number, rgb[i * 3 + 2] as number);
  return g;
}
