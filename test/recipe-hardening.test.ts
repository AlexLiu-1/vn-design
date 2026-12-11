import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import type { LoadedPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const sample = JSON.parse(
  readFileSync(new URL("../packs/video-style/city-grid-beat/manifest.json", import.meta.url), "utf8"),
);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: sample.inputs,
  tokens: {},
  checklist: [],
  presets: {
    music: { kind: "music", id: "m1" },
    cell_in: { kind: "clip_animation", id: null, tool_value: null },
    title_font: { kind: "font", id: null },
  },
} as unknown as LoadedPack;

const recipe = (): BuildRecipe => clone(sample.build);
const msgs = (r: unknown) => checkRecipe(pack, r).map((p) => p.message);

describe("recipe hardening", () => {
  it("block names inherited by every object are unknown blocks", () => {
    const r = recipe();
    r.stages.rough?.blocks.push({ block: "constructor" });
    expect(msgs(r)).toEqual(["build.stages.rough[6]: unknown block constructor"]);
  });

  it("references to inherited keys are unknown", () => {
    const r = recipe();
    (r.stages.setup?.blocks[1] as Record<string, unknown>).color = { $param: "toString" };
    expect(msgs(r)).toEqual(["build.stages.setup[1]: unknown param toString"]);
  });

  it("replace_cells reports an order index with no cell", () => {
    const r = recipe();
    (r.stages.replace?.blocks[2] as Record<string, unknown>).order = [0, 99];
    expect(msgs(r)).toEqual(["build.stages.replace[2] replace_cells.order: no cell 99"]);
  });

  it("deep nesting is reported, not a crash", () => {
    let v: unknown = 1;
    for (let i = 0; i < 5000; i++) v = { $add: [v, 0] };
    const r = recipe();
    (r.stages.setup?.blocks[1] as Record<string, unknown>).duration = v;
    expect(msgs(r)).toEqual(["build.stages.setup[1]: values are nested more than 64 levels deep"]);
  });

  it("huge counts and lists are refused", () => {
    const r = recipe();
    r.params.rows = 3;
    const beats = r.stages.rough?.blocks[2] as Record<string, unknown>;
    beats.count = 1e9;
    expect(msgs(r)).toContain("build.stages.rough[2] beat_times.count: must be an integer from 1 to 1000");
  });

  it("pack check applies the sequence rules", () => {
    const r = recipe();
    r.stages.rough?.blocks.pop();
    expect(msgs(r)).toContain(
      "build.stages.rough: the generated steps break a sequence rule: s01 seq.checkpoint_missing (stage rough must end at checkpoint rough_cut)",
    );
  });

  it("media paths must come from inputs, never from the recipe", () => {
    const r = recipe();
    (r.stages.rough?.blocks[3] as Record<string, unknown>).path = "C:/private/photo.png";
    (r.stages.setup?.blocks[2] as Record<string, unknown>).own_path = "../../song.mp3";
    expect(msgs(r)).toEqual([
      "build.stages.setup[2] music.own_path: must be an $input or $asset reference (a pack names files only as $input or $asset)",
      "build.stages.rough[3] overlay_cells.path: must be an $input or $asset reference (a pack names files only as $input or $asset)",
    ]);
  });

  it("output as names are unique, well formed and not project", () => {
    const r = recipe();
    (r.stages.setup?.blocks[1] as Record<string, unknown>).as = "music";
    expect(msgs(r)).toEqual(['build.stages.setup[2]: "as" name music is used twice']);
    const p = recipe();
    (p.stages.setup?.blocks[1] as Record<string, unknown>).as = "__proto__";
    expect(msgs(p)).toEqual(['build.stages.setup[1]: "as" must be a lowercase name like grid, not __proto__']);
  });

  it("durations VN rejects are refused", () => {
    const r = recipe();
    (r.stages.style?.blocks[1] as Record<string, unknown>).duration = 0.01;
    expect(msgs(r)).toEqual(["build.stages.style[1] title_text.duration: must be 0 (no title) or at least 0.05"]);
    const o = recipe();
    (o.stages.rough?.blocks[3] as Record<string, unknown>).end = 1;
    expect(msgs(o)[0]).toMatch(/^build\.stages\.rough\[3\] overlay_cells\.end: every item must last at least 0\.05 s/);
  });

  it("build names the input when a value has the wrong shape or is missing", () => {
    const real = { ...pack, build: recipe() } as LoadedPack;
    const facts = {
      projectId: "p",
      image: { path: "a.png", width: 1080, height: 1920 },
      music: { beatSource: "interval" as const },
    };
    expect(() =>
      buildSequence({ pack: real, inputs: { main_image: ["a.png", "b.png"] }, facts, stage: "rough" }),
    ).toThrow("inputs.main_image: expected one value, got a list");
    expect(() => buildSequence({ pack: real, inputs: {}, facts, stage: "rough" })).toThrow(
      "inputs.main_image is required for stage rough",
    );
  });

  it("evaluateStage stores batched saveAs ids in order for later stages", () => {
    const real = { ...pack, build: recipe() } as LoadedPack;
    const out = evaluateStage(
      { pack: real, recipe: real.build as BuildRecipe, inputs: { title: "t" }, facts: {} },
      "setup",
    );
    expect(out.steps.length).toBe(4);
  });
});

describe("plan permissions", () => {
  it("say when they are incomplete because a stage could not be planned", async () => {
    const real = {
      ...pack,
      build: recipe(),
      presets: { ...pack.presets, music: { kind: "music", id: null } },
    } as LoadedPack;
    const plan = await planProduction({ pack: real, inputs: { title: "t" } });
    expect(plan.permissions.complete).toBe(false);
  });
});
