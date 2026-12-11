import type { Sentence } from "../analyze/sentences.js";
import { round3 } from "../util/round.js";

export interface Candidate {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  text: string;
}

const MAX_TEXT = 600;
const KEEP = 300;

const shorten = (text: string) =>
  text.length <= MAX_TEXT ? text : `${text.slice(0, KEEP)} … ${text.slice(text.length - KEEP)}`;

/** `count` indexes out of `n`, evenly spread, always holding the first and the last. */
function spread(n: number, count: number): number[] {
  if (count >= n) return Array.from({ length: n }, (_, i) => i);
  if (count < 2) return [0];
  const picked = new Set<number>();
  for (let k = 0; k < count; k++) picked.add(Math.round((k * (n - 1)) / (count - 1)));
  return [...picked].sort((a, b) => a - b);
}

/**
 * Runs of whole sentences whose length is inside the range. For each first sentence: the shortest run that
 * reaches `minSec` and the longest run that stays within `maxSec` (one candidate when they are the same run).
 */
export function candidates(
  sentences: Sentence[],
  opts: { minSec: number; maxSec: number; limit?: number | undefined },
): Candidate[] {
  const { minSec, maxSec } = opts;
  const limit = opts.limit ?? 200;
  const runs: Array<[number, number]> = [];
  // Sentences end in order, so the run that first reaches minSec and the longest run within maxSec only move forward
  // as the first sentence does: one pass with two pointers.
  let shortest = 0;
  let longest = -1;
  for (let i = 0; i < sentences.length; i++) {
    const start = (sentences[i] as Sentence).startSec;
    const dur = (j: number) => (sentences[j] as Sentence).endSec - start;
    shortest = Math.max(shortest, i);
    while (shortest < sentences.length && dur(shortest) < minSec - 1e-9) shortest++;
    longest = Math.max(longest, i - 1);
    while (longest + 1 < sentences.length && dur(longest + 1) <= maxSec + 1e-9) longest++;
    if (shortest > longest) continue;
    runs.push([i, shortest]);
    if (longest !== shortest) runs.push([i, longest]);
  }
  const chosen = spread(runs.length, limit).map((k) => runs[k] as [number, number]);
  return chosen.map(([i, j], k) => {
    const first = sentences[i] as Sentence;
    const last = sentences[j] as Sentence;
    return {
      id: `c${k + 1}`,
      startSec: first.startSec,
      endSec: last.endSec,
      durationSec: round3(last.endSec - first.startSec),
      text: shorten(
        sentences
          .slice(i, j + 1)
          .map((s) => s.text)
          .join(" "),
      ),
    };
  });
}
