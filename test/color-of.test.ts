import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { colorOf } from "../src/recipe/blocks/shared.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

describe("colorOf", () => {
  it("takes #RRGGBB, and #RRGGBBAA, none and colour names only when asked", () => {
    expect(() => colorOf("#112233", "x")).not.toThrow();
    expect(() => colorOf("#11223380", "x", { alpha: true })).not.toThrow();
    expect(() => colorOf("none", "x", { none: true })).not.toThrow();
    expect(() => colorOf("navy", "x", { names: ["navy", "red"] })).not.toThrow();
    expect(() => colorOf("#11223380", "x")).toThrow("x: must be #RRGGBB");
    expect(() => colorOf("none", "x")).toThrow("x: must be #RRGGBB");
    expect(() => colorOf("navy", "x")).toThrow("x: must be #RRGGBB");
    expect(() => colorOf(12, "x")).toThrow("x: must be #RRGGBB");
    expect(() => colorOf("#1122334", "x", { alpha: true })).toThrow();
  });

  it("builds the message from what it takes", () => {
    const say = (opts: Parameters<typeof colorOf>[2]) => {
      try {
        colorOf("bad", "at", opts);
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    };
    expect(say({})).toBe("at: must be #RRGGBB");
    expect(say({ alpha: true })).toBe("at: must be #RRGGBB or #RRGGBBAA");
    expect(say({ none: true })).toBe("at: must be #RRGGBB or none");
    expect(say({ alpha: true, none: true })).toBe("at: must be #RRGGBB, #RRGGBBAA or none");
    expect(say({ names: ["navy", "red"] })).toBe("at: must be a VN colour name (navy, red) or #RRGGBB");
  });
});

describe("overlays start times", () => {
  const pack = {
    name: "demo",
    version: "0.1",
    dir: ".",
    inputs: [{ id: "photos", role: "photo", type: "image", count: 40 }],
    tokens: {},
    checklist: [],
    presets: {},
  } as unknown as LoadedPack;
  const overlays = (at: unknown) =>
    evaluateStage(
      {
        pack,
        recipe: {
          name: "d",
          params: {},
          stages: {
            rough: {
              requires: [],
              record: [],
              blocks: [{ block: "overlays", as: "o", paths: { $input: "photos" }, at }],
            },
          },
        } as unknown as BuildRecipe,
        inputs: { photos: ["/a.png", "/b.png"] } as never,
        facts: { projectId: "p" },
      },
      "rough",
    );

  it("says what is wrong with a start time", () => {
    expect(() => overlays(-1)).toThrow("overlays.at: must be 0 or more");
    expect(() => overlays(400000)).toThrow("overlays.at: must be at most 360000");
    expect(() => overlays("soon")).toThrow("overlays.at: must be a number or a list of numbers");
    expect(() => overlays([0, -1])).toThrow("overlays.at[1]: must be 0 or more");
    expect(() => overlays([0, 400000])).toThrow("overlays.at[1]: must be at most 360000");
    expect(() => overlays([0, "x"])).toThrow("overlays.at[1]: must be a number");
    expect(() => overlays([0, 5])).not.toThrow();
  });
});
