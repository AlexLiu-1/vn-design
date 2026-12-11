import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { checkSpec } from "../src/verify/commands.js";
import { verifyExport } from "../src/verify/export.js";

type Block = Record<string, unknown>;

const basePack = (over: Record<string, unknown> = {}) =>
  ({
    name: "demo",
    version: "0.1",
    dir: ".",
    inputs: [{ id: "photos", role: "photos", type: "image", count: 3 }],
    tokens: {},
    checklist: [],
    presets: {},
    vn: { credit_steps: [], uploads_user_media: [] },
    ...over,
  }) as unknown as LoadedPack;

const media: Block = { block: "media_clips", as: "shots", paths: { $input: "photos" } };
const stages = (setup: Block[], rough: Block[] = [], exportBlocks: Block[] = []) => ({
  setup: { requires: [], record: [], blocks: setup },
  ...(rough.length > 0
    ? {
        rough: {
          requires: [],
          record: [],
          blocks: [...rough, { block: "preview", times: [0.5], checkpoint: "rough_cut" }],
        },
      }
    : {}),
  ...(exportBlocks.length > 0
    ? {
        export: {
          requires: [],
          record: [],
          blocks: [{ block: "preview", times: [0.5], checkpoint: "pre_export" }, ...exportBlocks],
        },
      }
    : {}),
});
const messages = (pack: LoadedPack, recipe: Record<string, unknown>) =>
  checkRecipe(pack, { name: "d", params: {}, ...recipe } as unknown as BuildRecipe).map((p) => p.message);

describe("declarations name the kind of step", () => {
  const rough: Block[] = [{ block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] }];

  it("a list that does not mention the kind does not declare it", () => {
    const out = messages(basePack({ vn: { credit_steps: ["voice-over"], uploads_user_media: ["the script"] } }), {
      stages: stages([media], rough),
    }).join("\n");
    expect(out).toContain("set_transition spends credits: declare it in vn.credit_steps");
    expect(out).toContain("set_transition sends the user's media to VN's server: declare it in vn.uploads_user_media");
  });

  it("is satisfied when the lists name it", () => {
    const vn = { credit_steps: ["AI transition between two clips"], uploads_user_media: ["frames of the transition"] };
    expect(messages(basePack({ vn }), { stages: stages([media], rough) })).toEqual([]);
  });

  it("a preset left empty does not hide the step", () => {
    const voice: Block[] = [{ block: "voice_over", as: "spoken", text: "Hello", voice_id: { $preset: "voice" } }];
    const out = messages(basePack({ presets: { voice: { id: null } } }), { stages: stages([media], voice) }).join("\n");
    expect(out).toContain("generate_tts spends credits: declare it in vn.credit_steps");
    const vn = { credit_steps: ["the voice-over"], uploads_user_media: ["the narration text"] };
    expect(messages(basePack({ presets: { voice: { id: null } }, vn }), { stages: stages([media], voice) })).toEqual(
      [],
    );
  });
});

