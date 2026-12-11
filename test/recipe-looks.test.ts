import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "cover_photo", role: "cover", type: "image", count: 1 }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const facts = { projectId: "p", items: { shots: ["a", "b"], vid: ["v"] } };
const run = (block: Record<string, unknown>, inputs: Record<string, string> = {}) =>
  evaluateStage({ pack, recipe: recipe([block]), inputs, facts }, "rough");
const one = (block: Record<string, unknown>) => run({ ref: "shots", count: 2, ...block });
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("clip_look", () => {
  it("sets opacity, rotation, flips, border, filter and adjust sliders on every clip", () => {
    const out = one({
      block: "clip_look",
      opacity: 0.8,
      rotation: 5,
      flip_horizontal: true,
      border_color: "#FFFFFF",
      border_width: 4,
      filter_id: "builtin:3",
      filter_intensity: 0.5,
      brightness: 10,
      contrast: -5,
    });
    expect(out.steps.map((s) => s.tool)).toEqual(["set_clip_appearance", "set_clip_appearance"]);
    expect(out.steps[1]).toMatchObject({
      args: {
        projectId: { $ref: "project" },
        itemId: ref("shots", 1),
        opacity: 0.8,
        rotation: 5,
        flipHorizontal: true,
        border: { color: "#FFFFFF", width: 4 },
        filter: { id: "builtin:3", intensity: 0.5 },
        adjust: { brightness: 10, contrast: -5 },
      },
      targets: [ref("shots", 1)],
      revision: true,
    });
  });

  it("needs one change, and a filter id before a filter intensity", () => {
    expect(() => one({ block: "clip_look" })).toThrow("clip_look: give at least one change");
    expect(() => one({ block: "clip_look", filter_intensity: 0.4 })).toThrow(
      "clip_look.filter_intensity: needs filter_id",
    );
  });

  it("skips the filter and its intensity while the preset is not chosen", () => {
    const out = one({ block: "clip_look", opacity: 1, filter_id: null, filter_intensity: 0.5 });
    expect("filter" in (out.steps[0]?.args ?? {})).toBe(false);
  });

  it("skips the filter while its preset is not chosen", () => {
    const out = one({ block: "clip_look", opacity: 1, filter_id: null });
    expect("filter" in (out.steps[0]?.args ?? {})).toBe(false);
  });

  it("keeps values inside VN's range", () => {
    expect(() => one({ block: "clip_look", opacity: 2 })).toThrow("clip_look.opacity: must be a number from 0 to 1");
    expect(() => one({ block: "clip_look", brightness: 200 })).toThrow(
      "clip_look.brightness: must be a number from -100 to 100",
    );
  });
});

describe("clip_mask", () => {
  it("gives every clip a shape mask", () => {
    const out = one({ block: "clip_mask", shape: "circle", x: 0.5, y: 0.5, size: 0.6, feather: 10, invert: false });
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      shape: "circle",
      x: 0.5,
      y: 0.5,
      size: 0.6,
      feather: 10,
      invert: false,
    });
  });

  it("a rectangle takes width, height and corner radius, not size", () => {
    expect(
      one({ block: "clip_mask", shape: "rectangle", width: 0.8, height: 0.5, corner_radius: 20 }).steps[0]?.args,
    ).toMatchObject({ shape: "rectangle", width: 0.8, height: 0.5, cornerRadius: 20 });
    expect(() => one({ block: "clip_mask", shape: "rectangle", size: 1 })).toThrow(
      "clip_mask.size: not for shape rectangle",
    );
    expect(() => one({ block: "clip_mask", shape: "circle", width: 1 })).toThrow(
      "clip_mask.width: only for shape rectangle",
    );
  });

  it("refuses mask fields together with shape none", () => {
    expect(() => one({ block: "clip_mask", shape: "none", size: 0.5 })).toThrow(
      "clip_mask.size: not used with shape none",
    );
    expect(() => one({ block: "clip_mask", shape: "none", feather: 5 })).toThrow(
      "clip_mask.feather: not used with shape none",
    );
  });

  it("removes a mask with none", () => {
    expect(one({ block: "clip_mask", shape: "none" }).steps[0]?.args).toMatchObject({ shape: "none" });
  });
});

