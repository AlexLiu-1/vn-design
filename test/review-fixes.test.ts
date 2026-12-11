import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Facts } from "../src/sequence/types.js";
import { textUnits } from "../src/text/width.js";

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

const page = (i: number, startSec: number, endSec: number) => ({
  id: `p${i}`,
  title: `Page ${i}`,
  text: `Text ${i}`,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});
const pages = [page(1, 0, 4), page(2, 4, 8), page(3, 8, 9)];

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

describe("an entrance or an exit is at most half of its item: checked before VN is called", () => {
  const animate = (extra: Record<string, unknown>, count = 3, list = pages) =>
    run([{ block: "animate_items", ref: "t", count, animation: "fade", pages: { $fact: "pages" }, ...extra }], {
      pages: list,
      items: { t: Array.from({ length: count }, (_, i) => `t${i}`) },
    });

  it("passes when every item is at least twice as long as the animation", () => {
    expect(animate({ duration: 0.5 }).steps).toHaveLength(3);
    expect(animate({ duration: 0.5, out_animation: "fade", out_duration: 0.5 }).steps).toHaveLength(3);
  });

  it("names the item, its length and the animation when one is longer than half of its item", () => {
    // the third page lasts 1 s: half of it is 0.5 s
    expect(() => animate({ duration: 0.8 })).toThrow("animate_items.duration: 0.8 s is more than half of p3 (1 s)");
    expect(() => animate({ duration: 0.4, out_animation: "fade", out_duration: 0.6 })).toThrow(
      "animate_items.out_duration: 0.6 s is more than half of p3",
    );
  });

  it("per_page items belong to each page in turn: a row of titles for every page", () => {
    const nine = run(
      [
        {
          block: "animate_items",
          ref: "n",
          count: 9,
          per_page: 3,
          animation: "fade",
          duration: 0.5,
          pages: { $fact: "pages" },
        },
      ],
      { items: { n: Array.from({ length: 9 }, (_, i) => `n${i}`) } },
    );
    expect(nine.steps).toHaveLength(9);
    expect(() =>
      run(
        [
          {
            block: "animate_items",
            ref: "n",
            count: 9,
            per_page: 3,
            animation: "fade",
            duration: 0.8,
            pages: { $fact: "pages" },
          },
        ],
        { items: { n: Array.from({ length: 9 }, (_, i) => `n${i}`) } },
      ),
    ).toThrow("p3");
  });

  it("needs as many items as pages times per_page, and does nothing special without pages", () => {
    expect(() => animate({ duration: 0.5 }, 2)).toThrow("animate_items.pages");
    expect(
      run([{ block: "animate_items", ref: "t", count: 3, animation: "fade", duration: 5 }], {
        items: { t: ["a", "b", "c"] },
      }).steps,
    ).toHaveLength(3);
  });
});

describe("follow_callouts with too many callouts for one set_keyframes call", () => {
  it("says which block and why, not only that keyframes has too many frames", () => {
    const panel = Array.from({ length: 26 }, (_, i) => ({
      id: `c${i}`,
      title: "1",
      text: "x",
      startSec: 2 + i * 3,
      endSec: 4 + i * 3,
      durationSec: 2,
    }));
    const place = { x: 0.5, y: 0.5, scale: 1 };
    expect(() =>
      run([{ block: "follow_callouts", ref: "a", start: place, states: { panel: [place] } }], {
        callouts: { panel },
        items: { a: ["a1"] },
      }),
    ).toThrow("follow_callouts: 26 callouts make 53 keyframes");
  });
});

describe("half-width forms are narrow", () => {
  it("count half an em, where a full-width letter counts like a Chinese character", () => {
    const halfwidthKatakana = String.fromCodePoint(0xff8a);
    const fullwidthLetter = String.fromCodePoint(0xff21);
    expect(textUnits(halfwidthKatakana)).toBe(0.5);
    expect(textUnits(fullwidthLetter)).toBeCloseTo(0.87, 5);
  });
});