describe("build.expect follows the recipe", () => {
  const create = (aspect?: string): Block => ({ block: "create_project", ...(aspect ? { aspect } : {}) });
  const exportIt = (a: Block = {}): Block => ({ block: "export_video", ...a });
  const check = (expectBlock: Record<string, unknown>, createBlock: Block, exp: Block) =>
    messages(basePack(), { expect: expectBlock, stages: stages([createBlock, media], [], [exp]) });

  it("a stated resolution must be the one the export block sets", () => {
    expect(check({ duration_sec: 5, resolution: 1080 }, create("9:16"), exportIt({ resolution: 1080 }))).toEqual([]);
    expect(check({ duration_sec: 5, resolution: 1080 }, create("9:16"), exportIt())).toEqual([
      "build.expect.resolution: export_video leaves the resolution to VN: give resolution there or leave expect.resolution out",
    ]);
    expect(check({ duration_sec: 5, resolution: 1080 }, create("9:16"), exportIt({ resolution: 720 }))).toEqual([
      "build.expect.resolution: export_video exports 720, not 1080",
    ]);
  });

  it("a stated aspect must be the canvas the recipe makes", () => {
    expect(check({ duration_sec: 5, aspect: "9:16" }, create("9:16"), exportIt())).toEqual([]);
    expect(check({ duration_sec: 5, aspect: "9:16" }, create(), exportIt())).toEqual([
      "build.expect.aspect: the project's shape is left to VN: give aspect to create_project (or aspect_ratio) or leave expect.aspect out",
    ]);
    expect(check({ duration_sec: 5, aspect: "1:1" }, create("9:16"), exportIt())).toEqual([
      "build.expect.aspect: the project is 9:16, not 1:1",
    ]);
  });

  it("an aspect is a real ratio", () => {
    expect(check({ duration_sec: 5, aspect: "0:0" }, create("9:16"), exportIt())).toEqual([
      "build.expect.aspect: must be original or a ratio like 9:16",
    ]);
  });

  it("sound only has no picture to check", () => {
    const out = check(
      { duration_sec: 5, resolution: 1080, aspect: "9:16" },
      create("9:16"),
      exportIt({ audio_only: true }),
    );
    expect(out).toEqual([
      "build.expect.resolution: not used when the recipe exports sound only (audio_only)",
      "build.expect.aspect: not used when the recipe exports sound only (audio_only)",
    ]);
    expect(check({ duration_sec: 5 }, create("9:16"), exportIt({ audio_only: true }))).toEqual([]);
  });

  it("an AI transition makes the project longer than a fixed duration", () => {
    const ai: Block[] = [{ block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] }];
    const vn = { credit_steps: ["AI transition"], uploads_user_media: ["frames of the clips"] };
    const run = (e: Record<string, unknown>) =>
      messages(basePack({ vn }), { expect: e, stages: stages([create("9:16"), media], ai, [exportIt()]) });
    expect(run({ duration_sec: 5 })).toEqual([
      "build.expect.duration_sec: an AI transition makes the project longer by what VN generates: leave duration_sec out",
    ]);
    expect(run({ aspect: "9:16" })).toEqual([]);
  });
});

describe("verifyExport without a duration or a picture", () => {
  it("does not check a duration the pack leaves out", () => {
    const r = verifyExport({
      spec: { durationSec: 99, width: 1080, height: 1920, fps: 30, hasAudio: true },
      expect: { checklistIds: [] },
    });
    expect(r.status).toBe("pass");
    expect(r.checks.find((c) => c.id === "duration")?.detail).toBe("not checked: the pack states no duration");
  });

  it("a sound file has no picture: the picture checks are not applicable", () => {
    const r = verifyExport({ spec: { durationSec: 5, hasAudio: true }, expect: { durationSec: 5, checklistIds: [] } });
    expect(r.status).toBe("pass");
    expect(r.checks.find((c) => c.id === "aspect")?.ok).toBe(true);
    const wanting = verifyExport({
      spec: { durationSec: 5, hasAudio: true },
      expect: { durationSec: 5, resolution: 1080, checklistIds: [] },
    });
    expect(wanting.checks.find((c) => c.id === "resolution")).toMatchObject({
      ok: false,
      detail: "no picture in the spec",
    });
  });
});

describe("ai:custom prompts and the last clip", () => {
  const run = (a: Block) =>
    evaluateStage(
      {
        pack: basePack(),
        recipe: {
          name: "d",
          params: {},
          stages: {
            rough: { requires: [], record: [], blocks: [{ block: "transitions", ref: "shots", count: 3, ...a }] },
          },
        } as unknown as BuildRecipe,
        inputs: {},
        facts: { projectId: "p", items: { shots: ["a", "b", "c"] } },
      },
      "rough",
    );

  it("the prompt is 3 to 2500 characters", () => {
    expect(() => run({ type: "ai:custom", only: [0], prompt: "ab" })).toThrow(
      "transitions.prompt: must be 3 to 2500 characters",
    );
    expect(() => run({ type: "ai:custom", only: [0], prompt: "x".repeat(2501) })).toThrow(
      "transitions.prompt: must be 3 to 2500 characters",
    );
    expect(run({ type: "ai:custom", only: [0], prompt: "😀".repeat(1250) }).steps).toHaveLength(1);
    expect(run({ type: "ai:custom", only: [0], prompt: "fly" }).steps).toHaveLength(1);
  });

  it("an AI style may name the last clip of ref: VN decides if a clip follows on the main track", () => {
    expect(run({ type: "ai:glow", only: [2] }).steps).toHaveLength(1);
    expect(run({ type: "ai:custom", prompt: "fade", only: [2], end_image: "next" }).steps).toHaveLength(1);
    expect(run({ type: "ai:glow", only: [2] }).notes.join(" ")).toContain("last clip of the main track");
  });
});

