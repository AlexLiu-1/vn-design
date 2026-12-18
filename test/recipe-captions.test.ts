import { describe, expect, it } from "vitest";
import { isMediaInput, type LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "subs", role: "captions", type: "subtitles", count: 2 }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const run = (blocks: Record<string, unknown>[], inputs: Record<string, unknown> = { subs: ["a.srt"] }) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: inputs as never, facts: { projectId: "p" } }, "rough");
const srt = (extra: Record<string, unknown> = {}) =>
  run([{ block: "captions_srt", as: "caps", srt_paths: { $input: "subs" }, ...extra }]);

describe("captions_srt", () => {
  it("imports the files with only the options given", () => {
    const out = srt();
    expect(out.steps.map((s) => s.tool)).toEqual(["import_srt"]);
    expect(out.steps[0]?.args).toEqual({ projectId: { $ref: "project" }, srtPaths: ["a.srt"] });
    expect(out.steps[0]?.saveAs).toBe("caps");
    expect(out.steps[0]?.revision).toBe(true);
  });

  it("passes the style and look to import_srt", () => {
    const args =
      srt({
        at: 0.5,
        caption_style: "yellow_fill",
        font_size: 36,
        color: "#FFFFFF",
        y: 0.8,
        alignment: "center",
        stroke_color: "#000000",
        stroke_width: 2,
        replace_existing: true,
      }).steps[0]?.args ?? {};
    expect(args).toMatchObject({
      atSec: 0.5,
      captionStyle: "yellow_fill",
      fontSize: 36,
      color: "#FFFFFF",
      y: 0.8,
      alignment: "center",
      strokeColor: "#000000",
      strokeWidth: 2,
      replaceExisting: true,
    });
  });

  it("a stroke width needs a stroke colour", () => {
    expect(() => srt({ stroke_width: 2 })).toThrow("captions_srt.stroke_width: needs stroke_color");
  });

  it("srt paths must come from an input", () => {
    const msgs = checkRecipe(pack, recipe([{ block: "captions_srt", as: "c", srt_paths: ["C:/x.srt"] }])).map(
      (p) => p.message,
    );
    expect(msgs).toEqual([
      "build.stages.rough[0] captions_srt.srt_paths: must be an $input or $asset reference (a pack names files only as $input or $asset)",
    ]);
  });

  it("a subtitles input is a file input", () => {
    expect(isMediaInput({ id: "s", role: "r", type: "subtitles" } as never)).toBe(true);
  });
});

describe("caption_style", () => {
  it("applies one of VN's caption styles to all captions", () => {
    const out = run([{ block: "caption_style", style: "active_word" }]);
    expect(out.steps[0]).toMatchObject({
      tool: "set_caption_style",
      args: { projectId: { $ref: "project" }, styleId: "active_word" },
      revision: true,
    });
  });

  it("takes the caption styles past the picker's first tiles (VN 0.7 lists 34)", () => {
    for (const style of ["word_bg_pink_gradient", "word_fade_glow", "typewriter_bg", "hollow_outline"]) {
      expect(run([{ block: "caption_style", style }]).steps[0]?.args).toMatchObject({ styleId: style });
      expect(srt({ caption_style: style }).steps[0]?.args).toMatchObject({ captionStyle: style });
    }
  });

  it("refuses a style VN does not have", () => {
    expect(() => run([{ block: "caption_style", style: "neon" }])).toThrow("caption_style.style: must be one of");
  });

  it("pack check accepts import then style", () => {
    const blocks = [
      { block: "captions_srt", as: "c", srt_paths: { $input: "subs" } },
      { block: "caption_style", style: "default" },
      { block: "preview", times: [0.5], checkpoint: "rough_cut" },
    ];
    expect(checkRecipe(pack, recipe(blocks)).map((p) => p.message)).toEqual([]);
  });
});
