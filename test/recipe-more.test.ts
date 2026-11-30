import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { REVISION_TOOLS } from "../src/sequence/invariants.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "photos", role: "photos", type: "image", count: 3 }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const facts = { projectId: "p", items: { shots: ["a", "b", "c"], music: ["m"], caps: ["c1"] } };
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
const ref = (name: string, index: number) => ({ $ref: name, index });
const first = (block: Record<string, unknown>) => run(block).steps[0];

describe("freeze_frame", () => {
  it("freezes a clip at a timeline time and says the clip's id is gone", () => {
    const out = run({ block: "freeze_frame", ref: "shots", index: 1, at: 4 });
    expect(out.steps[0]).toMatchObject({
      tool: "freeze_frame",
      args: { projectId: { $ref: "project" }, itemId: ref("shots", 1), atSec: 4 },
      targets: [ref("shots", 1)],
      rebase: "bound",
      revision: true,
    });
    expect(out.notes.join(" ")).toContain("1.5 s");
  });

  it("needs a time of 0 or more, and the recorded clip", () => {
    expect(() => run({ block: "freeze_frame", ref: "shots" })).toThrow("freeze_frame.at: required");
    expect(() => run({ block: "freeze_frame", ref: "shots", index: 9, at: 1 })).toThrow(
      "facts.items.shots needs at least 10 ids",
    );
  });

  it("a later use of the frozen clip is flagged as stale", () => {
    const r = {
      name: "d",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [{ block: "media_clips", as: "shots", paths: { $input: "photos" } }],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "freeze_frame", ref: "shots", at: 1 },
            { block: "clip_zoom", ref: "shots", count: 2, zoom: "zoom-in" },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    expect(
      checkRecipe(pack, r)
        .map((p) => p.message)
        .join("\n"),
    ).toContain("seq.stale_item");
  });
});

describe("reverse_clip", () => {
  it("plays every clip reversed or forward", () => {
    const out = run({ block: "reverse_clip", ref: "shots", count: 3, reversed: true });
    expect(out.steps.map((s) => s.tool)).toEqual(["reverse_clip", "reverse_clip", "reverse_clip"]);
    expect(out.steps[1]?.args).toEqual({ projectId: { $ref: "project" }, itemId: ref("shots", 1), reversed: true });
    expect(out.notes.join(" ")).toContain("mutes");
  });

  it("needs reversed", () => {
    expect(() => run({ block: "reverse_clip", ref: "shots", count: 3 })).toThrow("reverse_clip.reversed: required");
  });
});

describe("move_to_track", () => {
  it("moves a clip to the overlay lanes or back to the main track", () => {
    expect(first({ block: "move_to_track", as: "moved", ref: "shots", index: 2, target: "overlay" })).toMatchObject({
      tool: "move_to_track",
      args: { itemId: ref("shots", 2), target: "overlay" },
      rebase: "bound",
    });
    expect(first({ block: "move_to_track", as: "moved", ref: "shots", target: "main" })?.args).toMatchObject({
      target: "main",
    });
  });

  it("needs a target VN has", () => {
    expect(() => run({ block: "move_to_track", as: "moved", ref: "shots", target: "side" })).toThrow(
      "move_to_track.target: must be one of overlay, main",
    );
  });
});

describe("lock_items", () => {
  it("locks or unlocks the listed items", () => {
    const out = run({ block: "lock_items", items: [{ ref: "shots", index: 0 }, { ref: "caps" }], locked: true });
    expect(out.steps[0]).toMatchObject({
      tool: "set_locked",
      args: { projectId: { $ref: "project" }, itemIds: [ref("shots", 0), ref("caps", 0)], locked: true },
      targets: [ref("shots", 0), ref("caps", 0)],
    });
  });

  it("needs locked, a list of at most 100", () => {
    expect(() => run({ block: "lock_items", items: [{ ref: "shots" }] })).toThrow("lock_items.locked: required");
    const many = Array.from({ length: 101 }, (_, i) => ({ ref: "shots", index: i % 3, x: 1 }));
    expect(() => run({ block: "lock_items", items: many, locked: true })).toThrow(
      "lock_items.items: at most 100 items",
    );
  });
});

describe("clip_crop", () => {
  const crop = { x: 0.1, y: 0.2, width: 0.5, height: 0.6 };

  it("shows a part of every clip, or the whole picture again without a crop", () => {
    expect(first({ block: "clip_crop", ref: "shots", count: 3, crop })?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      crop,
    });
    expect("crop" in (first({ block: "clip_crop", ref: "shots", count: 3 })?.args ?? {})).toBe(false);
  });

  it("keeps the crop inside the picture and at least 0.05 wide and high", () => {
    const bad = (c: Record<string, unknown>) => () => run({ block: "clip_crop", ref: "shots", count: 3, crop: c });
    expect(bad({ x: 0.8, y: 0, width: 0.5, height: 0.5 })).toThrow("clip_crop.crop: must lie inside the picture");
    expect(bad({ x: 0, y: 0, width: 0.01, height: 0.5 })).toThrow(
      "clip_crop.crop.width: must be a number from 0.05 to 1",
    );
    expect(bad({ x: 0, y: 0, width: 0.5 })).toThrow("clip_crop.crop: needs x, y, width and height");
    expect(bad({ x: 0, y: 0, width: 0.5, height: 0.5, z: 1 })).toThrow("clip_crop.crop.z: unknown field");
  });
});