describe("review of round 3", () => {
  const voice: Block = { block: "voice_over", as: "spoken", text: "Hello", voice_id: { $preset: "voice" } };
  const accent: Block = {
    block: "auto_captions",
    engine: "whisper_base",
    caption_style: { $preset: "accent", field: "value" },
  };

  it("one more empty preset does not hide the step another empty preset makes", () => {
    const presets = { voice: { id: null }, accent: { value: null } };
    const out = messages(basePack({ presets }), { stages: stages([media], [voice, accent]) }).join("\n");
    expect(out).toContain("generate_tts spends credits: declare it in vn.credit_steps");
  });

  it("a misspelt expect key is an error, not a silent skip", () => {
    const out = messages(basePack(), {
      expect: { duration: 12, ratio: "9:16" },
      stages: stages([{ block: "create_project", aspect: "9:16" }, media]),
    });
    expect(out).toEqual(["build.expect.duration: unknown field (known: duration_sec, aspect, resolution)"]);
  });

  it("declarations match each entry on its own, with words that name the kind", () => {
    const ai: Block[] = [{ block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] }];
    const asks = (vn: Record<string, unknown>) =>
      messages(basePack({ vn }), { stages: stages([media], ai) }).join("\n");
    // "clip" and "text" alone do not name an AI transition.
    expect(asks({ credit_steps: ["AI transition"], uploads_user_media: ["the voice clip text"] })).toContain(
      "set_transition sends the user's media to VN's server",
    );
    expect(asks({ credit_steps: ["AI transition"], uploads_user_media: ["frames of the transition"] })).toBe("");
    const cloud: Block[] = [{ block: "auto_captions", engine: "cloud" }];
    const subs = messages(
      basePack({ vn: { credit_steps: ["cloud subtitles"], uploads_user_media: ["the audio for auto subtitles"] } }),
      {
        stages: stages([media], cloud),
      },
    );
    expect(subs).toEqual([]);
    const cut: Block[] = [{ block: "cutout_image", ref: "shots", count: 2, enabled: true, method: "ai" }];
    expect(
      messages(basePack({ vn: { credit_steps: ["AI cut out of the subject"], uploads_user_media: ["the photos"] } }), {
        stages: stages([media], cut),
      }),
    ).toEqual([]);
  });

  it("an aspect is also checked against set_aspect_ratio when the recipe has no create_project", () => {
    const out = messages(basePack(), {
      expect: { aspect: "9:16" },
      stages: stages([media, { block: "aspect_ratio", aspect: "16:9" }], [], [{ block: "export_video" }]),
    });
    expect(out).toContain("build.expect.aspect: the project is 16:9, not 9:16");
  });

  it("a stated resolution needs an export step, a stated aspect a canvas", () => {
    expect(messages(basePack(), { expect: { resolution: 1080 }, stages: stages([media]) })).toEqual([
      "build.expect.resolution: the recipe has no export_video step to set it",
    ]);
    expect(messages(basePack(), { expect: { aspect: "9:16" }, stages: stages([media]) })).toEqual([
      "build.expect.aspect: the project's shape is left to VN: give aspect to create_project (or aspect_ratio) or leave expect.aspect out",
    ]);
  });

  it("the prompt is counted as VN counts it: trimmed, in UTF-16 units", () => {
    const run = (prompt: string) =>
      evaluateStage(
        {
          pack: basePack(),
          recipe: {
            name: "d",
            params: {},
            stages: {
              rough: {
                requires: [],
                record: [],
                blocks: [{ block: "transitions", ref: "shots", count: 3, type: "ai:custom", only: [0], prompt }],
              },
            },
          } as unknown as BuildRecipe,
          inputs: {},
          facts: { projectId: "p", items: { shots: ["a", "b", "c"] } },
        },
        "rough",
      );
    expect(() => run("  ab  ")).toThrow("transitions.prompt: must be 3 to 2500 characters");
    expect(() => run("😀".repeat(1500))).toThrow("transitions.prompt: must be 3 to 2500 characters");
    expect(run("😀".repeat(1250)).steps).toHaveLength(1);
    expect(run(" fly ").steps).toHaveLength(1);
  });

  it("the audio_only note says how to verify a sound file", () => {
    const out = evaluateStage(
      {
        pack: basePack(),
        recipe: {
          name: "d",
          params: {},
          stages: { rough: { requires: [], record: [], blocks: [{ block: "export_video", audio_only: true }] } },
        } as unknown as BuildRecipe,
        inputs: {},
        facts: { projectId: "p" },
      },
      "rough",
    );
    expect(out.notes.join(" ")).toContain("leave width, height and fps out of spec.json");
  });

  it("a spec has the whole picture or none of it", () => {
    expect(() => checkSpec({ durationSec: 5, hasAudio: true, width: 1080 })).toThrow("width, height and fps");
    expect(() => checkSpec({ durationSec: 5, hasAudio: true, width: 1080, height: 1920, fps: 30 })).not.toThrow();
    expect(() => checkSpec({ durationSec: 5, hasAudio: true })).not.toThrow();
  });
});

