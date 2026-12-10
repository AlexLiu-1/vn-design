import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage, placeholderFacts } from "../src/recipe/engine.js";
import type { BuildRecipe, FactPath } from "../src/recipe/types.js";
import type { Facts, Stage } from "../src/sequence/types.js";
import { memoryIo } from "./helpers/io.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "source_video", role: "talk", type: "video", count: 1 },
    { id: "out_dir", role: "folder", type: "text" },
  ],
  tokens: {},
  checklist: [],
  presets: {},
  vn: {},
} as unknown as LoadedPack;

const source = { path: "C:/v/talk.mp4", width: 1920, height: 1080, durationSec: 600 };
const clips = [
  { id: "a", startSec: 10, endSec: 20 },
  { id: "b", startSec: 100, endSec: 112 },
  { id: "c", startSec: 300, endSec: 308 },
];
const facts: Facts = { projectId: "p", source, clip: clips[0] as never, clips: clips as never };

const recipe = (stages: Partial<Record<Stage, unknown>>, params = {}): BuildRecipe =>
  ({ name: "demo", params, stages }) as unknown as BuildRecipe;
const stage = (blocks: Record<string, unknown>[], requires: FactPath[] = [], record: FactPath[] = []) => ({
  requires,
  record,
  blocks,
});
const run = (r: BuildRecipe, s: Stage, mode?: "per-clip" | "single-project", f: Facts = facts) =>
  evaluateStage(
    {
      pack,
      recipe: r,
      inputs: { source_video: "C:/v/talk.mp4", out_dir: "C:/out" },
      facts: f,
      ...(mode ? { mode } : {}),
    },
    s,
  );

describe("when_mode", () => {
  const r = recipe({
    setup: stage([
      { block: "create_project", title: "one", when_mode: "per-clip" },
      { block: "create_project", title: "all", when_mode: "single-project" },
      { block: "aspect_ratio", aspect: "9:16" },
    ]),
  });

  it("a block with when_mode runs only in that mode", () => {
    expect(run(r, "setup", "per-clip").steps.map((s) => s.args.title ?? s.args.aspectRatio)).toEqual(["one", "9:16"]);
    expect(run(r, "setup", "single-project").steps.map((s) => s.args.title ?? s.args.aspectRatio)).toEqual([
      "all",
      "9:16",
    ]);
  });

  it("the mode is per-clip when none is given", () => {
    expect(run(r, "setup").steps[0]?.args.title).toBe("one");
  });

  it("pack check refuses a when_mode that is not a mode, and checks the single-project blocks too", () => {
    const bad = recipe({ setup: stage([{ block: "create_project", when_mode: "both" }]) });
    expect(checkRecipe(pack, bad).map((p) => p.message)).toEqual([
      'build.stages.setup[0]: when_mode must be "per-clip" or "single-project", not both',
    ]);
    const hidden = recipe({
      setup: stage([{ block: "create_project", when_mode: "single-project", title: 5 }]),
    });
    expect(checkRecipe(pack, hidden).length).toBeGreaterThan(0);
  });

  it("requires and record entries must be a path or { path, when_mode } with a real mode", () => {
    for (const bad of [
      5,
      { path: "x" },
      { path: "x", when_mode: "both" },
      { when_mode: "per-clip" },
      { path: 3, when_mode: "per-clip" },
    ]) {
      const r = recipe({ rough: stage([], [bad as never], []) });
      expect(checkRecipe(pack, r).map((p) => p.message)).toEqual([
        "build.stages.rough.requires: must be a list of fact paths, each a path or { path, when_mode }",
      ]);
    }
  });

  it("requires and record entries can name a mode", () => {
    const m = recipe({
      rough: stage(
        [],
        ["source", { path: "clip", when_mode: "per-clip" }, { path: "clips", when_mode: "single-project" }],
        [
          { path: "items.a", when_mode: "per-clip" },
          { path: "items.b", when_mode: "single-project" },
        ],
      ),
    });
    expect(run(m, "rough", "per-clip").needsFacts).toEqual(["items.a", "revision"]);
    expect(run(m, "rough", "single-project").needsFacts).toEqual(["items.b", "revision"]);
    expect(() => run(m, "rough", "per-clip", { source })).toThrow("facts.clip is required");
    expect(() => run(m, "rough", "single-project", { source, clip: clips[0] as never })).toThrow(
      "facts.clips is required",
    );
  });

  it("--mode rejects an unknown value", async () => {
    const io = memoryIo();
    const grid = path.resolve("packs/video-style/city-grid-beat");
    expect(await main(["build", grid, "--stage", "setup", "--inputs", "x.json", "--mode", "bogus"], io)).toBe(2);
    expect(io.err.join("")).toContain("--mode");
  });
});

