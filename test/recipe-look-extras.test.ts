import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "photos", role: "photos", type: "image", count: 2 }],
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
        stages: { rough: { requires: [], record: [], blocks: [{ ref: "shots", count: 2, ...block }] } },
      } as unknown as BuildRecipe,
      inputs: {},
      facts,
    },
    "rough",
  );
const look = (a: Record<string, unknown>) => run({ block: "clip_look", ...a });
const args = (a: Record<string, unknown>) => look(a).steps[0]?.args;

describe("clip_look extras: adjust", () => {
  it("takes every adjust slider under VN's names", () => {
    expect(args({ hue: 5, vibrance: -5, highlight: 10, shadow: 20, sharpness: 30, noise_reduction: 40 })).toMatchObject(
      { adjust: { hue: 5, vibrance: -5, highlight: 10, shadow: 20, sharpness: 30, noiseReduction: 40 } },
    );
  });

  it("keeps VN's ranges: -100 to 100 for hue and vibrance, 0 to 100 for the others", () => {
    expect(() => look({ hue: 101 })).toThrow("clip_look.hue: must be a number from -100 to 100");
    expect(() => look({ highlight: -1 })).toThrow("clip_look.highlight: must be a number from 0 to 100");
    expect(() => look({ noise_reduction: 101 })).toThrow("clip_look.noise_reduction: must be a number from 0 to 100");
  });

  it("hsl changes the values given per hue", () => {
    expect(args({ hsl: { red: { hue: 10 }, blue: { saturation: -20, lightness: 5 } } })).toMatchObject({
      adjust: { hsl: { red: { hue: 10 }, blue: { saturation: -20, lightness: 5 } } },
    });
  });

  it("hsl refuses an unknown hue, field or range, and an empty hue", () => {
    expect(() => look({ hsl: { pink: { hue: 1 } } })).toThrow("clip_look.hsl.pink: unknown hue");
    expect(() => look({ hsl: { red: { tint: 1 } } })).toThrow("clip_look.hsl.red.tint: unknown field");
    expect(() => look({ hsl: { red: { hue: 101 } } })).toThrow(
      "clip_look.hsl.red.hue: must be a number from -100 to 100",
    );
    expect(() => look({ hsl: { red: {} } })).toThrow(
      "clip_look.hsl.red: give at least one of hue, saturation, lightness",
    );
    expect(() => look({ hsl: {} })).toThrow("clip_look.hsl: give at least one hue");
  });
});

describe("clip_look extras: blur", () => {
  it("sets a blur type with a strength", () => {
    expect(args({ blur_type: "gaussian", blur_strength: 40 })).toMatchObject({
      blur: { type: "gaussian", strength: 40 },
    });
    expect(args({ blur_type: "none" })).toMatchObject({ blur: { type: "none" } });
  });

  it("a radial blur has a centre; the others do not", () => {
    expect(args({ blur_type: "radial", blur_x: 0.3, blur_y: 0.6 })).toMatchObject({
      blur: { type: "radial", x: 0.3, y: 0.6 },
    });
    expect(() => look({ blur_type: "gaussian", blur_x: 0.3 })).toThrow("clip_look.blur_x: only for blur_type radial");
  });

  it("strength and centre need a type; none takes neither", () => {
    expect(() => look({ blur_strength: 10 })).toThrow("clip_look.blur_strength: needs blur_type");
    expect(() => look({ blur_type: "none", blur_strength: 10 })).toThrow(
      "clip_look.blur_strength: not used with blur_type none",
    );
    expect(() => look({ blur_type: "x" })).toThrow("clip_look.blur_type: must be one of none, gaussian");
    expect(() => look({ blur_type: "gaussian", blur_strength: 101 })).toThrow(
      "clip_look.blur_strength: must be a number from 0 to 100",
    );
  });
});

describe("clip_look extras: overlay looks", () => {
  it("blend mode and chroma key", () => {
    expect(args({ blend_mode: "screen" })).toMatchObject({ blendMode: "screen" });
    expect(args({ chroma_color: "#00FF00", chroma_intensity: 30, chroma_spill: 60 })).toMatchObject({
      chromaKey: { color: "#00FF00", intensity: 30, spill: 60 },
    });
    expect(args({ chroma_color: "none" })).toMatchObject({ chromaKey: { color: "none" } });
  });

  it("refuses a blend mode VN does not have and a bad key colour", () => {
    expect(() => look({ blend_mode: "glow" })).toThrow("clip_look.blend_mode: must be one of none, darken");
    expect(() => look({ chroma_color: "green" })).toThrow("clip_look.chroma_color: must be #RRGGBB or none");
    expect(() => look({ chroma_intensity: 10 })).toThrow("clip_look.chroma_intensity: needs chroma_color");
  });
});

describe("clip_look extras: apply to all and colour blocks", () => {
  it("apply_to_all goes with a border, a blend mode or a filter only", () => {
    expect(args({ border_width: 4, apply_to_all: true })).toMatchObject({ applyToAll: true });
    expect(args({ blend_mode: "screen", apply_to_all: true })).toMatchObject({ applyToAll: true });
    expect(args({ filter_id: "film", apply_to_all: true })).toMatchObject({ applyToAll: true });
    expect("applyToAll" in (args({ border_width: 4, apply_to_all: false }) ?? {})).toBe(false);
    expect(() => look({ opacity: 0.5, apply_to_all: true })).toThrow(
      "clip_look.apply_to_all: goes with border_color, border_width, blend_mode or filter_id",
    );
    expect(() => look({ color: "red", border_width: 2, apply_to_all: true })).toThrow(
      "clip_look.color: not with apply_to_all",
    );
  });

  it("color changes a colour block, by VN's name or a hex colour", () => {
    expect(args({ color: "navy" })).toMatchObject({ color: "navy" });
    expect(args({ color: "#112233" })).toMatchObject({ color: "#112233" });
    expect(() => look({ color: "clear" })).toThrow("clip_look.color: must be a VN colour name");
    expect(() => look({ color: "pink" })).toThrow("clip_look.color: must be a VN colour name");
  });

  it("filter none removes the filter", () => {
    expect(args({ filter_id: "none" })).toMatchObject({ filter: { id: "none" } });
  });
});

describe("review fixes", () => {
  it("apply_to_all is sent once, on the first clip; the others get only what is left", () => {
    const only = look({ border_width: 4, apply_to_all: true }).steps;
    expect(only).toHaveLength(1);
    expect(only[0]?.args).toMatchObject({ applyToAll: true, border: { width: 4 } });
    const more = look({ border_width: 4, opacity: 0.5, apply_to_all: true }).steps;
    expect(more).toHaveLength(2);
    expect(more[1]?.args).toMatchObject({ opacity: 0.5 });
    expect("border" in (more[1]?.args ?? {})).toBe(false);
    expect("applyToAll" in (more[1]?.args ?? {})).toBe(false);
  });
});
