import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fromProject } from "../src/pack/from-project.js";
import type { LoadedPack } from "../src/pack/load.js";
import type { Json } from "../src/pack/types.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";

const dump = {
  format: "vn-design.project-dump/1",
  aspect: "9:16",
  durationSec: 4,
  main: [
    { type: "color", startSec: 0, endSec: 1.6, color: "#0F0F0C" },
    { type: "color", startSec: 1.6, endSec: 4, color: "#F24D1F" },
  ],
  texts: [
    {
      content: "WATCH",
      atSec: 1.6,
      durationSec: 0.6,
      font: "Inter-Black",
      fontSize: 56.4,
      x: 0.5,
      y: 0.53,
      color: "#F6F3E9",
      animation: { in: "scale-up", inSec: 0.3 },
    },
    {
      content: "> starting",
      atSec: 0.2,
      durationSec: 1.3,
      textAnimation: "typewriter-cursor",
      keyframes: [
        { atSec: 0.2, opacity: 0 },
        { atSec: 0.5, opacity: 1, easing: "ease-out" },
      ],
    },
  ],
  overlays: [
    {
      type: "sticker",
      stickerId: "shape/round",
      atSec: 0.4,
      durationSec: 1.2,
      frame: { x: 0.4, y: 0.4, width: 0.2, height: 0.1 },
    },
    { type: "svg", source: "a1", atSec: 0, durationSec: 1.6, frame: { x: 0, y: 0, width: 1, height: 1 } },
    { type: "mosaic", atSec: 0, durationSec: 1 },
  ],
  audio: [{ kind: "music", atSec: 0, durationSec: 4 }],
  assets: { a1: "C:/projects/demo/Asset/particles.svg" },
};

/** The pack the draft would become: its inputs, and the SVG copied into reusable/. */
function packOf(r: ReturnType<typeof fromProject>): LoadedPack {
  return {
    name: "demo",
    version: "0.1",
    dir: "/packs/demo",
    kinds: ["video-style"],
    inputs: r.inputs,
    tokens: {},
    checklist: [],
    presets: {},
    vn: {},
    assets: r.copy.map((c) => c.to),
  } as unknown as LoadedPack;
}

