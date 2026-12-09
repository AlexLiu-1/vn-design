import { describe, expect, it } from "vitest";
import { blurFit, flashFit, zoomFit } from "../src/video/moves.js";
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
    expect(vnAdvice({ kind: "flash" })).toMatchObject({ support: "effect", tool: "set_clip_fx", id: "flash_white" });
    expect(vnAdvice({ kind: "zoom", direction: "zoom_in" })).toMatchObject({
      support: "effect",
      tool: "set_keyframes",
    });
    expect(vnAdvice({ kind: "blur" })).toMatchObject({ support: "effect", tool: "set_clip_appearance" });
  });
});
