import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Facts } from "../src/sequence/types.js";
import { estimateWidth } from "../src/text/width.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
  vn: {},
} as unknown as LoadedPack;

const page = (i: number, title: string, startSec: number, endSec: number) => ({
  id: `p${i}`,
  title,
  text: `Headline ${i}`,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});
const pages = [page(1, "Signal", 0, 4), page(2, "Build", 4, 8), page(3, "Ship", 8, 12)];

const run = (blocks: Record<string, unknown>[], facts: Facts = {}) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "demo",
        params: {},
        stages: { rough: { requires: [], record: [], blocks } },
      } as unknown as BuildRecipe,
      inputs: {},
      facts: { projectId: "p", pages, ...facts },
    },
    "rough",
  );

describe("the number of a page, padded and as a total", () => {
  const number = (extra: Record<string, unknown>, list = pages) =>
    run(
      [{ block: "page_titles", as: "n", pages: { $fact: "pages" }, field: "number", y: 0.1, font_size: 20, ...extra }],
      {
        pages: list,
      },
    ).steps.map((s) => s.args.content);

  it("padded gives two digits: 01, 02, ... 12", () => {
    expect(number({ numbering: "padded" })).toEqual(["01", "02", "03"]);
    const twelve = Array.from({ length: 12 }, (_, i) => page(i + 1, `S${i}`, i, i + 1));
    expect(number({ numbering: "padded" }, twelve).slice(-1)).toEqual(["12"]);
  });

  it("none gives no number: the prefix and the suffix are the text of every page", () => {
    expect(number({ numbering: "none", prefix: "Launch", suffix: " 2026" })).toEqual([
      "Launch 2026",
      "Launch 2026",
      "Launch 2026",
    ]);
  });

  it("total gives the number of pages, padded, on every page, with the prefix", () => {
    expect(number({ numbering: "total", prefix: "/" })).toEqual(["/03", "/03", "/03"]);
  });
});

describe("page_nav: the titles of all the pages in a row, the one of the page lit", () => {
  const nav = (extra: Record<string, unknown> = {}, list = pages) =>
    run(
      [
        {
          block: "page_nav",
          as: "nav",
          pages: { $fact: "pages" },
          right: 0.95,
          gap: 0.0146,
          y: 0.1,
          font_size: 6,
          em: 0.003,
          letter_spacing: 0,
          text_case: "upper",
          color: "#FFFFFF",
          active_color: "#FF5722",
          active_opacity: 1,
          dim_opacity: 0.35,
          ...extra,
        },
      ],
      { pages: list },
    );

  it("adds one text for each title on each page: the row of the page, in order", () => {
    const out = nav();
    expect(out.steps).toHaveLength(9);
    expect(out.steps.map((s) => s.args.content)).toEqual([
      ...["Signal", "Build", "Ship"],
      ...["Signal", "Build", "Ship"],
      ...["Signal", "Build", "Ship"],
    ]);
    expect(out.steps.slice(0, 3).every((s) => s.args.atSec === 0 && s.args.durationSec === 4)).toBe(true);
    expect(out.steps.slice(3, 6).every((s) => s.args.atSec === 4)).toBe(true);
    expect(out.steps[0]?.saveAs).toBe("nav");
  });

  it("lights the title of the page and dims the others", () => {
    const out = nav();
    const lit = out.steps.map((s) => [s.args.color, s.args.opacity]);
    expect(lit.slice(0, 3)).toEqual([
      ["#FF5722", 1],
      ["#FFFFFF", 0.35],
      ["#FFFFFF", 0.35],
    ]);
    expect(lit.slice(3, 6)[1]).toEqual(["#FF5722", 1]);
    expect(lit.slice(6, 9)[2]).toEqual(["#FF5722", 1]);
  });

  it("sets the row right-aligned: the last title ends at right, each other ends a gap before the next one starts", () => {
    const out = nav();
    const w = (s: string) => estimateWidth(s, { size: 6, em: 0.003, textCase: "upper" });
    const edges = out.steps.slice(0, 3).map((s) => (s.args.x as number) + w(String(s.args.content)) / 2);
    expect(edges[2]).toBeCloseTo(0.95, 2);
    expect(edges[1]).toBeCloseTo(0.95 - w("Ship") - 0.0146, 2);
    expect(edges[0]).toBeCloseTo(0.95 - w("Ship") - 0.0146 - w("Build") - 0.0146, 2);
    expect(out.steps.every((s) => s.args.alignment === "right")).toBe(true);
    // every page has the same row
    expect(out.steps.slice(3, 6).map((s) => s.args.x)).toEqual(out.steps.slice(0, 3).map((s) => s.args.x));
  });

  it("an optional list that is not in the facts adds nothing; the edge, the gap and the size are needed", () => {
    expect(
      run(
        [
          {
            block: "page_nav",
            as: "nav",
            optional: true,
            right: 0.9,
            gap: 0.01,
            y: 0.1,
            font_size: 6,
            color: "#FFFFFF",
            active_color: "#FF0000",
          },
        ],
        {
          pages: undefined,
        },
      ).steps,
    ).toEqual([]);
    expect(() => nav({ right: undefined })).toThrow("page_nav.right");
    expect(() => nav({ font_size: undefined })).toThrow("page_nav.font_size");
    expect(() => nav({ dim_opacity: 2 })).toThrow("page_nav.dim_opacity");
  });
});

describe("VN takes whole font sizes", () => {
  const label = (size: number) =>
    run([{ block: "title_text", as: "t", content: "REEL", at: 0, duration: 4, y: 0.1, font_size: size, left: 0.1 }]);

  it("a size with decimals is rounded, the way VN stores it, and the edge is held by the rounded size", () => {
    expect(label(3.5).steps[0]?.args.fontSize).toBe(4);
    expect(label(3.4).steps[0]?.args.fontSize).toBe(3);
    expect(label(3.5).steps[0]?.args.x).toBe(label(4).steps[0]?.args.x);
    expect(label(3.5).notes.join(" ")).toContain("whole");
    expect(label(4).notes.join(" ")).not.toContain("whole");
  });

  it("page_nav rounds the size too", () => {
    const wide = (size: number) =>
      run([
        {
          block: "page_nav",
          as: "n",
          pages: { $fact: "pages" },
          right: 0.9,
          gap: 0.01,
          y: 0.1,
          font_size: size,
          color: "#FFFFFF",
          active_color: "#FF0000",
        },
      ]).steps.map((s) => s.args.x);
    expect(wide(6.4)).toEqual(wide(6));
  });
});
