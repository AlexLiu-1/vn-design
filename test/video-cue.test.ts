import { describe, expect, it } from "vitest";
import { readCue } from "../src/video/cue.js";
import type { Frames } from "../src/video/frames.js";

const W = 100;
const H = 40;
const BOX: [number, number, number] = [20, 20, 20];

interface Draw {
  x: number;
  y: number;
  w: number;
  h: number;
  colour: [number, number, number];
  ring?: [number, number, number];
}

/** A box with something drawn in it per frame (or nothing). */
function clip(count: number, draw: (t: number) => Draw | null): Frames {
  const data: Uint8Array[] = [];
  for (let t = 0; t < count; t++) {
    const px = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) px.set(BOX, i * 3);
    const d = draw(t);
    if (d) {
      if (d.ring)
        for (let y = d.y - 2; y < d.y + d.h + 2; y++)
          for (let x = d.x - 2; x < d.x + d.w + 2; x++)
            if (x >= 0 && y >= 0 && x < W && y < H) px.set(d.ring, (y * W + x) * 3);
      for (let y = d.y; y < d.y + d.h; y++)
        for (let x = d.x; x < d.x + d.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) px.set(d.colour, (y * W + x) * 3);
    }
    data.push(px);
  }
  return { width: W, height: H, fps: 30, count, startSec: 0, data, timeOf: (i) => i / 30 };
}

const WHITE: [number, number, number] = [240, 240, 240];

describe("readCue", () => {
  it("finds when something is drawn, with a hard cut in and out", () => {
    const c = readCue(clip(30, (t) => (t >= 8 && t < 22 ? { x: 20, y: 12, w: 60, h: 16, colour: WHITE } : null)));
    expect(c?.t0).toBeCloseTo(8 / 30, 2);
    expect(c?.t1).toBeCloseTo(21 / 30, 2);
    expect(c?.enter).toBe("cut");
    expect(c?.exit).toBe("cut");
    expect(c?.style.fill).toBe("#f0f0f0");
    expect(c?.style.box).toBe("#141414");
    expect(c?.style.inkHeight).toBeCloseTo(0.4, 1);
  });

  it("reads a fade in, a pop, a slide and a reveal", () => {
    const fade = readCue(
      clip(40, (t) =>
        t >= 6
          ? {
              x: 20,
              y: 12,
              w: 60,
              h: 16,
              colour: WHITE.map((v) => 20 + Math.min(1, (t - 6) / 6) * (v - 20)) as [number, number, number],
            }
          : null,
      ),
    );
    expect(fade?.enter).toBe("fade");
    const pop = readCue(
      clip(40, (t) =>
        t >= 6
          ? (() => {
              const s = Math.min(1, 0.4 + (t - 6) * 0.3);
              return {
                x: Math.round(50 - 30 * s),
                y: Math.round(20 - 8 * s),
                w: Math.round(60 * s),
                h: Math.round(16 * s),
                colour: WHITE,
              };
            })()
          : null,
      ),
    );
    expect(pop?.enter).toBe("pop");
    const slide = readCue(
      clip(40, (t) => (t >= 6 ? { x: Math.max(20, 70 - (t - 6) * 12), y: 12, w: 30, h: 16, colour: WHITE } : null)),
    );
    expect(slide?.enter).toBe("slide");
    expect(slide?.enterFrom).toBe("right");
    const reveal = readCue(
      clip(40, (t) => (t >= 6 ? { x: 20, y: 12, w: Math.min(60, 12 + (t - 6) * 12), h: 16, colour: WHITE } : null)),
    );
    expect(reveal?.enter).toBe("reveal");
    // anchored at its left edge: it comes from the left
    expect(reveal?.enterFrom).toBe("left");
    const retreat = readCue(
      clip(40, (t) =>
        t < 30 ? { x: 20, y: 12, w: Math.max(12, 60 - Math.max(0, t - 24) * 12), h: 16, colour: WHITE } : null,
      ),
    );
    expect(retreat?.exit).toBe("reveal");
    expect(retreat?.exitTo).toBe("left");
  });

  it("finds a stroke round the drawn part, and a dip in the middle", () => {
    const s = readCue(
      clip(30, (t) => (t >= 4 && t < 26 ? { x: 20, y: 12, w: 60, h: 16, colour: WHITE, ring: [200, 40, 20] } : null)),
    );
    expect(s?.style.stroke).toBe("#c82814");
    const dip = readCue(
      clip(40, (t) =>
        t >= 4 && t < 36 ? { x: 20, y: 12, w: t >= 19 && t < 22 ? 20 : 60, h: 16, colour: WHITE } : null,
      ),
    );
    expect(dip?.dipAt).not.toBeNull();
  });

  it("says nothing about a box with nothing drawn in it", () => {
    expect(readCue(clip(20, () => null))).toBeNull();
  });
});
