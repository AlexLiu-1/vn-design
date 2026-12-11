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

type Block = Record<string, unknown>;
const media: Block = { block: "media_clips", as: "shots", paths: { $input: "photos" } };
const rough = (...blocks: Block[]) => ({
  requires: [],
  record: [],
  blocks: [...blocks, { block: "preview", times: [0.5], checkpoint: "rough_cut" }],
});
const styled = (...blocks: Block[]) => ({
  requires: [],
  record: [],
  blocks: [...blocks, { block: "preview", times: [0.5], checkpoint: "styled" }],
});
/** Problems of a pack whose setup adds clips and overlays, then rough and style stages run the given blocks. */
const problems = (stages: { rough?: Block[]; style?: Block[] }) =>
  checkRecipe(pack, {
    name: "d",
    params: {},
    stages: {
      setup: {
        requires: [],
        record: [],
        blocks: [media, { block: "overlays", as: "pips", paths: { $input: "photos" }, at: 0 }],
      },
      ...(stages.rough ? { rough: rough(...stages.rough) } : {}),
      ...(stages.style ? { style: styled(...stages.style) } : {}),
    },
  } as unknown as BuildRecipe)
    .map((p) => p.message)
    .join("\n");
const zoom: Block = { block: "clip_zoom", ref: "shots", count: 2, zoom: "zoom-in" };

describe("rules work across stages", () => {
  it("overlay-only looks on a main-track clip added in an earlier stage", () => {
    expect(problems({ rough: [{ block: "clip_look", ref: "shots", count: 2, blend_mode: "screen" }] })).toContain(
      "seq.overlay_only_look",
    );
  });

  it("overlay_edit on a main-track clip added in an earlier stage", () => {
    expect(problems({ rough: [{ block: "overlay_edit", ref: "shots", at: 1 }] })).toContain(
      "seq.update_overlay_target",
    );
    expect(problems({ rough: [{ block: "overlay_edit", ref: "pips", at: 1 }] })).not.toContain(
      "seq.update_overlay_target",
    );
  });

  it("a frozen or moved clip is stale in a later stage", () => {
    expect(problems({ rough: [{ block: "freeze_frame", ref: "shots", at: 1 }], style: [zoom] })).toContain(
      "seq.stale_item",
    );
    expect(
      problems({
        rough: [{ block: "move_to_track", ref: "shots", target: "overlay", as: "moved" }],
        style: [zoom],
      }),
    ).toContain("seq.stale_item");
  });

  it("the saved halves of a split are usable in a later stage", () => {
    const out = problems({
      rough: [{ block: "split_clip", as: "halves", ref: "shots", index: 1, at: 1 }],
      style: [{ block: "clip_zoom", ref: "halves", count: 2, zoom: "zoom-in" }],
    });
    expect(out).not.toContain("seq.stale_item");
    expect(out).not.toContain("seq.ref_undefined");
  });

  it("a locked item stays locked in a later stage until it is unlocked", () => {
    const lock = { block: "lock_items", items: [{ ref: "shots", index: 0 }], locked: true };
    expect(problems({ rough: [lock], style: [zoom] })).toContain("seq.locked_item");
    expect(problems({ rough: [lock, { ...lock, locked: false }], style: [zoom] })).not.toContain("seq.locked_item");
  });

  it("aspect_ratio after clips of an earlier stage needs a crop afterwards", () => {
    expect(problems({ rough: [{ block: "aspect_ratio", aspect: "1:1" }] })).toContain("seq.aspect_without_crop_reset");
    expect(
      problems({
        rough: [
          { block: "aspect_ratio", aspect: "1:1" },
          { block: "clip_crop", ref: "shots", count: 2 },
        ],
      }),
    ).not.toContain("seq.aspect_without_crop_reset");
  });

  it("keyframes on a clip in one stage block later looks and crops in another", () => {
    const keyframes = {
      block: "keyframes",
      ref: "shots",
      frames: [
        { at: 0, x: 0.2 },
        { at: 1, x: 0.4 },
      ],
    };
    expect(problems({ rough: [keyframes], style: [{ block: "clip_crop", ref: "shots", count: 2 }] })).toContain(
      "seq.keyframed_item",
    );
    expect(
      problems({ rough: [keyframes], style: [{ block: "clip_look", ref: "shots", count: 2, opacity: 0.5 }] }),
    ).toContain("seq.keyframed_item");
    expect(
      problems({ rough: [keyframes], style: [{ block: "clip_look", ref: "shots", count: 2, flip_horizontal: true }] }),
    ).not.toContain("seq.keyframed_item");
  });
});

