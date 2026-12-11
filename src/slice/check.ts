import type { Sentence } from "../analyze/sentences.js";

export interface SelectedClip {
  id: string;
  startSec: number;
  endSec: number;
  title: string;
  reason?: string;
}

export interface SliceProblem {
  rule: string;
  /** The clip id, or "*" for a problem of the whole selection. */
  clip: string;
  message: string;
}

export interface SelectionOptions {
  minSec: number;
  maxSec: number;
  maxClips?: number | undefined;
  /** How far a clip edge may be from a sentence edge (default 0.25 s). */
  toleranceSec?: number;
  /** Length of the source video; clips past it are out of range. */
  sourceSec?: number | undefined;
}

const near = (value: number, edges: number[], tol: number) => edges.some((e) => Math.abs(e - value) <= tol + 1e-9);
const round = (n: number) => Math.round(n * 100) / 100;

/** Problems of a selection: clips must start and end on whole sentences, fit the length range, not overlap, and be named. */
export function checkSelection(clips: SelectedClip[], sentences: Sentence[], opts: SelectionOptions): SliceProblem[] {
  const tol = opts.toleranceSec ?? 0.25;
  const starts = sentences.map((s) => s.startSec);
  const ends = sentences.map((s) => s.endSec);
  const out: SliceProblem[] = [];
  const add = (rule: string, clip: string, message: string) => out.push({ rule, clip, message });

  if (opts.maxClips !== undefined && clips.length > opts.maxClips) {
    add("slice.too_many", "*", `${clips.length} clips selected, at most ${opts.maxClips} allowed`);
  }
  const seen = new Set<string>();
  for (const c of clips) {
    if (seen.has(c.id)) add("slice.duplicate_id", c.id, `clip id ${c.id} is used more than once`);
    seen.add(c.id);
    const len = c.endSec - c.startSec;
    if (c.startSec < 0 || len <= 0 || (opts.sourceSec !== undefined && c.endSec > opts.sourceSec + 1e-9)) {
      add("slice.out_of_range", c.id, `clip ${c.id} (${c.startSec}-${c.endSec} s) is outside the video`);
    }
    if (!near(c.startSec, starts, tol)) {
      add("slice.start_mid_sentence", c.id, `clip ${c.id} starts at ${c.startSec} s, inside a sentence`);
    }
    if (!near(c.endSec, ends, tol)) {
      add("slice.end_mid_sentence", c.id, `clip ${c.id} ends at ${c.endSec} s, inside a sentence`);
    }
    if (len > 0 && len < opts.minSec - 1e-9) {
      add("slice.too_short", c.id, `clip ${c.id} is ${round(len)} s, under the ${opts.minSec} s minimum`);
    }
    if (len > opts.maxSec + 1e-9) {
      add("slice.too_long", c.id, `clip ${c.id} is ${round(len)} s, over the ${opts.maxSec} s maximum`);
    }
    if (c.title.trim() === "") add("slice.title_missing", c.id, `clip ${c.id} has no title`);
  }
  const byStart = [...clips].sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < byStart.length; i++) {
    const prev = byStart[i - 1] as SelectedClip;
    const cur = byStart[i] as SelectedClip;
    if (cur.startSec < prev.endSec - 1e-9) {
      add(
        "slice.overlap",
        cur.id,
        `clip ${cur.id} starts at ${cur.startSec} s, before clip ${prev.id} ends at ${prev.endSec} s`,
      );
    }
  }
  return out;
}
