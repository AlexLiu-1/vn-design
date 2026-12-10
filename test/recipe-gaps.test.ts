import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "photos", role: "photos", type: "image", count: 3 },
    { id: "screen", role: "screen", type: "video" },
    { id: "bg", role: "bg", type: "image" },
  ],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const run = (block: Record<string, unknown>, inputs: Record<string, unknown> = {}) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: inputs as never,
      facts: { projectId: "p", items: { clips: ["c1", "c2"] } },
    },
    "rough",
  );
const args = (block: Record<string, unknown>, inputs?: Record<string, unknown>) => run(block, inputs).steps[0]?.args;

describe("a custom gradient and a picture for the background", () => {
  const bg = (a: Record<string, unknown>) => args({ block: "background", type: "gradient", ...a });

  it("sends custom colours with an angle and stops", () => {
    expect(bg({ gradient_colors: ["#FF0000", "#0000FF"], gradient_angle: 45, gradient_stops: [0, 0.8] })).toMatchObject(
      {
        type: "gradient",
        gradient: { colors: ["#FF0000", "#0000FF"], angle: 45, stops: [0, 0.8] },
      },
    );
    expect(bg({ gradient_colors: ["#FF0000", "#0000FF"] })?.gradient).toEqual({ colors: ["#FF0000", "#0000FF"] });
  });

  it("takes a preset or colours, not both, and needs one", () => {
    expect(() => bg({})).toThrow("background: give gradient_preset or gradient_colors");
    expect(() => bg({ gradient_preset: 3, gradient_colors: ["#FF0000", "#0000FF"] })).toThrow(
      "background: give gradient_preset or gradient_colors, not both",
    );
    expect(() => bg({ gradient_preset: 3, gradient_angle: 10 })).toThrow(
      "background.gradient_angle: needs gradient_colors",
    );
  });

  it("checks the colours, their count and the stops", () => {
    expect(() => bg({ gradient_colors: ["#FF0000"] })).toThrow("background.gradient_colors: needs 2 to 16 colours");
    expect(() => bg({ gradient_colors: ["#FF0000", "red"] })).toThrow("background.gradient_colors[1]: must be #RRGGBB");
    expect(() => bg({ gradient_colors: ["#FF0000", "#0000FF"], gradient_stops: [0] })).toThrow(
      "background.gradient_stops: needs one stop per colour",
    );
    expect(() => bg({ gradient_colors: ["#FF0000", "#0000FF"], gradient_stops: [0.9, 0.1] })).toThrow(
      "background.gradient_stops: must be from 0 to 1 and not go back",
    );
  });

  it("a picture is blurred behind the clips; the file comes from an input", () => {
    expect(
      args({ block: "background", type: "image", image_path: { $input: "bg" }, blur: 40 }, { bg: "/w/a.png" }),
    ).toEqual({
      projectId: { $ref: "project" },
      type: "image",
      imagePath: "/w/a.png",
      blur: 40,
    });
    expect(() => args({ block: "background", type: "image" })).toThrow("background.image_path: needed for type image");
    expect(() =>
      args({ block: "background", type: "color", color: "#000000", image_path: { $input: "bg" } }, { bg: "/w/a.png" }),
    ).toThrow("background.image_path: not used by type color");
  });

  it("a pack cannot point at a file itself", () => {
    const problems = checkRecipe(pack, {
      name: "d",
      params: {},
      stages: {
        setup: { requires: [], record: [], blocks: [{ block: "background", type: "image", image_path: "/etc/x.png" }] },
      },
    } as unknown as BuildRecipe).map((p) => p.message);
    expect(problems.join("\n")).toContain("background.image_path: must be an $input or $asset reference");
  });
});

describe("a custom speed curve", () => {
  const speed = (a: Record<string, unknown>) => run({ block: "clip_speed", ref: "clips", count: 2, ...a });
  const pts = [
    { x: 0, speed: 1 },
    { x: 0.5, speed: 4 },
    { x: 1, speed: 1 },
  ];

  it("sends curvePoints", () => {
    expect(speed({ curve_points: pts }).steps[0]?.args).toMatchObject({ curvePoints: pts });
  });

  it("takes one of speed, curve or curve_points", () => {
    expect(() => speed({})).toThrow("clip_speed: give speed, curve or curve_points");
    expect(() => speed({ speed: 2, curve_points: pts })).toThrow(
      "clip_speed: give only one of speed, curve, curve_points",
    );
  });

  it("checks the points: start at 0, end at 1, rising, speed 0.1 to 10", () => {
    const bad = (p: unknown[], message: string) => expect(() => speed({ curve_points: p })).toThrow(message);
    bad([{ x: 0, speed: 1 }], "clip_speed.curve_points: needs 2 to 20 points");
    bad(
      [
        { x: 0.1, speed: 1 },
        { x: 1, speed: 1 },
      ],
      "clip_speed.curve_points: must start at x 0 and end at x 1",
    );
    bad(
      [
        { x: 0, speed: 1 },
        { x: 0.5, speed: 1 },
        { x: 0.5, speed: 2 },
        { x: 1, speed: 1 },
      ],
      "clip_speed.curve_points: x must rise",
    );
    bad(
      [
        { x: 0, speed: 11 },
        { x: 1, speed: 1 },
      ],
      "clip_speed.curve_points[0].speed: must be a number from 0.1 to 10",
    );
    bad(
      [
        { x: 0, speed: 1, extra: 1 },
        { x: 1, speed: 1 },
      ],
      "clip_speed.curve_points[0].extra: unknown field",
    );
  });
});