describe("move_to_track and freeze_frame notes", () => {
  const run = (block: Block) =>
    evaluateStage(
      {
        pack,
        recipe: {
          name: "d",
          params: {},
          stages: { rough: { requires: [], record: [], blocks: [block] } },
        } as unknown as BuildRecipe,
        inputs: {},
        facts: { projectId: "p", items: { shots: ["a", "b"] } },
      },
      "rough",
    );

  it("move_to_track needs a name for the clip's new id", () => {
    expect(() => run({ block: "move_to_track", ref: "shots", target: "overlay" })).toThrow('move_to_track: needs "as"');
  });

  it("freeze_frame says it is not repeatable and refuses photos", () => {
    const note = run({ block: "freeze_frame", ref: "shots", at: 1 }).notes.join(" ");
    expect(note).toContain("never repeat");
    expect(note).toContain("Photos are refused");
  });

  it("clip_crop says overlays are cropped with overlay_edit", () => {
    expect(run({ block: "clip_crop", ref: "shots", count: 2 }).notes.join(" ")).toContain("overlay_edit");
  });
});

describe("shared crop and colour checks", () => {
  const run = (block: Block, inputs: Record<string, unknown> = {}) =>
    evaluateStage(
      {
        pack,
        recipe: {
          name: "d",
          params: {},
          stages: { rough: { requires: [], record: [], blocks: [block] } },
        } as unknown as BuildRecipe,
        inputs: inputs as never,
        facts: { projectId: "p", items: { shots: ["a", "b"], pips: ["o1", "o2"] } },
      },
      "rough",
    );
  const outside = { x: 0.9, y: 0, width: 0.5, height: 1 };

  it("a crop must lie inside the picture in every block that takes one", () => {
    expect(() => run({ block: "clip_crop", ref: "shots", count: 2, crop: outside })).toThrow(
      "clip_crop.crop: must lie inside the picture",
    );
    expect(() =>
      run({ block: "overlay_edit", ref: "pips", frame: { x: 0, y: 0, width: 0.5, height: 0.5 }, crop: outside }),
    ).toThrow("overlay_edit.crop: must lie inside the picture");
    expect(() =>
      run(
        {
          block: "overlays",
          as: "o",
          paths: { $input: "photos" },
          at: 0,
          frame: { x: 0, y: 0, width: 1, height: 1 },
          crop: outside,
        },
        { photos: ["/a.png"] },
      ),
    ).toThrow("overlays.crop: must lie inside the picture");
  });

  it("colours are #RRGGBB or #RRGGBBAA wherever VN takes them", () => {
    expect(() => run({ block: "clip_look", ref: "shots", count: 2, border_color: "red" })).toThrow(
      "clip_look.border_color: must be #RRGGBB or #RRGGBBAA",
    );
    expect(() => run({ block: "clip_look", ref: "shots", count: 2, border_color: "#FFFFFF80" })).not.toThrow();
    expect(() => run({ block: "magnifier", as: "m", at: 0, border_color: "red", border_width: 2 })).toThrow(
      "magnifier.border_color: must be #RRGGBB",
    );
    expect(() => run({ block: "title_text", as: "t", content: "Hi", at: 0, duration: 2, color: "white" })).toThrow(
      "title_text.color: must be #RRGGBB or #RRGGBBAA",
    );
  });

  it("the magnifier block refuses a border on style-1 and style-2 like overlay_edit", () => {
    expect(() => run({ block: "magnifier", as: "m", at: 0, shape: "style-1", border_width: 2 })).toThrow(
      "magnifier.border: not for style-1 and style-2",
    );
    expect(() => run({ block: "magnifier", as: "m", at: 0, shape: "round", border_width: 2 })).not.toThrow();
  });
});

