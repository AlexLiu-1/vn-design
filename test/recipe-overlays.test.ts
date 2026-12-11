import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "photos", role: "photo", type: "image", count: 40 },
    { id: "logo", role: "logo", type: "image" },
    { id: "clip", role: "clip", type: "video" },
  ],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const facts = { projectId: "p", items: { pips: ["o1", "o2", "o3"] } };
const inputs = { photos: ["/a.png", "/b.png"], logo: "/logo.svg", clip: "/c.mp4" };
const run = (block: Record<string, unknown>, given: Record<string, unknown> = inputs) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: given as never,
      facts,
    },
    "rough",
  );
const overlays = (a: Record<string, unknown>) => run({ block: "overlays", as: "pips", ...a });
const sent = (a: Record<string, unknown>) => overlays(a).steps[0]?.args.overlays as Record<string, unknown>[];
const photos = { $input: "photos" };
const frame = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

describe("overlays", () => {
  it("puts files on the overlay lanes at a start time with a gap, one look for all", () => {
    const out = overlays({
      paths: photos,
      at: 1,
      gap: 0.5,
      duration: 2,
      opacity: 0.8,
      rotation: 5,
      frame,
      fit: "fit",
    });
    expect(out.steps[0]).toMatchObject({ tool: "add_overlay", saveAs: "pips", rebase: "bound", revision: true });
    expect(sent({ paths: photos, at: 1, gap: 0.5, duration: 2, opacity: 0.8, rotation: 5, frame, fit: "fit" })).toEqual(
      [
        { path: "/a.png", atSec: 1, durationSec: 2, opacity: 0.8, rotation: 5, frame, fit: "fit" },
        { path: "/b.png", atSec: 1.5, durationSec: 2, opacity: 0.8, rotation: 5, frame, fit: "fit" },
      ],
    );
  });

  it("takes one start time per file as a list", () => {
    expect(sent({ paths: photos, at: [0, 4] }).map((o) => o.atSec)).toEqual([0, 4]);
    expect(() => overlays({ paths: photos, at: [0, 1, 2] })).toThrow("overlays.at: needs 2 times, got 3");
    expect(() => overlays({ paths: photos, at: [0, 1], gap: 1 })).toThrow("overlays.gap: only with one start time");
    expect(() => overlays({ paths: photos, at: [1, 0] })).not.toThrow();
    expect(() => overlays({ paths: photos, at: -1 })).toThrow("overlays.at: must be 0 or more");
  });

  it("one video can be trimmed; many files cannot", () => {
    expect(sent({ paths: { $input: "clip" }, at: 0, trim_start: 1, trim_end: 4 })).toEqual([
      { path: "/c.mp4", atSec: 0, trimStartSec: 1, trimEndSec: 4 },
    ]);
    expect(() => overlays({ paths: photos, at: 0, trim_start: 1 })).toThrow("overlays.trim_start: only for one file");
    expect(() => overlays({ paths: { $input: "clip" }, at: 0, duration: 2, trim_end: 4 })).toThrow("not both");
  });

  it("a colour block instead of files", () => {
    expect(sent({ color: "navy", count: 2, at: [0, 2], duration: 1.5 })).toEqual([
      { color: "navy", atSec: 0, durationSec: 1.5 },
      { color: "navy", atSec: 2, durationSec: 1.5 },
    ]);
    expect(sent({ color: "#112233", at: 1, duration: 1 })).toHaveLength(1);
    expect(() => overlays({ color: "pink", at: 0, duration: 1 })).toThrow("overlays.color: must be a VN colour name");
    expect(() => overlays({ color: "navy", at: 0 })).toThrow("overlays.duration: needed with color");
    expect(() =>
      overlays({ color: "navy", at: 0, duration: 1, frame, crop: { x: 0, y: 0, width: 1, height: 1 } }),
    ).toThrow("overlays.crop: not with color");
    expect(() => overlays({ color: "navy", at: 0, duration: 1, frame, fit: "fit" })).toThrow(
      "overlays.fit: not with color",
    );
    expect(() => overlays({ paths: photos, color: "navy", at: 0 })).toThrow("give paths or color, not both");
    expect(() => overlays({ at: 0 })).toThrow("give paths or color");
    expect(() => overlays({ paths: photos, count: 2, at: 0 })).toThrow("overlays.count: only with color");
  });

  it("crop and fit need a frame; an svg keeps its shape", () => {
    const crop = { x: 0, y: 0, width: 0.5, height: 0.5 };
    expect(sent({ paths: photos, at: 0, frame, crop })[0]).toMatchObject({ frame, crop });
    expect(() => overlays({ paths: photos, at: 0, crop })).toThrow("overlays.crop: needs frame");
    expect(() => overlays({ paths: photos, at: 0, fit: "fit" })).toThrow("overlays.fit: needs frame");
    expect(() => overlays({ paths: { $input: "logo" }, at: 0, frame, crop })).toThrow(
      "overlays.crop: not for an svg file",
    );
    expect(() => overlays({ paths: { $input: "logo" }, at: 0, frame, fit: "fill" })).toThrow(
      "overlays.fit: fill is not for an svg file",
    );
    expect(sent({ paths: { $input: "logo" }, at: 0, frame, fit: "fit" })).toHaveLength(1);
    expect(() => overlays({ paths: photos, at: 0, frame, crop: { x: 0, y: 0, width: 0, height: 1 } })).toThrow(
      "overlays.crop.width: must be a number above 0 and at most 1",
    );
    expect(() => overlays({ paths: photos, at: 0, frame: { x: 0 } })).toThrow(
      "overlays.frame: needs x, y, width and height",
    );
  });

  it("at most 30 overlays go in one call", () => {
    const many = Array.from({ length: 31 }, (_, i) => `/p${i}.png`);
    const out = run({ block: "overlays", as: "pips", paths: photos, at: 0 }, { ...inputs, photos: many });
    expect(out.steps.map((s) => (s.args.overlays as unknown[]).length)).toEqual([30, 1]);
  });

  it("needs a name for the saved ids", () => {
    expect(() => run({ block: "overlays", paths: photos, at: 0 })).toThrow('overlays: needs "as"');
  });
});

