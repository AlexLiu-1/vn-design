import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { buildSequence } from "../src/flows/index.js";
import { loadPack } from "../src/pack/load.js";
import type { Facts, Step } from "../src/sequence/types.js";
import { makeGridPack, presets } from "./helpers/grid-pack.js";

const image = path.resolve("/fixture/city.png");
const inputs = { main_image: image, title: "Night city" };
const facts: Facts = {
  projectId: "fixture-project",
  image: { path: image, width: 1080, height: 1920 },
  music: { itemId: "fixture-music", beatsSec: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5], beatSource: "vn" },
  items: { background: ["fixture-bg"], music: ["fixture-music"] },
};
const styleFacts: Facts = {
  ...facts,
  items: { ...facts.items, grid: Array.from({ length: 9 }, (_, i) => `fixture-cell-${i}`) },
};
const tools = (steps: Step[]) => steps.map((s) => s.tool);

async function pack(opts: Parameters<typeof makeGridPack>[0] = {}) {
  return loadPack(await makeGridPack(opts));
}

describe("grid-beat setup", () => {
  it("creates the project, background, library music and reads its beats", async () => {
    const seq = buildSequence({ pack: await pack(), inputs, facts: {}, stage: "setup" });
    expect(tools(seq.steps)).toEqual(["create_project", "add_clips", "add_audio", "analyze_music"]);
    expect(seq.steps[0]?.args).toEqual({ title: "Night city", aspectRatio: "9:16" });
    expect(seq.steps[1]?.args).toEqual({
      projectId: { $ref: "project" },
      clips: [{ color: "black", durationSec: 12 }],
    });
    expect(seq.steps[2]?.args).toEqual({
      projectId: { $ref: "project" },
      atSec: 0,
      durationSec: 12,
      kind: "music",
      musicId: "music_1",
    });
    expect(seq.steps[3]?.args).toEqual({ projectId: { $ref: "project" }, itemId: { $ref: "music", index: 0 } });
    expect(seq.steps.map((s) => s.saveAs)).toEqual(["project", "background", "music", null]);
    expect(seq.steps.map((s) => s.revision)).toEqual([false, true, true, false]);
    expect(seq.needsFacts).toEqual([
      "projectId",
      "items.background",
      "items.music",
      "music.beatsSec",
      "music.beatSource",
      "image",
      "revision",
    ]);
    expect(seq.notes[0]).toMatch(/^If analyze_music returns no beats, run detect_beats/);
    expect(seq.notes[0]).toContain("follow the job with get_job and record its beatsSec");
    expect(seq.notes[0]).not.toContain("analyze_music again");
  });

  it("uses user music path and marks detect_beats upload in notes when no library preset", async () => {
    const own = path.resolve("/fixture/song.mp3");
    const seq = buildSequence({
      pack: await pack({ presets: presets({ music: null }) }),
      inputs: { ...inputs, music: own },
      facts: {},
      stage: "setup",
    });
    expect(seq.steps[2]?.args).toMatchObject({ path: own, kind: "music" });
    expect(seq.steps[2]?.args).not.toHaveProperty("musicId");
    expect(seq.notes[0]).toMatch(/uploads the user's music/);
  });

  it("the user's own music wins over the library preset", async () => {
    const own = path.resolve("/fixture/song.mp3");
    const seq = buildSequence({ pack: await pack(), inputs: { ...inputs, music: own }, facts: {}, stage: "setup" });
    expect(seq.steps[2]?.args).toMatchObject({ path: own });
    expect(seq.steps[2]?.args).not.toHaveProperty("musicId");
  });

  it("needs a music preset or a music input", async () => {
    const p = await pack({ presets: presets({ music: null }) });
    expect(() => buildSequence({ pack: p, inputs, facts: {}, stage: "setup" })).toThrow(UsageError);
  });
});

describe("grid-beat rough", () => {
  it("places all cells in one add_overlay on the beats and stops at rough_cut", async () => {
    const seq = buildSequence({ pack: await pack(), inputs, facts, stage: "rough" });
    expect(tools(seq.steps)).toEqual(["add_overlay", "preview_frames"]);
    const overlays = seq.steps[0]?.args.overlays as Record<string, unknown>[];
    expect(overlays).toHaveLength(9);
    expect(overlays.map((o) => o.atSec)).toEqual([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    expect(overlays[0]).toEqual({
      path: image,
      atSec: 1,
      durationSec: 11,
      fit: "fill",
      frame: { x: 0, y: 0, width: 0.3333, height: 0.3333 },
      crop: { x: 0, y: 0, width: 0.3333, height: 0.3333 },
    });
    expect(seq.steps[0]?.saveAs).toBe("grid");
    expect(seq.steps[1]).toMatchObject({
      args: { projectId: { $ref: "project" }, timesSec: [1.2, 3.2, 5.2], maxSize: 480 },
      checkpoint: "rough_cut",
    });
    expect(seq.notes).toEqual(["Placed on the music's beats."]);
  });

  it("falls back to a fixed interval and says so", async () => {
    const f: Facts = { ...facts, music: { beatsSec: [1, 2], beatSource: "vn" } };
    const seq = buildSequence({ pack: await pack(), inputs, facts: f, stage: "rough" });
    const overlays = seq.steps[0]?.args.overlays as Record<string, unknown>[];
    expect(overlays.map((o) => o.atSec)).toEqual([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    expect(seq.notes).toEqual(["Not enough usable beats: placed every 0.5 s."]);
  });

  it("uses the fixed interval when facts say so", async () => {
    const f: Facts = { ...facts, music: { beatSource: "interval" } };
    const seq = buildSequence({ pack: await pack(), inputs, facts: f, stage: "rough" });
    expect(seq.notes).toEqual(["No beats used: placed every 0.5 s."]);
  });

  it("rejects facts missing required fields per stage", async () => {
    const p = await pack();
    expect(() => buildSequence({ pack: p, inputs, facts: { image: facts.image }, stage: "rough" })).toThrow(
      "facts.projectId is required for stage rough",
    );
    expect(() => buildSequence({ pack: p, inputs, facts: { projectId: "x" }, stage: "rough" })).toThrow(
      "facts.image (path, width, height) is required for stage rough",
    );
    expect(() => buildSequence({ pack: p, inputs, facts, stage: "style" })).toThrow(
      "facts.items.grid is required for stage style",
    );
    expect(() => buildSequence({ pack: p, inputs, facts: { ...facts, music: undefined }, stage: "rough" })).toThrow(
      "facts.music.beatsSec (or music.beatSource interval) is required for stage rough",
    );
    expect(() =>
      buildSequence({
        pack: p,
        inputs,
        facts: { ...facts, music: { beatsSec: "1,2" } } as unknown as Facts,
        stage: "rough",
      }),
    ).toThrow("facts.music.beatsSec must be a list of numbers");
  });
});

describe("grid-beat style", () => {
  it("animates each cell, adds the title and stops at styled", async () => {
    const seq = buildSequence({ pack: await pack(), inputs, facts: styleFacts, stage: "style" });
    expect(tools(seq.steps)).toEqual([...Array(9).fill("set_animation"), "add_text", "preview_frames"]);
    expect(seq.steps[0]).toMatchObject({
      args: {
        projectId: { $ref: "project" },
        itemId: { $ref: "grid", index: 0 },
        in: { id: "anim_zoom_in", durationSec: 0.3 },
      },
      targets: [{ $ref: "grid", index: 0 }],
    });
    expect(seq.steps[9]?.args).toEqual({
      projectId: { $ref: "project" },
      content: "Night city",
      atSec: 0,
      durationSec: 1,
      color: "#FFCC00",
      y: 0.45,
      fontSize: 48,
      alignment: "center",
    });
    expect(seq.steps[10]?.checkpoint).toBe("styled");
  });

  it("skips animation steps when preset ids are missing", async () => {
    const seq = buildSequence({
      pack: await pack({ presets: presets({ cellIn: null }) }),
      inputs,
      facts: styleFacts,
      stage: "style",
    });
    expect(tools(seq.steps)).toEqual(["add_text", "preview_frames"]);
    expect(seq.notes).toContain("No animation preset: animations skipped.");
  });

  it("without an intro there is no title", async () => {
    const seq = buildSequence({
      pack: await pack({ params: { intro_sec: 0 } }),
      inputs,
      facts: styleFacts,
      stage: "style",
    });
    expect(tools(seq.steps)).not.toContain("add_text");
    expect(seq.notes).toContain("No title: its duration is 0.");
  });

  it("uses the title font preset when present", async () => {
    const seq = buildSequence({
      pack: await pack({ presets: presets({ font: "Inter-Bold" }) }),
      inputs,
      facts: styleFacts,
      stage: "style",
    });
    expect(seq.steps[9]?.args.font).toBe("Inter-Bold");
  });
});

describe("grid-beat export and replace", () => {
  it("previews at pre_export, then exports", async () => {
    const seq = buildSequence({ pack: await pack(), inputs, facts, stage: "export" });
    expect(tools(seq.steps)).toEqual(["preview_frames", "export_project"]);
    expect(seq.steps[0]).toMatchObject({ args: { timesSec: [0.5, 6, 11.5], maxSize: 480 }, checkpoint: "pre_export" });
    expect(seq.steps[1]?.args).toEqual({ projectId: { $ref: "project" }, resolution: 1080 });
  });

  it("replace recomputes crops for the new image size", async () => {
    const wide = { path: path.resolve("/fixture/wide.png"), width: 4000, height: 3000 };
    const seq = buildSequence({
      pack: await pack(),
      inputs: { ...inputs, main_image: wide.path },
      facts: { ...styleFacts, image: wide },
      stage: "replace",
    });
    expect(tools(seq.steps)).toEqual(Array.from({ length: 9 }, () => ["replace_media", "update_overlay"]).flat());
    expect(seq.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: { $ref: "grid", index: 0 },
      path: wide.path,
    });
    expect(seq.steps[1]?.args).toMatchObject({
      frame: { x: 0, y: 0, width: 0.3333, height: 0.3333 },
      crop: { x: 0.2891, y: 0, width: 0.1406, height: 0.3333 },
    });
  });

  it("replace refuses facts about a different photo", async () => {
    const other = { path: path.resolve("/fixture/other.png"), width: 4000, height: 3000 };
    await expect(async () =>
      buildSequence({ pack: await pack(), inputs, facts: { ...styleFacts, image: other }, stage: "replace" }),
    ).rejects.toThrow("facts.image.path must be the new inputs.main_image for stage replace");
  });

  it("a pack without a build block cannot build", async () => {
    const p = await loadPack(await makeGridPack());
    p.build = null;
    expect(() => buildSequence({ pack: p, inputs, facts, stage: "setup" })).toThrow(UsageError);
  });
});
