import type { AudioReading } from "./audio.js";
import type { Boundary, InnerChange } from "./boundaries.js";
import type { PictureLayout } from "./layout.js";
import { type Section, sectionMarkdown } from "./sections.js";
import type { Timing } from "./timing.js";
import { NATIVE_CHANGE, type VnAdvice, vnAdvice } from "./vn-map.js";

/** How sure a reading is: `low` when the frames did not settle it (nothing read it, a mask candidate, a poor fit, or something kept changing after it). */
export type Confidence = "high" | "low";
/** `measured` from the frames, `inferred` (matched against descriptions, to be checked by looking) or `user` (the user said so). */
export type ReadingSource = "measured" | "inferred" | "user";

export interface VideoAnalysis {
  file: string;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  /** Width of the pictures the analysis looked at. */
  analysedWidth: number;
  /** Bars around the picture and blocks that stay frozen over changing footage. */
  layout?: PictureLayout;
  /** The sound: candidates for sound effects, the tempo, and whether the cuts follow the beat. */
  audio?: AudioReading | null;
  /** Holds (still stretches) and the source frame rate when the video was made slower than it plays. */
  timing?: Timing;
  boundaries: (Boundary & { vn: VnAdvice; confidence: Confidence; source: ReadingSource })[];
  /** Small changes inside a picture, left out of `boundaries` because they follow one another: pieces appearing or moving. */
  innerChanges?: InnerChange[];
  /** The stretches between boundaries, with the motion in each (the events are also in `sections/<n>.md`). */
  sections: Section[];
}

/** About how many tokens a text costs an agent: a character count over four. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

/** The most boundary rows `analysis.md` lists; past this the entry file would stop being a small file to read first. */
export const MAX_ROWS = 60;

const label = (b: Boundary): string => {
  const how = [b.kind, b.mode, b.via, b.direction].filter(Boolean).join(" ");
  const read = b.fit !== undefined && b.fit < 0.6 ? `${how} (fit ${b.fit})` : how;
  return b.note ? `${read} (${b.note})` : read;
};

const vnCell = (a: VnAdvice): string => {
  if (a.support === "none") return "-";
  if (a.support === "supported") return `set_transition ${a.type}`;
  if (a.support === "candidates")
    return `set_transition ${a.types[0]}${a.types.length > 1 ? ` (or ${a.types.slice(1).join(", ")})` : ""}: a candidate from the guide descriptions, preview it; or ${a.ai.join("/")} (credits)`;
  if (a.file)
    return `no preset${a.candidates?.length ? `; try ${a.candidates.join(", ")}` : ""}; or ${NATIVE_CHANGE}; add_svg ${a.file} at the start time when the edge shape matters; or ${a.ai.join("/")} (credits)`;
  return `no preset${a.nearest ? `; nearest ${a.nearest}` : ""}; ${NATIVE_CHANGE}, or ${a.ai.join("/")} (credits)`;
};

/** VN's transitions whose looks are nearest, other than the one the advice already names: more presets to preview. */
const alikeCell = (b: VideoAnalysis["boundaries"][number]): string => {
  const named = b.vn.support === "supported" ? b.vn.type : null;
  const alike = (b.vnMatches ?? []).map((m) => m.type).filter((t) => t !== named);
  return alike.length ? `; looks like VN's ${alike.join(", ")}` : "";
};

/** Attach to each boundary what VN can do about it, how sure the reading is and where it comes from. */
export function withAdvice(boundaries: Boundary[]): VideoAnalysis["boundaries"] {
  return boundaries.map((b, i) => ({
    ...b,
    vn: vnAdvice(b, i),
    confidence:
      !b.corrected && (b.kind === "uncertain" || b.kind === "mask" || b.note || (b.fit ?? 1) < 0.6) ? "low" : "high",
    source: b.corrected ? "user" : b.kind === "mask" ? "inferred" : "measured",
  }));
}

/** At most this many places are listed to look at: the entry file stays small. */
const MAX_LOOKS = 6;

/** The boundaries the frames did not settle, each with the command that shows it frame by frame. */
function lookLines(a: VideoAnalysis): string[] {
  const rows = a.boundaries
    .map((b, i) => ({ b, row: i + 1 }))
    .filter((r) => r.b.confidence === "low")
    .slice(0, MAX_LOOKS);
  if (!rows.length) return [];
  return [
    "",
    "Look at these before you build (the frames did not settle them):",
    ...rows.map(({ b, row }) => {
      const from = Math.max(0, b.startSec - 0.2);
      const to = Math.min(a.durationSec, b.endSec + 0.2);
      return `- row ${row}, ${b.startSec} s, ${label(b)}: \`vn-design analyze range ${a.file} --start ${from.toFixed(2)} --end ${to.toFixed(2)} --every-frame --out <work>\``;
    }),
  ];
}

const share = (n: number): string => `${Math.round(n * 1000) / 10}%`;

