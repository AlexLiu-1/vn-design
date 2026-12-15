import { describe, expect, it } from "vitest";
import { blockShapes, grayOf, thinLines } from "../src/video/shapes.js";

const W = 160;
const H = 100;

/** A picture of a flat colour with shapes drawn on it by a rule from the pixel position. */
function picture(
  bg: [number, number, number],
  shapes: { colour: [number, number, number]; inside: (x: number, y: number) => boolean }[],
): Uint8Array {
  const rgb = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = shapes.find((sh) => sh.inside(x, y));
      const c = s ? s.colour : bg;
      rgb.set(c, (y * W + x) * 3);
    }
  return rgb;
}

const GREEN: [number, number, number] = [0, 216, 34];
const RED: [number, number, number] = [230, 40, 40];
const BLACK: [number, number, number] = [0, 0, 0];

describe("blockShapes", () => {
  it("tells a rectangle, an ellipse, a triangle and a diamond apart", () => {
    const rgb = picture(BLACK, [
      { colour: GREEN, inside: (x, y) => x >= 10 && x < 50 && y >= 10 && y < 40 },
      { colour: RED, inside: (x, y) => ((x - 100) / 25) ** 2 + ((y - 25) / 15) ** 2 <= 1 },
      { colour: [40, 40, 230], inside: (x, y) => y >= 60 && y < 95 && Math.abs(x - 35) <= (y - 60) / 2 },
      { colour: [230, 230, 40], inside: (x, y) => Math.abs(x - 110) / 25 + Math.abs(y - 78) / 18 <= 1 },
    ]);
    const shapes = blockShapes(rgb, W, H);
    expect(shapes.map((s) => s.shape).sort()).toEqual(["diamond", "ellipse", "rectangle", "triangle"]);
    const rect = shapes.find((s) => s.shape === "rectangle");
    expect(rect?.colour).toBe("#00D822");
    expect(rect?.box[0]).toBeCloseTo(10 / W, 1);
  });

  it("reads a half ellipse on the edge of the picture as an ellipse that runs off it", () => {
    const rgb = picture(GREEN, [{ colour: BLACK, inside: (x, y) => ((x - 80) / 80) ** 2 + (y / 14) ** 2 <= 1 }]);
    const [cap] = blockShapes(rgb, W, H);
    expect(cap?.shape).toBe("ellipse");
    expect(cap?.cut).toContain("top");
  });

  it("does not name the colour that fills the picture, nor a small speck", () => {
    const rgb = picture(GREEN, [{ colour: RED, inside: (x, y) => x < 3 && y < 3 }]);
    expect(blockShapes(rgb, W, H)).toEqual([]);
  });

  it("calls a block that matches no shape irregular", () => {
    const rgb = picture(BLACK, [
      {
        colour: GREEN,
        inside: (x, y) => (x >= 20 && x < 60 && y >= 20 && y < 40) || (x >= 20 && x < 35 && y >= 40 && y < 80),
      },
    ]);
    expect(blockShapes(rgb, W, H)[0]?.shape).toBe("irregular");
  });
});

describe("thinLines", () => {
  it("finds the dark lines between columns, with their width and place", () => {
    const rgb = picture(
      GREEN,
      [1, 2, 3, 4, 5].map((k) => ({
        colour: [0, 40, 8] as [number, number, number],
        inside: (x: number) => x === Math.round((k * W) / 6),
      })),
    );
    const [vertical, ...rest] = thinLines(grayOf(rgb), W, H);
    expect(rest).toEqual([]);
    expect(vertical?.direction).toBe("vertical");
    expect(vertical?.at).toHaveLength(5);
    expect(vertical?.at[0]).toBeCloseTo(1 / 6, 1);
    expect(vertical?.widthPx).toBe(1);
  });

  it("finds a horizontal line, and nothing in a flat picture or in a wide bar", () => {
    const row = picture(GREEN, [{ colour: [0, 40, 8], inside: (_x, y) => y === 50 || y === 51 }]);
    expect(thinLines(grayOf(row), W, H).map((l) => l.direction)).toEqual(["horizontal"]);
    expect(thinLines(grayOf(picture(GREEN, [])), W, H)).toEqual([]);
    const bar = picture(GREEN, [{ colour: [0, 40, 8], inside: (x) => x >= 70 && x < 90 }]);
    expect(thinLines(grayOf(bar), W, H)).toEqual([]);
  });
});
