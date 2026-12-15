import { round3 } from "../util/round.js";
import type { Boundary } from "./boundaries.js";
import { type MotionAnalysis, motionEvents } from "./events.js";
import type { Frames } from "./frames.js";
import type { ShapeBlock, ThinLines } from "./shapes.js";
import { adviceCell, eventAdvice } from "./vn-effects.js";

/** A stretch of the video between two boundaries, with what happens in it. */
export interface Section extends MotionAnalysis {
  index: number;
  startSec: number;
  endSec: number;
  /** The solid blocks of colour in the picture at the middle of the stretch, with their shapes (read from a bigger picture). */
  shapes?: ShapeBlock[];
  /** Thin dark lines in that picture: the lines between columns, rules, grid lines. */
  thinLines?: ThinLines[];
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

const CAMERA_WORDS = {
  zoom_in: "zoom in",
  zoom_out: "zoom out",
  zoom_pan: "zoom and pan",
  pan: "pan",
  shake: "shake",
} as const;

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
  if (s.camera) {
    const c = s.camera;
    const what =
      c.kind === "shake"
        ? `a shake (jitter ${Math.round(c.shake * 1000) / 10}% of the width): set_clip_fx shake (search_resources kind fx), or small x and y keyframes`
        : `${CAMERA_WORDS[c.kind]}${c.moves ? ` (content moves ${c.moves})` : ""}: net scale ${c.scale}, shift ${Math.round(c.dx * 100)}% across and ${Math.round(c.dy * 100)}% down; set_keyframes scale, x and y from the path below (set_clip_zoom zoom-in or zoom-out for a plain slow zoom)`;
    lines.push(
      "",
      `Camera over the whole stretch: ${what}. Explained by one global move in ${Math.round(c.fit * 100)}% of the steps.`,
      "",
      `Path (s: scale, x, y as shares of the frame): ${c.points.map((p) => `${p.t}: ${p.scale} ${p.x} ${p.y}`).join(" | ")}`,
    );
  }
  if (s.sequences.length) {
    lines.push(
      "",
      "Staggers (like events one after another at a steady interval): give each item its own start, interval apart.",
      "",
    );
    for (const q of s.sequences)
      lines.push(`- ${q.n} ${q.kind} events from ${q.firstAt} s, every ${q.interval} s, each taking ${q.each} s`);
  }
  if (s.statics.length) {
    lines.push(
      "",
      "Blocks that never move in this stretch (box x,y,w,h in % of the picture, colour): add them once for the whole stretch.",
      "",
    );
    for (const b of s.statics) lines.push(`- ${b.box.map(pct).join(",")} ${b.colour}`);
  }
  if (s.shapes?.length) {
    lines.push(
      "",
      "Shapes in the picture at the middle of the stretch (box x,y,w,h in % of the picture, colour; `cut` is the sides it runs off: a half shape on an edge is a shape centred outside the picture):",
      "",
    );
    for (const b of s.shapes)
      lines.push(
        `- ${b.shape} ${b.box.map(pct).join(",")} ${b.colour}${b.cut.length ? ` (runs off ${b.cut.join(", ")})` : ""}`,
      );
  }
  if (s.thinLines?.length) {
    lines.push(
      "",
      "Thin dark lines (positions in % across or down the picture; a rule between columns or a grid):",
      "",
    );
    for (const l of s.thinLines) lines.push(`- ${l.direction}, ${l.widthPx} px wide, at ${l.at.map(pct).join(", ")}`);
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