describe("clip_mask with the custom shape (VN Pro)", () => {
  const triangle = [
    { x: 0.5, y: 0.1 },
    { x: 0.9, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  const custom = (extra: Record<string, unknown>) => one({ block: "clip_mask", shape: "custom", ...extra });

  it("draws the outline from points, with invert, rotation and feather", () => {
    const out = custom({ points: triangle, invert: true, rotation: 10, feather: 5 });
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      shape: "custom",
      points: triangle,
      invert: true,
      rotation: 10,
      feather: 5,
    });
    expect(out.notes.join(" ")).toContain("needs VN Pro");
  });

  it("draws the outline from a straight-edged svg", () => {
    const svg = '<svg viewBox="0 0 10 10"><polygon points="5,1 9,9 1,9"/></svg>';
    expect(custom({ svg }).steps[0]?.args).toMatchObject({ shape: "custom", svg });
  });

  it("needs points or an svg, and not both", () => {
    expect(() => custom({})).toThrow("clip_mask: shape custom needs points or svg");
    expect(() => custom({ points: triangle, svg: "<svg/>" })).toThrow("clip_mask: give points or svg, not both");
  });

  it("checks the points", () => {
    expect(() => custom({ points: triangle.slice(0, 2) })).toThrow("clip_mask.points: needs 3 to 64 points");
    expect(() => custom({ points: Array.from({ length: 65 }, () => triangle[0]) })).toThrow(
      "clip_mask.points: needs 3 to 64 points",
    );
    expect(() => custom({ points: [...triangle.slice(0, 2), { x: 2, y: 0 }] })).toThrow(
      "clip_mask.points[2].x: must be a number from -0.5 to 1.5",
    );
    expect(() => custom({ points: [...triangle.slice(0, 2), { x: 0, y: 0, z: 1 }] })).toThrow(
      "clip_mask.points[2].z: unknown field",
    );
    expect(() => custom({ svg: "" })).toThrow("clip_mask.svg: must be text of 1 to 100000 characters");
  });

  it("refuses the fields a custom shape does not use, and points or svg for other shapes", () => {
    expect(() => custom({ points: triangle, size: 0.5 })).toThrow("clip_mask.size: not used with shape custom");
    expect(() => custom({ points: triangle, x: 0.5 })).toThrow("clip_mask.x: not used with shape custom");
    expect(() => one({ block: "clip_mask", shape: "circle", points: triangle })).toThrow(
      "clip_mask.points: only for shape custom",
    );
    expect(() => one({ block: "clip_mask", shape: "circle", svg: "<svg/>" })).toThrow(
      "clip_mask.svg: only for shape custom",
    );
  });
});

describe("cover", () => {
  it("takes the picture at a time or a photo from an input", () => {
    expect(run({ block: "cover", at: 1.5 }).steps[0]).toMatchObject({
      tool: "set_cover",
      args: { projectId: { $ref: "project" }, atSec: 1.5 },
      revision: true,
    });
    expect(run({ block: "cover", path: { $input: "cover_photo" } }, { cover_photo: "c.png" }).steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      path: "c.png",
    });
  });

  it("needs exactly one of at and path, and the path must come from an input", () => {
    expect(() => run({ block: "cover" })).toThrow("cover: give at or path");
    expect(() => run({ block: "cover", at: 1, path: { $input: "cover_photo" } }, { cover_photo: "c.png" })).toThrow(
      "cover: give at or path, not both",
    );
    expect(checkRecipe(pack, recipe([{ block: "cover", path: "C:/x.png" }])).map((p) => p.message)).toEqual([
      "build.stages.rough[0] cover.path: must be an $input or $asset reference (a pack names files only as $input or $asset)",
    ]);
  });
});

describe("trim_clip", () => {
  it("trims one clip by source seconds or by length", () => {
    const out = run({ block: "trim_clip", ref: "vid", trim_start: 1, trim_end: 5 });
    expect(out.steps[0]).toMatchObject({
      tool: "trim_clip",
      args: { projectId: { $ref: "project" }, itemId: ref("vid", 0), trimStartSec: 1, trimEndSec: 5 },
      targets: [ref("vid", 0)],
      revision: true,
    });
    expect(run({ block: "trim_clip", ref: "vid", duration: 2 }).steps[0]?.args).toMatchObject({ durationSec: 2 });
  });

  it("needs one change, a sane range, and not a length with an in or out point", () => {
    expect(() => run({ block: "trim_clip", ref: "vid" })).toThrow(
      "trim_clip: give at least one of trim_start, trim_end, duration",
    );
    expect(() => run({ block: "trim_clip", ref: "vid", duration: 2, trim_end: 4 })).toThrow(
      "trim_clip: use duration or trim_start/trim_end, not both",
    );
    expect(() => run({ block: "trim_clip", ref: "vid", trim_start: 4, trim_end: 4 })).toThrow(
      "trim_clip.trim_end: must be after trim_start",
    );
  });
});

describe("mosaic and magnifier", () => {
  const frame = { x: 0.2, y: 0.3, width: 0.3, height: 0.2 };

  it("adds a mosaic over the picture", () => {
    const out = run({
      block: "mosaic",
      as: "hide",
      at: 1,
      duration: 2,
      frame,
      style: "blur",
      shape: "circle",
      strength: 40,
    });
    expect(out.steps[0]).toMatchObject({
      tool: "add_mosaic",
      args: {
        projectId: { $ref: "project" },
        atSec: 1,
        durationSec: 2,
        frame,
        style: "blur",
        shape: "circle",
        strength: 40,
      },
      saveAs: "hide",
      revision: true,
    });
  });

  it("adds a magnifier with its zoom and border", () => {
    const out = run({
      block: "magnifier",
      as: "lens",
      at: 0.5,
      zoom: 3,
      shape: "square",
      border_width: 10,
      border_color: "#FFD400",
    });
    expect(out.steps[0]?.args).toMatchObject({
      atSec: 0.5,
      zoom: 3,
      shape: "square",
      border: { width: 10, color: "#FFD400" },
    });
  });

  it("refuses values VN refuses and a frame with other keys", () => {
    expect(() => run({ block: "mosaic", as: "m", at: 0, style: "plaid" })).toThrow("mosaic.style: must be one of");
    expect(() => run({ block: "magnifier", as: "m", at: 0, zoom: 9 })).toThrow(
      "magnifier.zoom: must be a number from 1 to 5",
    );
    expect(() => run({ block: "mosaic", as: "m", at: 0, frame: { ...frame, z: 1 } })).toThrow(
      "mosaic.frame.z: unknown field",
    );
    expect(() => run({ block: "mosaic", as: "m", at: 0, frame: { x: 0 } })).toThrow(
      "mosaic.frame: needs x, y, width and height",
    );
  });
});
