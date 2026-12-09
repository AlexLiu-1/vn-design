import type { WipeShape } from "./wipe-shape.js";

export interface CoverOptions {
  /** Size of the video the wipe was measured on; the SVG has the same canvas. */
  width: number;
  height: number;
  /** Frames per second of the video: the cover changes once per frame, like the original. */
  fps: number;
  /** Bars around the picture (shares of the frame): the wipe was measured inside them, so it is drawn inside them and the bars stay uncovered. */
  inset?: { top: number; bottom: number; left: number; right: number };
}

/** Where the cover of the boundary with this zero-based index is written, relative to the analysis folder. */
export const coverPath = (index: number): string => `transitions/${index + 1}.svg`;

const n2 = (v: number): string => String(Math.round(v * 100) / 100);
const n4 = (v: number): string => String(Math.round(v * 10000) / 10000);

/** A cover of this colour is drawn the way the measured wipe moved; its first frame is the first in-between frame. */
export function coverSvg(shape: WipeShape, o: CoverOptions): string {
  const left = Math.round((o.inset?.left ?? 0) * o.width);
  const top = Math.round((o.inset?.top ?? 0) * o.height);
  const w = o.width - left - Math.round((o.inset?.right ?? 0) * o.width);
  const h = o.height - top - Math.round((o.inset?.bottom ?? 0) * o.height);
  const r = (shape.angle * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const half = (Math.abs(w * cos) + Math.abs(h * sin)) / 2;
  const across = (Math.abs(w * sin) + Math.abs(h * cos)) / 2 + 40;
  const steps = [...shape.steps, { lo: -1.2, hi: 1.2 }];
  const total = steps.length;
  const dur = total / o.fps;
  const at = (i: number) => n4(i / o.fps);
  const point = (u: number, v: number): [number, number] => [w / 2 + u * cos - v * sin, h / 2 + u * sin + v * cos];
  const body =
    shape.edge === "stairs" && shape.block
      ? stairs(shape, steps, { w, h, cos, sin, half, at, fill: shape.color })
      : band(shape, steps, { w, h, half, across, point, dur, fill: shape.color });
  const inner = left || top ? `<g transform="translate(${left} ${top})">${body}</g>` : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${o.width} ${o.height}" width="${o.width}" height="${o.height}">${inner}</svg>`;
}

interface StairCtx {
  w: number;
  h: number;
  cos: number;
  sin: number;
  half: number;
  at: (i: number) => string;
  fill: string;
}

/** Steps: a grid of blocks, each turning on in the first frame whose measured front has reached it. */
function stairs(shape: WipeShape, steps: { lo: number; hi: number }[], c: StairCtx): string {
  const { cols, rows } = shape.block as { cols: number; rows: number };
  const bw = c.w / cols;
  const bh = c.h / rows;
  let out = "";
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = ((i + 0.5) * bw - c.w / 2) * c.cos + ((j + 0.5) * bh - c.h / 2) * c.sin;
      const pos = p / c.half;
      const k = steps.findIndex((s) => pos >= s.lo && pos <= s.hi);
      out += `<rect x="${n2(i * bw)}" y="${n2(j * bh)}" width="${n2(bw + 1)}" height="${n2(bh + 1)}" fill="${c.fill}" visibility="hidden"><set attributeName="visibility" to="visible" begin="${c.at(Math.max(0, k))}s"/></rect>`;
    }
  }
  return out;
}

interface BandCtx {
  w: number;
  h: number;
  half: number;
  across: number;
  point: (u: number, v: number) => [number, number];
  dur: number;
  fill: string;
}

/** Straight or jagged front: one path whose shape is set again every frame. */
function band(shape: WipeShape, steps: { lo: number; hi: number }[], c: BandCtx): string {
  const teeth = 12;
  const amp = shape.edge === "jagged" ? Math.min(shape.jag, 0.08) * Math.min(c.w, c.h) : 0;
  const side = (u: number, frame: number, flip: number, jag = amp): [number, number][] => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= teeth; k++) {
      const v = -c.across + (2 * c.across * k) / teeth;
      const jitter = jag * ((k + frame + flip) % 2 ? -1 : 1) * (0.6 + 0.4 * (((k * 7 + frame * 13) % 5) / 4));
      pts.push(c.point(u * c.half + jitter, v));
    }
    return pts;
  };
  const d = steps.map((s, i) => {
    const last = i === steps.length - 1;
    const near = side(s.hi, last ? 0 : i, 0);
    // a sweep starts at the picture's own edge: its far side lies well outside, so that the jitter cannot leave a strip uncovered
    const far = (shape.form === "sweep" ? side(-1.6, 0, 1, 0) : side(s.lo, last ? 0 : i, 1)).reverse();
    const ring = [...near, ...far];
    return `M${ring.map((p) => `${n2(p[0])} ${n2(p[1])}`).join("L")}Z`;
  });
  const keyTimes = d.map((_, i) => n4(i / d.length));
  return `<path d="${d[0]}" fill="${c.fill}"><animate attributeName="d" values="${d.join(";")}" keyTimes="${keyTimes.join(";")}" calcMode="discrete" dur="${n4(c.dur)}s" fill="freeze"/></path>`;
}
