import { round3 } from "../util/round.js";
import type { Boundary } from "./boundaries.js";
import { type MotionAnalysis, motionEvents } from "./events.js";
import type { Frames } from "./frames.js";
import { adviceCell, eventAdvice } from "./vn-effects.js";

/** A stretch of the video between two boundaries, with what happens in it. */
export interface Section extends MotionAnalysis {
  index: number;
  startSec: number;
  endSec: number;
}

/** The shortest stretch worth looking into: shorter ones are the inside of a transition. */
const MIN_SECTION_SEC = 0.3;

/** The stretches between boundaries: each starts where the last transition ended (or at the cut) and ends where the next one begins. */
function sectionSpans(
  boundaries: Boundary[],
  startSec: number,
  endSec: number,
): { startSec: number; endSec: number }[] {
  const out: { startSec: number; endSec: number }[] = [];
  let from = startSec;
  for (const b of boundaries) {
    if (b.startSec - from >= MIN_SECTION_SEC) out.push({ startSec: from, endSec: b.startSec });
    from = Math.max(from, b.kind === "cut" ? b.startSec : b.endSec);
  }
  if (endSec - from >= MIN_SECTION_SEC) out.push({ startSec: from, endSec });
  return out;
}

/** The frames of `frames` between two times of the file. */
function sliceFrames(frames: Frames, fromSec: number, toSec: number): Frames {
  const a = Math.max(0, Math.ceil((fromSec - frames.startSec) * frames.fps - 1e-6));
  const b = Math.min(frames.count, Math.ceil((toSec - frames.startSec) * frames.fps - 1e-6));
  const data = frames.data.slice(a, Math.max(a, b));
  return { ...frames, count: data.length, data, startSec: frames.timeOf(a), timeOf: (i) => frames.timeOf(a + i) };
}

/** What happens in every section of a video. */
export function analyseSections(frames: Frames, boundaries: Boundary[], startSec: number, endSec: number): Section[] {
  return sectionSpans(boundaries, startSec, endSec).map((span, i) => ({
    index: i + 1,
    startSec: round3(span.startSec),
    endSec: round3(span.endSec),
    ...motionEvents(sliceFrames(frames, span.startSec, span.endSec)),
  }));
}

const pct = (n: number): number => Math.round(n * 100);

/** One section as a small file: the layer, the key frames and one line per event. */
export function sectionMarkdown(s: Section): string {
  const lines = [`# Section ${s.index}: ${s.startSec} to ${s.endSec} s`, ""];
  if (s.layer)
    lines.push(
      `Keeps changing all through (a drifting or particle layer): ${pct(s.layer.share)}% of the picture, box ${s.layer.box.map(pct).join(",")} %.`,
    );
  lines.push(
    `Key frames (s): ${s.keyFrames.join(", ")}.`,
    "",
    `${s.events.length} events (at most 20 are kept, the biggest and longest first). Boxes are x, y, width, height in % of the picture.`,
  );
  if (s.events.length) {
    lines.push(
      "",
      "| from | to | box % | what | easing | how | colour | VN |",
      "|------|----|-------|------|--------|-----|--------|----|",
    );
    for (const e of s.events) {
      const how = e.sweep ? `sweeps ${e.sweep}` : e.slide ? `travels ${e.slide}` : e.scale ? "grows" : "-";
      lines.push(
        `| ${e.t0} | ${e.t1} | ${e.box.map(pct).join(",")} | ${e.kind} | ${e.easing} | ${how} | ${e.colour ?? "-"} | ${adviceCell(eventAdvice(e))} |`,
      );
    }
  }
  if (s.tones.length) {
    lines.push(
      "",
      "Changes of tone (no edge moves: a fade, a glow or a flicker); brightness 0-255, read frame by frame:",
      "",
      "| from | to | box % | what | brightness | VN |",
      "|------|----|-------|------|------------|----|",
    );
    for (const e of s.tones) {
      const vn =
        e.kind === "flicker"
          ? "set_keyframes opacity, up and down"
          : "set_keyframes opacity, a smooth ramp (or set_animation in fade)";
      lines.push(`| ${e.t0} | ${e.t1} | ${e.box.map(pct).join(",")} | ${e.kind} | ${e.curve.join(" ")} | ${vn} |`);
    }
  }
  return `${lines.join("\n")}\n`;
}
