import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "srt", role: "subtitles", type: "text" }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const run = (block: Record<string, unknown>) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: { srt: ["/work/a.srt"] } as never,
      facts: { projectId: "p", items: { title: ["t1"] } },
    },
    "rough",
  );

const EXTRAS = {
  letter_spacing: 4,
  line_spacing: 20,
  text_case: "upper",
  shadow_color: "#000000AA",
  shadow_blur: 10,
  background_color: "#00000080",
};
const SENT = {
  letterSpacing: 4,
  lineSpacing: 20,
  textCase: "upper",
  shadowColor: "#000000AA",
  shadowBlur: 10,
  backgroundColor: "#00000080",
};

describe("text look: spacing, case, shadow and background", () => {
  const title = (a: Record<string, unknown>) =>
    run({ block: "title_text", as: "t", content: "Hi", at: 0, duration: 2, ...a });
  const args = (a: Record<string, unknown>) => title(a).steps[0]?.args;

  it("title_text sends them under VN's names, and a blend mode", () => {
    expect(args({ ...EXTRAS, blend_mode: "screen" })).toMatchObject({ ...SENT, blendMode: "screen" });
  });

  it("checks ranges, whole numbers and the case", () => {
    expect(() => title({ letter_spacing: -11 })).toThrow(
      "title_text.letter_spacing: must be an integer from -10 to 100",
    );
    expect(() => title({ letter_spacing: 1.5 })).toThrow(
      "title_text.letter_spacing: must be an integer from -10 to 100",
    );
    expect(() => title({ line_spacing: 201 })).toThrow("title_text.line_spacing: must be an integer from -50 to 200");
    expect(() => title({ shadow_color: "#000000", shadow_blur: 101 })).toThrow(
      "title_text.shadow_blur: must be an integer from 0 to 100",
    );
    expect(() => title({ text_case: "caps" })).toThrow(
      "title_text.text_case: must be one of original, upper, lower, title",
    );
    expect(() => title({ blend_mode: "glow" })).toThrow("title_text.blend_mode: must be one of none, darken");
  });

  it("colours are #RRGGBB, #RRGGBBAA or none", () => {
    expect(() => title({ background_color: "red" })).toThrow(
      "title_text.background_color: must be #RRGGBB, #RRGGBBAA or none",
    );
    expect(() => title({ shadow_color: "red" })).toThrow("title_text.shadow_color: must be #RRGGBB, #RRGGBBAA or none");
    expect(args({ background_color: "none" })).toMatchObject({ backgroundColor: "none" });
  });

  it("a shadow blur needs a shadow", () => {
    expect(() => title({ shadow_blur: 10 })).toThrow("title_text.shadow_blur: needs shadow_color");
    expect(() => title({ shadow_color: "none", shadow_blur: 10 })).toThrow(
      "title_text.shadow_blur: needs shadow_color",
    );
    expect(args({ shadow_color: "#000000", shadow_blur: 10 })).toMatchObject({ shadowBlur: 10 });
  });

  it("a template brings its own look: only the blend mode goes with it", () => {
    const t = (a: Record<string, unknown>) =>
      run({ block: "title_text", as: "t", template_id: "tpl", at: 0, duration: 2, ...a });
    expect(() => t({ letter_spacing: 2 })).toThrow("title_text.letter_spacing: not used with template_id");
    expect(() => t({ text_case: "upper" })).toThrow("title_text.text_case: not used with template_id");
    expect(t({ blend_mode: "screen" }).steps[0]?.args).toMatchObject({ templateId: "tpl", blendMode: "screen" });
  });
});

describe("text look on a text that exists, and on captions", () => {
  it("text_edit takes them, and a shadow blur alone (the text may have a shadow already)", () => {
    expect(run({ block: "text_edit", ref: "title", ...EXTRAS, blend_mode: "multiply" }).steps[0]?.args).toMatchObject({
      ...SENT,
      blendMode: "multiply",
    });
    expect(run({ block: "text_edit", ref: "title", shadow_blur: 5 }).steps[0]?.args).toMatchObject({ shadowBlur: 5 });
  });

  it("text_edit of one text of a template changes its words only", () => {
    for (const extra of [{ letter_spacing: 2 }, { text_case: "lower" }, { shadow_color: "#000000" }]) {
      const key = Object.keys(extra)[0];
      expect(() => run({ block: "text_edit", ref: "title", text_index: 0, content: "x", ...extra })).toThrow(
        `text_edit.${key}: a text template's look cannot be changed`,
      );
    }
  });

  it("captions from an SRT and recognised captions take the look, but no blend mode", () => {
    const srt = run({ block: "captions_srt", as: "c", srt_paths: { $input: "srt" }, ...EXTRAS });
    expect(srt.steps[0]?.args).toMatchObject(SENT);
    expect("blendMode" in (srt.steps[0]?.args ?? {})).toBe(false);
    const auto = run({ block: "auto_captions", as: "a", engine: "whisper_base", ...EXTRAS });
    expect(auto.steps[0]?.args).toMatchObject(SENT);
  });
});

