import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { textStyleTakesNoContent, VN_TEXT_STYLES } from "../src/recipe/vn.js";
import catalog from "./fixtures/vn-text-styles.json" with { type: "json" };

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "song", role: "song", type: "audio", count: 1, optional: true },
    { id: "tap", role: "tap", type: "audio", count: 1 },
  ],
  tokens: {},
  checklist: [],
  presets: { sfx: { kind: "sound_effect", id: "ui/tap" } },
} as unknown as LoadedPack;

const recipe = (blocks: Record<string, unknown>[]): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { rough: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;

const facts = { projectId: "p", items: { cells: ["c1", "c2"], shots: ["s1", "s2"] } };
const run = (block: Record<string, unknown>, inputs: Record<string, string> = {}) =>
  evaluateStage({ pack, recipe: recipe([block]), inputs, facts }, "rough");
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("title_text with a text template", () => {
  const title = (extra: Record<string, unknown>) => run({ block: "title_text", as: "t", at: 0, duration: 2, ...extra });

  it("adds a template instead of words and look", () => {
    const out = title({ template_id: "tpl_title_1" });
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      templateId: "tpl_title_1",
      atSec: 0,
      durationSec: 2,
    });
  });

  it("refuses words or a look together with a template, and needs words without one", () => {
    expect(() => title({ template_id: "tpl", content: "Hi" })).toThrow("title_text.content: not used with template_id");
    expect(() => title({ template_id: "tpl", y: 0.4 })).toThrow("title_text.y: not used with template_id");
    expect(() => title({})).toThrow("title_text.content: required unless template_id or text_style_id is given");
  });

  it("a template that is not chosen yet falls back to the words", () => {
    const out = title({ template_id: null, content: "Hi" });
    expect(out.steps[0]?.args).toMatchObject({ content: "Hi" });
  });

  it("passes opacity", () => {
    expect(title({ content: "Hi", opacity: 0.5 }).steps[0]?.args).toMatchObject({ opacity: 0.5 });
  });

  it("keeps the words inside the 2000 characters VN on Windows takes", () => {
    expect(title({ content: "a".repeat(2000) }).steps).toHaveLength(1);
    expect(() => title({ content: "a".repeat(2001) })).toThrow("title_text.content: 2001 characters, at most 2000");
    // VN counts UTF-16 units: an emoji is two
    expect(() => title({ content: "\u{1F600}".repeat(1001) })).toThrow("2002 characters, at most 2000");
  });
});

describe("title_text with a text style", () => {
  const title = (extra: Record<string, unknown>) => run({ block: "title_text", as: "t", at: 0, duration: 2, ...extra });
  const sent = (extra: Record<string, unknown>) => title(extra).steps[0]?.args ?? {};
  const wordless = VN_TEXT_STYLES.filter(textStyleTakesNoContent);

  it("knows exactly the styles of VN's catalog, in its order (ids copied from knowledge, kind text_style)", () => {
    expect([...VN_TEXT_STYLES]).toEqual(catalog.ids);
    expect(wordless).toHaveLength(5);
    expect(() => title({ text_style_id: "neon" })).toThrow();
  });

  it("sends textStyleId with the content, or alone for the style's placeholder", () => {
    expect(sent({ text_style_id: "bubble-left", content: "Hello" })).toMatchObject({
      textStyleId: "bubble-left",
      content: "Hello",
    });
    const bare = title({ text_style_id: "video-title" });
    expect(bare.steps[0]?.args).toMatchObject({ textStyleId: "video-title" });
    expect(bare.steps[0]?.args).not.toHaveProperty("content");
    expect(bare.notes.join(" ")).toContain("placeholder");
    expect(bare.notes.join(" ")).toContain("brings its own look");
  });

  it("sends VN's text type (title, subtitle or caption) when given", () => {
    expect(sent({ content: "Hi", type: "title" })).toMatchObject({ type: "title" });
    expect(sent({ content: "Hi" })).not.toHaveProperty("type");
  });

  it.each(wordless)("refuses content with the %s style, which takes none", (style) => {
    expect(() => title({ text_style_id: style, content: "x" })).toThrow("takes no content");
    expect(sent({ text_style_id: style })).toMatchObject({ textStyleId: style });
  });

  it("is not used with template_id, and holding an edge needs content", () => {
    expect(() => title({ text_style_id: "film", template_id: "abc" })).toThrow("not with template_id");
    expect(() => title({ text_style_id: "film", left: 0.1, font_size: 40 })).toThrow("needs content");
    expect(sent({ text_style_id: "film", content: "Hi", left: 0.1, font_size: 40 })).toMatchObject({
      textStyleId: "film",
    });
  });
});

