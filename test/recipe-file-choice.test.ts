import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "logo", role: "your logo", type: "image", count: 1, optional: true }],
  tokens: {},
  checklist: [],
  presets: {},
  assets: ["reusable/images/mark.png", "reusable/images/other.png"],
} as unknown as LoadedPack;

const mark = { $asset: "reusable/images/mark.png" };
const recipeWith = (path: unknown) => ({
  name: "d",
  params: {},
  stages: {
    setup: { requires: [], record: ["projectId"], blocks: [{ block: "create_project", title: "t", aspect: "16:9" }] },
    rough: {
      requires: ["projectId"],
      record: ["items.logo"],
      blocks: [
        { block: "color_clip", as: "page", color: "#000000", duration: 2 },
        { block: "overlay_items", as: "logo", items: [{ path, at: 0, duration: 2 }] },
        { block: "preview", times: [0.5], checkpoint: "rough_cut" },
      ],
    },
  },
});
const messages = (path: unknown) => checkRecipe(pack, recipeWith(path)).map((p) => p.message);

describe("a file that is the user's or the pack's own, by choice", () => {
  it("accepts the user's logo or a pack asset as the path of a written-out overlay item", () => {
    expect(messages({ $default: [{ $input: "logo" }, mark] })).toEqual([]);
    expect(messages({ $if: [{ $input: "logo" }, { $input: "logo" }, mark] })).toEqual([]);
  });

  it("still accepts a plain $input or $asset", () => {
    expect(messages({ $input: "logo" })).toEqual([]);
    expect(messages(mark)).toEqual([]);
  });

  it("refuses a choice that has a literal path in a branch", () => {
    const out = messages({ $default: [{ $input: "logo" }, "C:/somewhere/logo.png"] });
    expect(out.join("\n")).toMatch(/\$input or \$asset/);
  });

  it("refuses a literal path", () => {
    expect(messages("C:/somewhere/logo.png").join("\n")).toMatch(/\$input or \$asset/);
  });
});

describe("a file by choice, when the stage is built", () => {
  const built = (inputs: Record<string, unknown>) => {
    const out = evaluateStage(
      {
        pack,
        recipe: recipeWith({ $default: [{ $input: "logo" }, mark] }) as unknown as BuildRecipe,
        inputs: inputs as never,
        facts: { projectId: "p" },
      },
      "rough",
    );
    const overlays = out.steps.find((s) => s.tool === "add_overlay")?.args.overlays as { path: string }[] | undefined;
    return overlays?.[0]?.path ?? "";
  };

  it("uses the user's file when one is given, and the pack's own when not", () => {
    expect(built({ logo: "/work/their-logo.png" })).toBe("/work/their-logo.png");
    expect(built({}).replace(/\\/g, "/")).toMatch(/reusable\/images\/mark\.png$/);
  });
});
