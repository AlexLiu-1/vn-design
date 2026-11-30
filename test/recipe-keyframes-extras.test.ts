import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const facts = { projectId: "p", items: { shots: ["a", "b"] } };
const run = (block: Record<string, unknown>) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [{ block: "keyframes", ref: "shots", ...block }] } },
      } as unknown as BuildRecipe,
      inputs: {},
      facts,
    },
    "rough",
  );
const frames = (...f: Record<string, unknown>[]) => run({ frames: f });
const sent = (...f: Record<string, unknown>[]) => {
  const out = frames(...f).steps[0]?.args.keyframes as Record<string, unknown>[] | undefined;
  return out?.[0];
};

describe("keyframes extras: picture values", () => {
  it("adjust sliders and hsl at a time, under VN's names", () => {
    expect(sent({ at: 0, adjust: { brightness: 10, noise_reduction: 20, hsl: { red: { hue: 5 } } } })).toMatchObject({
      atSec: 0,
      adjust: { brightness: 10, noiseReduction: 20, hsl: { red: { hue: 5 } } },
    });
  });

  it("adjust refuses an unknown slider, a value out of range and an empty object", () => {
    expect(() => frames({ at: 0, adjust: { glow: 1 } })).toThrow("keyframes.frames[0].adjust.glow: unknown field");
    expect(() => frames({ at: 0, adjust: { highlight: -1 } })).toThrow(
      "keyframes.frames[0].adjust.highlight: must be a number from 0 to 100",
    );
    expect(() => frames({ at: 0, adjust: {} })).toThrow("keyframes.frames[0].adjust: give at least one slider");
    expect(() => frames({ at: 0, adjust: { hsl: { pink: { hue: 1 } } } })).toThrow(
      "keyframes.frames[0].adjust.hsl.pink: unknown hue",
    );
  });

  it("filter intensity", () => {
    expect(sent({ at: 0, filter_intensity: 0.4 })).toMatchObject({ filterIntensity: 0.4 });
    expect(() => frames({ at: 0, filter_intensity: 2 })).toThrow(
      "keyframes.frames[0].filter_intensity: must be a number from 0 to 1",
    );
  });

  it("blur strength and centre", () => {
    expect(sent({ at: 0, blur: { strength: 30, x: 0.2, y: 0.8 } })).toMatchObject({
      blur: { strength: 30, x: 0.2, y: 0.8 },
    });
    expect(() => frames({ at: 0, blur: { strength: 101 } })).toThrow(
      "keyframes.frames[0].blur.strength: must be a number from 0 to 100",
    );
    expect(() => frames({ at: 0, blur: {} })).toThrow("keyframes.frames[0].blur: give at least one of strength, x, y");
    expect(() => frames({ at: 0, blur: { type: "gaussian" } })).toThrow("keyframes.frames[0].blur.type: unknown field");
  });

  it("border width and colour", () => {
    expect(sent({ at: 0, border: { width: 0, color: "#FF000080" } })).toMatchObject({
      border: { width: 0, color: "#FF000080" },
    });
    expect(() => frames({ at: 0, border: { color: "red" } })).toThrow(
      "keyframes.frames[0].border.color: must be #RRGGBB or #RRGGBBAA",
    );
    expect(() => frames({ at: 0, border: { width: 51 } })).toThrow(
      "keyframes.frames[0].border.width: must be a number from 0 to 50",
    );
    expect(() => frames({ at: 0, border: {} })).toThrow(
      "keyframes.frames[0].border: give at least one of width, color",
    );
  });
});