describe("crop_window", () => {
  const crop = (a: Record<string, unknown>) =>
    run(
      recipe({
        rough: stage([
          { block: "crop_window", as: "w", src_width: 1920, src_height: 1080, height_frac: 0.85, y: 0.075, ...a },
          { block: "media_clips", as: "m", paths: { $input: "source_video" }, crop: { $var: "w" } },
        ]),
      }),
      "rough",
    ).steps[0]?.args.clips as Array<{ crop: Record<string, number> }>;

  it("centres a 9:16 window and clamps it inside the frame", () => {
    const [mid] = crop({ cx: 0.5 });
    expect(mid?.crop.x).toBeCloseTo(0.3655, 3);
    expect(mid?.crop.width).toBeCloseTo(0.2689, 3);
    expect(mid?.crop.height).toBe(0.85);
    const [left] = crop({ cx: 0.05 });
    expect(left?.crop.x).toBe(0);
    const [right] = crop({ cx: 0.99 });
    expect((right?.crop.x as number) + (right?.crop.width as number)).toBeCloseTo(1, 6);
  });

  it("refuses a window that does not fit above the picture", () => {
    expect(() => crop({ cx: 0.5, y: 0.5 })).toThrow("crop_window");
  });
});

describe("media_clips for slicing", () => {
  const rough = (extra: Record<string, unknown>) =>
    run(
      recipe({ rough: stage([{ block: "media_clips", as: "m", paths: { $input: "source_video" }, ...extra }]) }),
      "rough",
    );

  it("media_clips passes trim, crop and scale to add_clips", () => {
    const s = rough({
      trim_start: { $fact: "clip.startSec" },
      trim_end: { $fact: "clip.endSec" },
      crop: { x: 0.3, y: 0.075, width: 0.27, height: 0.85 },
      scale: "fill",
    }).steps[0];
    expect(s?.tool).toBe("add_clips");
    expect(s?.args.scaleMode).toBe("fill");
    expect(s?.args.clips).toEqual([
      {
        path: "C:/v/talk.mp4",
        trimStartSec: 10,
        trimEndSec: 20,
        crop: { x: 0.3, y: 0.075, width: 0.27, height: 0.85 },
      },
    ]);
  });

  it("segments put several parts of one file in a single add_clips call", () => {
    const steps = rough({ segments: { $fact: "clips" }, scale: "fill" }).steps;
    expect(steps).toHaveLength(1);
    const parts = (steps[0]?.args.clips ?? []) as unknown[];
    expect(parts.map((c) => (c as Record<string, unknown>).trimStartSec)).toEqual([10, 100, 300]);
  });

  it("segments need one file and no trim of their own, and each part must be a time range", () => {
    expect(() => rough({ segments: { $fact: "clips" }, trim_start: 1 })).toThrow("segments");
    expect(() => rough({ segments: [{ startSec: 5, endSec: 5 }] })).toThrow("segments[0]");
    expect(() => rough({ segments: [] })).toThrow("segments");
  });
});

