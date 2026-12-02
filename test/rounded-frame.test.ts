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
const run = (blocks: Record<string, unknown>[], facts: Facts = {}, stage: Stage = "rough") =>
  evaluateStage({ pack, recipe: recipe(blocks, stage), inputs: {}, facts: { projectId: "p", ...facts } }, stage);

const frame = { x: 0.25, y: 0.1111, width: 0.5, height: 0.7778 };
const shadow = { block: "rounded_frame", as: "sh", mode: "shadow", frame, at: 0, duration: 10 };
const corners = { block: "rounded_frame", as: "co", mode: "corners", frame, at: 0, duration: 10, color: "#F2F2F2" };
type Args = Record<string, unknown>;
const steps = (blocks: Record<string, unknown>[]) =>
  run(blocks).steps.map((s) => ({ tool: s.tool, args: s.args as Args }));

describe("rounded_frame", () => {
  it("draws a shadow as a rounded white rectangle with a drop shadow of a CSS box-shadow, a margin around the picture", () => {
    const [add, update] = steps([shadow]);
    expect(add?.tool).toBe("add_svg");
    const svg = String(add?.args.svg);
    // 0 20px 40px rgba(0,0,0,0.3): a blur of 40 px is a deviation of 20
    expect(svg).toContain('dy="20" stdDeviation="20" flood-color="#000000" flood-opacity="0.3"');
    expect(svg).toContain('rx="8"');
    // the margin is dy + blur = 60 px on every side of the 960 x 840 picture
    expect(svg).toContain('viewBox="0 0 1080 960.02"');
    expect(svg).toContain('x="60" y="60" width="960" height="840.02"');
    expect(add?.args).toMatchObject({ atSec: 0, durationSec: 10 });
    // the rectangle is set after add_svg, which does not take it with the svg
    expect(add?.args.frame).toBeUndefined();
    expect(update?.tool).toBe("update_overlay");
    const f = update?.args.frame as Record<string, number>;
    expect(f.width).toBeCloseTo(1080 / 1920, 4);
    expect(f.x).toBeCloseTo(0.25 - 60 / 1920, 4);
    expect(f.y).toBeCloseTo(0.1111 - 60 / 1080, 4);
  });

  it("draws the four corners in the colour of the page, as the area outside a rounded rectangle of the picture's size", () => {
    const [add, update] = steps([corners]);
    const svg = String(add?.args.svg);
    expect(svg).toContain('fill="#F2F2F2" fill-rule="evenodd"');
    expect(svg).toContain('viewBox="0 0 960 840.02"');
    expect(svg).toContain("A8 8 0 0 1");
    expect(update?.args.frame).toEqual(frame);
  });

  it("takes a radius and a shadow of its own", () => {
    const [add] = steps([{ ...shadow, radius: 20, shadow: { dy: 10, blur: 20, opacity: 0.5, color: "#0A1E3D" } }]);
    const svg = String(add?.args.svg);
    expect(svg).toContain('rx="20"');
    expect(svg).toContain('dy="10" stdDeviation="10" flood-color="#0A1E3D" flood-opacity="0.5"');
    // margin 30 px
    expect(svg).toContain('x="30" y="30"');
  });

  it("measures the radius in the pixels of the canvas that is given", () => {
    const [add] = steps([{ ...corners, canvas: { width: 960, height: 540 }, radius: 4 }]);
    expect(String(add?.args.svg)).toContain('viewBox="0 0 480 420.01"');
  });

  it("refuses what cannot be drawn, before any VN call", () => {
    expect(() => run([{ ...shadow, mode: "glow" }])).toThrow("rounded_frame");
    expect(() => run([{ ...corners, color: undefined }])).toThrow("color: needed for corners");
    expect(() => run([{ ...shadow, color: "#FFFFFF" }])).toThrow("color: only for corners");
    expect(() => run([{ ...corners, shadow: { dy: 1 } }])).toThrow("shadow: only for shadow");
    expect(() => run([{ ...corners, radius: 500 }])).toThrow("is more than half of the frame");
    expect(() => run([{ ...shadow, shadow: { spread: 3 } }])).toThrow("shadow.spread: unknown field");
    expect(() => run([{ ...shadow, shadow: { opacity: 2 } }])).toThrow("shadow.opacity");
    expect(() => run([{ ...shadow, frame: { x: 0, y: 0 } }])).toThrow("frame");
    expect(() => run([{ ...shadow, canvas: { width: 1 } }])).toThrow("canvas");
    expect(() => run([{ ...shadow, as: undefined }])).toThrow();
  });
});

describe("follow_callouts with box_frame (an svg overlay)", () => {
  const callouts = {
    panel: [{ id: "c1", title: "t", text: "x", startSec: 2, endSec: 4, durationSec: 2 }],
  };
  const follow = (extra: Record<string, unknown>) =>
    run(
      [
        {
          block: "follow_callouts",
          ref: "roll",
          start: { x: 0.5, y: 0.5, scale: 1 },
          states: { panel: [{ x: 0.75, y: 0.4444, scale: 0.75 }] },
          move_sec: 0.25,
          ...extra,
        },
      ],
      { callouts, items: { roll: ["r0"] } },
      "style",
    ).steps.find((s) => s.tool === "set_keyframes")?.args.keyframes as Array<Record<string, number>>;

  it("keyframes the frame's width and height in place of the scale", () => {
    const frames = follow({ box_frame: frame });
    expect(frames[0]).toEqual({ atSec: 0, x: 0.5, y: 0.5, width: 0.5, height: 0.7778 });
    expect(frames.at(-1)).toMatchObject({ x: 0.75, y: 0.4444, width: 0.375, height: 0.58335 });
    expect(frames.every((f) => f.scale === undefined)).toBe(true);
  });

  it("gives a shadow the frame and the margin rounded_frame gives it, so the two cannot drift", () => {
    const shadowFrame = (steps([shadow])[1]?.args.frame ?? {}) as Record<string, number>;
    const frames = follow({ box_frame: frame, box_shadow: { dy: 20, blur: 40 } });
    expect(frames[0]).toMatchObject({ width: shadowFrame.width, height: shadowFrame.height });
    // another frame and shadow move both together
    const big = { ...frame, width: 0.6 };
    const own = run([{ ...shadow, frame: big, shadow: { dy: 10, blur: 30 } }]).steps[1]?.args.frame as Record<
      string,
      number
    >;
    expect(follow({ box_frame: big, box_shadow: { dy: 10, blur: 30 } })[0]).toMatchObject({
      width: own.width,
      height: own.height,
    });
  });

  it("keeps the scale for a picture", () => {
    const frames = follow({});
    expect(frames[0]).toEqual({ atSec: 0, x: 0.5, y: 0.5, scale: 1 });
    expect(frames.every((f) => f.width === undefined)).toBe(true);
  });

  it("refuses a box_shadow or a canvas without box_frame, and a bad frame", () => {
    expect(() => follow({ box_shadow: { dy: 1 } })).toThrow("box_shadow: needs box_frame");
    expect(() => follow({ canvas: { width: 1920, height: 1080 } })).toThrow("canvas: needs box_frame");
    expect(() => follow({ box_frame: { x: 0 } })).toThrow("box_frame");
    expect(() => follow({ box_frame: frame, box_shadow: { spread: 1 } })).toThrow("box_shadow.spread: unknown field");
  });
});
