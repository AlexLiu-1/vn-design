import type { Cue } from "../analyze/srt.js";
import { round3 } from "../util/round.js";

/**
 * The captions of one clip: the cues that touch [startSec, endSec], cut at the clip edges and moved so the
 * clip starts at 0. A cue left shorter than `minCueSec` (default 0.3, above the 0.25 s a clip edge may be off a sentence
 * edge, so a neighbour sentence never flashes) after cutting is dropped.
 */
export function clipCaptions(cues: Cue[], startSec: number, endSec: number, opts: { minCueSec?: number } = {}): Cue[] {
  const minCueSec = opts.minCueSec ?? 0.3;
  const out: Cue[] = [];
  for (const c of cues) {
    const from = Math.max(c.startSec, startSec);
    const to = Math.min(c.endSec, endSec);
    if (to - from < minCueSec - 1e-9) continue;
    out.push({
      index: out.length + 1,
      startSec: round3(from - startSec),
      endSec: round3(to - startSec),
      text: c.text,
    });
  }
  return out;
}
