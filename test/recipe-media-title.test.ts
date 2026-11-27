import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "title", role: "title", type: "text" },
    { id: "photos", role: "photo", type: "image", count: 40 },
    { id: "clips", role: "clip", type: "video", count: 2 },
  ],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const run = (blocks: Record<string, unknown>[], inputs: Record<string, unknown>) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: inputs as never, facts: { projectId: "p" } }, "rough");
const msgs = (blocks: Record<string, unknown>[]) => checkRecipe(pack, recipe(blocks)).map((p) => p.message);

describe("media_clips", () => {
  it("adds pictures to the main track with a length and fit", () => {
    const out = run([{ block: "media_clips", as: "shots", paths: { $input: "photos" }, duration: 2, scale: "fit" }], {
      photos: ["a.png", "b.png"],
    });
    expect(out.steps.map((s) => s.tool)).toEqual(["add_clips"]);
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      clips: [
        { path: "a.png", durationSec: 2 },
        { path: "b.png", durationSec: 2 },
      ],
      scaleMode: "fit",
    });
    expect(out.steps[0]?.saveAs).toBe("shots");
  });

  it("splits more than 30 files into several calls that share one saveAs", () => {
    const photos = Array.from({ length: 35 }, (_, i) => `p${i}.png`);
    const out = run([{ block: "media_clips", as: "shots", paths: { $input: "photos" } }], { photos });
    expect(out.steps.map((s) => (s.args.clips as unknown[]).length)).toEqual([30, 5]);
    expect(out.steps.every((s) => s.saveAs === "shots")).toBe(true);
  });

  it("trims one video", () => {
    const out = run([{ block: "media_clips", as: "main", paths: { $input: "clips" }, trim_start: 1, trim_end: 4 }], {
      clips: ["v.mp4"],
    });
    expect(out.steps[0]?.args.clips).toEqual([{ path: "v.mp4", trimStartSec: 1, trimEndSec: 4 }]);
  });

  it("rejects a trim for several files, a trim with a duration, and an empty trim range", () => {
    expect(() =>
      run([{ block: "media_clips", as: "s", paths: { $input: "photos" }, trim_start: 1 }], { photos: ["a", "b"] }),
    ).toThrow("media_clips.trim_start: only for one file");
    expect(() =>
      run([{ block: "media_clips", as: "s", paths: { $input: "photos" }, duration: 2, trim_end: 1 }], {
        photos: ["a"],
      }),
    ).toThrow("media_clips: use duration or trim_start/trim_end, not both");
    expect(() =>
      run([{ block: "media_clips", as: "s", paths: { $input: "photos" }, trim_start: 3, trim_end: 3 }], {
        photos: ["a"],
      }),
    ).toThrow("media_clips.trim_end: must be after trim_start");
  });

  it("a trim end of 0 is refused, and a trim end alone must be after the start of the file", () => {
    const one = { clips: ["v.mp4"] };
    expect(() => run([{ block: "media_clips", as: "s", paths: { $input: "clips" }, trim_end: 0 }], one)).toThrow(
      "media_clips.trim_end: must be a positive number",
    );
    expect(() => run([{ block: "media_clips", as: "s", paths: { $input: "clips" }, trim_end: 2 }], one)).not.toThrow();
  });

  it("paths must come from inputs and be a list", () => {
    expect(msgs([{ block: "media_clips", as: "s", paths: ["C:/x.png"] }])).toEqual([
      "build.stages.rough[0] media_clips.paths: must be an $input reference (a pack cannot point at files)",
    ]);
    expect(() => run([{ block: "media_clips", as: "s", paths: { $input: "photos" } }], { photos: "a.png" })).toThrow(
      "inputs.photos: expected a list",
    );
  });

  it("pack check passes a valid recipe", () => {
    expect(
      msgs([
        { block: "media_clips", as: "s", paths: { $input: "photos" }, duration: 2 },
        { block: "preview", times: [0.5], checkpoint: "rough_cut" },
      ]),
    ).toEqual([]);
  });
});

describe("title_text style", () => {
  const title = (extra: Record<string, unknown>) =>
    run([{ block: "title_text", as: "t", content: "Hi", at: 0, duration: 2, ...extra }], {});

  it("passes position, size, alignment and stroke to add_text", () => {
    const out = title({ x: 0.5, y: 0.4, font_size: 48, alignment: "center", stroke_color: "#000000", stroke_width: 3 });
    expect(out.steps[0]?.args).toMatchObject({
      x: 0.5,
      y: 0.4,
      fontSize: 48,
      alignment: "center",
      strokeColor: "#000000",
      strokeWidth: 3,
    });
  });

  it("leaves style out when not given", () => {
    const args = title({}).steps[0]?.args ?? {};
    for (const k of ["x", "y", "fontSize", "alignment", "strokeColor", "strokeWidth"]) expect(k in args).toBe(false);
  });

  it("a stroke width needs a stroke colour", () => {
    expect(() => title({ stroke_width: 3 })).toThrow("title_text.stroke_width: needs stroke_color");
    expect(() => title({ stroke_color: "#000000", stroke_width: 3 })).not.toThrow();
  });

  it("refuses values VN rejects", () => {
    expect(() => title({ y: 1.5 })).toThrow("title_text.y: must be a number from 0 to 1");
    expect(() => title({ font_size: 0 })).toThrow("title_text.font_size: must be a number from 1 to 400");
    expect(() => title({ alignment: "justify" })).toThrow("title_text.alignment: must be one of left, center, right");
  });
});
