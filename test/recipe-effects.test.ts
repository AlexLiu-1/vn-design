import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { spendsCredits } from "../src/sequence/invariants.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const facts = { projectId: "p", items: { shots: ["a", "b", "c"] } };
const run = (blocks: Record<string, unknown>[], f = facts) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: {}, facts: f }, "rough");
const one = (block: Record<string, unknown>) => run([{ ref: "shots", count: 3, ...block }]);
const ref = (index: number) => ({ $ref: "shots", index });

describe("transitions", () => {
  it("sets the transition leaving every clip but the last", () => {
    const out = one({ block: "transitions", type: "dissolve", duration: 0.5 });
    expect(out.steps.map((s) => s.tool)).toEqual(["set_transition", "set_transition"]);
    expect(out.steps[1]).toMatchObject({
      args: { projectId: { $ref: "project" }, itemId: ref(1), type: "dissolve", durationSec: 0.5 },
      targets: [ref(1)],
      revision: true,
      quote: false,
    });
  });

  it("leaves the duration out when not given", () => {
    expect("durationSec" in (one({ block: "transitions", type: "fade-black" }).steps[0]?.args ?? {})).toBe(false);
  });

  it("needs two clips, a plain name and no AI style", () => {
    expect(() =>
      run([{ block: "transitions", ref: "shots", count: 1, type: "dissolve" }], { ...facts, items: { shots: ["a"] } }),
    ).toThrow("transitions.count: needs at least 2 clips");
    // A pack whose clips may be one asks for allow_single: nothing is set, and the note says why.
    const single = run([{ block: "transitions", ref: "shots", count: 1, type: "dissolve", allow_single: true }], {
      ...facts,
      items: { shots: ["a"] },
    });
    expect(single.steps).toEqual([]);
    expect(single.notes.join(" ")).toContain("one clip");
    expect(() => one({ block: "transitions", type: "Dissolve!" })).toThrow(
      "transitions.type: must be a transition name like dissolve",
    );
    expect(() => one({ block: "transitions", type: "ai:custom" })).toThrow(
      "transitions.only: AI transitions cost credits for each clip",
    );
  });

  it("needs as many recorded ids as clips", () => {
    expect(() => run([{ block: "transitions", ref: "shots", count: 4, type: "dissolve" }])).toThrow(
      "facts.items.shots with 4 ids is required for stage rough",
    );
  });
});

describe("clip_zoom", () => {
  it("sets the zoom on every clip", () => {
    const out = one({ block: "clip_zoom", zoom: "zoom-in" });
    expect(out.steps.map((s) => s.tool)).toEqual(["set_clip_zoom", "set_clip_zoom", "set_clip_zoom"]);
    expect(out.steps[2]?.args).toEqual({ projectId: { $ref: "project" }, itemId: ref(2), zoom: "zoom-in" });
  });

  it("refuses a zoom VN does not have", () => {
    expect(() => one({ block: "clip_zoom", zoom: "spin" })).toThrow("clip_zoom.zoom: must be one of");
  });
});

