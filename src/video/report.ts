import type { Boundary } from "./boundaries.js";
import type { Section } from "./sections.js";
import { type VnAdvice, vnAdvice } from "./vn-map.js";

export interface VideoAnalysis {
  file: string;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  /** Width of the pictures the analysis looked at. */
  analysedWidth: number;
  boundaries: (Boundary & { vn: VnAdvice })[];
  /** The stretches between boundaries, with the motion in each (the events are also in `sections/<n>.md`). */
  sections: Section[];
}

/** About how many tokens a text costs an agent: a character count over four. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

/** The most boundary rows `analysis.md` lists; past this the entry file would stop being a small file to read first. */
export const MAX_ROWS = 60;

const label = (b: Boundary): string => {
  const how = [b.kind, b.mode, b.via, b.direction].filter(Boolean).join(" ");
  return b.fit !== undefined && b.fit < 0.6 ? `${how} (fit ${b.fit})` : how;
};

const vnCell = (a: VnAdvice): string => {
  if (a.support === "none") return "-";
  if (a.support === "supported") return `set_transition ${a.type}`;
  if (a.file) return `no preset; add_svg ${a.file} at the start time; or ${a.ai.join("/")} (credits)`;
  return `no preset${a.nearest ? `; nearest ${a.nearest}` : ""}; overlay or ${a.ai.join("/")} (credits)`;
};

/** Attach to each boundary what VN can do about it. */
export function withAdvice(boundaries: Boundary[]): VideoAnalysis["boundaries"] {
  return boundaries.map((b, i) => ({ ...b, vn: vnAdvice(b, i) }));
}

/** The entry file of an analysis: what the video is made of, one line per boundary, small enough to read first. */
export function analysisMarkdown(a: VideoAnalysis): string {
  const cuts = a.boundaries.filter((b) => b.kind === "cut").length;
  const uncertain = a.boundaries.filter((b) => b.kind === "uncertain").length;
  const rest = a.boundaries.length - cuts - uncertain;
  const lines = [
    `# ${a.file}`,
    "",
    `${a.durationSec} s, ${a.width}x${a.height}, ${a.fps} fps. ${a.boundaries.length} boundaries: ${cuts} cuts, ${rest} transitions, ${uncertain} uncertain.`,
    "Times are seconds in the video. A transition starts at its first changed frame; a cut is the first frame of the new picture.",
    "",
    "| # | at | length | what | strength | VN |",
    "|---|----|--------|------|----------|----|",
  ];
  a.boundaries.slice(0, MAX_ROWS).forEach((b, i) => {
    lines.push(`| ${i + 1} | ${b.startSec} | ${b.durationSec} | ${label(b)} | ${b.strength} | ${vnCell(b.vn)} |`);
  });
  if (a.boundaries.length > MAX_ROWS) lines.push("", `${a.boundaries.length - MAX_ROWS} more in analysis.json.`);
  if (a.sections.length) {
    lines.push("", "| section | from | to | events | file |", "|---------|------|----|--------|------|");
    a.sections.slice(0, MAX_ROWS).forEach((sec) => {
      lines.push(
        `| ${sec.index} | ${sec.startSec} | ${sec.endSec} | ${sec.events.length}${sec.layer ? " + a moving layer" : ""} | sections/${sec.index}.md |`,
      );
    });
    if (a.sections.length > MAX_ROWS) lines.push("", `${a.sections.length - MAX_ROWS} more sections in analysis.json.`);
  }
  lines.push(
    "",
    "`uncertain` means the frames were not read with confidence: look at them (`analyze range`) before deciding.",
    "`no preset` means VN has no matching `set_transition`: draw it as an SVG overlay (free, editable), or ask VN's AI transition (spends credits: quote first).",
  );
  return `${lines.join("\n")}\n`;
}
