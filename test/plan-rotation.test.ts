import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { makePack } from "./helpers/pack.js";

const times = [0.5];
const stage = (blocks: unknown[]) => ({ requires: [], record: [], blocks });

/** A pack that shows its photo whole: one picture clip, no block that crops. */
const wholePhoto = {
  name: "whole",
  params: { aspect: "9:16", shot_sec: 3 },
  expect: { duration_sec: 3, aspect: "9:16", resolution: 720 },
  stages: {
    setup: stage([
      { block: "create_project", aspect: { $param: "aspect" } },
      { block: "media_clips", as: "shot", paths: { $input: "photo" }, duration: { $param: "shot_sec" }, scale: "fit" },
    ]),
    rough: stage([{ block: "preview", times, checkpoint: "rough_cut" }]),
    style: stage([{ block: "preview", times, checkpoint: "styled" }]),
    export: stage([
      { block: "preview", times, checkpoint: "pre_export" },
      { block: "export_video", resolution: 720 },
    ]),
  },
};

describe("plan: rotation advice", () => {
  it("is left out when the pack never crops the photo", async () => {
    const dir = await makePack({
      manifest: {
        inputs: [{ id: "photo", role: "photo", type: "image", count: 1, constraints: { minPixels: 720 } }],
        build: wholePhoto,
      },
      files: { "example/inputs.json": JSON.stringify({ photo: "p.png" }) },
    });
    const photo = path.join(path.dirname(dir), "p.png");
    await writeFile(photo, "png");
    const plan = await planProduction({ pack: await loadPack(dir), inputs: { photo } });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.agentChecks).toEqual(["photo: run inspect_media and check minPixels 720"]);
  });
});
