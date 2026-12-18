import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";

const recipe = {
  name: "demo",
  params: {},
  stages: {
    setup: { requires: [], record: ["projectId"], blocks: [{ block: "create_project", title: "t", aspect: "16:9" }] },
    rough: {
      requires: ["projectId", "timeline"],
      record: [],
      blocks: [
        { block: "color_clip", as: "page", color: "#000000", duration: { $fact: "timeline.total" } },
        { block: "preview", times: [1], checkpoint: "rough_cut" },
      ],
    },
  },
};

async function packIn(timeline: unknown): Promise<LoadedPack> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-tl-"));
  if (timeline !== undefined) {
    await mkdir(path.join(dir, "example"), { recursive: true });
    await writeFile(path.join(dir, "example", "facts.rough.json"), JSON.stringify({ projectId: "p", timeline }));
  }
  return {
    name: "demo",
    version: "0.1",
    dir,
    inputs: [],
    tokens: {},
    checklist: [],
    presets: {},
  } as unknown as LoadedPack;
}

describe("a dry run of a recipe that reads facts.timeline", () => {
  it("borrows the timeline of the pack's example facts", async () => {
    expect(checkRecipe(await packIn({ total: 3 }), recipe).map((p) => p.message)).toEqual([]);
  });

  it("still says the fact is needed when the pack has no example timeline", async () => {
    const messages = checkRecipe(await packIn(undefined), recipe).map((p) => p.message);
    expect(messages.join("\n")).toContain("facts.timeline is required");
  });
});
