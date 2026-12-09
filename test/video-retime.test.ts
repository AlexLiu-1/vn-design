import { describe, expect, it } from "vitest";
import type { Frames } from "../src/video/frames.js";
import { motionCurve, retime } from "../src/video/retime.js";

const W = 24;
const H = 24;

/** A clip whose frames change by `energy(moment)` between moments: a bright square that jumps by that much. */
function clip(count: number, moment: (i: number) => number, energy: (m: number) => number, fps = 15): Frames {
  const data: Uint8Array[] = [];
  const pos = (m: number) => {
    let s = 0;
    for (let k = 0; k < m; k++) s += energy(k);
    return s;
  };
  for (let i = 0; i < count; i++) {
    const px = new Uint8Array(W * H * 3).fill(30);
    const x0 = Math.round(pos(moment(i))) % (W - 6);
    for (let y = 8; y < 14; y++) for (let x = x0; x < x0 + 6; x++) px.fill(250, (y * W + x) * 3, (y * W + x) * 3 + 3);
    data.push(px);
  }
  return { width: W, height: H, fps, count, startSec: 0, data, timeOf: (i) => i / fps };
}

// the motion in the shot: slow at first, a burst in the middle, slow again
const energy = (m: number) => (m >= 20 && m < 28 ? 3 : 0.4);

describe("motionCurve", () => {
  it("is high where the picture moves and low where it does not", () => {
    const c = motionCurve(clip(40, (i) => i, energy));
    expect(Math.max(...c.slice(22, 28))).toBeGreaterThan(0.8);
    expect(Math.max(...c.slice(2, 12))).toBeLessThan(0.4);
  });
});

describe("retime", () => {
  it("finds that the source runs at the speed of the reference when they match", () => {
    const ref = clip(40, (i) => i, energy);
    const r = retime(
      ref,
      clip(40, (i) => i, energy),
    );
    for (const p of r.points.slice(0, -1)) expect(p.speed).toBeGreaterThan(0.6);
    expect(Math.abs((r.points[2]?.source ?? 0) - (r.points[2]?.t ?? 1))).toBeLessThan(0.15);
  });

  it("finds a slow-down: the reference shows the source at half speed", () => {
    // the reference plays moment i / 2 of the source's motion: the source must play at half speed
    const source = clip(60, (i) => i, energy);
    const ref = clip(60, (i) => Math.floor(i / 2), energy);
    const r = retime(ref, source);
    const mid = r.points.filter((p) => p.t >= 0.6 && p.t <= 1.8);
    const avg = mid.reduce((s, p) => s + p.speed, 0) / mid.length;
    expect(avg).toBeGreaterThan(0.3);
    expect(avg).toBeLessThan(0.75);
  });
});
