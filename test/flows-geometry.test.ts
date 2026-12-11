import { describe, expect, it } from "vitest";
import { pickBeats } from "../src/flows/beats.js";
import { gridCells, revealOrder } from "../src/flows/geometry.js";

describe("gridCells", () => {
  it("frames tile the canvas", () => {
    const cells = gridCells({ rows: 3, cols: 3, image: { width: 1080, height: 1920 }, aspect: "9:16" });
    expect(cells).toHaveLength(9);
    expect(cells[0]).toEqual({
      index: 0,
      row: 0,
      col: 0,
      frame: { x: 0, y: 0, width: 0.3333, height: 0.3333 },
      crop: { x: 0, y: 0, width: 0.3333, height: 0.3333 },
    });
    expect(cells[5]?.frame).toEqual({ x: 0.6667, y: 0.3333, width: 0.3333, height: 0.3333 });
    expect(cells[8]?.crop).toEqual({ x: 0.6667, y: 0.6667, width: 0.3333, height: 0.3333 });
  });

  it("crops a centered canvas-aspect region of a wide image", () => {
    // 4000x3000 is 4:3; a 9:16 region of it is 1687.5 wide = 0.4219 of the width, starting at 0.2891.
    const cells = gridCells({ rows: 3, cols: 3, image: { width: 4000, height: 3000 }, aspect: "9:16" });
    expect(cells[0]?.crop).toEqual({ x: 0.2891, y: 0, width: 0.1406, height: 0.3333 });
    expect(cells[2]?.crop).toEqual({ x: 0.5703, y: 0, width: 0.1406, height: 0.3333 });
  });

  it("crops a centered canvas-aspect region of a tall image", () => {
    // 1000x4000 is 1:4; a 9:16 region is 1777.8 tall = 0.4444 of the height, starting at 0.2778.
    const cells = gridCells({ rows: 2, cols: 2, image: { width: 1000, height: 4000 }, aspect: "9:16" });
    expect(cells[0]?.crop).toEqual({ x: 0, y: 0.2778, width: 0.5, height: 0.2222 });
    expect(cells[3]?.crop).toEqual({ x: 0.5, y: 0.5, width: 0.5, height: 0.2222 });
  });
});

describe("revealOrder", () => {
  it("row-major and column-major", () => {
    expect(revealOrder(2, 3, "row-major")).toEqual([0, 1, 2, 3, 4, 5]);
    expect(revealOrder(2, 3, "column-major")).toEqual([0, 3, 1, 4, 2, 5]);
  });

  it("spiral order 3x3 = 0,1,2,5,8,7,6,3,4", () => {
    expect(revealOrder(3, 3, "spiral")).toEqual([0, 1, 2, 5, 8, 7, 6, 3, 4]);
  });
});

describe("pickBeats", () => {
  const base = { count: 3, startSec: 1, endSec: 10, minGapSec: 0.4, fallbackIntervalSec: 0.5 };

  it("picks beats respecting min gap", () => {
    expect(pickBeats({ ...base, beatsSec: [1, 1.2, 1.5, 1.6, 2.1, 3] })).toEqual({
      times: [1, 1.5, 2.1],
      source: "beats",
    });
  });

  it("ignores beats before intro", () => {
    expect(pickBeats({ ...base, beatsSec: [0.2, 0.5, 1.1, 2, 3] })).toEqual({ times: [1.1, 2, 3], source: "beats" });
  });

  it("falls back to fixed interval when beats run out", () => {
    expect(pickBeats({ ...base, beatsSec: [1, 1.1, 1.2] })).toEqual({ times: [1, 1.5, 2], source: "interval" });
    expect(pickBeats({ ...base, beatsSec: undefined })).toEqual({ times: [1, 1.5, 2], source: "interval" });
  });

  it("drops beats past the end", () => {
    expect(pickBeats({ ...base, endSec: 2.5, beatsSec: [1, 2, 3, 4] })).toEqual({
      times: [1, 1.5, 2],
      source: "interval",
    });
  });
});
