import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage, placeholderFacts, simulateFacts } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Step } from "../src/sequence/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  inputs: [
    { id: "title", role: "title", type: "text" },
    { id: "main_image", role: "photo", type: "image" },
  ],
  tokens: {},
  presets: { music: { kind: "music", id: "m1" } },
} as unknown as LoadedPack;

function recipe(blocks: Record<string, unknown>[], extra: Partial<BuildRecipe> = {}): BuildRecipe {
  return {
    name: "demo",
    params: { rows: 3, cols: 3, duration_sec: 12, intro_sec: 1, title_y: 0.45, title_size: 48 },
    stages: { rough: { requires: ["image"], record: ["items.grid"], blocks: blocks as never } },
    ...extra,
  };
}

const facts = {
  projectId: "p",
  image: { path: "a.png", width: 1080, height: 1920 },
  music: { beatsSec: [1, 2, 3, 4] },
};
const env = (r: BuildRecipe, f: object = facts) => ({ pack, recipe: r, inputs: {}, facts: f });
const beats = (extra: Record<string, unknown> = {}) => ({
  block: "beat_times",
  as: "times",
  beats: { $fact: "music.beatsSec" },
  beat_source: { $fact: "music.beatSource" },
  count: 3,
  start: 1,
  end: 11.5,
  min_gap: 0.4,
  fallback_interval: 0.5,
  ...extra,
});

describe("evaluateStage with compute blocks", () => {
  it("checks required facts with the stage name", () => {
    expect(() => evaluateStage(env(recipe([]), { projectId: "p" }), "rough")).toThrow(
      "facts.image (path, width, height) is required for stage rough",
    );
    const r = recipe([], { stages: { style: { requires: ["items.grid"], record: [], blocks: [] } } });
    expect(() => evaluateStage(env(r), "style")).toThrow("facts.items.grid is required for stage style");
  });

  it("appends revision to the facts to record", () => {
    expect(evaluateStage(env(recipe([])), "rough").needsFacts).toEqual(["items.grid", "revision"]);
  });

  it("beat_times notes where items come from", () => {
    expect(evaluateStage(env(recipe([beats()])), "rough").notes).toEqual(["Placed on the music's beats."]);
    const few = env(recipe([beats()]), { ...facts, music: { beatsSec: [1] } });
    expect(evaluateStage(few, "rough").notes).toEqual(["Not enough usable beats: placed every 0.5 s."]);
    const forced = env(recipe([beats()]), { ...facts, music: { beatSource: "interval" } });
    expect(evaluateStage(forced, "rough").notes).toEqual(["No beats used: placed every 0.5 s."]);
  });

  it("beat_times needs beats or an explicit interval", () => {
    expect(() => evaluateStage(env(recipe([beats()]), { ...facts, music: {} }), "rough")).toThrow(
      "facts.music.beatsSec (or music.beatSource interval) is required for stage rough",
    );
  });

  it("beat_times refuses an interval that runs past the end", () => {
    const f = { ...facts, music: { beatSource: "interval" } };
    expect(() => evaluateStage(env(recipe([beats({ count: 30 })]), f), "rough")).toThrow(
      "build.stages.rough[0] beat_times: the last item would start after the end",
    );
  });

  it("validates block arguments", () => {
    const r = recipe([
      { block: "grid_cells", as: "cells", rows: "3", cols: 3, aspect: "9:16", image: { $fact: "image" } },
    ]);
    expect(() => evaluateStage(env(r), "rough")).toThrow(UsageError);
    expect(() => evaluateStage(env(r), "rough")).toThrow(
      "build.stages.rough[0] grid_cells.rows: must be an integer from 1 to 6",
    );
  });

  it("pick_times picks first, middle and last with an offset", () => {
    const r = recipe([
      { block: "pick_times", as: "p", times: [1, 2, 3, 4, 5], at: ["first", "middle", "last"], offset: 0.2 },
      { block: "pick_times", as: "q", times: { $var: "p" }, at: ["last"] },
    ]);
    expect(() => evaluateStage(env(r), "rough")).not.toThrow();
  });
});

describe("simulateFacts", () => {
  it("adds placeholder ids for every saveAs", () => {
    const step = (tool: string, saveAs: string | null, args: Record<string, unknown> = {}) =>
      ({ id: "s", tool, args, saveAs }) as unknown as Step;
    const f = simulateFacts(
      [
        step("create_project", "project"),
        step("add_clips", "background", { clips: [{}, {}] }),
        step("add_overlay", "grid", { overlays: [{}, {}, {}] }),
        step("add_overlay", "grid", { overlays: [{}] }),
        step("add_text", "title"),
        step("preview_frames", null),
      ],
      placeholderFacts(),
    );
    expect(f.projectId).toBe("planned");
    expect(f.items).toEqual({
      background: ["planned-background-0", "planned-background-1"],
      grid: ["planned-grid-0", "planned-grid-1", "planned-grid-2", "planned-grid-3"],
      title: ["planned-title-0"],
    });
  });
});

describe("checkRecipe", () => {
  const msgs = (raw: unknown) => checkRecipe(pack, raw).map((p) => p.message);

  it("accepts a valid recipe", () => {
    expect(checkRecipe(pack, recipe([beats()]))).toEqual([]);
  });

  it("reports the shape of the build block", () => {
    expect(msgs({ name: "x", params: {}, stages: { later: {} } })).toEqual(["build.stages: unknown stage later"]);
    expect(msgs({ params: {}, stages: {} })).toEqual(["build.name: must be text"]);
  });

  it("reports unknown references with stage and index", () => {
    expect(
      msgs(
        recipe([
          { block: "pick_times", as: "p", times: { $var: "nope" }, at: ["first"] },
          { block: "pick_times", as: "q", times: [1], at: ["first"], offset: { $param: "gap" } },
          { block: "pick_times", as: "r", times: [1], at: ["first"], offset: { $input: "logo" } },
        ]),
      ),
    ).toEqual([
      "build.stages.rough[0]: $var nope is used before it is defined",
      "build.stages.rough[1]: unknown param gap",
      "build.stages.rough[2]: unknown input logo",
    ]);
  });

  it("reports unknown blocks, unknown arguments, missing and duplicate as", () => {
    expect(
      msgs(
        recipe([
          { block: "explode" },
          { block: "pick_times", as: "p", times: [1], at: ["first"], color: "red" },
          { block: "pick_times", times: [1], at: ["first"] },
          { block: "pick_times", as: "p", times: [1], at: ["first"] },
        ]),
      ),
    ).toEqual([
      "build.stages.rough[0]: unknown block explode",
      "build.stages.rough[1] pick_times: unknown argument color",
      'build.stages.rough[2] pick_times: needs "as"',
      'build.stages.rough[3]: "as" name p is used twice',
    ]);
  });

  it("fallback overrun found by dry run", () => {
    expect(msgs(recipe([beats({ count: 30 })]))).toEqual([
      "build.stages.rough[0] beat_times: the last item would start after the end: start + (count - 1) x fallback_interval must be at most end",
    ]);
  });
});