describe("keyframes extras: mask", () => {
  it("moves the clip's mask", () => {
    expect(sent({ at: 0, mask: { x: 0.2, y: 0.3, size: 0.5, feather: 10, rotation: 45 } })).toMatchObject({
      mask: { x: 0.2, y: 0.3, size: 0.5, feather: 10, rotation: 45 },
    });
    expect(sent({ at: 0, mask: { width: 1, height: 0.5, corner_radius: 20 } })).toMatchObject({
      mask: { width: 1, height: 0.5, cornerRadius: 20 },
    });
  });

  it("a custom outline moves with points, not with place and size", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0.5, y: 1 },
    ];
    expect(sent({ at: 0, mask: { points, feather: 5 } })).toMatchObject({ mask: { points, feather: 5 } });
    expect(() => frames({ at: 0, mask: { points, size: 1 } })).toThrow(
      "keyframes.frames[0].mask.size: not used with points",
    );
    expect(() => frames({ at: 0, mask: { points: points.slice(0, 2) } })).toThrow(
      "keyframes.frames[0].mask.points: needs 3 to 64 points",
    );
  });

  it("ranges and unknown fields", () => {
    expect(() => frames({ at: 0, mask: { x: 2 } })).toThrow(
      "keyframes.frames[0].mask.x: must be a number from -0.5 to 1.5",
    );
    expect(() => frames({ at: 0, mask: { size: 3 } })).toThrow(
      "keyframes.frames[0].mask.size: must be a number from 0 to 2",
    );
    expect(() => frames({ at: 0, mask: { shape: "circle" } })).toThrow("keyframes.frames[0].mask.shape: unknown field");
    expect(() => frames({ at: 0, mask: {} })).toThrow("keyframes.frames[0].mask: give at least one value");
  });

  it("a mask cannot go with x, y or scale keyframes", () => {
    expect(() => frames({ at: 0, mask: { size: 1 } }, { at: 1, scale: 2 })).toThrow(
      "keyframes: mask cannot go with x, y or scale",
    );
    expect(() => frames({ at: 0, x: 0.4, mask: { size: 1 } })).toThrow("keyframes: mask cannot go with x, y or scale");
  });
});

describe("keyframes extras: text look", () => {
  it("colour, stroke, background, shadow and spacing", () => {
    expect(
      sent({
        at: 0,
        color: "#FFFFFF",
        stroke_color: "#000000",
        stroke_width: 4,
        background_color: "#00000080",
        shadow_color: "#11111180",
        shadow_blur: 20,
        letter_spacing: 5,
        line_spacing: 10,
      }),
    ).toMatchObject({
      color: "#FFFFFF",
      strokeColor: "#000000",
      strokeWidth: 4,
      backgroundColor: "#00000080",
      shadowColor: "#11111180",
      shadowBlur: 20,
      letterSpacing: 5,
      lineSpacing: 10,
    });
  });

  it("checks colours, ranges and whole numbers", () => {
    expect(() => frames({ at: 0, color: "white" })).toThrow("keyframes.frames[0].color: must be #RRGGBB or #RRGGBBAA");
    expect(() => frames({ at: 0, stroke_width: 21 })).toThrow(
      "keyframes.frames[0].stroke_width: must be a number from 0 to 20",
    );
    expect(() => frames({ at: 0, shadow_blur: 1.5 })).toThrow(
      "keyframes.frames[0].shadow_blur: must be a whole number from 0 to 100",
    );
    expect(() => frames({ at: 0, letter_spacing: -11 })).toThrow(
      "keyframes.frames[0].letter_spacing: must be a whole number from -10 to 100",
    );
    expect(() => frames({ at: 0, line_spacing: 201 })).toThrow(
      "keyframes.frames[0].line_spacing: must be a whole number from -50 to 200",
    );
  });

  it("notes say what the clip needs first and that colours go in every keyframe", () => {
    const n = (f: Record<string, unknown>) => frames({ at: 0, ...f }).notes.join(" ");
    expect(n({ blur: { strength: 5 } })).toContain("already has a blur");
    expect(n({ mask: { size: 1 } })).toContain("already has a mask");
    expect(n({ filter_intensity: 0.5 })).toContain("already has a filter");
    expect(n({ stroke_color: "#000000" })).toContain("every keyframe");
  });
});

