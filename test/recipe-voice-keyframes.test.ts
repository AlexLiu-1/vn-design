import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { spendsCredits, uploadsMedia } from "../src/sequence/invariants.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "script", role: "script", type: "text", count: 1 }],
  tokens: {},
  checklist: [],
  presets: { voice: { kind: "tts_voice", id: "voice-1" } },
} as unknown as LoadedPack;

const facts = { projectId: "p", items: { shots: ["a", "b"], caps: ["c1", "c2", "c3"] } };
const run = (block: Record<string, unknown>, inputs: Record<string, string> = {}) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs,
      facts,
    },
    "rough",
  );
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("credit and upload flags by arguments", () => {
  it("only a real voice spends credits and sends data to VN's server", () => {
    expect(spendsCredits("generate_tts", {})).toBe(true);
    expect(spendsCredits("change_voice", { voiceId: "v1" })).toBe(true);
    expect(spendsCredits("change_voice", { voiceId: "original" })).toBe(false);
    expect(spendsCredits("set_text_voice", { voiceId: "v1" })).toBe(true);
    expect(spendsCredits("set_text_voice", { voiceId: "none" })).toBe(false);
    expect(spendsCredits("set_text_voice", { speed: 1.2 })).toBe(false);
    expect(uploadsMedia("generate_tts", {})).toBe(true);
    expect(uploadsMedia("change_voice", { voiceId: "v1" })).toBe(true);
    expect(uploadsMedia("change_voice", { voiceId: "original" })).toBe(false);
    expect(uploadsMedia("set_text_voice", { voiceId: "v1" })).toBe(true);
    expect(uploadsMedia("set_text_voice", { speed: 1.2 })).toBe(false);
    expect(uploadsMedia("add_text", {})).toBe(false);
  });
});

describe("voice_over", () => {
  it("reads a text aloud and saves the new captions", () => {
    const out = run(
      {
        block: "voice_over",
        as: "spoken",
        text: { $input: "script" },
        voice_id: "voice-1",
        at: 1,
        speed: 1.1,
        replace_existing: true,
      },
      { script: "Hello there." },
    );
    expect(out.steps[0]).toMatchObject({
      tool: "generate_tts",
      args: {
        projectId: { $ref: "project" },
        text: "Hello there.",
        voiceId: "voice-1",
        atSec: 1,
        speed: 1.1,
        replaceExisting: true,
      },
      saveAs: "spoken",
      quote: true,
      upload: true,
      revision: true,
      rebase: "bound",
    });
    expect("maxCredits" in (out.steps[0]?.args ?? {})).toBe(false);
  });

  it("skips with a note while the voice is not chosen", () => {
    const out = run({ block: "voice_over", as: "s", text: "Hi", voice_id: null });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No voice preset");
  });

  it("needs text and a voice, and keeps the speed in VN's range", () => {
    expect(() => run({ block: "voice_over", as: "s", voice_id: "v" })).toThrow("voice_over.text: required");
    expect(() => run({ block: "voice_over", as: "s", text: "Hi" })).toThrow("voice_over.voice_id: required");
    expect(() => run({ block: "voice_over", as: "s", text: "Hi", voice_id: "v", speed: 3 })).toThrow(
      "voice_over.speed: must be a number from 0.5 to 2",
    );
  });

  it("a note tells the agent to ask for the price first", () => {
    const out = run({ block: "voice_over", as: "s", text: "Hi", voice_id: "v" });
    expect(out.notes.join(" ")).toContain("one voice-over per project");
  });
});

describe("voice_change", () => {
  it("changes the voice of the listed items", () => {
    const out = run({
      block: "voice_change",
      items: [
        { ref: "shots", index: 0 },
        { ref: "shots", index: 1 },
      ],
      voice_id: "voice-2",
    });
    expect(out.steps[0]).toMatchObject({
      tool: "change_voice",
      args: { projectId: { $ref: "project" }, itemIds: [ref("shots", 0), ref("shots", 1)], voiceId: "voice-2" },
      targets: [ref("shots", 0), ref("shots", 1)],
      quote: true,
      upload: true,
    });
  });

  it("original brings the sound back for free", () => {
    const out = run({ block: "voice_change", items: [{ ref: "shots" }], voice_id: "original" });
    expect(out.steps[0]).toMatchObject({ quote: false, upload: false });
  });

  it("skips while the voice is not chosen, and takes at most 30 items", () => {
    expect(run({ block: "voice_change", items: [{ ref: "shots" }], voice_id: null }).steps).toEqual([]);
    const many = Array.from({ length: 31 }, (_, i) => ({ ref: "shots", index: i }));
    expect(() => run({ block: "voice_change", items: many, voice_id: "v" })).toThrow(
      "voice_change.items: at most 30 items",
    );
  });
});

