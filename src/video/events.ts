import { round3 } from "../util/round.js";
import { type CameraMove, cameraMove } from "./camera.js";
import type { Frames } from "./frames.js";
import { components } from "./grid.js";
import { type Sequence, type StaticElement, sequencesOf, staticElements } from "./groups.js";
import { luma601 } from "./num.js";
import { type ToneEvent, toneEvents } from "./tone.js";

const CELL = 4;
/** Per-channel change between neighbouring frames that counts (of 255). */
const DIFF = 12;
/** Share of a cell's pixels that must change for the cell to be active. */
const ACTIVE = 0.12;
/** A cell active in more than this share of the frames belongs to a continuous layer (a drifting gradient, particles). */
const CONT = 0.7;
const MIN_AREA = 0.002;
const MAX_EVENTS = 20;

export type EventKind = "appear" | "disappear" | "change";
export type Easing = "instant" | "ease_in" | "ease_out" | "ease_in_out" | "linear";

/** Something that appears, disappears or changes in one place, with when it starts and stops and how the change is spread over its life. */
export interface MotionEvent {
  /** Seconds in the file. */
  t0: number;
  t1: number;
  /** x, y, width, height as shares of the picture, 0 to 1. */
  box: [number, number, number, number];
  area: number;
  kind: EventKind;
  easing: Easing;
  /** Set when the change sweeps across the place from one side: drawn, grown or typed along that direction. */
  sweep?: "left" | "right" | "up" | "down";
  /** Set when the whole element travels. */
  slide?: "left" | "right" | "up" | "down";
  /** Set when it grows from a smaller size around the same centre. */
  scale?: true;
  /** Colour of what changes, #RRGGBB. */
  colour?: string;
}

export interface MotionAnalysis {
  fps: number;
  events: MotionEvent[];
  /** Places that keep changing through most of the stretch: a drifting gradient, a particle field. */
  layer: { share: number; box: [number, number, number, number] } | null;
  /** Times (seconds) of the frames from which the rest of the motion could be filled in: where each move starts, settles and turns. */
  keyFrames: number[];
  /** Changes of tone with no edge moving: a faint fade, a glow, a flicker. */
  tones: ToneEvent[];
  /** Runs of like events at a steady interval (a stagger). */
  sequences: Sequence[];
  /** Blocks that do not move through the stretch although they are not the background. */
  statics: StaticElement[];
  /** What the camera does through the stretch (a zoom, a pan, a shake), or null. */
  camera: CameraMove | null;
}

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** Where in its life an event does its changing: early (ease out), late (ease in), evenly (linear), or in the middle. */
function easingOf(profile: number[]): Easing {
  const total = profile.reduce((s, v) => s + v, 0);
  if (profile.length < 4 || total <= 0) return "instant";
  let acc = 0;
  const half = Math.floor((profile.length - 1) / 2);
  for (let i = 0; i <= half; i++) acc += profile[i] as number;
  const shareInFirstHalf = acc / total;
  if (shareInFirstHalf > 0.68) return "ease_out";
  if (shareInFirstHalf < 0.32) return "ease_in";
  const mean = total / profile.length;
  let v = 0;
  for (const p of profile) v += (p - mean) ** 2;
  const cv = Math.sqrt(v / profile.length) / (mean + 1e-6);
  return cv < 0.45 ? "linear" : "ease_in_out";
}

const corr = (a: number[], b: number[]): number => {
  const n = a.length;
  if (n < 6) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += ((a[i] as number) - ma) * ((b[i] as number) - mb);
    saa += ((a[i] as number) - ma) ** 2;
    sbb += ((b[i] as number) - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
};

/** The part of a frame inside a box of cells, as grey values. */
function stdOfBox(rgb: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): number {
  let n = 0;
  let m = 0;
  let q = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const g = luma601(
        rgb[(y * w + x) * 3] as number,
        rgb[(y * w + x) * 3 + 1] as number,
        rgb[(y * w + x) * 3 + 2] as number,
      );
      n++;
      m += g;
      q += g * g;
    }
  }
  return n ? Math.sqrt(Math.max(0, q / n - (m / n) ** 2)) : 0;
}