describe("clip_speed", () => {
  it("sets a constant speed or a preset curve", () => {
    expect(one({ block: "clip_speed", speed: 2 }).steps[0]?.args).toMatchObject({ itemId: ref(0), speed: 2 });
    expect(one({ block: "clip_speed", curve: "montage" }).steps[0]?.args).toMatchObject({ curve: "montage" });
  });

  it("needs exactly one of speed and curve", () => {
    expect(() => one({ block: "clip_speed" })).toThrow("clip_speed: give speed, curve or curve_points");
    expect(() => one({ block: "clip_speed", speed: 2, curve: "montage" })).toThrow(
      "clip_speed: give only one of speed, curve, curve_points",
    );
  });

  it("says when a speed is not on the scale VN on Windows offers", () => {
    const notes = (speed: number) => one({ block: "clip_speed", speed }).notes.join(" ");
    for (const on of [0.1, 0.3, 0.5, 1.5, 2.2, 4.9, 5, 6, 10, 20, 50, 100])
      expect(notes(on)).not.toContain("not on VN's speed scale");
    for (const off of [0.25, 5.5, 7.5, 10.5, 15, 25]) expect(notes(off)).toContain("not on VN's speed scale");
  });

  it("names the block in the note about a speed off the scale", () => {
    expect(one({ block: "clip_speed", speed: 0.25 }).notes.join(" ")).toContain(
      "build.stages.rough[0] clip_speed.speed 0.25 is not on VN's speed scale",
    );
  });

  it("warns that later clips move with a speed change", () => {
    expect(one({ block: "clip_speed", speed: 2 }).notes.join(" ")).toContain("later clips move");
  });

  it("keeps speed inside VN's range", () => {
    expect(() => one({ block: "clip_speed", speed: 0 })).toThrow("clip_speed.speed: must be a number from 0.1 to 100");
  });
});

describe("clip_fx", () => {
  it("gives every clip the effect with its start and length", () => {
    const out = one({ block: "clip_fx", fx_id: "fx_glitch", start: 0.2, duration: 1 });
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref(0),
      fxId: "fx_glitch",
      startSec: 0.2,
      durationSec: 1,
    });
  });

  it("skips when no effect is chosen yet", () => {
    const out = one({ block: "clip_fx", fx_id: null });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No effect preset");
  });
});

describe("background", () => {
  const bg = (b: Record<string, unknown>) => run([{ block: "background", ...b }]).steps[0]?.args;

  it("sets a colour, a preset gradient or a blur on the main track", () => {
    expect(bg({ type: "color", color: "#112233" })).toEqual({
      projectId: { $ref: "project" },
      type: "color",
      color: "#112233",
    });
    expect(bg({ type: "gradient", gradient_preset: 3 })).toMatchObject({ type: "gradient", gradientPreset: 3 });
    expect(bg({ type: "blur", blur: 40 })).toMatchObject({ type: "blur", blur: 40 });
  });

  it("refuses an argument its type does not use", () => {
    expect(() => bg({ type: "blur", color: "#FF0000" })).toThrow("background.color: not used by type blur");
    expect(() => bg({ type: "color", color: "#FF0000", blur: 10 })).toThrow("background.blur: not used by type color");
    expect(() => bg({ type: "gradient", gradient_preset: 2, color: "#FF0000" })).toThrow(
      "background.color: not used by type gradient",
    );
  });

  it("needs the field of its type", () => {
    expect(() => bg({ type: "color" })).toThrow("background.color: needed for type color");
    expect(() => bg({ type: "gradient" })).toThrow("background: give gradient_preset or gradient_colors");
    expect(() => bg({ type: "pattern" })).toThrow("background.type: must be one of color, gradient, blur, image");
  });
});

describe("credits", () => {
  it("only AI transitions spend credits", () => {
    expect(spendsCredits("set_transition", { type: "dissolve" })).toBe(false);
    expect(spendsCredits("set_transition", { type: "ai:custom" })).toBe(true);
    expect(spendsCredits("generate_tts", {})).toBe(true);
    expect(spendsCredits("add_text", {})).toBe(false);
  });

  it("a recipe with these blocks passes pack check", () => {
    const withShots = {
      ...pack,
      inputs: [{ id: "photos", role: "photo", type: "image", count: 3 }],
    } as unknown as LoadedPack;
    const r = {
      name: "demo",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [{ block: "media_clips", as: "shots", paths: { $input: "photos" } }],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "transitions", ref: "shots", count: 2, type: "dissolve" },
            { block: "clip_zoom", ref: "shots", count: 2, zoom: "zoom-in" },
            { block: "background", type: "blur" },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    expect(checkRecipe(withShots, r).map((p) => p.message)).toEqual([]);
  });
});
