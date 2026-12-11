import { describe, expect, it } from "vitest";
import type { MotionEvent } from "../src/video/events.js";
import type { Frames } from "../src/video/frames.js";
import { sequencesOf, staticElements } from "../src/video/groups.js";

const ev = (t0: number, area = 0.01, kind: MotionEvent["kind"] = "appear"): MotionEvent => ({
  t0,
  t1: t0 + 0.2,
  box: [0.1, 0.1, 0.1, 0.1],
  area,
  kind,
  easing: "ease_out",
});

describe("sequencesOf", () => {
  it("finds like events that start at a steady interval", () => {
    const s = sequencesOf([ev(1.0), ev(1.1), ev(1.2), ev(1.3), ev(3.0, 0.2)]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ n: 4, kind: "appear", firstAt: 1 });
    expect(s[0]?.interval).toBeCloseTo(0.1, 2);
    expect(s[0]?.each).toBeCloseTo(0.2, 2);
  });

  it("does not take two events, an irregular run or unlike sizes for a stagger", () => {
    expect(sequencesOf([ev(1), ev(1.1)])).toEqual([]);
    expect(sequencesOf([ev(1), ev(1.05), ev(1.6), ev(1.65)])).toEqual([]);
    expect(sequencesOf([ev(1, 0.01), ev(1.1, 0.5), ev(1.2, 0.01)])).toEqual([]);
  });

  it("keeps different kinds apart", () => {
    expect(sequencesOf([ev(1), ev(1.1, 0.01, "disappear"), ev(1.2)])).toEqual([]);
  });
});

describe("staticElements", () => {
  const W = 96;
  const H = 96;
  function clip(withBar: boolean): Frames {
    const data: Uint8Array[] = [];
    for (let t = 0; t < 12; t++) {
      const px = new Uint8Array(W * H * 3).fill(20);
      // something that moves
      const x0 = t * 6;
      for (let y = 10; y < 30; y++)
        for (let x = x0; x < x0 + 12 && x < W; x++) px.set([250, 250, 250], (y * W + x) * 3);
      if (withBar) for (let y = 72; y < 78; y++) for (let x = 6; x < 90; x++) px.set([248, 75, 31], (y * W + x) * 3);
      data.push(px);
    }
    return { width: W, height: H, fps: 15, count: 12, startSec: 0, data, timeOf: (i) => i / 15 };
  }

  it("finds a rule that never moves, with its colour, and not the moving square", () => {
    const s = staticElements(clip(true));
    expect(s).toHaveLength(1);
    expect(s[0]?.colour).toBe("#F84B1F");
    expect(s[0]?.box[1]).toBeGreaterThan(0.6);
    expect(s[0]?.box[2]).toBeGreaterThan(0.8);
  });

  it("finds nothing when everything is background or moving", () => {
    expect(staticElements(clip(false))).toEqual([]);
  });
});
