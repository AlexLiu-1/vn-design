import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Facts, Stage } from "../src/sequence/types.js";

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

const recipe = (blocks: Record<string, unknown>[], stage: Stage = "rough"): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { [stage]: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], facts: Facts = {}) =>
  evaluateStage({ pack, recipe: recipe(blocks), inputs: {}, facts: { projectId: "p", ...facts } }, "rough");

const page = (id: string, text: string, startSec: number, endSec: number) => ({
  id,
  title: `Name ${id}`,
  text,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});
const pages = [page("a", "One agent. Every HTML video engine.", 0, 5), page("b", "Short quote", 5, 10)];
type Args = Record<string, unknown>;
const texts = (blocks: Record<string, unknown>[]) => run(blocks, { pages }).steps.map((s) => s.args as Args);
const lines = (a: Args) => String(a.content).split("\n");

const quote = {
  block: "page_titles",
  as: "q",
  pages: pages,
  field: "text",
  wrap: 3.5,
  font_size: 18,
};
// Lines 0.1 tall, the seam at 0.5.
const split = (part: string, extra: Record<string, unknown> = {}) => ({ at_y: 0.5, line_height: 0.1, part, ...extra });
const whole = (extra: Record<string, unknown> = {}) => texts([{ ...quote, y: 0.4, ...extra }]);

describe("page_titles delay", () => {
  it("starts the text later in its page and keeps its end", () => {
    const [first, second] = whole({ delay: 1.5 });
    expect(first).toMatchObject({ atSec: 1.5, durationSec: 3.5 });
    expect(second).toMatchObject({ atSec: 6.5, durationSec: 3.5 });
  });

  it("refuses a delay that leaves a page shorter than VN takes", () => {
    expect(() => whole({ delay: 4.99 })).toThrow("delay");
    expect(() => whole({ delay: -1 })).toThrow("delay");
  });
});

describe("page_titles split", () => {
  const part = (which: string, extra: Record<string, unknown> = {}, list = pages) =>
    run([{ ...quote, pages: list, split: split(which, extra) }]).steps.map((s) => s.args as Args);

  it("gives the first half of the lines above the seam and the rest below it, none lost and none twice", () => {
    const all = lines(whole()[0] as Args);
    expect(all.length).toBeGreaterThan(2);
    const above = lines(part("above")[0] as Args);
    const below = lines(part("below")[0] as Args);
    expect(above).toEqual(all.slice(0, Math.ceil(all.length / 2)));
    expect([...above, ...below]).toEqual(all);
  });

  it("puts the cut between two lines on the seam: the last upper line ends at the seam, the first lower one starts there", () => {
    for (const p of pages) {
      const above = part("above", {}, [p])[0] as Args;
      const below = part("below", {}, [p])[0] as Args;
      const up = lines(above).length;
      const down = lines(below).length;
      // the middle of a part of k lines that ends at the seam (above) or starts there (below)
      expect(above.y).toBeCloseTo(0.5 - (up * 0.1) / 2, 4);
      expect(below.y).toBeCloseTo(0.5 + (down * 0.1) / 2, 4);
    }
  });

  it("lets the last upper line reach below the seam by the overhang", () => {
    const base = part("above")[0] as Args;
    const over = part("above", { overhang: 0.02 })[0] as Args;
    expect((over.y as number) - (base.y as number)).toBeCloseTo(0.02, 4);
    // a negative overhang stops the last upper line short of the seam
    expect(((part("above", { overhang: -0.02 })[0] as Args).y as number) - (base.y as number)).toBeCloseTo(-0.02, 4);
    const below = part("below", { overhang: 0.02 })[0] as Args;
    expect((below.y as number) - ((part("below")[0] as Args).y as number)).toBeCloseTo(0.02, 4);
  });

  it("keeps a line on each side of a short text, and refuses a text of one line", () => {
    const one = [pages[1] as ReturnType<typeof page>];
    expect((part("above", {}, one)[0] as Args).content).toBe("Short");
    expect((part("below", {}, one)[0] as Args).content).toBe("quote");
    expect(() => run([{ ...quote, pages: [page("c", "Hi", 0, 5)], split: split("above") }])).toThrow(
      "needs at least two lines",
    );
  });

  it("works with delay, and the text no longer carries the wrap", () => {
    const [t] = run([{ ...quote, delay: 1, split: split("above") }]).steps.map((s) => s.args as Args);
    expect(t).toMatchObject({ atSec: 1, durationSec: 4 });
  });

  it("refuses what it cannot place", () => {
    const bad = (s: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      run([{ ...quote, ...extra, split: s }]);
    expect(() => bad({ at_y: 0.5, line_height: 0.1 })).toThrow("split.part");
    expect(() => bad({ ...split("above"), colour: 1 })).toThrow("split.colour: unknown field");
    expect(() => bad({ ...split("above"), at_y: 2 })).toThrow("split.at_y");
    expect(() => bad({ ...split("above"), overhang: 2 })).toThrow("split.overhang");
    expect(() => bad({ ...split("above"), overhang: -2 })).toThrow("split.overhang");
    expect(() => bad(split("above"), { wrap: undefined })).toThrow("needs wrap");
    expect(() => bad(split("above"), { y: 0.4 })).toThrow("y is not used with split");
  });
});
