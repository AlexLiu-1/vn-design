import path from "node:path";
import { describe, expect, it } from "vitest";
import { type LoadedPack, reusableAssets } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: "/packs/demo",
  inputs: [{ id: "words", role: "the words", type: "text", count: 3 }],
  tokens: {},
  checklist: [],
  presets: {},
  assets: ["reusable/ring.svg"],
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], inputs: Record<string, unknown>) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: inputs as never, facts: { projectId: "p" } }, "rough");

describe("$input with an index", () => {
  it("takes one entry of a list input", () => {
    const out = run([{ block: "title_text", as: "t", content: { $input: "words", index: 1 }, at: 0, duration: 2 }], {
      words: ["one", "two", "three"],
    });
    expect(out.steps[0]?.args.content).toBe("two");
  });

  it("refuses an index that is not a whole number", () => {
    expect(() =>
      run([{ block: "title_text", as: "t", content: { $input: "words", index: -1 }, at: 0, duration: 2 }], {
        words: ["a"],
      }),
    ).toThrow("$input index must be a whole number");
  });
});

describe("$asset", () => {
  it("names a reusable file of the pack by its path inside the pack", () => {
    const out = run(
      [{ block: "overlays", as: "ring", paths: { $asset: "reusable/ring.svg" }, at: 0, duration: 2 }],
      {},
    );
    const overlays = out.steps[0]?.args.overlays as Array<{ path: string }>;
    expect(overlays[0]?.path).toBe(path.join("/packs/demo", "reusable", "ring.svg"));
  });

  it("is refused by pack check for a file that is not a listed reusable asset", () => {
    const bad = recipe([{ block: "overlays", as: "o", paths: { $asset: "../secret.svg" }, at: 0, duration: 2 }]);
    expect(
      checkRecipe(pack, bad)
        .map((p) => p.message)
        .join("\n"),
    ).toContain("$asset ../secret.svg is not a reusable asset of the pack");
  });

  it("lists only reusable assets under reusable/", () => {
    expect(
      reusableAssets([
        { path: "reusable/a.svg", rights: "reusable" },
        { path: "reusable\\b.png", rights: "reusable" },
        { path: "00-style-board/c.jpg", rights: "reusable" },
        { path: "reusable/d.jpg", rights: "reference-only" },
        { path: "reusable/../e.svg", rights: "reusable" },
      ]),
    ).toEqual(["reusable/a.svg", "reusable/b.png"]);
  });
});
