import { round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { meanAbsDiff } from "./num.js";

/** How much the picture changes from one frame to the next, as a curve of the motion through a shot, scaled to 0..1. */
export function motionCurve(frames: Frames): number[] {
  const raw: number[] = [0];
  for (let i = 1; i < frames.count; i++)
    raw.push(meanAbsDiff(frames.data[i - 1] as Uint8Array, frames.data[i] as Uint8Array));
  // a little smoothing: compression noise should not steer the match
  const sm = raw.map(
    (_, i) =>
      (raw[Math.max(0, i - 1)] as number) / 4 +
      (raw[i] as number) / 2 +
      (raw[Math.min(raw.length - 1, i + 1)] as number) / 4,
  );
  const top = Math.max(...sm, 1e-9);
  return sm.map((v) => v / top);
}

/** A point of the map is given this many seconds apart. */
const POINT_EVERY = 0.5;

/** A point of the map from the reference's time to the source clip's time, and how fast the clip must play there. */
export interface RetimePoint {
  /** Seconds in the reference. */
  t: number;
  /** Seconds in the source clip that play at that moment. */
  source: number;
  /** Playback speed of the clip (1 is as recorded, 0 a freeze). */
  speed: number;
}

/**
 * Line a source clip up with a reference shot by dynamic time warping of their motion curves. Each reference frame is paired with a clip
 * frame, the clip advancing 0 to 3 frames per reference frame (0 is a freeze, 2 or 3 a speed-up); the path gives speed-curve points.
 * Only the motion is compared, so it works with different footage, but a clip with no distinct motion gives a flat, unreliable answer.
 */
export function retime(reference: Frames, clip: Frames): { points: RetimePoint[]; cost: number } {
  const a = motionCurve(reference);
  const b = motionCurve(clip);
  const n = a.length;
  const m = b.length;
  const INF = Number.POSITIVE_INFINITY;
  const cost = Array.from({ length: n }, () => new Float32Array(m).fill(INF));
  const from = Array.from({ length: n }, () => new Int8Array(m));
  (cost[0] as Float32Array)[0] = Math.abs((a[0] as number) - (b[0] as number));
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < m; j++) {
      for (let step = 0; step <= 3; step++) {
        const pj = j - step;
        if (pj < 0) continue;
        const prev = (cost[i - 1] as Float32Array)[pj] as number;
        if (prev === INF) continue;
        // a step that is not 1 costs a little: the clip is assumed to play as recorded unless the motion says otherwise
        const c = prev + Math.abs((a[i] as number) - (b[j] as number)) + (step === 1 ? 0 : 0.04 * Math.abs(step - 1));
        if (c < ((cost[i] as Float32Array)[j] as number)) {
          (cost[i] as Float32Array)[j] = c;
          (from[i] as Int8Array)[j] = step;
        }
      }
    }
  }
  // the path may end anywhere in the clip, as the reference shot may be shorter than the clip
  let end = 0;
  const last = cost[n - 1] as Float32Array;
  for (let k = 1; k < m; k++) if ((last[k] as number) < (last[end] as number)) end = k;
  const path = new Array<number>(n);
  let j = end;
  for (let i = n - 1; i >= 0; i--) {
    path[i] = j;
    j -= (from[i] as Int8Array)[j] as number;
  }
  const points: RetimePoint[] = [];
  const stepFrames = Math.max(1, Math.round(POINT_EVERY * reference.fps));
  for (let i = 0; i < n; i += stepFrames) {
    const k = Math.min(n - 1, i + stepFrames);
    const dt = (k - i) / reference.fps;
    points.push({
      t: round3(reference.timeOf(i)),
      source: round3(clip.timeOf(path[i] as number)),
      speed: dt > 0 ? round3(((path[k] as number) - (path[i] as number)) / clip.fps / dt) : 1,
    });
  }
  return { points, cost: round3((last[end] as number) / n) };
}
