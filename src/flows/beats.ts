export interface BeatPick {
  times: number[];
  /** beats: taken from the music's beats; interval: fixed spacing because there were not enough usable beats. */
  source: "beats" | "interval";
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Choose `count` cut times between startSec and endSec: the music's beats, skipping any closer than minGapSec
 * to the previous pick. With too few usable beats, fall back to a fixed interval from startSec.
 */
export function pickBeats(opts: {
  beatsSec: number[] | undefined;
  count: number;
  startSec: number;
  endSec: number;
  minGapSec: number;
  fallbackIntervalSec: number;
}): BeatPick {
  const times: number[] = [];
  for (const b of [...(opts.beatsSec ?? [])].sort((a, z) => a - z)) {
    if (b < opts.startSec || b > opts.endSec) continue;
    const prev = times[times.length - 1];
    if (prev !== undefined && b - prev < opts.minGapSec - 1e-9) continue;
    times.push(round3(b));
    if (times.length === opts.count) return { times, source: "beats" };
  }
  return {
    times: Array.from({ length: opts.count }, (_, i) => round3(opts.startSec + i * opts.fallbackIntervalSec)),
    source: "interval",
  };
}