describe("text_voice", () => {
  it("gives the listed captions a new voice", () => {
    const out = run({ block: "text_voice", items: [{ ref: "caps", index: 0 }], voice_id: "v1", speed: 1.2 });
    expect(out.steps[0]).toMatchObject({
      tool: "set_text_voice",
      args: { projectId: { $ref: "project" }, itemIds: [ref("caps", 0)], voiceId: "v1", speed: 1.2 },
      quote: true,
      upload: true,
    });
  });

  it("a speed alone is free and none takes the voice off", () => {
    expect(run({ block: "text_voice", all_captions: true, speed: 0.8 }).steps[0]).toMatchObject({
      args: { allCaptions: true, speed: 0.8 },
      quote: false,
      upload: false,
    });
    expect(run({ block: "text_voice", all_captions: true, voice_id: "none" }).steps[0]).toMatchObject({ quote: false });
  });

  it("needs exactly one of items and all_captions, and a voice or a speed", () => {
    expect(() => run({ block: "text_voice", voice_id: "v" })).toThrow("text_voice: give items or all_captions");
    expect(() => run({ block: "text_voice", items: [{ ref: "caps" }], all_captions: true, voice_id: "v" })).toThrow(
      "text_voice: give items or all_captions, not both",
    );
    expect(() => run({ block: "text_voice", all_captions: true })).toThrow("text_voice: give voice_id or speed");
  });

  it("skips while the voice is not chosen and there is no speed", () => {
    const out = run({ block: "text_voice", all_captions: true, voice_id: null });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No voice preset");
  });
});

describe("keyframes", () => {
  const frames = [
    { at: 0, opacity: 0, scale: 1 },
    { at: 1, opacity: 1, scale: 1.2, easing: "ease-out" },
  ];

  it("sets keyframes on a saved item", () => {
    const out = run({ block: "keyframes", ref: "shots", index: 1, frames });
    expect(out.steps[0]).toMatchObject({
      tool: "set_keyframes",
      args: {
        projectId: { $ref: "project" },
        itemId: ref("shots", 1),
        keyframes: [
          { atSec: 0, opacity: 0, scale: 1 },
          { atSec: 1, opacity: 1, scale: 1.2, easing: "ease-out" },
        ],
      },
      targets: [ref("shots", 1)],
      revision: true,
    });
  });

  it("passes replace and remove", () => {
    expect(run({ block: "keyframes", ref: "shots", frames, replace: true }).steps[0]?.args).toMatchObject({
      replace: true,
    });
    expect(run({ block: "keyframes", ref: "shots", remove: [0.5, 1] }).steps[0]?.args).toMatchObject({
      remove: [0.5, 1],
    });
    expect(run({ block: "keyframes", ref: "shots", replace: true, frames: [] }).steps[0]?.args).toMatchObject({
      replace: true,
      keyframes: [],
    });
  });

  it("needs frames or remove, and not replace with remove", () => {
    expect(() => run({ block: "keyframes", ref: "shots" })).toThrow("keyframes: give frames or remove");
    expect(() => run({ block: "keyframes", ref: "shots", replace: true, remove: [1] })).toThrow(
      "keyframes: replace cannot go with remove",
    );
  });

  it("checks each frame against VN's ranges", () => {
    const bad = (f: Record<string, unknown>) => () => run({ block: "keyframes", ref: "shots", frames: [f] });
    expect(bad({ opacity: 1 })).toThrow("keyframes.frames[0].at: must be a number from 0 to 360000");
    expect(bad({ at: 0 })).toThrow("keyframes.frames[0]: give at least one value");
    expect(bad({ at: 0, opacity: 2 })).toThrow("keyframes.frames[0].opacity: must be a number from 0 to 1");
    expect(bad({ at: 0, scale: 30 })).toThrow("keyframes.frames[0].scale: must be a number from 0.05 to 20");
    expect(bad({ at: 0, rotation: 5000 })).toThrow("keyframes.frames[0].rotation: must be a number from -3600 to 3600");
    expect(bad({ at: 0, x: 4 })).toThrow("keyframes.frames[0].x: must be a number from -2 to 3");
    expect(bad({ at: 0, opacity: 1, easing: "custom" })).toThrow(
      "keyframes.frames[0].curve: easing custom needs a curve",
    );
    expect(bad({ at: 0, opacity: 1, shape: "circle" })).toThrow("keyframes.frames[0].shape: unknown field");
  });

  it("frames are increasing and more than 0.05 s apart, at most 50", () => {
    const f = (...times: number[]) => times.map((at) => ({ at, opacity: 1 }));
    expect(() => run({ block: "keyframes", ref: "shots", frames: f(1, 0.5) })).toThrow(
      "keyframes.frames[1].at: must be later than the frame before",
    );
    expect(() => run({ block: "keyframes", ref: "shots", frames: f(1, 1.04) })).toThrow(
      "keyframes.frames[1].at: must be more than 0.05 s after the frame before",
    );
    // VN takes 50 keyframes in a call: more go in the calls after it, the first one replacing what was there
    const many = Array.from({ length: 51 }, (_, i) => ({ at: i, opacity: 1 }));
    const split = run({ block: "keyframes", ref: "shots", frames: many, replace: true });
    expect(split.steps.map((s) => (s.args.keyframes as unknown[]).length)).toEqual([50, 1]);
    expect(split.steps.map((s) => s.args.replace)).toEqual([true, undefined]);
    const tooMany = Array.from({ length: 501 }, (_, i) => ({ at: i, opacity: 1 }));
    expect(() => run({ block: "keyframes", ref: "shots", frames: tooMany })).toThrow(
      "keyframes.frames: at most 500 frames",
    );
  });

  it("a note says that a clip with keyframes refuses other appearance tools", () => {
    expect(run({ block: "keyframes", ref: "shots", frames }).notes.join(" ")).toContain("keyframes");
  });
});

