import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const run = (block: Record<string, unknown>) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: {},
      facts: { projectId: "p" },
    },
    "rough",
  );

/** Problems a pack check finds in a recipe of this one block (static: unknown arguments, shape). */
const checked = (block: Record<string, unknown>) =>
  checkRecipe(pack, { name: "d", params: {}, stages: { setup: { requires: [], record: [], blocks: [block] } } }).map(
    (p) => p.message,
  );

describe("create_project", () => {
  const create = (a: Record<string, unknown> = {}) => run({ block: "create_project", ...a });

  it("makes a project with a title and a canvas shape", () => {
    expect(create({ title: "Trip", aspect: "9:16" }).steps[0]).toMatchObject({
      tool: "create_project",
      args: { title: "Trip", aspectRatio: "9:16" },
      saveAs: "project",
      rebase: "bound",
    });
  });

  it("without a shape the canvas follows the first clip, like VN's own default", () => {
    expect("aspectRatio" in (create().steps[0]?.args ?? {})).toBe(false);
    expect(create({ aspect: "original" }).steps[0]?.args).toMatchObject({ aspectRatio: "original" });
    expect(() => create({ aspect: "5:7" })).toThrow("create_project.aspect: must be one of original, 9:16");
  });

  it("the title defaults to the pack's name and is 1 to 200 characters", () => {
    expect(create().steps[0]?.args.title).toBe("demo");
    expect(create({ title: "x".repeat(200) }).steps).toHaveLength(1);
    expect(() => create({ title: "x".repeat(201) })).toThrow("create_project.title: must be 1 to 200 characters");
  });

  it("never opens the project in the editor", () => {
    expect(checked({ block: "create_project", open: true }).join("\n")).toContain(
      "create_project: unknown argument open",
    );
  });
});

describe("export_video", () => {
  const exportIt = (a: Record<string, unknown> = {}) => run({ block: "export_video", ...a });

  it("exports with only what is given: the rest is VN's automatic choice", () => {
    expect(exportIt().steps[0]?.args).toEqual({ projectId: { $ref: "project" } });
    expect(exportIt({ resolution: 1080, fps: 30, bitrate_kbps: 8000 }).steps[0]).toMatchObject({
      tool: "export_project",
      args: { projectId: { $ref: "project" }, resolution: 1080, fps: 30, bitrateKbps: 8000 },
      revision: false,
    });
  });

  it("takes VN's resolutions, frame rates and bitrates", () => {
    for (const resolution of [480, 720, 1080, 1520, 2160]) expect(exportIt({ resolution }).steps).toHaveLength(1);
    expect(() => exportIt({ resolution: 1512 })).toThrow(
      "export_video.resolution: must be one of 480, 720, 1080, 1520, 2160",
    );
    for (const fps of [24, 25, 30, 50, 60, 120]) expect(exportIt({ fps }).steps).toHaveLength(1);
    expect(() => exportIt({ fps: 29 })).toThrow("export_video.fps: must be one of 24, 25, 30, 50, 60, 120");
    expect(() => exportIt({ bitrate_kbps: 500 })).toThrow(
      "export_video.bitrate_kbps: must be an integer from 1000 to 300000",
    );
    expect(() => exportIt({ bitrate_kbps: 1500.5 })).toThrow("export_video.bitrate_kbps");
  });

  it("only the sound: an .m4a, with none of the picture settings", () => {
    expect(exportIt({ audio_only: true }).steps[0]?.args).toMatchObject({ audioOnly: true });
    for (const extra of [{ resolution: 720 }, { fps: 30 }, { bitrate_kbps: 4000 }]) {
      const key = Object.keys(extra)[0];
      expect(() => exportIt({ audio_only: true, ...extra })).toThrow(`export_video.${key}: not used with audio_only`);
    }
    expect(exportIt({ audio_only: true }).notes.join(" ")).toContain("verify-export");
  });

  it("says how the export runs", () => {
    const note = exportIt().notes.join(" ");
    expect(note).toContain("get_job");
    expect(note).toContain("never start the export again");
    expect(note).toContain("project_busy");
  });

  it("does not offer an output folder or HDR", () => {
    expect(checked({ block: "export_video", output_dir: "C:/x" }).join("\n")).toContain(
      "export_video: unknown argument output_dir",
    );
    expect(checked({ block: "export_video", hdr: true }).join("\n")).toContain("export_video: unknown argument hdr");
  });
});

describe("project title", () => {
  const create = (title: string) => run({ block: "create_project", title });

  it("counts characters as VN does, by code point", () => {
    expect(create("😀".repeat(150)).steps).toHaveLength(1);
    expect(() => create("😀".repeat(201))).toThrow("create_project.title: must be 1 to 200 characters");
  });

  it("is not only spaces", () => {
    expect(() => create("   ")).toThrow("create_project.title: must not be empty or only spaces");
    expect(create("a b").steps).toHaveLength(1);
  });
});
