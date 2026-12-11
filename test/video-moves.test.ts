import { describe, expect, it } from "vitest";
import { blurFit, flashFit, glitchFit, spinFit, whipFit, zoomFit } from "../src/video/moves.js";
import { describeTransition, type Picture } from "../src/video/transitions.js";
import { vnAdvice } from "../src/video/vn-map.js";

const W = 96;
const H = 96;

/** A picture with texture everywhere, from a function of position; different seeds give different pictures. */
const textured = (seed: number, scale = 1): Picture => {
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = Math.round((x - W / 2) / scale + W / 2);
      const v = Math.round((y - H / 2) / scale + H / 2);
      gray[y * W + x] =
        90 +
        80 * Math.sin(u * (0.4 + seed * 0.07) + seed) * Math.cos(v * (0.35 + seed * 0.05) - seed) +
        ((u * 7 + v * 13 + seed * 31) % 17) * 3;
    }
  }
  return { width: W, height: H, gray };
};
const flat = (v: number): Picture => ({ width: W, height: H, gray: new Float32Array(W * H).fill(v) });
const blend = (p: Picture, q: Picture, t: number): Picture => ({
  width: W,
  height: H,
  gray: Float32Array.from(p.gray, (v, i) => v * (1 - t) + (q.gray[i] as number) * t),
});

describe("flashFit", () => {
  it("sees a burst of light that comes back down", () => {
    const a = textured(1);
    const b = textured(2);
    const mids = [
      blend(a, flat(255), 0.5),
      blend(a, flat(255), 0.9),
      blend(b, flat(255), 0.9),
      blend(b, flat(255), 0.5),
    ];
    expect(flashFit(a, b, mids)).toBeGreaterThan(0.5);
  });

  it("does not take a plain dissolve or a bright picture for a flash", () => {
    const a = textured(1);
    const b = textured(2);
    expect(flashFit(a, b, [blend(a, b, 0.3), blend(a, b, 0.6)])).toBe(0);
    expect(flashFit(flat(230), flat(230), [flat(235), flat(240)])).toBe(0);
  });
});

describe("zoomFit", () => {
  it("reads the old picture growing, and the new one settling from larger", () => {
    const a = textured(1);
    const b = textured(2);
    const growing = [1.2, 1.4, 1.6, 1.8].map((s) => textured(1, s));
    const zin = zoomFit(a, b, growing);
    expect(zin?.direction).toBe("zoom_in");
    const settling = [1.8, 1.5, 1.3, 1.15].map((s) => textured(2, s));
    expect(zoomFit(a, b, settling)?.direction).toBe("zoom_out");
  });

  it("says nothing about a dissolve or a different picture", () => {
    const a = textured(1);
    const b = textured(2);
    expect(zoomFit(a, b, [blend(a, b, 0.25), blend(a, b, 0.5), blend(a, b, 0.75)])).toBeNull();
    expect(zoomFit(a, b, [textured(5), textured(6)])).toBeNull();
  });
});

describe("blurFit", () => {
  it("sees frames that lose their detail but are not flat", () => {
    const a = textured(1);
    const b = textured(2);
    const soft = (p: Picture): Picture => blend(p, flat(110), 0.8);
    expect(blurFit(a, b, [soft(a), soft(b)])).toBeGreaterThan(0.4);
  });

  it("says nothing about a dissolve", () => {
    const a = textured(1);
    const b = textured(2);
    expect(blurFit(a, b, [blend(a, b, 0.4), blend(a, b, 0.6)])).toBe(0);
  });
});

describe("these kinds in the cascade and in VN's terms", () => {
  it("describes a zoom and a flash, and maps them to effects", () => {
    const a = textured(1);
    const b = textured(2);
    const z = describeTransition(
      a,
      b,
      [1.2, 1.4, 1.6, 1.8].map((s) => textured(1, s)),
    );
    expect(z).toMatchObject({ kind: "zoom", direction: "zoom_in" });
    const f = describeTransition(a, b, [
      blend(a, flat(255), 0.5),
      blend(a, flat(255), 0.75),
      blend(b, flat(255), 0.75),
      blend(b, flat(255), 0.5),
    ]);
    expect(f.kind).toBe("flash");
    // VN's own transitions, by their catalog names
    expect(vnAdvice({ kind: "flash" })).toMatchObject({ support: "supported", type: "fade-white" });
    expect(vnAdvice({ kind: "zoom", direction: "zoom_in" })).toMatchObject({ support: "supported", type: "zoom-blur" });
    expect(vnAdvice({ kind: "zoom", direction: "zoom_out" })).toMatchObject({ type: "zoom-blur-reverse" });
    expect(vnAdvice({ kind: "blur" })).toMatchObject({ type: "blur" });
    expect(vnAdvice({ kind: "glitch" })).toMatchObject({ type: "glitch" });
    expect(vnAdvice({ kind: "whip", from: "top-left" })).toMatchObject({ type: "shake-top-left" });
    expect(vnAdvice({ kind: "whip", from: "left" })).toMatchObject({ type: "shake-left" });
    expect(vnAdvice({ kind: "spin", turn: 120, grows: true })).toMatchObject({ type: "rotate-blur" });
    expect(vnAdvice({ kind: "spin", turn: -120, grows: true })).toMatchObject({ type: "rotate-blur-reverse" });
    expect(vnAdvice({ kind: "spin", turn: -40, grows: false })).toMatchObject({ type: "rotate-zoom" });
    expect(vnAdvice({ kind: "whip" })).toMatchObject({ support: "unsupported", ai: ["ai:custom"] });
  });
});