describe("pack check", () => {
  it("accepts a recipe whose flags match the tools", () => {
    const r = {
      name: "demo",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [
            { block: "color_clip", as: "shots", color: "black", duration: 4 },
            { block: "title_text", as: "caps", content: "Hi", at: 0, duration: 2 },
          ],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "voice_over", as: "spoken", text: { $input: "script" }, voice_id: { $preset: "voice" } },
            {
              block: "keyframes",
              ref: "shots",
              frames: [
                { at: 0, opacity: 0 },
                { at: 1, opacity: 1 },
              ],
            },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    // A voice-over spends credits and uploads the text: the pack declares both.
    const declared = {
      ...pack,
      vn: { credit_steps: ["voice-over"], uploads_user_media: ["the script"] },
    } as LoadedPack;
    expect(checkRecipe(declared, r).map((p) => p.message)).toEqual([]);
  });
});

describe("review fixes: voice values", () => {
  it("each tool has its own free value: original for change_voice, none for set_text_voice", () => {
    expect(spendsCredits("change_voice", { voiceId: "none" })).toBe(true);
    expect(spendsCredits("set_text_voice", { voiceId: "original" })).toBe(true);
    expect(uploadsMedia("change_voice", { voiceId: "none" })).toBe(true);
    expect(uploadsMedia("set_text_voice", { voiceId: "original" })).toBe(true);
  });

  it("a block refuses the other tool's free value", () => {
    expect(() => run({ block: "voice_change", items: [{ ref: "shots" }], voice_id: "none" })).toThrow(
      "voice_change.voice_id: none belongs to text_voice; use original to bring the sound back",
    );
    expect(() => run({ block: "text_voice", all_captions: true, voice_id: "original" })).toThrow(
      "text_voice.voice_id: original belongs to voice_change; use none to take the voice off",
    );
  });

  it("voice_change with no voice chosen skips before it looks at the items", () => {
    expect(run({ block: "voice_change", items: [{ ref: "nope" }], voice_id: null }).steps).toEqual([]);
  });

  it("voice_over needs a text that is not empty and not longer than VN takes", () => {
    expect(() => run({ block: "voice_over", as: "s", text: "", voice_id: "v" })).toThrow(
      "voice_over.text: must not be empty",
    );
    expect(() => run({ block: "voice_over", as: "s", text: "x".repeat(20001), voice_id: "v" })).toThrow(
      "voice_over.text: at most 20000 characters",
    );
  });
});

describe("review fixes: keyframes", () => {
  it("only VN's curve presets are accepted", () => {
    const frame = (easing: string) =>
      run({
        block: "keyframes",
        ref: "shots",
        frames: [
          { at: 0, opacity: 0 },
          { at: 1, opacity: 1, easing },
        ],
      });
    expect(frame("ease-out").steps).toHaveLength(1);
    expect(frame("damp-3").steps).toHaveLength(1);
    expect(frame("cubic-in").steps).toHaveLength(1);
    expect(() => frame("ease-in-out")).toThrow("keyframes.frames[1].easing: must be one of linear, ease");
    expect(() => frame("custom")).toThrow("keyframes.frames[1].curve: easing custom needs a curve");
  });

  it("the step is bound to the stage, because the times are on the timeline", () => {
    const out = run({ block: "keyframes", ref: "shots", frames: [{ at: 0, opacity: 0 }] });
    expect(out.steps[0]?.rebase).toBe("bound");
  });

  it("remove times are inside the timeline", () => {
    expect(() => run({ block: "keyframes", ref: "shots", remove: [-1] })).toThrow(
      "keyframes.remove: every time must be a number from 0 to 360000",
    );
  });
});