describe("skill tool lists", () => {
  const skill = (tools: string, body: string) =>
    `---\nname: demo\ndescription: "x"\nvn:\n  kinds: [video-style]\n  tools: [${tools}]\n  may_spend_credits: false\n  may_upload_media: false\n  needs: [node]\n---\n\n${body}\n`;

  it("a tool named in the text must be listed", () => {
    expect(checkSkill("demo", skill("get_items", "Use `update_overlay` to move it."))).toContain(
      "vn.tools: update_overlay is used in the text but not listed",
    );
    expect(checkSkill("demo", skill("get_items, update_overlay", "Use `update_overlay` to move it."))).toEqual([]);
  });
});

describe("second review of round 2", () => {
  const withRecord = (record: string[], ...later: Block[]) =>
    checkRecipe(pack, {
      name: "d",
      params: {},
      stages: {
        setup: { requires: [], record: [], blocks: [media] },
        rough: {
          requires: [],
          record,
          blocks: [
            { block: "freeze_frame", ref: "shots", at: 1 },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
        style: styled(...later),
      },
    } as unknown as BuildRecipe)
      .map((p) => p.message)
      .join("\n");

  it("an id is usable again once the stage records the items it changed", () => {
    expect(withRecord([], zoom)).toContain("seq.stale_item");
    expect(withRecord(["items.shots"], zoom)).not.toContain("seq.stale_item");
  });

  it("a text stroke width needs a stroke colour, and none is no colour", () => {
    const title = (extra: Block) =>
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
                blocks: [{ block: "title_text", as: "t", content: "Hi", at: 0, duration: 2, ...extra }],
              },
            },
          } as unknown as BuildRecipe,
          inputs: {},
          facts: { projectId: "p" },
        },
        "rough",
      );
    expect(() => title({ stroke_color: "none", stroke_width: 2 })).toThrow(
      "title_text.stroke_width: needs stroke_color",
    );
    expect(() => title({ stroke_color: "#000000", stroke_width: 2 })).not.toThrow();
  });
});

describe("keyframes notes follow VN's source", () => {
  const run = (block: Block) =>
    evaluateStage(
      {
        pack,
        recipe: {
          name: "d",
          params: {},
          stages: { rough: { requires: [], record: [], blocks: [block] } },
        } as unknown as BuildRecipe,
        inputs: {},
        facts: { projectId: "p", items: { shots: ["a", "b"] } },
      },
      "rough",
    );

  it("move_to_track tells that picture keyframes travel with the clip and may need adjusting", () => {
    const note = run({ block: "move_to_track", as: "moved", ref: "shots", target: "overlay" }).notes.join(" ");
    expect(note).toContain("keyframes");
    expect(note).toContain("preview_frames");
  });

  it("the keyframes note does not list move_to_track among the refused calls", () => {
    const note = run({ block: "keyframes", ref: "shots", frames: [{ at: 0, x: 0.2 }] }).notes.join(" ");
    expect(note).not.toContain("move_to_track");
    expect(note).toContain("set_crop");
  });

  it("a keyframed mask outline needs as many points as the mask has", () => {
    const note = run({
      block: "keyframes",
      ref: "shots",
      frames: [
        {
          at: 0,
          mask: {
            points: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 0.5, y: 1 },
            ],
          },
        },
      ],
    }).notes.join(" ");
    expect(note).toContain("as many points as the mask has");
  });
});

describe("a keyframe cannot be removed and written in one call", () => {
  it("the keyframes block refuses a frame within 0.04 s of a removed time", () => {
    const run = (block: Block) =>
      evaluateStage(
        {
          pack,
          recipe: {
            name: "d",
            params: {},
            stages: { rough: { requires: [], record: [], blocks: [block] } },
          } as unknown as BuildRecipe,
          inputs: {},
          facts: { projectId: "p", items: { shots: ["a", "b"] } },
        },
        "rough",
      );
    expect(() => run({ block: "keyframes", ref: "shots", remove: [1], frames: [{ at: 1.02, opacity: 1 }] })).toThrow(
      "keyframes.remove: a time cannot be both removed and written in one call",
    );
    expect(() =>
      run({ block: "keyframes", ref: "shots", remove: [1], frames: [{ at: 1.5, opacity: 1 }] }),
    ).not.toThrow();
  });
});