describe("an AI transition in an earlier stage", () => {
  const vn = { credit_steps: ["AI transition"], uploads_user_media: ["frames of the transition"] };
  const ai: Block = { block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] };
  const title: Block = { block: "title_text", as: "title", content: "Hi", at: 1, duration: 2 };
  const run = (setup: Block[], rough: Block[], style: Block[]) =>
    messages(basePack({ vn }), {
      stages: {
        setup: { requires: [], record: [], blocks: setup },
        rough: {
          requires: [],
          record: [],
          blocks: [...rough, { block: "preview", times: [0.5], checkpoint: "rough_cut" }],
        },
        style: {
          requires: [],
          record: [],
          blocks: [...style, { block: "preview", times: [0.5], checkpoint: "styled" }],
        },
      },
    }).join("\n");

  it("flags a title placed at a time in a later stage", () => {
    expect(run([media], [ai], [title])).toContain("seq.ai_transition_shift");
  });

  it("is fine when the AI transition comes last", () => {
    expect(run([media], [title], [ai])).not.toContain("seq.ai_transition_shift");
  });
});

describe("an AI transition and a step behind an empty preset", () => {
  it("a voice-over at a fixed time behind an empty preset is checked once the preset is chosen", () => {
    const vn = {
      credit_steps: ["AI transition, voice"],
      uploads_user_media: ["frames of the transition, the script, voice"],
    };
    const out = messages(basePack({ vn, presets: { voice: { id: null } } }), {
      stages: {
        setup: { requires: [], record: [], blocks: [media] },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
        style: {
          requires: [],
          record: [],
          blocks: [
            { block: "voice_over", as: "spoken", text: "Hello", voice_id: { $preset: "voice" }, at: 4 },
            { block: "preview", times: [0.5], checkpoint: "styled" },
          ],
        },
      },
    }).join("\n");
    expect(out).toContain("seq.ai_transition_shift");
  });
});

describe("a declaration may also name the VN tool", () => {
  it("the tool id declares the step whatever else the entry says", () => {
    const ai: Block[] = [{ block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] }];
    const vn = {
      credit_steps: ["set_transition with an ai: style"],
      uploads_user_media: ["set_transition: the first and last frame"],
    };
    expect(messages(basePack({ vn }), { stages: stages([media], ai) })).toEqual([]);
  });

  it("an entry that names another tool does not declare it", () => {
    const ai: Block[] = [{ block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] }];
    const vn = { credit_steps: ["generate_tts"], uploads_user_media: ["generate_tts"] };
    expect(messages(basePack({ vn }), { stages: stages([media], ai) }).join("\n")).toContain(
      "set_transition spends credits",
    );
  });
});
