import { UsageError } from "../cli/errors.js";

export interface CutStats {
  count: number;
  shotSec: { avg: number; median: number; min: number; max: number };
  cutsPerMinute: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Shot lengths and cutting rate from the cut times of a video (seconds, increasing, inside the video). */
export function cutStats(cutsSec: number[], durationSec: number): CutStats {
  const ok = cutsSec.every((c, i) => c > 0 && c < durationSec && (i === 0 || c > (cutsSec[i - 1] as number)));
  if (!ok) throw new UsageError("cuts must be increasing and inside the video");
  const edges = [0, ...cutsSec, durationSec];
  const shots = edges.slice(1).map((t, i) => t - (edges[i] as number));
  const sorted = [...shots].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median =
    sorted.length % 2 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  return {
    count: cutsSec.length,
    shotSec: {
      avg: round2(shots.reduce((a, b) => a + b, 0) / shots.length),
      median: round2(median),
      min: round2(sorted[0] as number),
      max: round2(sorted[sorted.length - 1] as number),
    },
    cutsPerMinute: durationSec > 0 ? round2((cutsSec.length / durationSec) * 60) : 0,
  };
}
