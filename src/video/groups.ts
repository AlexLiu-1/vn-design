import { type Rgb, toHex } from "../media/ffmpeg.js";
import { round3 } from "../util/round.js";
import type { MotionEvent } from "./events.js";
import type { Frames } from "./frames.js";
import { boxOf, components } from "./grid.js";
import { colourGap, mean, std } from "./num.js";
import { dominantColour, hexToRgb } from "./wipe-shape.js";

/** Three or more like events that start at a steady interval: a stagger (letters, bars or cards that arrive one after another). */
export interface Sequence {
  n: number;
  kind: MotionEvent["kind"];
  /** Seconds in the file of the first one. */
  firstAt: number;
  /** Mean seconds between starts. */
  interval: number;
  /** Mean seconds each one takes. */
  each: number;
}

const MIN_RUN = 3;
/** The starts must be this regular (spread of the gaps over their mean). */
const REGULAR = 0.3;
/** Sizes within this factor of each other count as alike. */
const ALIKE = 2;

/** Runs of like events at a steady interval. */
export function sequencesOf(events: MotionEvent[]): Sequence[] {
  const out: Sequence[] = [];
  for (const kind of ["appear", "disappear", "change"] as const) {
    const list = events.filter((e) => e.kind === kind).sort((a, b) => a.t0 - b.t0);
    let i = 0;
    while (i + MIN_RUN <= list.length) {
      // grow a run from i while sizes are alike and the gaps stay regular
      let j = i + 1;
      while (j < list.length) {
        const a = (list[j] as MotionEvent).area / (list[i] as MotionEvent).area;
        if (a > ALIKE || a < 1 / ALIKE) break;
        const gaps = list
          .slice(i, j + 1)
          .map((e, k, arr) => (k ? e.t0 - (arr[k - 1] as MotionEvent).t0 : 0))
          .slice(1);
        if (gaps.length >= 2 && (gaps.some((g) => g <= 0) || std(gaps) / mean(gaps) > REGULAR)) break;
        j++;
      }
      const run = list.slice(i, j);
      if (run.length >= MIN_RUN) {
        const gaps = run.slice(1).map((e, k) => e.t0 - (run[k] as MotionEvent).t0);
        out.push({
          n: run.length,
          kind,
          firstAt: (run[0] as MotionEvent).t0,
          interval: round3(mean(gaps)),
          each: round3(mean(run.map((e) => e.t1 - e.t0))),
        });
        i = j;
      } else i++;
    }
  }
  return out.sort((a, b) => a.firstAt - b.firstAt);
}

/** A block that does not move through a stretch although it is not the background: a rule, a bar, a card, a logo. */
export interface StaticElement {
  /** x, y, width, height as shares of the picture. */
  box: [number, number, number, number];
  colour: string;
}

const CELL = 6;
const STILL = 1.5;
const OFF_BACKGROUND = 45;
const MAX_STATIC = 8;

/** Cells that stay exactly as they are through the whole stretch and differ from its main colour, joined into blocks. */
export function staticElements(frames: Frames): StaticElement[] {
  if (frames.count < 4) return [];
  const { width: w, height: h } = frames;
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  const back = hexToRgb(dominantColour(frames.data[Math.floor(frames.count / 2)] as Uint8Array));
  const first = frames.data[0] as Uint8Array;
  const still = new Uint8Array(gw * gh);
  // the mean colour of each cell in the first frame
  const colourOf: [number, number, number][] = [];
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const sum: [number, number, number] = [0, 0, 0];
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const i = ((cy * CELL + y) * w + cx * CELL + x) * 3;
          for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (first[i + c] as number) / (CELL * CELL);
        }
      }
      colourOf.push(sum);
      // a cell that is the background is not an element: no need to look at its frames
      if (colourGap(sum, back) < OFF_BACKGROUND) continue;
      let moves = false;
      for (let y = 0; y < CELL && !moves; y++) {
        for (let x = 0; x < CELL && !moves; x++) {
          const i = ((cy * CELL + y) * w + cx * CELL + x) * 3;
          for (const f of frames.data) {
            if (
              Math.max(
                Math.abs((f[i] as number) - (first[i] as number)),
                Math.abs((f[i + 1] as number) - (first[i + 1] as number)),
                Math.abs((f[i + 2] as number) - (first[i + 2] as number)),
              ) > STILL
            ) {
              moves = true;
              break;
            }
          }
        }
      }
      if (!moves) still[cy * gw + cx] = 1;
    }
  }
  return (
    components(still, gw, gh, false)
      // a block over a third of the picture is another background, not an element
      .filter((g) => g.length >= 2 && g.length <= 0.35 * gw * gh)
      .sort((a, b) => b.length - a.length)
      .slice(0, MAX_STATIC)
      .map((g) => {
        // the colour of the cell that differs most from the background: a cell on the edge of a block is blended with what is next to it
        const far = (c: number) => colourGap(colourOf[c] as number[], back);
        const mid = colourOf[g.reduce((best, c) => (far(c) > far(best) ? c : best), g[0] as number)] as [
          number,
          number,
          number,
        ];
        return { box: boxOf(g, gw, CELL, w, h), colour: toHex(mid.map(Math.round) as Rgb) };
      })
  );
}