const edit = (a: Record<string, unknown>) => run({ block: "overlay_edit", ref: "pips", index: 1, ...a });
const args = (a: Record<string, unknown>) => edit(a).steps[0]?.args;

describe("overlay_edit", () => {
  it("moves, frames and layers an overlay", () => {
    const out = edit({ at: 3, frame, fit: "fit", layer: 1 });
    expect(out.steps[0]).toMatchObject({
      tool: "update_overlay",
      args: {
        projectId: { $ref: "project" },
        itemId: { $ref: "pips", index: 1 },
        atSec: 3,
        frame,
        fit: "fit",
        layer: 1,
      },
      targets: [{ $ref: "pips", index: 1 }],
      rebase: "bound",
      revision: true,
    });
    expect(edit({ frame }).steps[0]?.rebase).toBe("safe");
  });

  it("needs a change, a frame for fit, whole layers", () => {
    expect(() => edit({})).toThrow(
      "overlay_edit: give at least one of at, frame, crop, svg_colors, layer, mosaic, magnifier",
    );
    expect(() => edit({ fit: "fit" })).toThrow("overlay_edit.fit: needs frame");
    expect(() => edit({ layer: 1.5 })).toThrow("overlay_edit.layer: must be an integer from 0 to 1000");
    expect(() => edit({ crop: { x: 0, y: 0, width: 0.5, height: 0.5 } })).not.toThrow();
  });

  it("recolours an svg: colours as #RRGGBB, no crop and no fill", () => {
    expect(args({ svg_colors: [{ original: "#000000", color: "#FF0000" }] })).toMatchObject({
      svgColors: [{ original: "#000000", color: "#FF0000" }],
    });
    expect(() => edit({ svg_colors: [{ original: "#000000", color: "red" }] })).toThrow(
      "overlay_edit.svg_colors[0].color: must be #RRGGBB",
    );
    expect(() => edit({ svg_colors: [] })).toThrow("overlay_edit.svg_colors: needs 1 to 64 colours");
    expect(() => edit({ svg_colors: [{ original: "#000000", color: "#FF0000", x: 1 }] })).toThrow(
      "overlay_edit.svg_colors[0].x: unknown field",
    );
    const svg = [{ original: "#000000", color: "#FF0000" }];
    expect(() => edit({ svg_colors: svg, crop: { x: 0, y: 0, width: 1, height: 1 } })).toThrow(
      "overlay_edit.crop: not with svg_colors",
    );
    expect(() => edit({ svg_colors: svg, frame, fit: "fill" })).toThrow(
      "overlay_edit.fit: fill is not with svg_colors",
    );
  });

  it("changes a mosaic on its own", () => {
    expect(args({ mosaic: { style: "blur", shape: "circle", strength: 30 } })).toMatchObject({
      mosaic: { style: "blur", shape: "circle", strength: 30 },
    });
    expect(() => edit({ mosaic: { style: "blur" }, at: 1 })).toThrow("overlay_edit.mosaic: give it on its own");
    expect(() => edit({ mosaic: { style: "dots" } })).toThrow(
      "overlay_edit.mosaic.style: must be one of square, triangle",
    );
    expect(() => edit({ mosaic: { strength: 1.5 } })).toThrow(
      "overlay_edit.mosaic.strength: must be an integer from 0 to 100",
    );
    expect(() => edit({ mosaic: {} })).toThrow("overlay_edit.mosaic: give at least one of style, shape, strength");
  });

  it("changes a magnifier on its own", () => {
    expect(args({ magnifier: { shape: "round", zoom: 3, border: { width: 4, color: "#FFFFFF" } } })).toMatchObject({
      magnifier: { shape: "round", zoom: 3, border: { width: 4, color: "#FFFFFF" } },
    });
    expect(() => edit({ magnifier: { zoom: 6 } })).toThrow("overlay_edit.magnifier.zoom: must be a number from 1 to 5");
    expect(() => edit({ magnifier: { shape: "style-1", border: { width: 2 } } })).toThrow(
      "overlay_edit.magnifier.border: not for style-1 and style-2",
    );
    expect(() => edit({ magnifier: { border: { width: 201 } } })).toThrow(
      "overlay_edit.magnifier.border.width: must be a number from 0 to 200",
    );
    expect(() => edit({ magnifier: { zoom: 2 }, mosaic: { style: "blur" } })).toThrow("give it on its own");
  });
});

