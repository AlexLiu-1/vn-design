import { describe, expect, it } from "vitest";
import { gradeAdvice, gradeOf } from "../src/video/grade.js";

/** A picture of `n` pixels: half dark grey, half light grey, tinted by (dr, db), with an optional saturated patch. */
function picture(opts: { dark: number; light: number; dr?: number; db?: number; patch?: boolean }): Uint8Array {
  const n = 2000;
  const px = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = i < n / 2 ? opts.dark : opts.light;
    px.set([v + (opts.dr ?? 0), v, v + (opts.db ?? 0)], i * 3);
  }
  if (opts.patch) for (let i = 0; i < 200; i++) px.set([240, 40, 20], i * 3);
  return px;
}

describe("gradeOf", () => {
  it("is flat for grey and saturated for colour", () => {
    expect(gradeOf([picture({ dark: 60, light: 200 })]).saturation).toBe(0);
    expect(gradeOf([picture({ dark: 60, light: 200, patch: true })]).saturation).toBeGreaterThan(5);
  });

  it("reads the black and white levels and the contrast", () => {
    const g = gradeOf([picture({ dark: 30, light: 220 })]);
    expect(g.black).toBeCloseTo(30, 0);
    expect(g.white).toBeCloseTo(220, 0);
    expect(g.contrast).toBeGreaterThan(80);
    expect(gradeOf([picture({ dark: 100, light: 140 })]).contrast).toBeLessThan(25);
  });

  it("reads a warm tint in the shadows and a cool one in the highlights, from near-neutral pixels only", () => {
    const g = gradeOf([picture({ dark: 60, light: 200, dr: 0, db: 0 })]);
    expect(g.shadowTint).toBe(0);
    // dark half warm (red up), light half cool (blue up)
    const px = new Uint8Array(2000 * 3);
    for (let i = 0; i < 2000; i++) px.set(i < 1000 ? [75, 60, 50] : [190, 200, 215], i * 3);
    const t = gradeOf([px]);
    expect(t.shadowTint).toBeGreaterThan(10);
    expect(t.highlightTint).toBeLessThan(-10);
  });
});

describe("gradeAdvice", () => {
  it("says in words where the output's grade is off, and nothing when it matches", () => {
    const ref = gradeOf([picture({ dark: 30, light: 220 })]);
    const flat = gradeOf([picture({ dark: 70, light: 180 })]);
    const words = gradeAdvice(ref, flat).join("; ");
    expect(words).toContain("contrast is");
    expect(words).toContain("too low");
    expect(words).toContain("blacks are");
    expect(words).toContain("too lifted");
    expect(gradeAdvice(ref, ref)).toEqual([]);
  });
});