describe("pack from-project", () => {
  it("turns a project of VN items into a recipe that checks and builds", () => {
    const r = fromProject(dump);
    const pack = packOf(r);
    expect(checkRecipe(pack, r.build)).toEqual([]);
    const rough = evaluateStage(
      {
        pack,
        recipe: r.build,
        inputs: { ...r.example, music: "song.mp3" } as never,
        facts: { projectId: "p" },
      },
      "rough",
    );
    expect(rough.steps.map((s) => s.tool)).toEqual([
      "add_clips",
      "add_clips",
      "add_text",
      "add_text",
      "add_sticker",
      "add_overlay",
      "add_audio",
      "preview_frames",
    ]);
  });

  it("never copies the project's words: they become a list input with placeholders", () => {
    const r = fromProject(dump);
    expect(JSON.stringify(r.build)).not.toContain("WATCH");
    expect(r.example.texts).toEqual(["Text 1", "Text 2"]);
    const roughBlocks = r.build.stages.rough?.blocks ?? [];
    expect(roughBlocks.filter((b) => b.content).map((b) => b.content)).toEqual([
      { $input: "texts", index: 0 },
      { $input: "texts", index: 1 },
    ]);
  });

  it("keeps motion as keyframes and animations, and ships the SVG as a reusable file", () => {
    const r = fromProject(dump);
    const style = (r.build.stages.style?.blocks ?? []).map((b) => b.block);
    expect(style).toEqual(["animate_items", "animate_items", "keyframes", "overlay_edit", "preview"]);
    expect(r.copy).toEqual([{ from: "C:/projects/demo/Asset/particles.svg", to: "reusable/particles.svg" }]);
  });

  it("leaves out the crop of a colour block (VN lists one, the overlays block refuses it)", () => {
    const r = fromProject({
      ...dump,
      overlays: [
        {
          type: "color",
          color: "#000000",
          atSec: 0,
          durationSec: 1,
          frame: { x: 0, y: 0, width: 1, height: 0.1 },
          crop: { x: 0, y: 0.4, width: 1, height: 0.2 },
        },
      ],
    });
    const block = (r.build.stages.rough?.blocks ?? []).find((b) => b.color === "#000000");
    expect(block?.crop).toBeUndefined();
  });

  it("writes VN's keyframe field names the way the keyframes block spells them", () => {
    const r = fromProject({
      ...dump,
      texts: [
        {
          content: "A",
          atSec: 0,
          durationSec: 1,
          keyframes: [
            { atSec: 0, x: 0.2, strokeColor: "#000000", strokeWidth: 3 },
            { atSec: 1, x: 0.8, strokeColor: "#000000", strokeWidth: 3 },
          ],
        },
      ],
    });
    const kf = (r.build.stages.style?.blocks ?? []).find((b) => b.block === "keyframes");
    expect((kf?.frames as Json[] | undefined)?.[0]).toEqual({
      at: 0,
      x: 0.2,
      stroke_color: "#000000",
      stroke_width: 3,
    });
  });

  it("puts a text's mask on with set_mask, before its animation, unless the text moves by keyframes", () => {
    const text = { content: "A", atSec: 0, durationSec: 1, mask: { shape: "circle", size: 0.4 } };
    const r = fromProject({ ...dump, texts: [{ ...text, animation: { in: "fade" } }] });
    const style = (r.build.stages.style?.blocks ?? []).filter((b) => b.ref === "text0").map((b) => b.block);
    expect(style).toEqual(["clip_mask", "animate_items"]);
    expect(r.unconverted.filter((u) => u.what.startsWith("text"))).toEqual([]);
    const moving = fromProject({
      ...dump,
      texts: [
        {
          ...text,
          keyframes: [
            { atSec: 0, x: 0.2 },
            { atSec: 1, x: 0.8 },
          ],
        },
      ],
    });
    expect(moving.unconverted.map((u) => u.what)).toContain("text 0 mask (circle)");
  });

  it("copies an SVG used twice only once", () => {
    const overlays = dump.overlays ?? [];
    const svg = overlays.filter((o) => o.type === "svg");
    const r = fromProject({ ...dump, overlays: [...overlays, ...svg.map((o) => ({ ...o, atSec: 3 }))] });
    expect(r.copy).toHaveLength(1);
  });

  it("gives two SVG files of the same name different names in the pack", () => {
    const svg = { type: "svg" as const, atSec: 0, durationSec: 1, frame: { x: 0, y: 0, width: 1, height: 1 } };
    const r = fromProject({
      ...dump,
      overlays: [
        { ...svg, source: "a" },
        { ...svg, source: "b" },
      ],
      assets: { a: "C:/one/ring.svg", b: "C:/two/ring.svg" },
    });
    expect(r.copy.map((c) => c.to)).toEqual(["reusable/ring.svg", "reusable/ring-1.svg"]);
  });

  it("numbers a file name that has no extension after the name, not before it", () => {
    const svg = { type: "svg" as const, atSec: 0, durationSec: 1, frame: { x: 0, y: 0, width: 1, height: 1 } };
    const r = fromProject({
      ...dump,
      overlays: [
        { ...svg, source: "a" },
        { ...svg, source: "b" },
      ],
      assets: { a: "C:/one/ring", b: "C:/two/ring" },
    });
    expect(r.copy.map((c) => c.to)).toEqual(["reusable/ring", "reusable/ring-1"]);
  });

  it("leaves out keyframe values that never change and equal the item's own, and a trim end that is the length", () => {
    const r = fromProject({
      ...dump,
      texts: [
        {
          content: "A",
          atSec: 0,
          durationSec: 1,
          y: 0.5,
          color: "#111111",
          keyframes: [
            { atSec: 0, x: 0.2, y: 0.5, scale: 1, opacity: 1, rotation: 0, color: "#111111" },
            { atSec: 1, x: 0.8, y: 0.5, scale: 1, opacity: 1, rotation: 0, color: "#111111" },
          ],
        },
      ],
      audio: [{ kind: "music", atSec: 0, durationSec: 5, trimEndSec: 5 }],
    });
    const style = r.build.stages.style?.blocks ?? [];
    expect(style.find((b) => b.block === "keyframes")?.frames).toEqual([
      { at: 0, x: 0.2 },
      { at: 1, x: 0.8 },
    ]);
    expect(style.some((b) => b.block === "audio_edit")).toBe(false);
  });

  it("keeps the length of a text animation and puts a sticker in its frame again (VN may ignore it on add)", () => {
    const r = fromProject({
      ...dump,
      texts: [{ content: "A", atSec: 0, durationSec: 2, textAnimation: { id: "typewriter-cursor", durationSec: 0.8 } }],
    });
    const style = r.build.stages.style?.blocks ?? [];
    expect(style).toContainEqual({
      block: "animate_items",
      ref: "text0",
      count: 1,
      text_animation: "typewriter-cursor",
      text_duration: 0.8,
    });
    expect(style).toContainEqual({ block: "overlay_edit", ref: "overlay0", index: 0, frame: dump.overlays[0]?.frame });
  });

  it("lists what it could not convert instead of dropping it", () => {
    expect(fromProject(dump).unconverted.map((u) => u.what)).toEqual(["overlay 2 (mosaic)"]);
    expect(() => fromProject({ format: "other" })).toThrow("not a vn-design.project-dump/1 file");
  });

  it("puts the user's own main-track media in one block and keeps its transitions", () => {
    const r = fromProject({
      format: "vn-design.project-dump/1",
      durationSec: 6,
      main: [
        { type: "video", startSec: 0, endSec: 3, transition: { type: "dissolve", durationSec: 0.4 } },
        { type: "photo", startSec: 3, endSec: 6 },
      ],
    });
    expect(checkRecipe(packOf(r), r.build)).toEqual([]);
    const style = r.build.stages.style?.blocks ?? [];
    expect(style[0]).toEqual({
      block: "transition_list",
      ref: "main",
      count: 2,
      items: [{ at: 0, type: "dissolve", duration: 0.4 }],
    });
  });
});

