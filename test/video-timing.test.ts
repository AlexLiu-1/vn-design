import { describe, expect, it } from "vitest";
import type { Frames } from "../src/video/frames.js";
import { readTiming } from "../src/video/timing.js";
import { buildTrack } from "../src/video/track.js";

const W = 48;
const H = 48;

/** A moving texture; `picture(i)` says which moment of it frame i shows. */
function clip(count: number, picture: (i: number) => number, fps = 30): Frames {
  const data: Uint8Array[] = [];
  for (let i = 0; i < count; i++) {
    const t = picture(i);
    const px = new Uint8Array(W * H * 3);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        px.fill(
          Math.round(128 + 100 * Math.sin((x + t * 3) * 0.3) * Math.cos((y - t * 2) * 0.25)),
          (y * W + x) * 3,
          (y * W + x) * 3 + 3,
        );
    data.push(px);
  }
  return { width: W, height: H, fps, count, startSec: 0, data, timeOf: (k) => k / fps };
}

describe("readTiming", () => {
  it("finds a hold: a stretch where the picture does not change", () => {
    const f = clip(40, (i) => (i < 12 ? i : i < 24 ? 12 : i - 12));
    const t = readTiming(buildTrack(f), f.timeOf);
    expect(t.holds).toHaveLength(1);
    expect(t.holds[0]?.t0).toBeCloseTo(12 / 30, 2);
    expect(t.holds[0]?.t1).toBeCloseTo(24 / 30, 2);
    expect(t.sourceFps).toBeNull();
  });

  it("sees a 24 fps source in a 30 fps file from the one repeated frame in five", () => {
    // frame i shows the moment floor(i * 24 / 30): every fifth frame repeats the one before
    const f = clip(60, (i) => Math.floor((i * 24) / 30));
    const t = readTiming(buildTrack(f), f.timeOf);
    expect(t.sourceFps).toBe(24);
    expect(t.holds).toEqual([]);
  });

  it("says nothing about video that changes on every frame", () => {
    const f = clip(40, (i) => i);
    expect(readTiming(buildTrack(f), f.timeOf)).toEqual({ holds: [], sourceFps: null });
  });
});
