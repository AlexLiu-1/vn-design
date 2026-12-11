import { describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Facts } from "../src/sequence/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  inputs: [
    { id: "title", role: "title", type: "text" },
    { id: "main_image", role: "photo", type: "image" },
    { id: "music", role: "music", type: "audio", optional: true },
  ],
  tokens: {},
  presets: { music: { kind: "music", id: "lib-1" } },
} as unknown as LoadedPack;

const run = (blocks: Record<string, unknown>[], facts: Facts = {}, inputs: Record<string, string> = {}) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "demo",
        params: {},
        stages: { style: { requires: [], record: [], blocks } },
      } as unknown as BuildRecipe,
      inputs,
      facts,
    },
    "style",
  );
const tools = (o: { steps: { tool: string }[] }) => o.steps.map((s) => s.tool);
const project = { projectId: "p" };

describe("output blocks", () => {
  it("batches more than 30 overlays", () => {
    const cells = Array.from({ length: 36 }, () => ({
      frame: { x: 0, y: 0, width: 1, height: 1 },
      crop: { x: 0, y: 0, width: 1, height: 1 },
    }));
    const out = run([
      {
        block: "overlay_cells",
        as: "grid",
        path: "a.png",
        cells,
        order: cells.map((_, i) => i),
        times: cells.map((_, i) => i * 0.1),
        end: 12,
      },
    ]);
    expect(tools(out)).toEqual(["add_overlay", "add_overlay"]);
    expect(out.steps.map((s) => (s.args.overlays as unknown[]).length)).toEqual([30, 6]);
    expect(out.steps.map((s) => s.saveAs)).toEqual(["grid", "grid"]);
  });

  it("36 overlays in two calls still satisfy the sequence rules", () => {
    const cells = Array.from({ length: 36 }, () => ({
      frame: { x: 0, y: 0, width: 1, height: 1 },
      crop: { x: 0, y: 0, width: 1, height: 1 },
    }));
    const recipe = {
      name: "demo",
      params: {},
      stages: {
        rough: {
          requires: ["projectId"],
          record: [],
          blocks: [
            {
              block: "overlay_cells",
              as: "grid",
              path: "a.png",
              cells,
              order: cells.map((_, i) => i),
              times: cells.map((_, i) => i * 0.1),
              end: 12,
            },
            { block: "preview", times: [1], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    const seq = buildSequence({
      pack: { ...pack, build: recipe } as LoadedPack,
      inputs: {},
      facts: { projectId: "p" },
      stage: "rough",
    });
    expect(seq.steps.filter((x) => x.tool === "add_overlay")).toHaveLength(2);
  });

  it("music: own path wins over library id", () => {
    const own = run([{ block: "music", as: "music", library_id: "lib-1", own_path: "song.mp3", duration: 12 }]);
    expect(own.steps[0]?.args).toMatchObject({ path: "song.mp3" });
    const lib = run([{ block: "music", as: "music", library_id: "lib-1", duration: 12 }]);
    expect(lib.steps[0]?.args).toMatchObject({ musicId: "lib-1" });
    expect(tools(lib)).toEqual(["add_audio", "analyze_music"]);
    expect(() => run([{ block: "music", as: "music", library_id: null, duration: 12 }])).toThrow(
      "stage style needs a music preset id in vn-presets.json or inputs.music",
    );
  });

  it("own music: the plan lists the beat upload, so no second question is asked", () => {
    const own = run([{ block: "music", as: "music", library_id: null, own_path: "song.mp3", duration: 12 }]).notes.join(
      " ",
    );
    // The note cannot know what the plan listed: it says what to do in each case.
    expect(own).toContain("If the plan you showed lists this upload, the user's go-ahead on it covers it");
    expect(own).toContain("If the plan did not list it, ask first");
    expect(own).toContain("If the user said no to the upload, record music.beatSource as interval");
  });

  it("title_text skips with a note when duration is 0", () => {
    const out = run([{ block: "title_text", as: "title", content: "Hi", at: 0, duration: 0 }], project);
    expect(out.steps).toEqual([]);
    expect(out.notes).toEqual(["No title: its duration is 0."]);
  });

  it("title_font null gives a note", () => {
    const out = run([{ block: "title_text", as: "title", content: "Hi", at: 0, duration: 1, font: null }], project);
    expect(tools(out)).toEqual(["add_text"]);
    expect(out.steps[0]?.args).not.toHaveProperty("type");
    expect(out.notes).toEqual(["No title font preset: VN's default font is used."]);
  });

  it("animate_items checks the item count", () => {
    const facts = { projectId: "p", items: { grid: ["a", "b"] } };
    expect(() =>
      run([{ block: "animate_items", ref: "grid", count: 3, animation: "zoom", duration: 0.3 }], facts),
    ).toThrow("facts.items.grid with 3 ids is required for stage style");
    const none = run([{ block: "animate_items", ref: "grid", count: 2, animation: null, duration: 0.3 }], facts);
    expect(none.notes).toEqual(["No animation preset: animations skipped."]);
  });

  it("replace_cells refuses a different photo", () => {
    const facts = { projectId: "p", image: { path: "old.png", width: 10, height: 10 }, items: { grid: ["a"] } };
    expect(() =>
      run([{ block: "replace_cells", ref: "grid", path: "new.png", cells: [{}], order: [0] }], facts),
    ).toThrow("facts.image.path must be the new inputs.main_image for stage style (inspect_media the new photo)");
  });

  it("preview and export_video", () => {
    const out = run([
      { block: "preview", times: [1, 2], checkpoint: "pre_export" },
      { block: "export_video", resolution: 1080 },
    ]);
    expect(out.steps.map((s) => [s.tool, s.args, s.checkpoint])).toEqual([
      ["preview_frames", { projectId: { $ref: "project" }, timesSec: [1, 2], maxSize: 480 }, "pre_export"],
      ["export_project", { projectId: { $ref: "project" }, resolution: 1080 }, null],
    ]);
  });
});