/** Frames where the motion starts, settles, turns and (for long moves) every half second, from the activity of each step. */
function keyFramesOf(activity: number[], fps: number, startSec: number, max = 12): number[] {
  const n = activity.length + 1;
  const peak = Math.max(0, ...activity);
  const cand = new Map<number, number>([[0, 1e9]]);
  cand.set(n - 1, 1e9);
  if (peak > 0) {
    const thr = Math.max(0.004, 0.1 * peak);
    let i = 0;
    while (i < activity.length) {
      if ((activity[i] as number) <= thr) {
        i++;
        continue;
      }
      let j = i;
      while (j < activity.length && (activity[j] as number) > thr) j++;
      let top = 0;
      for (let k = i; k < j; k++) top = Math.max(top, activity[k] as number);
      cand.set(Math.max(0, i - 1), Math.max(cand.get(Math.max(0, i - 1)) ?? 0, top));
      cand.set(Math.min(n - 1, j), Math.max(cand.get(Math.min(n - 1, j)) ?? 0, top));
      // a dip inside a move: it turns or reaches an extreme
      for (let k = i + 1; k < j - 1; k++) {
        const lo = Math.max(i, k - 3);
        const hi = Math.min(j - 1, k + 3);
        let local = Number.POSITIVE_INFINITY;
        let left = 0;
        let right = 0;
        for (let q = lo; q <= hi; q++) {
          local = Math.min(local, activity[q] as number);
          if (q < k) left = Math.max(left, activity[q] as number);
          if (q > k) right = Math.max(right, activity[q] as number);
        }
        if ((activity[k] as number) === local && (activity[k] as number) < 0.6 * Math.min(left, right))
          cand.set(k, Math.max(cand.get(k) ?? 0, 0.5 * top));
      }
      const step = Math.max(2, Math.round(0.5 * fps));
      for (let k = i + step; k < j - Math.floor(step / 2); k += step) if (!cand.has(k)) cand.set(k, 0.3 * top);
      i = j;
    }
  }
  const out = [...cand.keys()].sort((a, b) => a - b);
  while (out.length > max) {
    let worst = 1;
    for (let k = 1; k < out.length - 1; k++)
      if ((cand.get(out[k] as number) ?? 0) < (cand.get(out[worst] as number) ?? 0)) worst = k;
    if (worst >= out.length - 1) break;
    out.splice(worst, 1);
  }
  return out.map((f) => round3(startSec + f / fps));
}

/**
 * What happens in a stretch of a video, element by element: where each thing appears, disappears or changes, when it starts and stops,
 * how its change is spread over its life, and whether it sweeps across or travels. Frames should be small (about 180 px wide) and at most
 * 15 a second. Places that keep changing through the stretch are one layer, not many events.
 */