describe("captions_srt with a single file input", () => {
  const caps = (paths: unknown) =>
    run(recipe({ rough: stage([{ block: "captions_srt", as: "c", srt_paths: paths }]) }), "rough");

  it("takes one path as a list of one", () => {
    expect(caps({ $input: "source_video" }).steps[0]?.args.srtPaths).toEqual(["C:/v/talk.mp4"]);
  });

  it("still takes a list and refuses anything else", () => {
    expect(caps(["a.srt", "b.srt"]).steps[0]?.args.srtPaths).toEqual(["a.srt", "b.srt"]);
    expect(() => caps(5)).toThrow("captions_srt.srt_paths: must be a path or a list of paths");
  });
});

describe("offsets", () => {
  it("returns where each part starts on the joined timeline", () => {
    const out = run(
      recipe({
        rough: stage([
          { block: "offsets", as: "o", durations: [10, 12, 8] },
          { block: "preview", times: { $var: "o" } },
        ]),
      }),
      "rough",
    );
    expect(out.steps[0]?.args.timesSec).toEqual([0, 10, 22]);
  });
});

describe("offsets from clips", () => {
  const offs = (extra: Record<string, unknown>) =>
    run(
      recipe({
        rough: stage([
          { block: "offsets", as: "o", ...extra },
          { block: "preview", times: { $var: "o" } },
        ]),
      }),
      "rough",
    ).steps[0]?.args.timesSec;

  it("takes the clips of facts.clips in place of durations", () => {
    expect(offs({ clips: { $fact: "clips" } })).toEqual([0, 10, 22]);
  });

  it("needs exactly one of durations and clips", () => {
    expect(() => offs({})).toThrow("offsets");
    expect(() => offs({ durations: [1], clips: [{ startSec: 0, endSec: 1 }] })).toThrow("offsets");
    expect(() => offs({ clips: [{ startSec: 4, endSec: 4 }] })).toThrow("offsets.clips[0]");
  });
});

describe("split_exported", () => {
  const split = (extra: Record<string, unknown> = {}) =>
    run(
      recipe({
        export: stage([{ block: "split_exported", clips: { $fact: "clips" }, ...extra }]),
      }),
      "export",
      "single-project",
    ).steps;

  it("single-project splits add up to the exported length", () => {
    const steps = split();
    expect(steps.map((s) => s.tool)).toEqual(["trim_media", "trim_media", "trim_media"]);
    const spans = steps.map((s) => [s.args.startSec, s.args.endSec] as [number, number]);
    expect(spans).toEqual([
      [0, 10],
      [10, 22],
      [22, 30],
    ]);
    const total = spans.reduce((n, [a, b]) => n + (b - a), 0);
    expect(total).toBe(30);
    for (const s of steps) expect(s.args.inputPath).toEqual({ $fact: "export.outputPath" });
  });

  it("the folder for the pieces is an input, never a path in the pack", () => {
    expect(split({ output_dir: { $input: "out_dir" } })[0]?.args.outputDir).toBe("C:/out");
    const bad = recipe({ export: stage([{ block: "split_exported", clips: [], output_dir: "C:/x" }]) });
    expect(checkRecipe(pack, bad).map((p) => p.message)[0]).toContain("must be an $input or $asset reference");
  });

  it("every piece is a different part: it refuses overlapping or empty clips", () => {
    expect(() => split({ clips: [{ id: "a", startSec: 5, endSec: 5 }] })).toThrow("split_exported");
    expect(() => split({ clips: [] })).toThrow("split_exported");
  });

  it("a piece is named by its clip id in the note", () => {
    const run2 = run(
      recipe({ export: stage([{ block: "split_exported", clips: { $fact: "clips" } }]) }),
      "export",
      "single-project",
    );
    expect(run2.notes.join(" ")).toContain("a, b, c");
  });
});