describe("review fixes", () => {
  it("a .svgz file is refused", () => {
    expect(() =>
      run({ block: "overlays", as: "pips", paths: { $input: "logo" }, at: 0 }, { ...inputs, logo: "/l.SVGZ" }),
    ).toThrow("overlays.paths: .svgz is not available through VN MCP yet");
  });

  it("lengths and start times stay within VN's 360000 s", () => {
    expect(() => overlays({ paths: photos, at: 0, duration: 400000 })).toThrow(
      "overlays.duration: must be a number from 0.05 to 360000",
    );
    expect(() => overlays({ paths: { $input: "clip" }, at: 0, trim_start: 400000 })).toThrow("overlays.trim_start");
    expect(() => overlays({ paths: photos, at: 359999, gap: 10 })).toThrow(
      "overlays.at: every start time must be at most 360000",
    );
  });

  it("an empty magnifier border is not a change", () => {
    expect(() => edit({ magnifier: { border: {} } })).toThrow(
      "overlay_edit.magnifier.border: give at least one of width, color",
    );
  });
});

describe("overlays on the pages of the video", () => {
  const pages = [
    { id: "a", title: "A", text: "", startSec: 0, endSec: 6, durationSec: 6 },
    { id: "b", title: "B", text: "", startSec: 6, endSec: 10, durationSec: 4 },
  ];
  const svgs = { $input: "photos" };

  it("puts one file on each page, from the start of the page for as long as the page", () => {
    const out = sent({ paths: svgs, pages, frame: { x: 0, y: 0, width: 1, height: 1 }, fit: "fit" });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ path: "/a.png", atSec: 0, durationSec: 6, fit: "fit" });
    expect(out[1]).toMatchObject({ path: "/b.png", atSec: 6, durationSec: 4 });
  });

  it("puts one file on every page when asked to repeat it", () => {
    const out = sent({ paths: { $input: "logo" }, pages, repeat_media: true });
    expect(out.map((o) => [o.path, o.atSec, o.durationSec])).toEqual([
      ["/logo.svg", 0, 6],
      ["/logo.svg", 6, 4],
    ]);
  });

  it("leaves the pages after the last file without one, and refuses more files than pages", () => {
    const three = [...pages, { id: "c", title: "C", text: "", startSec: 10, endSec: 12, durationSec: 2 }];
    expect(sent({ paths: svgs, pages: three })).toHaveLength(2);
    expect(() => overlays({ paths: svgs, pages: pages.slice(0, 1) })).toThrow("2 files for 1 pages");
    expect(() => overlays({ paths: svgs, pages, repeat_media: true })).toThrow("repeat_media: needs one file, got 2");
    expect(() => overlays({ paths: svgs, at: 0, repeat_media: true })).toThrow("repeat_media: only with pages");
  });

  it("refuses at or a length together with pages, and neither at nor pages", () => {
    expect(() => overlays({ paths: svgs, pages, at: 0 })).toThrow("give at or pages (one of the two)");
    expect(() => overlays({ paths: svgs, pages, duration: 3 })).toThrow("instead of at, gap and duration");
    expect(() => overlays({ paths: svgs })).toThrow("give at or pages (one of the two)");
  });

  it("does nothing for an optional input that was not given, and a missing file is an error otherwise", () => {
    const none = run({ block: "overlays", as: "pips", paths: { $input: "logo" }, pages, optional: true }, {});
    expect(none.steps).toEqual([]);
    expect(none.notes.join(" ")).toContain("no file was given");
  });
});
