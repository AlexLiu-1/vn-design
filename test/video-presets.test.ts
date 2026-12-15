import { describe, expect, it } from "vitest";
import { maskFeatures } from "../src/video/mask-features.js";
import { matchPresets } from "../src/video/presets.js";
import type { Picture } from "../src/video/transitions.js";
import { vnAdvice } from "../src/video/vn-map.js";

const W = 96;
const H = 144;
const A: Picture = { width: W, height: H, gray: Float32Array.from({ length: W * H }, (_, i) => 40 + ((i * 7) % 13)) };
const B: Picture = { width: W, height: H, gray: Float32Array.from({ length: W * H }, (_, i) => 200 - ((i * 5) % 11)) };

/** In-between frames of a transition from the share of the new picture at each point (x, y in 0..1) and time t in (0, 1). */
function frames(amount: (x: number, y: number, t: number) => number, n = 12): Picture[] {
  return Array.from({ length: n }, (_, k) => {
    const t = (k + 1) / (n + 1);
    const gray = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const a = amount(x / W, y / H, t);
        gray[y * W + x] = (A.gray[y * W + x] as number) * (1 - a) + (B.gray[y * W + x] as number) * a;
      }
    }
    return { width: W, height: H, gray };
  });
}

const onset = (v: number): number => (v > 0 ? 1 : 0);
const tops = (mids: Picture[]): string[] => {
  const f = maskFeatures(A, B, mids);
  return f ? matchPresets(f).map((m) => m.type) : [];
};

describe("matchPresets, from the descriptions of VN's masks", () => {
  const cases: [string, string, (x: number, y: number, t: number) => number][] = [
    [
      "circle-1",
      "a round opening with scalloped edges growing from the top centre",
      (x, y, t) =>
        onset(t * 1.6 - Math.hypot(x - 0.5, (y - 0.05) * 1.5) + 0.06 * Math.sin(Math.atan2(y - 0.05, x - 0.5) * 14)),
    ],
    [
      "square-2",
      "diamonds expanding at the centre",
      (x, y, t) => onset(t * 1.4 - Math.abs(x - 0.5) - Math.abs(y - 0.5) * 0.7),
    ],
    [
      "ink-1",
      "ink blots spreading from the lower middle",
      (x, y, t) => onset(t * 1.8 - Math.hypot(x - 0.5, (y - 0.8) * 1.2) + 0.12 * Math.sin(x * 30) * Math.cos(y * 25)),
    ],
    ["line-1", "a band sweeping from left to right", (x, _y, t) => onset(t * 1.1 - x)],
    ["sea", "an edge moving down from the top", (x, y, t) => onset(t * 1.2 - y + 0.04 * Math.sin(x * 14))],
    ["square-1", "a pattern sweeping diagonally from the upper left", (x, y, t) => onset(t * 2.1 - x - y)],
    [
      "ink-2",
      "shapes spreading upward from the bottom",
      (x, y, t) => onset(t * 1.3 - (1 - y) + 0.09 * Math.sin(x * 22 + y * 9)),
    ],
    [
      "paint-1",
      "strokes from the bottom right to the top left",
      (x, y, t) => onset(t * 2.2 - (1 - x) - (1 - y) + 0.1 * Math.sin(x * 25 + y * 11)),
    ],
    [
      "line-3",
      "two sections expanding in opposite directions",
      (x, y, t) => (y < 0.5 ? onset(t * 1.1 - x) : onset(t * 1.1 - (1 - x))),
    ],
    [
      "line-2",
      "vertical bars of different widths that widen",
      (x, _y, t) => onset(t * 1.2 - Math.abs(Math.sin(x * 20)) * 0.9),
    ],
  ];
  for (const [type, what, fn] of cases) {
    it(`offers ${type} for ${what}`, () => {
      expect(tops(frames(fn))).toContain(type);
    });
  }

  it("offers blink for a picture that goes through black", () => {
    const mids = frames((_x, _y, t) => (t < 0.5 ? 0 : 1)).map((m, i, all) => ({
      ...m,
      gray: Float32Array.from(m.gray, (v) => v * (1 - Math.sin((Math.PI * (i + 1)) / (all.length + 1)) * 0.95)),
    }));
    expect(tops(mids)).toContain("blink");
  });

  it("offers floodlight for a glow that fills the frame at the cut", () => {
    const mids = frames((_x, _y, t) => (t < 0.5 ? 0 : 1)).map((m, i, all) => ({
      ...m,
      gray: Float32Array.from(m.gray, (v) => Math.min(255, v + Math.sin((Math.PI * (i + 1)) / (all.length + 1)) * 150)),
    }));
    expect(tops(mids)).toContain("floodlight");
  });

  it("offers pixelate for blocks that get coarser and then resolve", () => {
    const blocks = (size: number, share: number): Picture => {
      const gray = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const bx = Math.floor(x / size) * size;
          const by = Math.floor(y / size) * size;
          const i = Math.min(H - 1, by + Math.floor(size / 2)) * W + Math.min(W - 1, bx + Math.floor(size / 2));
          gray[y * W + x] = (A.gray[i] as number) * (1 - share) + (B.gray[i] as number) * share;
        }
      }
      return { width: W, height: H, gray };
    };
    expect(tops([blocks(8, 0.2), blocks(16, 0.4), blocks(24, 0.6), blocks(16, 0.8)])).toContain("pixelate");
  });

  it("offers nothing for frames with too little change or too few frames", () => {
    expect(
      maskFeatures(
        A,
        A,
        frames(() => 0),
      ),
    ).toBeNull();
    expect(
      maskFeatures(
        A,
        B,
        frames(() => 0.5, 2),
      ),
    ).toBeNull();
  });
});

describe("candidates in VN's terms", () => {
  it("names the best candidate and its neighbours, with the AI way out", () => {
    const a = vnAdvice({
      kind: "mask",
      vnMatches: [
        { type: "ink-1", distance: 0.8 },
        { type: "ink-2", distance: 1.1 },
      ],
    });
    expect(a).toMatchObject({
      support: "candidates",
      tool: "set_transition",
      types: ["ink-1", "ink-2"],
      ai: ["ai:custom"],
    });
    const w = vnAdvice({ kind: "wipe", presets: [{ type: "square-1", score: 0.9 }] }, 2);
    expect(w).toMatchObject({ support: "unsupported", candidates: ["square-1"] });
  });
});