describe("as names and modes", () => {
  const two = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    checkRecipe(
      pack,
      recipe({
        setup: stage([
          { block: "color_clip", as: "x", color: "black", duration: 1, ...a },
          { block: "color_clip", as: "x", color: "black", duration: 1, ...b },
        ]),
      }),
    ).map((p) => p.message);

  it("two blocks of different modes may share a name", () => {
    expect(two({ when_mode: "per-clip" }, { when_mode: "single-project" })).toEqual([]);
  });

  it("a name is still used twice when both blocks can run in one mode", () => {
    const twice = ['build.stages.setup[1]: "as" name x is used twice'];
    expect(two({ when_mode: "per-clip" }, { when_mode: "per-clip" })).toEqual(twice);
    expect(two({}, { when_mode: "per-clip" })).toEqual(twice);
    expect(two({ when_mode: "single-project" }, {})).toEqual(twice);
  });
});

describe("crop_window stays inside the picture after rounding", () => {
  it("x + width never goes past 1, for any centre and source size", () => {
    for (const [w, h] of [
      [1920, 1080],
      [1921, 1080],
      [3840, 2160],
      [1280, 721],
      [1000, 563],
    ]) {
      for (let i = 0; i <= 100; i++) {
        const out = run(
          recipe({
            rough: stage([
              { block: "crop_window", as: "w", src_width: w, src_height: h, cx: i / 100, height_frac: 0.85, y: 0.075 },
              { block: "media_clips", as: "m", paths: { $input: "source_video" }, crop: { $var: "w" } },
            ]),
          }),
          "rough",
        );
        const [clip] = (out.steps[0]?.args.clips ?? []) as Array<{ crop: Record<string, number> }>;
        const c = clip?.crop as { x: number; width: number };
        expect(c.x + c.width, `${w}x${h} cx ${i / 100}`).toBeLessThanOrEqual(1);
        expect(c.x).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("record entries with a mode", () => {
  it("forget the used-up ids in the mode they name, like a plain entry", () => {
    const r = recipe({
      setup: stage(
        [
          { block: "media_clips", as: "clips", paths: { $input: "source_video" }, duration: 8 },
          { block: "color_clip", as: "c", color: "black", duration: 1, when_mode: "single-project" },
        ],
        [],
        ["items.clips"],
      ),
      rough: stage(
        [
          { block: "freeze_frame", ref: "clips", index: 0, at: 2 },
          { block: "preview", times: [1], checkpoint: "rough_cut" },
        ],
        ["items.clips"],
        [
          { path: "items.clips", when_mode: "per-clip" },
          { path: "items.clips", when_mode: "single-project" },
        ],
      ),
      style: stage(
        [
          { block: "clip_crop", ref: "clips", count: 1 },
          { block: "preview", times: [1], checkpoint: "styled" },
        ],
        ["items.clips"],
        [],
      ),
    });
    expect(checkRecipe(pack, r).map((p) => p.message)).toEqual([]);
  });
});

describe("placeholderFacts", () => {
  it("holds the slicing facts only for a slicing pack, and only those of its mode", () => {
    expect(placeholderFacts()).not.toHaveProperty("source");
    // a video-style pack is made around the user's video, so a dry run has one
    expect(placeholderFacts({ video: true }).source?.durationSec).toBeGreaterThan(0);
    expect(placeholderFacts({ video: true })).not.toHaveProperty("clip");
    expect(placeholderFacts({ mode: "per-clip" })).not.toHaveProperty("clip");
    const one = placeholderFacts({ slicing: true, mode: "per-clip" });
    expect(one.source?.path).toBe("planned.mp4");
    expect(one.clip?.id).toBe("c1");
    expect(one).not.toHaveProperty("clips");
    const many = placeholderFacts({ slicing: true, mode: "single-project", clips: 3 });
    expect(many.clips?.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(many).not.toHaveProperty("clip");
    expect(many.clips?.[2]?.endSec).toBeLessThanOrEqual(many.source?.durationSec ?? 0);
  });
});