describe("aspect_ratio", () => {
  it("changes the canvas to a ratio of VN's menu", () => {
    expect(first({ block: "aspect_ratio", aspect: "4:5" })).toMatchObject({
      tool: "set_aspect_ratio",
      args: { projectId: { $ref: "project" }, aspectRatio: "4:5" },
      rebase: "bound",
    });
    expect(first({ block: "aspect_ratio", aspect: "original" })?.args).toMatchObject({ aspectRatio: "original" });
  });

  it("refuses a ratio that is not on the menu, and says crops are cleared", () => {
    expect(() => run({ block: "aspect_ratio", aspect: "5:7" })).toThrow("aspect_ratio.aspect: must be one of");
    expect(run({ block: "aspect_ratio", aspect: "1:1" }).notes.join(" ")).toContain("clears");
  });
});

describe("beats", () => {
  it("writes manual beats on a music item", () => {
    expect(first({ block: "beats", ref: "music", beats: [1, 2, 3.5], mode: "add" })).toMatchObject({
      tool: "set_beats",
      args: { projectId: { $ref: "project" }, itemId: ref("music", 0), beatsSec: [1, 2, 3.5], mode: "add" },
      revision: false,
    });
    expect(first({ block: "beats", ref: "music", beats: [] })?.args).toMatchObject({ beatsSec: [] });
  });

  it("set_beats takes no expectedRevision", () => {
    expect(REVISION_TOOLS.has("set_beats")).toBe(false);
  });

  it("beats are increasing, at least 0.05 s apart, at most 5000", () => {
    expect(() => run({ block: "beats", ref: "music", beats: [2, 1] })).toThrow(
      "beats.beats[1]: must be later than the beat before",
    );
    expect(() => run({ block: "beats", ref: "music", beats: [1, 1.03] })).toThrow(
      "beats.beats[1]: must be at least 0.05 s after the beat before",
    );
    expect(() => run({ block: "beats", ref: "music", beats: [-1] })).toThrow("beats.beats[0]: must be 0 or more");
    expect(() => run({ block: "beats", ref: "music", beats: Array.from({ length: 5001 }, (_, i) => i) })).toThrow(
      "beats.beats: at most 5000 beats",
    );
  });
});

describe("denoise", () => {
  it("sets the denoise level of the listed items", () => {
    expect(first({ block: "denoise", items: [{ ref: "shots", index: 0 }], level: "moderate" })).toMatchObject({
      tool: "set_audio_denoise",
      args: { projectId: { $ref: "project" }, itemIds: [ref("shots", 0)], level: "moderate" },
    });
    expect(() => run({ block: "denoise", items: [{ ref: "shots" }], level: "max" })).toThrow(
      "denoise.level: must be one of off, low, moderate, high, veryHigh",
    );
  });
});

describe("extract_audio", () => {
  it("separates the sound of every clip or gives it back", () => {
    expect(first({ block: "extract_audio", ref: "shots", count: 3, extracted: true })?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      extracted: true,
    });
    expect(() => run({ block: "extract_audio", ref: "shots", count: 3 })).toThrow("extract_audio.extracted: required");
  });
});

describe("video_quality", () => {
  it("sets frame interpolation and stabilization", () => {
    expect(
      first({ block: "video_quality", ref: "shots", count: 3, frame_rate: 60, stabilization: "recommended" })?.args,
    ).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      frameRate: 60,
      stabilization: "recommended",
    });
  });

  it("needs one of them and VN's values", () => {
    expect(() => run({ block: "video_quality", ref: "shots", count: 3 })).toThrow(
      "video_quality: give at least one of frame_rate, stabilization",
    );
    expect(() => run({ block: "video_quality", ref: "shots", count: 3, frame_rate: 24 })).toThrow(
      "video_quality.frame_rate: must be one of original, 30, 50, 60",
    );
    expect(() => run({ block: "video_quality", ref: "shots", count: 3, stabilization: "x" })).toThrow(
      "video_quality.stabilization: must be one of",
    );
  });

  it("a note says VN works in the background", () => {
    expect(run({ block: "video_quality", ref: "shots", count: 3, frame_rate: 30 }).notes.join(" ")).toContain(
      "get_job",
    );
  });
});

describe("cutout_video", () => {
  it("removes the background of video clips, or brings it back", () => {
    expect(
      first({ block: "cutout_video", ref: "shots", count: 3, enabled: true, feather: 10, expand: -2 })?.args,
    ).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("shots", 0),
      enabled: true,
      feather: 10,
      expand: -2,
    });
    expect(first({ block: "cutout_video", ref: "shots", count: 3, enabled: false })?.args).toMatchObject({
      enabled: false,
    });
  });

  it("keeps values in VN's range, and refuses edge settings when turning it off", () => {
    expect(() => run({ block: "cutout_video", ref: "shots", count: 3, enabled: true, feather: 200 })).toThrow(
      "cutout_video.feather: must be a number from 0 to 100",
    );
    expect(() => run({ block: "cutout_video", ref: "shots", count: 3, enabled: true, expand: 30 })).toThrow(
      "cutout_video.expand: must be a number from -20 to 20",
    );
    expect(() => run({ block: "cutout_video", ref: "shots", count: 3, enabled: false, feather: 5 })).toThrow(
      "cutout_video.feather: not used when enabled is false",
    );
  });
});