/** Dumps written from four real VN projects (paths and words replaced): every kind converts into a recipe that checks. */
describe("pack from-project on dumps of real projects", () => {
  const dir = "test/fixtures/project-dump";
  const loadDump = (file: string) => JSON.parse(readFileSync(path.join(dir, file), "utf8"));
  const cases: Record<string, string[]> = {
    "photo-cards.json": [],
    "explainer-pages.json": [],
    "footage-overlays.json": ["text 0 template"],
    "native-promo.json": ["text 2 mask (custom)", "overlay 0 crop", "overlay 1 mask (circle)"],
  };
  for (const [file, expected] of Object.entries(cases)) {
    it(`${file}: checks, builds every stage, and lists only what VN's tools cannot carry over`, () => {
      const r = fromProject(loadDump(file));
      const pack = packOf(r);
      expect(checkRecipe(pack, r.build)).toEqual([]);
      expect(r.unconverted.map((u) => u.what)).toEqual(expected);
      expect(JSON.stringify(r.build)).not.toContain("fixture title");
    });
  }

  it("keeps a mixed main track's transitions across its blocks", () => {
    const r = fromProject(loadDump("photo-cards.json"));
    const list = (r.build.stages.style?.blocks ?? []).find((b) => b.block === "transition_list");
    expect(list).toMatchObject({ ref: ["main0", "main1", "main2", "main3", "main4"], count: 5 });
  });

  it("names VN Pro only for a custom mask shape; a circle mask is free", () => {
    const dump = loadDump("native-promo.json");
    dump.overlays[1].keyframes = undefined;
    const r = fromProject(dump);
    expect(r.pro).toEqual([]);
    expect(checkRecipe(packOf(r), r.build)).toEqual([]);
    dump.overlays[1].mask = {
      shape: "custom",
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0.5, y: 1 },
      ],
    };
    expect(fromProject(dump).pro).toEqual([{ resource: "mask", kind: "mask" }]);
  });
});
