import type { Frames } from "./frames.js";
import { meanAbsDiff } from "./num.js";

/**
 * The frames worth looking at: the first, the last, and every frame that differs from the one kept before it by more than
 * `threshold` grey levels (of 255). A still stretch gives one frame; a move gives its frames. At most `max` are kept: past
 * that, the ones with the least change before them go first, so the picture of what happens stays whole.
 */
export function changedFrames(frames: Frames, threshold = 3, max = 24): number[] {
  if (frames.count === 0) return [];
  const kept: { i: number; change: number }[] = [{ i: 0, change: Number.POSITIVE_INFINITY }];
  for (let i = 1; i < frames.count; i++) {
    const last = kept[kept.length - 1] as { i: number };
    const d = meanAbsDiff(frames.data[last.i] as Uint8Array, frames.data[i] as Uint8Array);
    if (d > threshold) kept.push({ i, change: d });
  }
  const end = frames.count - 1;
  if ((kept[kept.length - 1] as { i: number }).i !== end) kept.push({ i: end, change: Number.POSITIVE_INFINITY });
  while (kept.length > max) {
    let worst = 1;
    for (let k = 1; k < kept.length - 1; k++)
      if ((kept[k] as { change: number }).change < (kept[worst] as { change: number }).change) worst = k;
    kept.splice(worst, 1);
  }
  return kept.map((k) => k.i);
}

/** Frames spread evenly, one every `every` seconds from the first, and the last. */
export function evenFrames(frames: Frames, every: number): number[] {
  const out: number[] = [];
  const step = Math.max(1, Math.round(every * frames.fps));
  for (let i = 0; i < frames.count; i += step) out.push(i);
  if (frames.count && out[out.length - 1] !== frames.count - 1) out.push(frames.count - 1);
  return out;
}