export function motionEvents(frames: Frames): MotionAnalysis {
  const { width: w, height: h, count: n } = frames;
  const fps = frames.fps;
  const empty: MotionAnalysis = {
    fps,
    events: [],
    layer: null,
    keyFrames: n ? [frames.timeOf(0)].map(round3) : [],
    tones: [],
    sequences: [],
    statics: [],
    camera: null,
  };
  if (n < 3) return empty;
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  const cells = gw * gh;
  // act[t * cells + cell] = 1 when that cell changed between frame t and t + 1
  const act = new Uint8Array((n - 1) * cells);
  const activity: number[] = [];
  for (let t = 0; t < n - 1; t++) {
    const a = frames.data[t] as Uint8Array;
    const b = frames.data[t + 1] as Uint8Array;
    let on = 0;
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        let c = 0;
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            const i = ((cy * CELL + y) * w + cx * CELL + x) * 3;
            const d = Math.max(
              Math.abs((a[i] as number) - (b[i] as number)),
              Math.abs((a[i + 1] as number) - (b[i + 1] as number)),
              Math.abs((a[i + 2] as number) - (b[i + 2] as number)),
            );
            if (d > DIFF) c++;
          }
        }
        if (c / (CELL * CELL) > ACTIVE) {
          act[t * cells + cy * gw + cx] = 1;
          on++;
        }
      }
    }
    activity.push(on / cells);
  }
  const keyFrames = keyFramesOf(activity, fps, frames.timeOf(0));
  const count = new Int32Array(cells);
  const onset = new Int32Array(cells).fill(-1);
  const last = new Int32Array(cells).fill(-1);
  for (let t = 0; t < n - 1; t++) {
    for (let k = 0; k < cells; k++) {
      if (!act[t * cells + k]) continue;
      count[k] = (count[k] as number) + 1;
      if ((onset[k] as number) < 0) onset[k] = t;
      last[k] = t;
    }
  }
  const cont = new Uint8Array(cells);
  const trans = new Uint8Array(cells);
  let contN = 0;
  let cx0 = gw;
  let cy0 = gh;
  let cx1 = -1;
  let cy1 = -1;
  for (let k = 0; k < cells; k++) {
    if ((count[k] as number) > CONT * (n - 1)) {
      cont[k] = 1;
      contN++;
      const x = k % gw;
      const y = Math.floor(k / gw);
      cx0 = Math.min(cx0, x);
      cx1 = Math.max(cx1, x);
      cy0 = Math.min(cy0, y);
      cy1 = Math.max(cy1, y);
    } else if ((count[k] as number) > 0) trans[k] = 1;
  }
  const layer =
    contN / cells > 0.01
      ? {
          share: round3(contN / cells),
          box: [round3(cx0 / gw), round3(cy0 / gh), round3((cx1 + 1 - cx0) / gw), round3((cy1 + 1 - cy0) / gh)] as [
            number,
            number,
            number,
            number,
          ],
        }
      : null;
  const gap = Math.max(2, Math.round(0.24 * fps));
  const events: (MotionEvent & { rank: number })[] = [];
  for (const comp of components(trans, gw, gh, true)) {
    // one place can hold several things that start at clearly different times (a stroke drawn after another)
    const sorted = [...new Set(comp.map((k) => onset[k] as number))].sort((p, q) => p - q);
    const cuts = [sorted[0] as number];
    for (let i = 1; i < sorted.length; i++)
      if ((sorted[i] as number) - (sorted[i - 1] as number) > gap) cuts.push(sorted[i] as number);
    cuts.forEach((c0, ci) => {
      const c1 = cuts[ci + 1] ?? Number.POSITIVE_INFINITY;
      const group = comp.filter((k) => (onset[k] as number) >= c0 && (onset[k] as number) < c1);
      if (group.length / cells < MIN_AREA) return;
      const xs = group.map((k) => k % gw);
      const ys = group.map((k) => Math.floor(k / gw));
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      const ons = group.map((k) => onset[k] as number);
      const ends = group.map((k) => last[k] as number).sort((p, q) => p - q);
      const t0 = Math.min(...ons);
      const t1 = ends[Math.floor(0.9 * (ends.length - 1))] as number;
      const profile: number[] = [];
      for (let t = t0; t <= t1; t++) {
        let s = 0;
        for (const k of group) s += act[t * cells + k] as number;
        profile.push(s);
      }
      const before = frames.data[Math.max(0, t0)] as Uint8Array;
      const after = frames.data[Math.min(n - 1, t1 + 2)] as Uint8Array;
      const sb = stdOfBox(before, w, x0 * CELL, y0 * CELL, (x1 + 1) * CELL, (y1 + 1) * CELL);
      const sa = stdOfBox(after, w, x0 * CELL, y0 * CELL, (x1 + 1) * CELL, (y1 + 1) * CELL);
      let kind: EventKind = "change";
      if (sb < 0.5 * sa && sa > 6) kind = "appear";
      else if (sa < 0.5 * sb && sb > 6) kind = "disappear";
      // the colour of what changed: the middle of the pixels in the group's cells that differ between before and after
      const src = kind === "disappear" ? before : after;
      const other = kind === "disappear" ? after : before;
      const px: number[][] = [];
      for (const k of group) {
        const bx = (k % gw) * CELL;
        const by = Math.floor(k / gw) * CELL;
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            const i = ((by + y) * w + bx + x) * 3;
            const d = Math.max(
              Math.abs((src[i] as number) - (other[i] as number)),
              Math.abs((src[i + 1] as number) - (other[i + 1] as number)),
              Math.abs((src[i + 2] as number) - (other[i + 2] as number)),
            );
            if (d > DIFF) px.push([src[i] as number, src[i + 1] as number, src[i + 2] as number]);
          }
        }
      }
      const med = (c: number) => {
        const v = px.map((p) => p[c] as number).sort((p, q) => p - q);
        return v[Math.floor(v.length / 2)] as number;
      };
      const ev: MotionEvent & { rank: number } = {
        t0: round3(frames.timeOf(t0 + 1)),
        t1: round3(frames.timeOf(Math.max(t1 + 1, t0 + 2))),
        box: [round3(x0 / gw), round3(y0 / gh), round3((x1 + 1 - x0) / gw), round3((y1 + 1 - y0) / gh)],
        area: round3(group.length / cells),
        kind,
        easing: easingOf(profile),
        ...(px.length ? { colour: hex(med(0), med(1), med(2)) } : {}),
        rank: (group.length / cells) * (t1 - t0 + 1),
      };
      // a thin front that moves across the place: drawn, grown or typed along that direction
      const perFrame = profile.length ? profile.reduce((s, v) => s + v, 0) / profile.length / group.length : 1;
      if (perFrame < 0.35 && group.length >= 12) {
        const cxr = corr(ons.map(Number), xs);
        const cyr = corr(ons.map(Number), ys);
        if (Math.max(Math.abs(cxr), Math.abs(cyr)) > 0.6) {
          const dir = Math.abs(cxr) >= Math.abs(cyr) ? (cxr > 0 ? "right" : "left") : cyr > 0 ? "down" : "up";
          // a front that leaves the place as it was has passed through it (something travelled); one that leaves it changed drew something
          if (kind === "change") ev.slide = dir;
          else ev.sweep = dir;
        }
      }
      if (!ev.sweep && !ev.slide && t1 - t0 >= 2) {
        // the centre of what is changing at the start of the event against its end
        const mid = Math.max(t0 + 1, Math.floor((t0 + t1) / 2));
        const centre = (a: number, b: number) => {
          let sx = 0;
          let sy = 0;
          let s = 0;
          for (let t = a; t <= b; t++) {
            for (const k of group) {
              if (act[t * cells + k]) {
                sx += k % gw;
                sy += Math.floor(k / gw);
                s++;
              }
            }
          }
          return s ? [sx / s / gw, sy / s / gh] : null;
        };
        const p = centre(t0, mid - 1);
        const q = centre(mid, t1);
        if (p && q) {
          const dx = (q[0] as number) - (p[0] as number);
          const dy = (q[1] as number) - (p[1] as number);
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 0.02)
            ev.slide = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? "down" : "up") : dx > 0 ? "right" : "left";
        }
      }
      events.push(ev);
    });
  }
  // changes over most of the picture, or through most of the stretch, are not elements
  const span = n / fps;
  // (something that travels or is drawn along a direction may well last the whole stretch; a flicker with no direction may not)
  const kept = events.filter(
    (e) =>
      e.slide !== undefined ||
      e.sweep !== undefined ||
      !(e.kind === "change" && (e.box[2] * e.box[3] > 0.5 || e.area < 0.01 || e.t1 - e.t0 > 0.8 * span)),
  );
  const top = [...kept].sort((a, b) => b.rank - a.rank).slice(0, MAX_EVENTS);
  const clean = top.sort((a, b) => a.t0 - b.t0 || a.box[1] - b.box[1]).map(({ rank: _rank, ...e }) => e);
  return {
    fps,
    events: clean,
    layer,
    keyFrames,
    tones: toneEvents(frames),
    sequences: sequencesOf(kept),
    statics: staticElements(frames),
    camera: cameraMove(frames),
  };
}