describe("animate_items keeps the entrance and exit inside what VN takes", () => {
  const animate = (extra: Record<string, unknown>) => run({ block: "animate_items", ref: "cells", count: 2, ...extra });

  it("refuses an entrance or exit shorter than 0.1 s, not a loop", () => {
    expect(() => animate({ animation: "fade", duration: 0.05 })).toThrow(
      "animate_items.duration: must be a number of at least 0.1",
    );
    expect(() => animate({ out_animation: "fade", out_duration: 0.09 })).toThrow(
      "animate_items.out_duration: must be a number of at least 0.1",
    );
    expect(animate({ animation: "fade", duration: 0.1 }).steps).toHaveLength(2);
    expect(animate({ loop_animation: "breathe", loop_duration: 0.05 }).steps).toHaveLength(2);
  });

  it("passes none through to switch an animation off", () => {
    expect(animate({ animation: "none" }).steps[0]?.args).toMatchObject({ in: { id: "none" } });
  });
});

describe("animate_items with exit and loop", () => {
  const animate = (extra: Record<string, unknown>) => run({ block: "animate_items", ref: "cells", count: 2, ...extra });

  it("sets the entrance, exit and loop of every item in one call each", () => {
    const out = animate({
      animation: "fade",
      duration: 0.5,
      out_animation: "scale-down",
      out_duration: 0.4,
      loop_animation: "breathe",
      loop_duration: 2,
    });
    expect(out.steps).toHaveLength(2);
    expect(out.steps[0]?.args).toEqual({
      projectId: { $ref: "project" },
      itemId: ref("cells", 0),
      in: { id: "fade", durationSec: 0.5 },
      out: { id: "scale-down", durationSec: 0.4 },
      combo: { id: "breathe", durationSec: 2 },
    });
  });

  it("an exit alone works, and a length is optional", () => {
    const out = animate({ out_animation: "fade" });
    expect(out.steps[0]?.args).toMatchObject({ out: { id: "fade" } });
    expect("in" in (out.steps[0]?.args ?? {})).toBe(false);
  });

  it("skips with a note when no animation is chosen yet", () => {
    const out = animate({ animation: null, out_animation: null, loop_animation: null, duration: 0.5 });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No animation preset");
  });

  it("a length without its animation is refused", () => {
    expect(() => animate({ animation: "fade", out_duration: 1 })).toThrow(
      "animate_items.out_duration: needs out_animation",
    );
    expect(() => animate({ loop_duration: 1 })).toThrow("animate_items.loop_duration: needs loop_animation");
  });
});

describe("music with a start time and volume", () => {
  it("starts at the given time with a volume", () => {
    const out = run({ block: "music", as: "m", library_id: "lib", duration: 10, at: 2, volume: 0.6, analyze: false });
    expect(out.steps[0]?.args).toMatchObject({ atSec: 2, durationSec: 10, volume: 0.6, kind: "music" });
  });

  it("starts at 0 by default", () => {
    expect(
      run({ block: "music", as: "m", library_id: "lib", duration: 10, analyze: false }).steps[0]?.args,
    ).toMatchObject({ atSec: 0 });
  });
});

describe("sound_effect", () => {
  it("adds a built-in sound effect at a time", () => {
    const out = run({ block: "sound_effect", as: "tap", sound_effect_id: "ui/tap", at: 1.5, volume: 0.8 });
    expect(out.steps[0]).toMatchObject({
      tool: "add_audio",
      args: { projectId: { $ref: "project" }, soundEffectId: "ui/tap", atSec: 1.5, volume: 0.8, kind: "sound-effect" },
      saveAs: "tap",
      rebase: "bound",
      revision: true,
    });
  });

  it("adds a file of the user's as a sound effect", () => {
    const out = run(
      { block: "sound_effect", as: "tap", own_path: { $input: "tap" }, at: 0, duration: 1, fade_out: 0.2 },
      { tap: "tap.wav" },
    );
    expect(out.steps[0]?.args).toMatchObject({
      path: "tap.wav",
      durationSec: 1,
      fadeOutSec: 0.2,
      kind: "sound-effect",
    });
  });

  it("a preset that is not chosen yet is skipped with a note", () => {
    const out = run({ block: "sound_effect", as: "tap", sound_effect_id: null, at: 1 });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No sound effect");
  });

  it("needs exactly one source and a time", () => {
    expect(() => run({ block: "sound_effect", as: "t", at: 1 })).toThrow(
      "sound_effect: give sound_effect_id or own_path",
    );
    expect(() =>
      run(
        { block: "sound_effect", as: "t", sound_effect_id: "a", own_path: { $input: "tap" }, at: 1 },
        { tap: "t.wav" },
      ),
    ).toThrow("sound_effect: give sound_effect_id or own_path, not both");
    expect(() => run({ block: "sound_effect", as: "t", sound_effect_id: "a" })).toThrow("sound_effect.at: required");
  });
});

describe("clip_audio with a voice effect", () => {
  it("passes the voice effect", () => {
    const out = run({ block: "clip_audio", ref: "shots", count: 2, voice_effect: "robot" });
    expect(out.steps[0]?.args).toMatchObject({ voiceEffect: "robot" });
  });
});