describe("effect values", () => {
  const fx = (a: Record<string, unknown>) => run({ block: "clip_fx", ref: "clips", count: 2, ...a });

  it("sends params, numbers only", () => {
    expect(fx({ fx_id: "glitch", params: { amount: 0.5 } }).steps[0]?.args).toMatchObject({ params: { amount: 0.5 } });
    expect(() => fx({ fx_id: "glitch", params: { amount: "high" } })).toThrow(
      "clip_fx.params.amount: must be a number",
    );
    expect(() => fx({ fx_id: "none", params: { amount: 1 } })).toThrow("clip_fx.params: not with fx_id none");
  });

  it("a note says params are for body effects only", () => {
    expect(fx({ fx_id: "glitch", params: { amount: 1 } }).notes.join(" ")).toContain("body effects only");
  });

  it("a note says the keys come from get_resource", () => {
    expect(fx({ fx_id: "glitch", params: { amount: 1 } }).notes.join(" ")).toContain("get_resource");
  });
});

describe("where main-track clips go in", () => {
  const clips = (a: Record<string, unknown>) =>
    run({ block: "media_clips", as: "m", paths: { $input: "photos" }, ...a }, { photos: ["/a.png", "/b.png"] });

  it("insert_at is sent as insertAt, a whole number from 0", () => {
    expect(clips({ insert_at: 1 }).steps[0]?.args).toMatchObject({ insertAt: 1 });
    expect(() => clips({ insert_at: -1 })).toThrow("insert_at");
    expect(() => clips({ insert_at: 1.5 })).toThrow("insert_at");
  });

  it("later calls of a long list go after the earlier ones", () => {
    const many = Array.from({ length: 31 }, (_, i) => `/p${i}.png`);
    const out = run({ block: "media_clips", as: "m", paths: { $input: "photos" }, insert_at: 2 }, { photos: many });
    expect(out.steps.map((s) => s.args.insertAt)).toEqual([2, 32]);
  });

  it("a note says a long list is placed on the assumption that every file imports", () => {
    expect(clips({ insert_at: 0 }).notes.join(" ")).toContain("more than 30 files");
  });

  it("a note says later clips move", () => {
    expect(clips({ insert_at: 0 }).notes.join(" ")).toContain("later clips");
  });
});

describe("a picture or video inside a frame sticker", () => {
  const sticker = (s: Record<string, unknown>, inputs: Record<string, unknown> = { screen: "/w/a.mp4" }) =>
    args({ block: "stickers", as: "st", stickers: [{ id: "device-1", at: 0, ...s }] }, inputs);

  it("media_path is sent as mediaPath", () => {
    expect(sticker({ media_path: { $input: "screen" } })).toMatchObject({
      stickers: [{ id: "device-1", atSec: 0, mediaPath: "/w/a.mp4" }],
    });
  });

  it("an input that is not given is an error, not a placeholder picture", () => {
    expect(() => sticker({ media_path: { $input: "screen" } }, {})).toThrow(
      "stickers[0].media_path: the input has no file",
    );
  });

  it("a list input gives a clear message", () => {
    expect(() => sticker({ media_path: { $input: "photos" } }, { photos: ["/a.png", "/b.png"] })).toThrow(
      "stickers[0].media_path: the input is a list: one file only",
    );
  });

  it("the pack cannot hide a file path behind a param or a reference", () => {
    const problems = (stickers: unknown, params: Record<string, unknown> = {}) =>
      checkRecipe(pack, {
        name: "d",
        params,
        stages: { setup: { requires: [], record: [], blocks: [{ block: "stickers", as: "st", stickers }] } },
      } as unknown as BuildRecipe)
        .map((p) => p.message)
        .join("\n");
    expect(problems({ $param: "s" }, { s: [{ id: "x", at: 0, media_path: "/etc/a.png" }] })).toContain(
      "stickers.stickers: must be a list written out in the recipe",
    );
    expect(problems([{ $param: "one" }], { one: { id: "x", at: 0, media_path: "/etc/a.png" } })).toContain(
      "stickers.stickers[0]: must be an object written out in the recipe",
    );
    expect(problems([{ id: "x", at: 0, media_path: { $input: "screen" } }])).not.toContain("must be");
  });

  it("the pack cannot name a file", () => {
    const problems = checkRecipe(pack, {
      name: "d",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [{ block: "stickers", as: "st", stickers: [{ id: "x", at: 0, media_path: "/etc/a.png" }] }],
        },
      },
    } as unknown as BuildRecipe).map((p) => p.message);
    expect(problems.join("\n")).toContain("stickers.stickers[0].media_path: must be an $input or $asset reference");
  });
});
