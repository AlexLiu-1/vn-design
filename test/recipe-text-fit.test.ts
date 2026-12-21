import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "wordmark", role: "the name", type: "text", count: 1, optional: true }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const stop = { block: "preview", times: [0.5], checkpoint: "rough_cut" };
const title = (content: unknown, extra: Record<string, unknown> = {}) => ({
  block: "title_text",
  as: "t",
  content,
  at: 0,
  duration: 2,
  font: "Inter-Bold",
  font_size: 30,
  x: 0.5,
  y: 0.5,
  ...extra,
});
const recipe = (block: unknown, params: Record<string, unknown> = {}) =>
  ({
    name: "d",
    params,
    stages: {
      setup: { requires: [], record: ["projectId"], blocks: [{ block: "create_project", title: "t", aspect: "16:9" }] },
      rough: {
        requires: ["projectId"],
        record: ["items.t"],
        blocks: [{ block: "color_clip", as: "page", color: "#000000", duration: 2 }, block, stop],
      },
    },
  }) as unknown as BuildRecipe;
const notes = (block: unknown, inputs: Record<string, unknown> = {}) =>
  evaluateStage({ pack, recipe: recipe(block), inputs: inputs as never, facts: { projectId: "p" } }, "rough").notes;

describe("a centred title that runs past the picture", () => {
  it("says so, by the estimated width of the text in its face", () => {
    // 40 letters of Inter Bold at size 30 are about 0.00265 x 30 x 0.6 x 40 = 1.9 of the picture's width
    const out = notes(title("AI-made video that stays editable in VN"));
    expect(out.join("\n")).toMatch(/runs past the (left|right) edge of the picture/);
  });

  it("is quiet when the text fits, and counts the widest line of several", () => {
    expect(notes(title("VN Design")).join("\n")).not.toMatch(/runs past/);
    expect(notes(title("AI-made video\nthat stays editable in VN", { font_size: 14 })).join("\n")).not.toMatch(
      /runs past/,
    );
  });

  it("looks at where the box sits: a text near the edge runs past it", () => {
    expect(notes(title("VN Design", { x: 0.95 })).join("\n")).toMatch(/runs past the right edge/);
  });
});

describe("the default words of a pack", () => {
  const longDefault = { $default: [{ $input: "wordmark" }, { $param: "wordmark" }] };
  const withDefault = (text: string) => recipe(title(longDefault), { wordmark: text });

  it("pack check names a default that does not fit, even when the placeholder input does", () => {
    const out = checkRecipe(pack, withDefault("AI-made video that stays editable in VN")).map((p) => p.message);
    expect(out.join("\n")).toMatch(/default words/);
    expect(out.join("\n")).toMatch(/runs past/);
  });

  it("is quiet when the default fits", () => {
    expect(checkRecipe(pack, withDefault("VN Design")).map((p) => p.message)).toEqual([]);
  });
});