describe("keyframes extras: custom easing", () => {
  const curve = {
    points: [
      { x: 0.3, y: 0.1 },
      { x: 0.7, y: 0.9 },
    ],
  };

  it("draws a curve through up to 5 points", () => {
    const all = frames({ at: 0, opacity: 0 }, { at: 1, opacity: 1, easing: "custom", curve }).steps[0]?.args
      .keyframes as Record<string, unknown>[];
    expect(all[1]).toMatchObject({ easing: "custom", curve });
    expect(sent({ at: 0, opacity: 0, easing: "custom", curve: { points: [] } })).toMatchObject({ easing: "custom" });
  });

  it("custom needs a curve, and a curve needs custom", () => {
    expect(() => frames({ at: 0, opacity: 0 }, { at: 1, opacity: 1, easing: "custom" })).toThrow(
      "keyframes.frames[1].curve: easing custom needs a curve",
    );
    expect(() => frames({ at: 0, opacity: 0, easing: "ease", curve })).toThrow(
      "keyframes.frames[0].curve: only with easing custom",
    );
  });

  it("points: at most 5, in order, 0.01 apart and from the ends, y from -0.25 to 1.25", () => {
    const bad = (points: Record<string, unknown>[]) => () =>
      frames({ at: 0, opacity: 0, easing: "custom", curve: { points } });
    const p = (x: number, y = 0.5) => ({ x, y });
    expect(bad([p(0.1), p(0.2), p(0.3), p(0.4), p(0.5), p(0.6)])).toThrow("curve.points: at most 5 points");
    expect(bad([p(0.5), p(0.4)])).toThrow("curve.points[1].x: must be later than the point before");
    expect(bad([p(0.5), p(0.505)])).toThrow("curve.points[1].x: must be at least 0.01 after the point before");
    expect(bad([p(0.005)])).toThrow("curve.points[0].x: must be from 0.01 to 0.99");
    expect(bad([p(0.995)])).toThrow("curve.points[0].x: must be from 0.01 to 0.99");
    expect(bad([p(0.5, 1.3)])).toThrow("curve.points[0].y: must be a number from -0.25 to 1.25");
    expect(bad([{ x: 0.5 }])).toThrow("curve.points[0]: must be { x, y }");
  });
});

describe("review fixes", () => {
  it("mask outline points are checked like clip_mask's", () => {
    const tri = (p: Record<string, unknown>) => ({
      points: [p, { x: 1, y: 0 }, { x: 0.5, y: 1 }],
    });
    expect(() => frames({ at: 0, mask: tri({ x: 5, y: 0 }) })).toThrow(
      "keyframes.frames[0].mask.points[0].x: must be a number from -0.5 to 1.5",
    );
    expect(() => frames({ at: 0, mask: tri({ x: 0, y: 0, z: 1 }) })).toThrow(
      "keyframes.frames[0].mask.points[0].z: unknown field",
    );
  });

  it("a text look cannot go with picture effects in one block", () => {
    for (const other of [
      { adjust: { brightness: 10 } },
      { blur: { strength: 5 } },
      { border: { width: 2 } },
      { filter_intensity: 0.5 },
    ]) {
      expect(() => frames({ at: 0, color: "#FFFFFF", ...other })).toThrow(
        "keyframes: the text look cannot go with adjust, blur, border or filter_intensity",
      );
    }
    expect(() => frames({ at: 0, color: "#FFFFFF", opacity: 0.5, rotation: 5 })).not.toThrow();
  });

  it("notes: a masked clip refuses x, y and scale; only a points outline can be keyframed", () => {
    expect(frames({ at: 0, x: 0.3 }).notes.join(" ")).toContain("a clip that has a mask refuses x, y and scale");
    expect(frames({ at: 0, mask: { size: 1 } }).notes.join(" ")).toContain("only a plain outline of straight points");
  });
});
