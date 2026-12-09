import { describe, expect, it } from "vitest";
import type { Frames } from "../src/video/frames.js";
import { toneEvents } from "../src/video/tone.js";

const W = 96;
const H = 64;

/** A clip whose background is flat and whose left half has the brightness given per frame. */
function clip(level: (t: number) => number, region: "left" | "all" = "left"): Frames {
  const data: Uint8Array[] = [];
  const count = 24;
  for (let t = 0; t < count; t++) {
    const px = new Uint8Array(W * H * 3).fill(20);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < (region === "left" ? W / 2 : W); x++)
        px.fill(Math.round(level(t)), (y * W + x) * 3, (y * W + x) * 3 + 3);
    data.push(px);
  }
  return { width: W, height: H, fps: 15, count, startSec: 0, data, timeOf: (i) => i / 15 };
}

describe("toneEvents", () => {
  it("reads a faint fade as a smooth rise, with where and when", () => {
    const e = toneEvents(clip((t) => 20 + Math.min(12, Math.max(0, t - 6) * 2)));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ kind: "brighten" });
    expect(e[0]?.box[0]).toBe(0);
    expect(e[0]?.box[2]).toBeCloseTo(0.5, 1);
    expect(e[0]?.t0).toBeGreaterThan(0.3);
    expect(e[0]?.t1).toBeLessThan(0.9);
    expect(e[0]?.to).toBeGreaterThan((e[0]?.from ?? 0) + 8);
    expect(e[0]?.curve.every((v, i, a) => i === 0 || v >= (a[i - 1] as number) - 0.5)).toBe(true);
  });

  it("reads a fade down as darken and an up-and-down as flicker", () => {
    expect(toneEvents(clip((t) => 40 - Math.min(10, t)))[0]?.kind).toBe("darken");
    const f = toneEvents(clip((t) => 30 + (t % 4 < 2 ? 0 : 9)));
    expect(f[0]?.kind).toBe("flicker");
  });

  it("says nothing about a still picture, a moving edge or noise", () => {
    expect(toneEvents(clip(() => 30))).toEqual([]);
    expect(toneEvents(clip((t) => 30 + (t % 2 ? 1 : 0)))).toEqual([]);
    // a big jump is an object appearing: the motion events own it
    expect(toneEvents(clip((t) => (t < 12 ? 20 : 200)))).toEqual([]);
  });
});
