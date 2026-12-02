import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import { loadPack } from "../src/pack/load.js";
import type { Facts, Stage } from "../src/sequence/types.js";

// The grid-beat recipe must generate exactly the steps the hardcoded flow generated before it was removed
// (fixtures in test/fixtures/grid-beat-steps, recorded from that flow).
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packDir = path.join(root, "packs", "video-style", "city-grid-beat");
const inputs = {
  main_image: "<pack>/example/grid-sample.png",
  title: "Night city",
  music: "<pack>/example/click-120bpm.m4a",
};

async function json<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, "utf8")) as T;
}

async function facts(stage: string): Promise<Facts> {
  if (stage === "setup") return {};
  return json(path.join(packDir, "example", `facts.${stage === "replace" ? "style" : stage}.json`));
}

const withoutRevision = (list: string[]) => list.filter((f) => f !== "revision");

describe("grid-beat recipe reproduces the former flow", () => {
  it.each(["setup", "rough", "style", "export", "replace"])("%s", async (stage) => {
    const pack = await loadPack(packDir);
    const seq = buildSequence({ pack, inputs, facts: await facts(stage), stage: stage as Stage });
    const before = await json<{ steps: unknown[]; needsFacts: string[] }>(
      path.join(root, "test", "fixtures", "grid-beat-steps", `${stage}.json`),
    );
    expect(seq.steps).toEqual(before.steps);
    expect(withoutRevision(seq.needsFacts)).toEqual(withoutRevision(before.needsFacts));
    expect(seq.needsFacts).toContain("revision");
  });

  it("style with a cell animation preset", async () => {
    const pack = await loadPack(packDir);
    pack.presets.cell_in = { kind: "clip_animation", id: "in/zoom", tool_value: "zoom", pro: false };
    const seq = buildSequence({ pack, inputs, facts: await facts("style"), stage: "style" });
    const before = await json<{ steps: unknown[] }>(
      path.join(root, "test", "fixtures", "grid-beat-steps", "style-animated.json"),
    );
    expect(seq.steps).toEqual(before.steps);
  });
});