/** Where the picture has bars, and the blocks that stay frozen: a few lines, or nothing. */
function layoutLines(l: PictureLayout | undefined): string[] {
  if (!l) return [];
  const out: string[] = [];
  const border = l.border;
  if (border) {
    const sides = (["top", "bottom", "left", "right"] as const).filter((k) => border[k]);
    out.push(
      `Bars that never change (letterbox): ${sides.map((k) => `${k} ${share(border[k])}`).join(", ")} of the frame. Everything below is measured inside them: boxes of events, blocks and sequences are shares of the picture inside (a share x of the picture inside is left + x * (1 - left - right) of the frame across, and the same down), and analyze range --crop takes pixels of the whole frame. Set the clip's crop or aspect ratio in VN to match.`,
      "",
    );
  }
  if (l.frozen.length)
    out.push(
      `Blocks frozen over changing footage (candidates: a logo, a watermark, a lower third, a caption lane; box x,y,w,h in % of the frame): ${l.frozen.map((f) => f.box.map((v) => Math.round(v * 100)).join(",")).join("; ")}. Add one as an overlay or sticker that lasts the whole video.`,
      "",
    );
  return out;
}

/** Holds and the source rate, when there are any. */
function timingLines(t: Timing | undefined): string[] {
  if (!t) return [];
  const out: string[] = [];
  if (t.sourceFps !== null)
    out.push(
      `The pictures really change ${t.sourceFps} times a second (a regular repeated frame): make the project at ${t.sourceFps} fps, or the motion will run at the wrong speed.`,
    );
  if (t.holds.length)
    out.push(
      `Still stretches (nothing changes; a freeze frame when the picture moved before and after): ${t.holds
        .slice(0, 10)
        .map((h) => `${h.t0}-${h.t1} s`)
        .join(", ")}. Use freeze_frame for a freeze.`,
    );
  return out.length ? [...out, ""] : [];
}

/** The sound in a few lines: the tempo, whether the cuts follow it, and the sound candidates. */
function audioLines(au: AudioReading | null | undefined): string[] {
  if (!au) return [];
  const out: string[] = [];
  if (au.bpm !== null) out.push(`Sound: about ${au.bpm} beats a minute (confidence ${au.bpmConfidence}).`);
  const c = au.cutsOnBeat;
  if (c)
    out.push(
      `${c.share * 100 >= 100 ? "All" : `${Math.round(c.share * c.n)} of ${c.n}`} cuts and changes fall within 60 ms of a beat (chance would give ${Math.round(c.chance * 100)}%, median offset ${c.medianOffsetMs} ms): ${c.synced ? "the edit follows the beat, so place cuts from the beat grid (detect_beats, set_beats) and not from the measured seconds" : "the cuts and changes do not follow the beat"}.`,
    );
  if (au.transients.length)
    out.push(
      `Sound candidates (sudden rises, not proof of a sound effect; t kind rise in dB): ${au.transients.map((t) => `${t.t} ${t.kind} ${t.rise}`).join("; ")}.`,
    );
  return out.length ? [...out, ""] : [];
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
    ...layoutLines(a.layout),
    ...audioLines(a.audio),
    ...timingLines(a.timing),
    "| # | at | length | what | strength | VN |",
    "|---|----|--------|------|----------|----|",
  ];
  a.boundaries.slice(0, MAX_ROWS).forEach((b, i) => {
    lines.push(
      `| ${i + 1} | ${b.startSec} | ${b.durationSec} | ${label(b)} | ${b.strength} | ${vnCell(b.vn)}${alikeCell(b)} |`,
    );
  });
  if (a.boundaries.length > MAX_ROWS) lines.push("", `${a.boundaries.length - MAX_ROWS} more in analysis.json.`);
  if (a.innerChanges?.length)
    lines.push(
      "",
      `${a.innerChanges.length} small changes inside the pictures are not listed as boundaries: pieces appearing one after another (see the events of the sections; times in \`innerChanges\` of analysis.json).`,
    );
  if (a.sections.length) {
    lines.push(
      "",
      "| section | from | to | events | file | ~tokens |",
      "|---------|------|----|--------|------|---------|",
    );
    a.sections.slice(0, MAX_ROWS).forEach((sec) => {
      lines.push(
        `| ${sec.index} | ${sec.startSec} | ${sec.endSec} | ${sec.events.length}${sec.layer ? " + a moving layer" : ""} | sections/${sec.index}.md | ${estimateTokens(sectionMarkdown(sec))} |`,
      );
    });
    if (a.sections.length > MAX_ROWS) lines.push("", `${a.sections.length - MAX_ROWS} more sections in analysis.json.`);
  }
  lines.push(
    ...lookLines(a),
    "",
    "`uncertain` means the frames were not read with confidence: look at them (`analyze range`) before deciding.",
    `\`no preset\` means VN has no matching \`set_transition\`: take the nearest preset, or build the change from VN items (${NATIVE_CHANGE}); a cover SVG only when the shape of the edge matters; VN's AI transition spends credits (quote first).`,
  );
  return `${lines.join("\n")}\n`;
}
