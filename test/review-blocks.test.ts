import { describe, expect, it } from "vitest";
import { checkSkill } from "../src/guard/skills.js";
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

const facts = { projectId: "p", items: { shots: ["a", "b", "c"], title: ["t"] } };
const run = (block: Record<string, unknown>) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: {},
      facts,
    },
    "rough",
  );

/** A recipe whose setup stage records shots and a title, then the given blocks run in the rough stage. */
const withSetup = (rough: Record<string, unknown>[], extraStages: Record<string, unknown> = {}): BuildRecipe =>
  ({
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
        blocks: [...rough, { block: "preview", times: [0.5], checkpoint: "rough_cut" }],
      },
      ...extraStages,
    },
  }) as unknown as BuildRecipe;
const problems = (r: BuildRecipe) => checkRecipe(pack, r).map((p) => p.message);

describe("stale ids after a split or a removal", () => {
  it("flags a later use of an item that a split replaced", () => {
    const r = withSetup([
      { block: "split_clip", as: "halves", ref: "shots", index: 1, at: 1 },
      { block: "clip_audio", ref: "shots", count: 2, volume: 0.5 },
    ]);
    expect(problems(r).join("\n")).toContain("seq.stale_item");
  });

  it("flags a later use of an item that was removed", () => {
    const r = withSetup([
      { block: "remove_items", items: [{ ref: "title" }] },
      { block: "text_edit", ref: "title", content: "x" },
    ]);
    expect(problems(r).join("\n")).toContain("seq.stale_item");
  });

  it("does not flag items that were not split or removed", () => {
    const r = withSetup([
      { block: "split_clip", as: "halves", ref: "shots", index: 1, at: 1 },
      { block: "text_edit", ref: "title", content: "x" },
    ]);
    expect(problems(r)).toEqual([]);
  });
});

describe("split and duplicate names", () => {
  it("refuses an as that is the ref", () => {
    expect(() => run({ block: "split_clip", as: "shots", ref: "shots", at: 1 })).toThrow(
      "split_clip.as: must differ from ref (the original id is gone after the split)",
    );
    expect(() => run({ block: "duplicate_clips", as: "shots", items: [{ ref: "shots" }] })).toThrow(
      "duplicate_clips.as: must differ from the refs in items",
    );
  });

  it("the halves of a split are known to a later stage, and so are the copies", () => {
    const r = withSetup([{ block: "split_clip", as: "halves", ref: "shots", index: 0, at: 1 }], {
      style: {
        requires: [],
        record: [],
        blocks: [
          { block: "split_clip", as: "second", ref: "halves", index: 1, at: 2 },
          {
            block: "duplicate_clips",
            as: "copies",
            items: [{ ref: "halves", index: 0 }],
          },
          { block: "preview", times: [0.5], checkpoint: "styled" },
        ],
      },
    });
    expect(problems(r)).toEqual([]);
  });
});

describe("duplicate_clips", () => {
  it("refuses an item listed twice and names the originals as targets", () => {
    expect(() => run({ block: "duplicate_clips", as: "c", items: [{ ref: "shots" }, { ref: "shots" }] })).toThrow(
      "duplicate_clips.items[1]: shots[0] is listed twice",
    );
    const out = run({ block: "duplicate_clips", as: "c", items: [{ ref: "shots", index: 1 }] });
    expect(out.steps[0]?.targets).toEqual([{ $ref: "shots", index: 1 }]);
  });
});

describe("text_edit", () => {
  it("a text template's text takes words only", () => {
    expect(() => run({ block: "text_edit", ref: "title", text_index: 1, y: 0.2 })).toThrow(
      "text_edit.y: a text template's look cannot be changed; give content with text_index",
    );
    // Opacity is not part of the look: VN takes it for a template's text.
    expect(run({ block: "text_edit", ref: "title", text_index: 1, content: "x", opacity: 0.5 }).steps).toHaveLength(1);
    expect(() => run({ block: "text_edit", ref: "title", text_index: 1 })).toThrow(
      "text_edit.text_index: needs content",
    );
    expect(run({ block: "text_edit", ref: "title", text_index: 1, content: "Second" }).steps[0]?.args).toMatchObject({
      textIndex: 1,
      content: "Second",
    });
  });

  it("a stroke width alone is fine: the text may already have a stroke", () => {
    expect(run({ block: "text_edit", ref: "title", stroke_width: 3 }).steps[0]?.args).toMatchObject({ strokeWidth: 3 });
  });
});

describe("title_text without content", () => {
  it("a template that is not chosen yet and no content is an error naming both", () => {
    expect(() => run({ block: "title_text", as: "t", at: 0, duration: 2, template_id: null })).toThrow(
      "title_text.content: required unless template_id or text_style_id is given",
    );
  });
});

describe("skill frontmatter lists", () => {
  it("refuses a tool listed twice", () => {
    const text = [
      "---",
      "name: demo",
      "description: Make a thing.",
      "vn:",
      "  kinds: [video-style]",
      "  tools: [get_job, update_text, update_text]",
      "  may_spend_credits: false",
      "  may_upload_media: false",
      "  needs: [node]",
      "---",
      "# x",
    ].join("\n");
    expect(checkSkill("demo", text)).toContain("vn.tools: update_text is listed twice");
  });
});
