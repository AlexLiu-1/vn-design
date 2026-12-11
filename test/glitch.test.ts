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

const recipe = (blocks: Record<string, unknown>[], stage: Stage): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { [stage]: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], stage: Stage, facts: Facts = {}) =>
  evaluateStage({ pack, recipe: recipe(blocks, stage), inputs: {}, facts: { projectId: "p", ...facts } }, stage);

const page = (id: string, startSec: number, endSec: number) => ({
  id,
  title: `Title ${id}`,
  text: `Text ${id}`,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});
const pages = [page("a", 0, 5), page("b", 5, 10)];
type Args = Record<string, unknown>;

describe("page_titles with a blend mode", () => {
  const titles = (extra: Record<string, unknown>) =>
    run(
      [{ block: "page_titles", as: "t", pages, font_size: 30, x: 0.5, y: 0.4, alignment: "center", ...extra }],
      "rough",
    );

  it("sends the blend mode with the text, for the coloured layers of a split-colour title", () => {
    const [first] = titles({ blend_mode: "screen", color: "#00F0FF" }).steps;
    expect(first?.args).toMatchObject({ blendMode: "screen", color: "#00F0FF", x: 0.5, content: "Title a" });
  });

  it("refuses a blend mode that VN does not have", () => {
    expect(() => titles({ blend_mode: "glow" })).toThrow("blend_mode");
  });
});

describe("glitch_keyframes", () => {
  const glitch = (extra: Record<string, unknown> = {}) =>
    run(
      [
        {
          block: "glitch_keyframes",
          ref: "title",
          pages,
          x: 0.5,
          y: 0.4,
          at: [3.7],
          shakes: [
            { dx: -0.003, dy: 0.001 },
            { dx: 0.004, dy: -0.002 },
          ],
          ...extra,
        },
      ],
      "style",
      { items: { title: ["t0", "t1"] } },
    ).steps.filter((s) => s.tool === "set_keyframes");
  const frames = (s: { args: Args } | undefined) => s?.args.keyframes as Array<Record<string, number>>;

  it("makes one set of keyframes for each page's text: at rest at the base place, then a burst of shakes, then at rest", () => {
    const steps = glitch();
    expect(steps).toHaveLength(2);
    const f = frames(steps[0]);
    // the base place first, the burst starts 3.7 s into the page, two shakes 0.06 s apart, then back
    expect(f.map((k) => [k.atSec, k.x, k.y])).toEqual([
      [0, 0.5, 0.4],
      [3.7, 0.5, 0.4],
      [3.76, 0.497, 0.401],
      [3.82, 0.504, 0.398],
      [3.88, 0.5, 0.4],
    ]);
  });

  it("times the keyframes of the second page on the timeline, not in its page", () => {
    const f = frames(glitch()[1]);
    expect(f.map((k) => k.atSec)).toEqual([5, 8.7, 8.76, 8.82, 8.88]);
  });

  it("takes several bursts and an own length of a step", () => {
    const f = frames(glitch({ at: [1, 3], step_sec: 0.08 })[0]);
    expect(f.map((k) => k.atSec)).toEqual([0, 1, 1.08, 1.16, 1.24, 3, 3.08, 3.16, 3.24]);
  });

  it("refuses a burst that does not fit in its page and a step VN cannot take; more than 50 keyframes go in more calls", () => {
    expect(() => glitch({ at: [4.9] })).toThrow("does not end before page a ends");
    expect(() => glitch({ step_sec: 0.04 })).toThrow("step_sec");
    const many = glitch({ at: Array.from({ length: 20 }, (_, i) => i * 1.2), pages: [page("a", 0, 30)] });
    const calls = many.map((s) => (s.args.keyframes as unknown[]).length);
    expect(calls.length).toBeGreaterThan(1);
    expect(Math.max(...calls)).toBe(50);
  });

  it("refuses what is missing or wrong", () => {
    expect(() => glitch({ shakes: [] })).toThrow("shakes");
    expect(() => glitch({ shakes: [{ dx: 0.1 }] })).toThrow("shakes[0].dy");
    expect(() => glitch({ at: [] })).toThrow("at");
    expect(() => glitch({ x: undefined })).toThrow("x");
  });
});
