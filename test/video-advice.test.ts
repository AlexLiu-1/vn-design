import { describe, expect, it } from "vitest";
import { frameAdvice } from "../src/video/advice.js";

const W = 96;
const H = 160;

/** A flat background with a square of ink at (x, y) of side s. */
function frame(
  bg: [number, number, number],
  ink: [number, number, number],
  x: number,
  y: number,
  s: number,
): Uint8Array {
  const px = new Uint8Array(W * H * 3);
  for (let i = 0; i < W * H; i++) px.set(bg, i * 3);
  for (let j = y; j < y + s; j++) for (let i = x; i < x + s; i++) px.set(ink, (j * W + i) * 3);
  return px;
}

const DARK: [number, number, number] = [18, 18, 15];
const RED: [number, number, number] = [248, 75, 31];

describe("frameAdvice", () => {
  it("says which way a drawn shape is off", () => {
    const a = frameAdvice(frame(DARK, RED, 40, 60, 20), frame(DARK, RED, 20, 90, 20), W, H);
    expect(a?.shiftX).toBeLessThan(-0.15);
    expect(a?.shiftY).toBeGreaterThan(0.15);
    expect(a?.lines.join(" ")).toContain("too far left");
    expect(a?.lines.join(" ")).toContain("too far down");
  });

  it("says when the output draws too much or too little, and when its colour is off", () => {
    const small = frameAdvice(frame(DARK, RED, 40, 60, 30), frame(DARK, RED, 45, 65, 15), W, H);
    expect(small?.lines.join(" ")).toMatch(/0\.\d+x as much drawn/);
    const dim = frameAdvice(frame(DARK, RED, 40, 60, 20), frame(DARK, [200, 40, 10], 40, 60, 20), W, H);
    expect(dim?.lines.join(" ")).toContain("ink colour is off");
    const bg = frameAdvice(frame(DARK, RED, 40, 60, 20), frame([60, 60, 55], RED, 40, 60, 20), W, H);
    expect(bg?.lines.join(" ")).toContain("background is off");
  });

  it("has nothing to say about two frames that agree, or two empty frames", () => {
    expect(frameAdvice(frame(DARK, RED, 40, 60, 20), frame(DARK, RED, 40, 60, 20), W, H)?.lines).toEqual([]);
    expect(frameAdvice(frame(DARK, RED, 0, 0, 0), frame(DARK, RED, 0, 0, 0), W, H)).toBeNull();
  });

  it("says only that nothing is drawn when one of the two frames is empty", () => {
    const a = frameAdvice(frame(DARK, RED, 40, 60, 30), frame(DARK, RED, 0, 0, 0), W, H);
    expect(a?.missing).toBe("output");
    expect(a?.lines).toEqual(["nothing is drawn in the output where the reference has something"]);
    expect(frameAdvice(frame(DARK, RED, 0, 0, 0), frame(DARK, RED, 40, 60, 30), W, H)?.missing).toBe("reference");
  });
});
