import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const facts = { projectId: "p", items: { shots: ["a", "b"], music: ["m"] } };
const run = (block: Record<string, unknown>) =>
  evaluateStage({ pack, recipe: recipe([block]), inputs: {}, facts }, "rough");
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("audio_edit", () => {
  it("sets volume, fades, place and the part of the file that plays", () => {
    const out = run({
      block: "audio_edit",
      ref: "music",
      volume: 0.5,
      fade_in: 1,
      fade_out: 2,
      start: 0.5,
      trim_start: 3,
      trim_end: 20,
    });
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({
      tool: "update_audio",
      args: {
        projectId: { $ref: "project" },
        itemId: ref("music", 0),
        volume: 0.5,
        fadeInSec: 1,
        fadeOutSec: 2,
        atSec: 0.5,
        trimStartSec: 3,
        trimEndSec: 20,
      },
      targets: [ref("music", 0)],
      revision: true,
    });
  });

  it("needs one change, and a length or a trim but not both", () => {
    expect(() => run({ block: "audio_edit", ref: "music" })).toThrow(
      "audio_edit: give at least one of volume, fade_in, fade_out, start, trim_start, trim_end, duration",
    );
    expect(() => run({ block: "audio_edit", ref: "music", duration: 5, trim_end: 9 })).toThrow(
      "audio_edit: use duration or trim_start/trim_end, not both",
    );
  });

  it("keeps values inside VN's range and needs the recorded item", () => {
    expect(() => run({ block: "audio_edit", ref: "music", volume: 2 })).toThrow(
      "audio_edit.volume: must be a number from 0 to 1",
    );
    expect(() => run({ block: "audio_edit", ref: "music", index: 1, volume: 1 })).toThrow(
      "facts.items.music needs at least 2 ids for stage rough",
    );
  });
});

describe("clip_audio", () => {
  it("sets the sound of every clip", () => {
    const out = run({ block: "clip_audio", ref: "shots", count: 2, volume: 0.3, muted: false, fade_out: 1 });
    expect(out.steps.map((s) => s.tool)).toEqual(["set_clip_audio", "set_clip_audio"]);
    expect(out.steps[1]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 1),
      volume: 0.3,
      muted: false,
      fadeOutSec: 1,
    });
  });

  it("needs at least one change", () => {
    expect(() => run({ block: "clip_audio", ref: "shots", count: 2 })).toThrow(
      "clip_audio: give at least one of volume, muted, fade_in, fade_out",
    );
  });
});

describe("stickers", () => {
  const sticker = { id: "stk_star", at: 0.5, duration: 2 };

  it("adds stickers with their place, opacity and rotation", () => {
    const frame = { x: 0.1, y: 0.1, width: 0.3, height: 0.3 };
    const out = run({
      block: "stickers",
      as: "marks",
      stickers: [{ ...sticker, frame, opacity: 0.8, rotation: 15 }],
    });
    expect(out.steps[0]).toMatchObject({
      tool: "add_sticker",
      args: {
        projectId: { $ref: "project" },
        stickers: [{ id: "stk_star", atSec: 0.5, durationSec: 2, frame, opacity: 0.8, rotation: 15 }],
      },
      saveAs: "marks",
      revision: true,
    });
  });

  it("leaves out what is not given and batches 30 per call", () => {
    const many = Array.from({ length: 31 }, () => ({ id: "s", at: 0 }));
    const out = run({ block: "stickers", as: "marks", stickers: many });
    expect(out.steps.map((s) => (s.args.stickers as unknown[]).length)).toEqual([30, 1]);
    expect(out.steps[0]?.args.stickers).toEqual(Array.from({ length: 30 }, () => ({ id: "s", atSec: 0 })));
  });

  it("skips a sticker whose preset id is not chosen yet", () => {
    const out = run({ block: "stickers", as: "marks", stickers: [{ id: null, at: 0 }, sticker] });
    expect(out.steps[0]?.args.stickers).toHaveLength(1);
    expect(out.notes.join(" ")).toContain("1 sticker without a preset id skipped");
    expect(run({ block: "stickers", as: "marks", stickers: [{ id: null, at: 0 }] }).steps).toEqual([]);
  });

  it("refuses entries VN would refuse and fields a pack cannot use", () => {
    const bad = (entry: Record<string, unknown>) => () => run({ block: "stickers", as: "m", stickers: [entry] });
    expect(bad({ id: "s" })).toThrow("stickers[0].at: must be a number of at least 0");
    expect(bad({ id: "s", at: 0, duration: 0 })).toThrow("stickers[0].duration: must be a number of at least 0.05");
    expect(bad({ id: "s", at: 0, opacity: 2 })).toThrow("stickers[0].opacity: must be a number from 0 to 1");
    expect(bad({ id: "s", at: 0, mediaPath: "C:/x.png" })).toThrow("stickers[0].mediaPath: unknown field");
    expect(bad({ id: "s", at: 0, frame: { x: 0 } })).toThrow("stickers[0].frame: needs x, y, width and height");
    expect(bad({ id: "s", at: 0, frame: { x: 0, y: 0, width: 1, height: 1, w: 2 } })).toThrow(
      "stickers[0].frame.w: unknown field",
    );
  });
});

describe("pack check", () => {
  it("accepts a recipe using these blocks", () => {
    const r = {
      name: "demo",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [
            { block: "color_clip", as: "shots", color: "black", duration: 3 },
            { block: "stickers", as: "marks", stickers: [{ id: "s", at: 0 }] },
          ],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "clip_audio", ref: "shots", count: 1, muted: true },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    expect(checkRecipe(pack, r).map((p) => p.message)).toEqual([]);
  });
});