describe("review fixes", () => {
  const caps = (a: Record<string, unknown>) =>
    run({ block: "captions_srt", as: "c", srt_paths: { $input: "srt" }, ...a });
  const auto = (a: Record<string, unknown>) => run({ block: "auto_captions", as: "a", engine: "whisper_base", ...a });

  it("a template's text takes a blend mode and opacity, with words", () => {
    const out = run({
      block: "text_edit",
      ref: "title",
      text_index: 1,
      content: "x",
      blend_mode: "screen",
      opacity: 0.5,
    });
    expect(out.steps[0]?.args).toMatchObject({ textIndex: 1, content: "x", blendMode: "screen", opacity: 0.5 });
  });

  it("captions with a caption style may give a shadow blur or a stroke width alone", () => {
    expect(() => caps({ shadow_blur: 20 })).toThrow("captions_srt.shadow_blur: needs shadow_color");
    expect(caps({ caption_style: "shadow", shadow_blur: 20 }).steps[0]?.args).toMatchObject({ shadowBlur: 20 });
    expect(() => auto({ shadow_blur: 20 })).toThrow("auto_captions.shadow_blur: needs shadow_color");
    expect(auto({ caption_style: "shadow", shadow_blur: 20, stroke_width: 3 }).steps[0]?.args).toMatchObject({
      shadowBlur: 20,
      strokeWidth: 3,
    });
  });

  it("an empty colour is not chosen: it is not sent", () => {
    const t = run({
      block: "title_text",
      as: "t",
      content: "Hi",
      at: 0,
      duration: 2,
      background_color: "",
      shadow_color: "",
    });
    expect("backgroundColor" in (t.steps[0]?.args ?? {})).toBe(false);
    expect("shadowColor" in (t.steps[0]?.args ?? {})).toBe(false);
  });

  it("the caption blocks have no blend mode argument", () => {
    const problems = (block: Record<string, unknown>) =>
      checkRecipe(pack, {
        name: "d",
        params: {},
        stages: { setup: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe).map((p) => p.message);
    expect(
      problems({ block: "captions_srt", as: "c", srt_paths: { $input: "srt" }, blend_mode: "screen" }).join("\n"),
    ).toContain("captions_srt: unknown argument blend_mode");
    expect(problems({ block: "auto_captions", as: "a", blend_mode: "screen" }).join("\n")).toContain(
      "auto_captions: unknown argument blend_mode",
    );
  });
});

describe("glow and curve of a text", () => {
  const title = (a: Record<string, unknown>) =>
    run({ block: "title_text", as: "t", content: "Hi", at: 0, duration: 2, ...a });
  const args = (a: Record<string, unknown>) => title(a).steps[0]?.args;
  const GLOW = { type: "soft", strength: 60, range: 40, color: "#FF4FA3" };

  it("title_text sends the glow and the curve under VN's names", () => {
    expect(args({ glow: GLOW, curve: { degrees: 90 } })).toMatchObject({ glow: GLOW, curve: { degrees: 90 } });
    expect(args({ glow: { type: "radial", strength: 50, x: -10, y: 5 } })).toMatchObject({
      glow: { type: "radial", strength: 50, x: -10, y: 5 },
    });
  });

  it("none takes either away", () => {
    expect(args({ glow: "none", curve: "none" })).toMatchObject({ glow: "none", curve: "none" });
  });

  it("checks the glow: its type, its ranges and a colour without alpha", () => {
    expect(() => title({ glow: { type: "hard" } })).toThrow("title_text.glow.type: must be soft or radial");
    expect(() => title({ glow: { type: "soft", strength: 101 } })).toThrow(
      "title_text.glow.strength: must be a number from 0 to 100",
    );
    expect(() => title({ glow: { type: "soft", x: 5 } })).toThrow("title_text.glow.x: only with the radial type");
    expect(() => title({ glow: { type: "soft", color: "#FF4FA380" } })).toThrow(
      "title_text.glow.color: must be #RRGGBB",
    );
    expect(() => title({ glow: { strength: 50 } })).toThrow("title_text.glow: a new glow needs a type");
    expect(() => title({ glow: { type: "soft", size: 3 } })).toThrow("title_text.glow.size: unknown field");
    expect(() => title({ glow: "on" })).toThrow("title_text.glow: must be an object or none");
  });

  it("checks the curve: degrees from -360 to 360", () => {
    expect(() => title({ curve: { degrees: 400 } })).toThrow(
      "title_text.curve.degrees: must be a number from -360 to 360",
    );
    expect(() => title({ curve: { turns: 1 } })).toThrow("title_text.curve.turns: unknown field");
    expect(args({ curve: {} })).toMatchObject({ curve: {} });
  });

  it("a template or a default style cannot have them", () => {
    expect(() => run({ block: "title_text", as: "t", template_id: "tpl", at: 0, duration: 2, glow: GLOW })).toThrow(
      "title_text.glow: not used with template_id",
    );
    expect(() =>
      run({ block: "title_text", as: "t", text_style_id: "underline", at: 0, duration: 2, curve: { degrees: 30 } }),
    ).toThrow("title_text.curve: not used with the underline style");
  });

  it("text_edit sends them to update_text", () => {
    expect(
      run({ block: "text_edit", ref: "title", glow: "none", curve: { degrees: -45 } }).steps[0]?.args,
    ).toMatchObject({
      glow: "none",
      curve: { degrees: -45 },
    });
    expect(() => run({ block: "text_edit", ref: "title", text_index: 0, content: "x", glow: GLOW })).toThrow(
      "text_edit.glow: a text template's look cannot be changed",
    );
  });
});
