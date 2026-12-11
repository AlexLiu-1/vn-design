import type { Cue } from "../analyze/srt.js";
import { COMMA } from "../text/chars.js";
import { round3 } from "../util/round.js";
import type { TimedSentence } from "./pages.js";

export interface CaptionSentence extends TimedSentence {
  text: string;
}

/** A text cut in two near its middle, after a comma when there is one in the middle half, else at a space; null when it has neither. */
function cut(text: string): [string, string] | null {
  const mid = text.length / 2;
  const nearest = (at: number[]) =>
    at.reduce<number | null>((best, i) => (best === null || Math.abs(i - mid) < Math.abs(best - mid) ? i : best), null);
  const after: number[] = [];
  const spaces: number[] = [];
  for (let i = 1; i < text.length - 1; i++) {
    const ch = text.charAt(i);
    if (COMMA.has(ch)) after.push(i + 1);
    else if (ch === " ") spaces.push(i);
  }
  const commas = after.filter((i) => i >= text.length / 4 && i <= (text.length * 3) / 4);
  const at = nearest(commas) ?? nearest(spaces) ?? nearest(after);
  if (at === null) return null;
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}

/** The pieces of a text, each at most `max` characters where the text allows it. */
function pieces(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const two = cut(text);
  return two === null ? [text] : [...pieces(two[0], max), ...pieces(two[1], max)];
}

/**
 * Captions from the time of each sentence: one cue per sentence. A sentence longer than `maxChars` (default 84) is
 * split near its middle, at a comma when there is one and else at a space, and its time is shared by length.
 */
export function captionsFromTiming(sentences: CaptionSentence[], opts: { maxChars?: number | undefined } = {}): Cue[] {
  const max = opts.maxChars ?? 84;
  const cues: Cue[] = [];
  for (const s of sentences) {
    const parts = pieces(s.text.trim(), max);
    const total = parts.reduce((n, p) => n + p.length, 0);
    let used = 0;
    for (const p of parts) {
      const startSec = round3(s.startSec + ((s.endSec - s.startSec) * used) / total);
      used += p.length;
      const endSec = used === total ? s.endSec : round3(s.startSec + ((s.endSec - s.startSec) * used) / total);
      cues.push({ index: cues.length + 1, startSec, endSec, text: p });
    }
  }
  return cues;
}
