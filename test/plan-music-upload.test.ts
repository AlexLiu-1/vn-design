import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { gridInputs, gridParams, presets } from "./helpers/grid-pack.js";
import { makePack } from "./helpers/pack.js";

const sample = JSON.parse(
  readFileSync(new URL("../packs/video-style/city-grid-beat/manifest.json", import.meta.url), "utf8"),
).build;

/** The grid-beat pack whose music block does (or does not) read the beats. */
async function packWith(analyze: boolean) {
  const build = JSON.parse(JSON.stringify({ ...sample, params: { ...gridParams } }));
  const music = build.stages.setup.blocks.find((b: { block: string }) => b.block === "music");
  if (!analyze) music.analyze = false;
  const dir = await makePack({
    manifest: { inputs: gridInputs, build },
    files: {
      "reusable/vn-presets.json": presets({ music: null }),
      "example/inputs.json": JSON.stringify({ main_image: "city.png", title: "Night city" }),
    },
  });
  const image = path.join(path.dirname(dir), "city.png");
  const song = path.join(path.dirname(dir), "song.mp3");
  await writeFile(image, "png");
  await writeFile(song, "mp3");
  return { pack: await loadPack(dir), inputs: { main_image: image, title: "t", music: song } };
}

describe("plan: beat detection upload", () => {
  it("is announced when the music block reads the beats", async () => {
    const { pack, inputs } = await packWith(true);
    const plan = await planProduction({ pack, inputs });
    expect(plan.uploadSteps).toHaveLength(1);
    expect(plan.permissions.uploads).toBe(true);
  });

  it("is not announced for a plain background track", async () => {
    const { pack, inputs } = await packWith(false);
    const plan = await planProduction({ pack, inputs });
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.permissions.uploads).toBe(false);
    expect(plan.totalSteps.max).toBe(plan.totalSteps.min);
  });
});
