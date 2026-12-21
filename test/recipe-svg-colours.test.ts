import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";

const dir = mkdtempSync(path.join(tmpdir(), "svg-colours-"));
mkdirSync(path.join(dir, "reusable", "svg"), { recursive: true });
writeFileSync(
  path.join(dir, "reusable", "svg", "art.svg"),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" data-vn-reason="group"><rect width="10" height="10" fill="#FF6B35"/><circle r="3" cx="5" cy="5" fill="#141226" stroke="#fff6e9"/><path d="M0 0" fill="#f60"/></svg>',
);

const pack = {
  name: "demo",
  version: "0.1",
  dir,
  inputs: [{ id: "accent", role: "accent", type: "colour", count: 1, optional: true }],
  tokens: {},
  checklist: [],
  presets: {},
  assets: ["reusable/svg/art.svg"],
} as unknown as LoadedPack;

const recipe = (svgColors: unknown) => ({
  name: "d",
  params: {},
  stages: {
    setup: { requires: [], record: ["projectId"], blocks: [{ block: "create_project", title: "t", aspect: "16:9" }] },
    rough: {
      requires: ["projectId"],
      record: ["items.art"],
      blocks: [
        { block: "color_clip", as: "page", color: "#000000", duration: 2 },
        {
          block: "overlay_items",
          as: "art",
          items: [{ path: { $asset: "reusable/svg/art.svg" }, at: 0, duration: 2 }],
        },
        { block: "preview", times: [0.5], checkpoint: "rough_cut" },
      ],
    },
    style: {
      requires: ["projectId", "items.art"],
      record: [],
      blocks: [
        { block: "overlay_edit", ref: "art", index: 0, svg_colors: svgColors },
        { block: "preview", times: [0.5], checkpoint: "styled" },
      ],
    },
  },
});
const messages = (svgColors: unknown) => checkRecipe(pack, recipe(svgColors)).map((p) => p.message);

describe("the original colours of svg_colors", () => {
  it("accepts colours the pack's svg has, in any letter case and in short form", () => {
    expect(
      messages([
        { original: "#FF6B35", color: "#6D4AFF" },
        { original: "#141226", color: "#000000" },
        { original: "#FFF6E9", color: "#FFFFFF" },
      ]),
    ).toEqual([]);
    expect(messages([{ original: "#ff6b35", color: "#6D4AFF" }])).toEqual([]);
    // a short form in the svg is the long form: #f60 is #FF6600
    expect(messages([{ original: "#FF6600", color: "#6D4AFF" }])).toEqual([]);
  });

  it("refuses an original that is in none of the svg files the recipe names", () => {
    const out = messages([
      { original: "#FF6B35", color: "#6D4AFF" },
      { original: "#FACC15", color: "#6D4AFF" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/#FACC15/);
    expect(out[0]).toMatch(/reusable\/svg\/art\.svg/);
  });
});