/** The texture seen through a turn: the same mapping `turned` uses, so that the angle read back is the angle put in. */
const spun = (seed: number, deg: number, scale = 1): Picture => {
  const base = textured(seed);
  const r = (deg * Math.PI) / 180;
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x - W / 2) / scale;
      const v = (y - H / 2) / scale;
      const sx = Math.round(W / 2 + u * Math.cos(r) + v * Math.sin(r));
      const sy = Math.round(H / 2 - u * Math.sin(r) + v * Math.cos(r));
      gray[y * W + x] = sx >= 0 && sy >= 0 && sx < W && sy < H ? (base.gray[sy * W + sx] as number) : 0;
    }
  }
  return { width: W, height: H, gray };
};

const smeared = (p: Picture, dx: number, wide: number): Picture => {
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -wide; k <= wide; k++) s += p.gray[y * W + Math.min(W - 1, Math.max(0, x - dx + k))] as number;
      gray[y * W + x] = s / (2 * wide + 1);
    }
  }
  return { width: W, height: H, gray };
};

describe("spinFit", () => {
  it("reads a turn and its direction", () => {
    const a = textured(1);
    const b = textured(2);
    const r = spinFit(
      a,
      b,
      [30, 60, 90, 120].map((d) => spun(1, d)),
    );
    expect(r?.turn).toBeGreaterThan(90);
    const l = spinFit(
      a,
      b,
      [-30, -60, -90, -120].map((d) => spun(1, d)),
    );
    expect(l?.turn).toBeLessThan(-90);
  });

  it("says nothing about a dissolve or frames that turn both ways", () => {
    const a = textured(1);
    const b = textured(2);
    expect(spinFit(a, b, [blend(a, b, 0.3), blend(a, b, 0.6)])).toBeNull();
    expect(spinFit(a, b, [spun(1, 45), spun(1, -45)])).toBeNull();
  });
});

describe("whipFit", () => {
  // horizontal and vertical structure that are independent of each other, as in a real picture: smearing along x must leave the detail along y
  const separable = (seed: number): Picture => {
    const gray = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        gray[y * W + x] =
          110 +
          40 * Math.sin(x * (0.5 + seed * 0.06) + seed) +
          40 * Math.sin(x * 0.11 + seed) +
          ((x * x * 3 + seed * 7) % 13) * 2 +
          40 * Math.cos(y * (0.42 + seed * 0.05) + seed * 2) +
          ((y * y * 5 + seed) % 11) * 2;
    return { width: W, height: H, gray };
  };

  it("reads frames smeared along x as a whip, from the side the content travels away from", () => {
    const a = separable(1);
    const b = separable(2);
    const mids = [smeared(a, 12, 8), smeared(a, 30, 12), smeared(b, -30, 12), smeared(b, -12, 8)];
    expect(whipFit(a, b, mids)?.from).toBe("left");
    // the first frame has barely moved and is smeared too far to match: the other frames still give the direction
    expect(whipFit(a, b, [smeared(a, 1, 10), smeared(a, 30, 12), smeared(b, -30, 12), smeared(b, -12, 8)])?.from).toBe(
      "left",
    );
    // the other way: the content travels left, so the new picture comes from the right
    const back = [smeared(a, -12, 8), smeared(a, -30, 12), smeared(b, 30, 12), smeared(b, 12, 8)];
    expect(whipFit(a, b, back)?.from).toBe("right");
  });

  it("says nothing about a dissolve", () => {
    const a = textured(1);
    const b = textured(2);
    expect(whipFit(a, b, [blend(a, b, 0.3), blend(a, b, 0.6)])).toBeNull();
  });
});

describe("glitchFit", () => {
  const rowsShifted = (p: Picture, seed: number): Picture => {
    const gray = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const s = Math.round(Math.sin(y * 1.7 + seed * 3.1) * 8);
      for (let x = 0; x < W; x++) gray[y * W + x] = p.gray[y * W + Math.min(W - 1, Math.max(0, x - s))] as number;
    }
    return { width: W, height: H, gray };
  };

  it("sees rows shifted sideways by different amounts", () => {
    const a = textured(1);
    const b = textured(2);
    expect(glitchFit(a, b, [rowsShifted(a, 1), rowsShifted(a, 2), rowsShifted(b, 3)])).toBeGreaterThan(0.4);
  });

  it("says nothing about a plain dissolve or a clean zoom", () => {
    const a = textured(1);
    const b = textured(2);
    expect(glitchFit(a, b, [blend(a, b, 0.3), blend(a, b, 0.6), blend(a, b, 0.8)])).toBe(0);
  });
});

describe("kinds that smear or turn a picture need pictures that differ", () => {
  it("does not read a glitch between two nearly equal pictures", () => {
    const a = textured(1);
    const b = blend(a, flat(110), 0.04);
    const gray = (seed: number): Picture => {
      const g = new Float32Array(W * H);
      for (let y = 0; y < H; y++) {
        const s = Math.round(Math.sin(y * 1.7 + seed * 3.1) * 8);
        for (let x = 0; x < W; x++) g[y * W + x] = a.gray[y * W + Math.min(W - 1, Math.max(0, x - s))] as number;
      }
      return { width: W, height: H, gray: g };
    };
    expect(describeTransition(a, b, [gray(1), gray(2), gray(3)]).kind).not.toBe("glitch");
    // between clearly different pictures the same frames are a glitch
    expect(describeTransition(a, textured(2), [gray(1), gray(2), gray(3)]).kind).toBe("glitch");
  });
});
