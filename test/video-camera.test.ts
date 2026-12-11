import { describe, expect, it } from "vitest";
import { cameraMove } from "../src/video/camera.js";
import type { Frames } from "../src/video/frames.js";

const W = 120;
const H = 200;

/** A large smooth texture sampled at a point (so a camera move is a change of where it is sampled). */
const texture = (u: number, v: number): number =>
  128 +
  60 * Math.sin(u * 0.21 + Math.cos(v * 0.13) * 1.7) +
  45 * Math.cos(v * 0.17 - u * 0.05) +
  20 * Math.sin((u + v) * 0.43);

/** Frames of the texture seen with `view(t)` = { scale, x, y } (x, y in pixels the content has moved). */
function clip(view: (t: number) => { scale: number; x: number; y: number }, count = 31): Frames {
  const data: Uint8Array[] = [];
  for (let t = 0; t < count; t++) {
    const { scale, x, y } = view(t);
    const px = new Uint8Array(W * H * 3);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const u = W / 2 + (i - W / 2) / scale - x;
        const v = H / 2 + (j - H / 2) / scale - y;
        px.fill(Math.max(0, Math.min(255, Math.round(texture(u, v)))), (j * W + i) * 3, (j * W + i) * 3 + 3);
      }
    }
    data.push(px);
  }
  return { width: W, height: H, fps: 15, count, startSec: 0, data, timeOf: (i) => i / 15 };
}

describe("cameraMove", () => {
  it("reads a zoom in, with the net scale and a path to copy into keyframes", () => {
    const m = cameraMove(clip((t) => ({ scale: 1 + t * 0.012, x: 0, y: 0 })));
    expect(m?.kind).toBe("zoom_in");
    expect(m?.scale).toBeGreaterThan(1.25);
    expect(m?.scale).toBeLessThan(1.5);
    expect(m?.points.length).toBeGreaterThanOrEqual(3);
    expect(m?.points[0]?.scale).toBe(1);
    expect((m?.points[m.points.length - 1]?.scale ?? 0) > 1.2).toBe(true);
  });

  it("reads a zoom out, and a pan with the way the content travels", () => {
    expect(cameraMove(clip((t) => ({ scale: 1.4 - t * 0.012, x: 0, y: 0 })))?.kind).toBe("zoom_out");
    const pan = cameraMove(clip((t) => ({ scale: 1, x: -t * 0.6, y: 0 })));
    expect(pan?.kind).toBe("pan");
    expect(pan?.moves).toBe("left");
    expect(pan?.dx).toBeLessThan(-0.08);
  });

  it("keeps the last point of a long path at the end of the stretch", () => {
    const m = cameraMove(clip((t) => ({ scale: 1 + t * 0.004, x: 0, y: 0 }), 120));
    expect(m?.points.length).toBeLessThanOrEqual(8);
    const last = m?.points[m.points.length - 1];
    expect(last?.t).toBeGreaterThan(7.5);
    expect(last?.scale).toBeCloseTo(m?.scale ?? 0, 1);
  });

  it("says nothing about a still camera", () => {
    expect(cameraMove(clip(() => ({ scale: 1, x: 0, y: 0 })))).toBeNull();
  });

  it("reads a jitter as a shake", () => {
    const m = cameraMove(clip((t) => ({ scale: 1, x: (t % 2 ? 1 : -1) * 2.5, y: 0 }), 45));
    expect(m?.kind).toBe("shake");
    expect(m?.shake).toBeGreaterThan(0.006);
  });
});
