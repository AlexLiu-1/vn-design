import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "photos", role: "photos", type: "image", count: 3 }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const facts = { projectId: "p", items: { shots: ["a", "b", "c"], title: ["t"], halves: ["h1", "h2"] } };
const run = (block: Record<string, unknown>) =>
  evaluateStage({ pack, recipe: recipe([block]), inputs: {}, facts }, "rough");
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("split_clip", () => {
  it("splits an item at a timeline time and saves the two halves", () => {
    const out = run({ block: "split_clip", as: "halves", ref: "shots", index: 1, at: 4.5 });
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({
      tool: "split_item",
      args: { projectId: { $ref: "project" }, itemId: ref("shots", 1), atSec: 4.5 },
      saveAs: "halves",
      targets: [ref("shots", 1)],
      rebase: "bound",
      revision: true,
    });
  });

  it("splits the first item by default and checks the recorded item exists", () => {
    expect(run({ block: "split_clip", as: "h", ref: "shots", at: 1 }).steps[0]?.args).toMatchObject({
      itemId: ref("shots", 0),
    });
    expect(() => run({ block: "split_clip", as: "h", ref: "shots", index: 5, at: 1 })).toThrow(
      "facts.items.shots needs at least 6 ids for stage rough",
    );
  });

  it("needs a time of 0 or more", () => {
    expect(() => run({ block: "split_clip", as: "h", ref: "shots" })).toThrow("split_clip.at: required");
    expect(() => run({ block: "split_clip", as: "h", ref: "shots", at: -1 })).toThrow(
      "split_clip.at: must be a number of at least 0",
    );
  });
});

describe("move_clip", () => {
  it("moves a main-track clip to a position", () => {
    expect(run({ block: "move_clip", ref: "shots", index: 2, to_index: 0 }).steps[0]).toMatchObject({
      tool: "move_clip",
      args: { projectId: { $ref: "project" }, itemId: ref("shots", 2), toIndex: 0 },
      targets: [ref("shots", 2)],
      rebase: "bound",
      revision: true,
    });
  });

  it("needs a whole position of 0 or more", () => {
    expect(() => run({ block: "move_clip", ref: "shots", index: 1 })).toThrow("move_clip.to_index: required");
    expect(() => run({ block: "move_clip", ref: "shots", to_index: 1.5 })).toThrow(
      "move_clip.to_index: must be an integer of at least 0",
    );
  });
});

describe("remove_items", () => {
  it("deletes the listed items in one call", () => {
    const out = run({ block: "remove_items", items: [{ ref: "shots", index: 0 }, { ref: "title" }] });
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({
      tool: "remove_items",
      args: { projectId: { $ref: "project" }, itemIds: [ref("shots", 0), ref("title", 0)] },
      targets: [ref("shots", 0), ref("title", 0)],
      rebase: "bound",
      revision: true,
    });
    expect(out.notes.join(" ")).toContain("removes items for good");
  });

  it("needs a list of entries that exist, at most 100", () => {
    expect(() => run({ block: "remove_items", items: [] })).toThrow("remove_items.items: needs at least one item");
    expect(() => run({ block: "remove_items", items: [{ ref: "shots", index: 9 }] })).toThrow(
      "facts.items.shots needs at least 10 ids for stage rough",
    );
    expect(() => run({ block: "remove_items", items: [{ ref: "shots", extra: 1 }] })).toThrow(
      "remove_items.items[0].extra: unknown field",
    );
    const many = Array.from({ length: 101 }, () => ({ ref: "shots" }));
    expect(() => run({ block: "remove_items", items: many })).toThrow("remove_items.items: at most 100 items");
  });
});

describe("duplicate_clips", () => {
  it("duplicates the listed items and saves the copies", () => {
    const out = run({
      block: "duplicate_clips",
      as: "copies",
      items: [
        { ref: "shots", index: 0 },
        { ref: "shots", index: 1 },
      ],
    });
    expect(out.steps[0]).toMatchObject({
      tool: "duplicate_items",
      args: { projectId: { $ref: "project" }, itemIds: [ref("shots", 0), ref("shots", 1)] },
      saveAs: "copies",
      rebase: "bound",
      revision: true,
    });
  });

  it("takes at most 30 items", () => {
    const many = Array.from({ length: 31 }, () => ({ ref: "shots" }));
    expect(() => run({ block: "duplicate_clips", as: "c", items: many })).toThrow(
      "duplicate_clips.items: at most 30 items",
    );
  });
});

describe("text_edit", () => {
  it("changes content, time, opacity and the look of a saved text", () => {
    const out = run({
      block: "text_edit",
      ref: "title",
      content: "New title",
      at: 0.5,
      duration: 2,
      opacity: 0.9,
      y: 0.4,
      font_size: 40,
      color: "#FFFFFF",
      stroke_color: "#000000",
      stroke_width: 2,
    });
    expect(out.steps[0]).toMatchObject({
      tool: "update_text",
      args: {
        projectId: { $ref: "project" },
        itemId: ref("title", 0),
        content: "New title",
        atSec: 0.5,
        durationSec: 2,
        opacity: 0.9,
        y: 0.4,
        fontSize: 40,
        color: "#FFFFFF",
        strokeColor: "#000000",
        strokeWidth: 2,
      },
      targets: [ref("title", 0)],
      revision: true,
    });
  });

  it("needs a change", () => {
    expect(() => run({ block: "text_edit", ref: "title" })).toThrow(
      "text_edit: give at least one of content, at, duration, opacity",
    );
  });

  it("keeps values inside VN's range", () => {
    expect(() => run({ block: "text_edit", ref: "title", opacity: 2 })).toThrow(
      "text_edit.opacity: must be a number from 0 to 1",
    );
    expect(() => run({ block: "text_edit", ref: "title", duration: 0.01 })).toThrow(
      "text_edit.duration: must be a number of at least 0.05",
    );
  });
});

describe("pack check", () => {
  it("accepts a recipe that uses them in order", () => {
    const r = {
      name: "demo",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [
            { block: "media_clips", as: "shots", paths: { $input: "photos" } },
            { block: "title_text", as: "title", content: "Hi", at: 0, duration: 2 },
          ],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "split_clip", as: "halves", ref: "shots", at: 1 },
            { block: "move_clip", ref: "shots", index: 1, to_index: 0 },
            { block: "text_edit", ref: "title", opacity: 0.8 },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    expect(checkRecipe(pack, r).map((p) => p.message)).toEqual([]);
  });
});
