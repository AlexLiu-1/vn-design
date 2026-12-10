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
    { id: "card", role: "card", type: "image", count: 1 },
    { id: "song", role: "song", type: "audio", count: 1, optional: true },
  ],
  tokens: {},
  checklist: [],
  presets: { music: { kind: "music", id: "lib-1" } },
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { setup: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], inputs: Record<string, unknown>) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: inputs as never, facts: { projectId: "p" } }, "setup");

describe("media_clips with a single file input", () => {
  it("accepts one path from a single input", () => {
    const out = run([{ block: "media_clips", as: "shot", paths: { $input: "card" }, duration: 8 }], { card: "c.png" });
    expect(out.steps[0]?.args.clips).toEqual([{ path: "c.png", durationSec: 8 }]);
  });

  it("refuses something that is neither a path nor a list of paths", () => {
    expect(() => run([{ block: "media_clips", as: "s", paths: 5 }], {})).toThrow(
      "media_clips.paths: must be a path or a list of paths",
    );
  });

  it("a literal path is still refused by pack check", () => {
    expect(
      checkRecipe(pack, recipe([{ block: "media_clips", as: "s", paths: "C:/x.png" }])).map((p) => p.message),
    ).toEqual([
      "build.stages.setup[0] media_clips.paths: must be an $input or $asset reference (a pack names files only as $input or $asset)",
    ]);
  });
});

describe("music without beat analysis", () => {
  it("adds only the track when analyze is false", () => {
    const out = run([{ block: "music", as: "music", library_id: "lib-1", duration: 8, analyze: false }], {});
    expect(out.steps.map((s) => s.tool)).toEqual(["add_audio"]);
    expect(out.notes).toEqual([]);
  });

  it("still reads the beats by default", () => {
    const out = run([{ block: "music", as: "music", library_id: "lib-1", duration: 8 }], {});
    expect(out.steps.map((s) => s.tool)).toEqual(["add_audio", "analyze_music"]);
  });
});