describe("tool lists", () => {
  it("the new tools take expectedRevision, except set_beats", () => {
    for (const t of [
      "freeze_frame",
      "reverse_clip",
      "move_to_track",
      "set_locked",
      "set_audio_denoise",
      "set_video_quality",
      "set_cutout_video",
      "set_clip_extract_audio",
    ]) {
      expect(REVISION_TOOLS.has(t), t).toBe(true);
    }
  });
});

describe("review fixes", () => {
  const setup = {
    requires: [],
    record: [],
    blocks: [{ block: "media_clips", as: "shots", paths: { $input: "photos" } }],
  };
  const problemsOf = (rough: Record<string, unknown>[]) =>
    checkRecipe(pack, {
      name: "d",
      params: {},
      stages: {
        setup,
        rough: {
          requires: [],
          record: [],
          blocks: [...rough, { block: "preview", times: [0.5], checkpoint: "rough_cut" }],
        },
      },
    } as unknown as BuildRecipe)
      .map((p) => p.message)
      .join("\n");

  it("move_to_track saves the clip's new id and the old id is stale", () => {
    const out = run({ block: "move_to_track", ref: "shots", target: "overlay", as: "moved" });
    expect(out.steps[0]?.saveAs).toBe("moved");
    expect(out.notes.join(" ")).toContain("newItemId");
    expect(() => run({ block: "move_to_track", ref: "shots", target: "main", as: "shots" })).toThrow(
      "move_to_track.as: must differ from ref",
    );
    const bad = problemsOf([
      { block: "move_to_track", ref: "shots", target: "overlay", as: "moved" },
      { block: "clip_zoom", ref: "shots", count: 2, zoom: "zoom-in" },
    ]);
    expect(bad).toContain("seq.stale_item");
  });

  it("beats: the order and gap rules are for replace; add and remove take any list", () => {
    expect(first({ block: "beats", ref: "music", beats: [1, 2] })?.rebase).toBe("bound");
    expect(run({ block: "beats", ref: "music", mode: "remove", beats: [1, 1.02] }).steps).toHaveLength(1);
    expect(run({ block: "beats", ref: "music", mode: "add", beats: [2, 1] }).steps).toHaveLength(1);
    expect(() => run({ block: "beats", ref: "music", mode: "replace", beats: [2, 1] })).toThrow("must be later");
    expect(() => run({ block: "beats", ref: "music", mode: "add", beats: [-1] })).toThrow("must be 0 or more");
  });

  it("cutout stroke ranges follow the style", () => {
    const stroke = (s: Record<string, unknown>) => () =>
      run({ block: "cutout_video", ref: "shots", count: 3, enabled: true, stroke: s });
    expect(stroke({ style: "glow", size: 80 })).toThrow("cutout_video.stroke.size: must be a number from 0 to 60");
    expect(stroke({ style: "outline", size: -10 })).toThrow("stroke.size: must be a number from 0 to 100");
    expect(stroke({ style: "offset", distance: 80 })).toThrow("stroke.distance: must be a number from -50 to 50");
    expect(stroke({ style: "shadow", size: 10 })).toThrow("stroke.size: not used with the style shadow");
    expect(stroke({ style: "outline", distance: 5 })).toThrow("stroke.distance: not used with the style outline");
    expect(stroke({ style: "solid", size: 20, distance: 30, color: "#FFFFFF", opacity: 50 })).not.toThrow();
    expect(stroke({ style: "offset", size: -20, distance: 40 })).not.toThrow();
  });

  it("notes say what VN does after reverse and what extract refuses", () => {
    expect(run({ block: "reverse_clip", ref: "shots", count: 3, reversed: true }).notes.join(" ")).toContain(
      "revision",
    );
    expect(run({ block: "extract_audio", ref: "shots", count: 3, extracted: true }).notes.join(" ")).toContain("muted");
    expect(run({ block: "move_to_track", as: "moved", ref: "shots", target: "overlay" }).notes.join(" ")).not.toContain(
      "move up",
    );
  });

  it("an item that is locked cannot be edited until it is unlocked", () => {
    const lock = { block: "lock_items", items: [{ ref: "shots", index: 0 }], locked: true };
    const zoom = { block: "clip_zoom", ref: "shots", count: 2, zoom: "zoom-in" };
    expect(problemsOf([lock, zoom])).toContain("seq.locked_item");
    expect(problemsOf([lock, { ...lock, locked: false }, zoom])).not.toContain("seq.locked_item");
    expect(problemsOf([zoom, lock])).not.toContain("seq.locked_item");
  });
});
