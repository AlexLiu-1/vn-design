import { describe, expect, it } from "vitest";
import type { Frames } from "../src/video/frames.js";
import { cropFrames, pictureLayout } from "../src/video/layout.js";

const W = 96;
const H = 160;

/** A clip of a bright square moving across a mid-grey picture, with bars and a frozen logo as asked. */
function clip(opts: { bars?: number; logo?: boolean; still?: boolean }): Frames {
  const data: Uint8Array[] = [];
  const count = 40;
  const bars = Math.round((opts.bars ?? 0) * H);
  for (let t = 0; t < count; t++) {
    const px = new Uint8Array(W * H * 3).fill(110);
    // texture so that the picture has detail everywhere
    for (let i = 0; i < W * H; i++) px.fill(90 + ((i * 7) % 60), i * 3, i * 3 + 3);
    if (!opts.still) {
      const x0 = (t * 2) % (W - 20);
      for (let y = 60; y < 90; y++)
        for (let x = x0; x < x0 + 20; x++) px.fill(250, (y * W + x) * 3, (y * W + x) * 3 + 3);
      // the whole picture also shimmers a little so that it counts as changing
      for (let i = 0; i < W * H; i++) if ((i + t * 13) % 5 === 0) px.fill(30, i * 3, i * 3 + 3);
    }
    if (opts.logo)
      for (let y = 120; y < 132; y++)
        for (let x = 60; x < 84; x++) px.fill((x + y) % 2 ? 250 : 20, (y * W + x) * 3, (y * W + x) * 3 + 3);
    for (let y = 0; y < bars; y++) {
      px.fill(0, y * W * 3, (y + 1) * W * 3);
      px.fill(0, (H - 1 - y) * W * 3, (H - y) * W * 3);
    }
    data.push(px);
  }
  return { width: W, height: H, fps: 15, count, startSec: 0, data, timeOf: (i) => i / 15 };
}

describe("pictureLayout", () => {
  it("finds letterbox bars on top and bottom, and none on a picture that fills the frame", () => {
    const l = pictureLayout(clip({ bars: 0.1 }));
    expect(l.border?.top).toBeCloseTo(0.1, 1);
    expect(l.border?.bottom).toBeCloseTo(0.1, 1);
    expect(l.border?.left).toBe(0);
    expect(pictureLayout(clip({})).border).toBeNull();
  });

  it("finds a block that stays frozen over changing footage, and not on a still picture", () => {
    const l = pictureLayout(clip({ logo: true }));
    expect(l.frozen.length).toBeGreaterThanOrEqual(1);
    const box = l.frozen[0]?.box ?? [0, 0, 0, 0];
    expect(box[0]).toBeGreaterThan(0.5);
    expect(box[1]).toBeGreaterThan(0.7);
    expect(pictureLayout(clip({ logo: true, still: true })).frozen).toEqual([]);
  });

  it("cuts the bars off", () => {
    const f = clip({ bars: 0.1 });
    const cropped = cropFrames(f, { top: 0.1, bottom: 0.1, left: 0, right: 0 });
    expect(cropped.width).toBe(W);
    expect(cropped.height).toBe(H - 32);
    expect(cropped.data[0]?.length).toBe(W * (H - 32) * 3);
    expect(cropped.count).toBe(f.count);
  });
});

describe("pictureLayout on a plain background", () => {
  it("does not take a flat dark or white background for letterbox bars", () => {
    const make = (bg: number): Frames => {
      const data: Uint8Array[] = [];
      for (let t = 0; t < 30; t++) {
        const px = new Uint8Array(W * H * 3).fill(bg);
        const x0 = (t * 3) % (W - 12);
        for (let y = 70; y < 90; y++)
          for (let x = x0; x < x0 + 12; x++) px.fill(bg > 100 ? 20 : 240, (y * W + x) * 3, (y * W + x) * 3 + 3);
        data.push(px);
      }
      return { width: W, height: H, fps: 15, count: 30, startSec: 0, data, timeOf: (i) => i / 15 };
    };
    expect(pictureLayout(make(10)).border).toBeNull();
    expect(pictureLayout(make(245)).border).toBeNull();
  });
});
