import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { spendsCredits, uploadsMedia } from "../src/sequence/invariants.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [{ id: "end", role: "picture", type: "image" }],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const facts = { projectId: "p", items: { shots: ["a", "b", "c"], vids: ["v1", "v2"] } };
const run = (block: Record<string, unknown>, inputs: Record<string, unknown> = {}) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: inputs as never,
      facts,
    },
    "rough",
  );
const ref = (name: string, index: number) => ({ $ref: name, index });

describe("credit and upload flags follow the arguments", () => {
  it("a quick cutout is free and local; an AI cutout spends credits and uploads the photo", () => {
    expect(spendsCredits("set_cutout_image", {})).toBe(false);
    expect(spendsCredits("set_cutout_image", { method: "quick" })).toBe(false);
    expect(spendsCredits("set_cutout_image", { method: "ai" })).toBe(true);
    expect(uploadsMedia("set_cutout_image", { method: "quick" })).toBe(false);
    expect(uploadsMedia("set_cutout_image", { method: "ai" })).toBe(true);
  });

  it("local caption engines are free; the cloud engine spends credits and uploads the audio", () => {
    for (const engine of [undefined, "whisper_turbo", "whisper_medium", "whisper_base", "whisper_tiny"]) {
      expect(spendsCredits("generate_captions_in_project", { engine })).toBe(false);
      expect(uploadsMedia("generate_captions_in_project", { engine })).toBe(false);
    }
    expect(spendsCredits("generate_captions_in_project", { engine: "cloud" })).toBe(true);
    expect(uploadsMedia("generate_captions_in_project", { engine: "cloud" })).toBe(true);
  });

  it("an AI transition uploads the frames it is made from", () => {
    expect(uploadsMedia("set_transition", { type: "ai:custom" })).toBe(true);
    expect(uploadsMedia("set_transition", { type: "dissolve" })).toBe(false);
  });
});

describe("cutout_image", () => {
  const cutout = (a: Record<string, unknown>) => run({ block: "cutout_image", ref: "shots", count: 3, ...a });

  it("removes the background of photos on this computer, free", () => {
    const out = cutout({ enabled: true, method: "quick", invert: false });
    expect(out.steps).toHaveLength(3);
    expect(out.steps[1]).toMatchObject({
      tool: "set_cutout_image",
      args: { projectId: { $ref: "project" }, itemId: ref("shots", 1), enabled: true, method: "quick", invert: false },
      targets: [ref("shots", 1)],
      quote: false,
      upload: false,
      revision: true,
    });
  });

  it("leaves the method out when not given", () => {
    expect("method" in (cutout({ enabled: true }).steps[0]?.args ?? {})).toBe(false);
  });

  it("an AI cutout is flagged for a quote and an upload, and the note says how to run it", () => {
    const out = cutout({ enabled: true, method: "ai" });
    expect(out.steps.every((s) => s.quote && s.upload)).toBe(true);
    const note = out.notes.join(" ");
    expect(note).toContain("credits");
    expect(note).toContain("get_job");
    expect(note).toContain("never repeat");
  });

  it("brings the background back with enabled false only", () => {
    expect(cutout({ enabled: false }).steps[0]?.args).toMatchObject({ enabled: false });
    for (const extra of [{ method: "ai" }, { invert: true }, { stroke: { style: "outline" } }]) {
      const key = Object.keys(extra)[0];
      expect(() => cutout({ enabled: false, ...extra })).toThrow(`cutout_image.${key}: not used when enabled is false`);
    }
  });

  it("takes the dotted and paper outlines VN added, each with its own numbers", () => {
    expect(
      cutout({ enabled: true, stroke: { style: "dotted", size: 20, distance: 30, color: "#FFFFFF" } }).steps[0]?.args,
    ).toMatchObject({
      stroke: { style: "dotted", size: 20, distance: 30 },
    });
    expect(
      cutout({ enabled: true, stroke: { style: "paper", size: 40, distance: 10, texture: 60 } }).steps[0]?.args,
    ).toMatchObject({ stroke: { style: "paper", texture: 60 } });
    // the paper has its own colour and opacity; texture belongs to the paper only; the numbers have their ranges
    expect(() => cutout({ enabled: true, stroke: { style: "paper", color: "#FFFFFF" } })).toThrow(
      "cutout_image.stroke.color: not used with the style paper",
    );
    expect(() => cutout({ enabled: true, stroke: { style: "paper", opacity: 50 } })).toThrow(
      "cutout_image.stroke.opacity: not used with the style paper",
    );
    expect(() => cutout({ enabled: true, stroke: { style: "dotted", texture: 5 } })).toThrow(
      "cutout_image.stroke.texture: not used with the style dotted",
    );
    expect(() => cutout({ enabled: true, stroke: { style: "paper", texture: 120 } })).toThrow(
      "cutout_image.stroke.texture: must be a number from 0 to 100",
    );
  });

  it("needs enabled and checks the outline like cutout_video", () => {
    expect(() => cutout({})).toThrow("cutout_image.enabled: required");
    expect(() => cutout({ enabled: true, method: "slow" })).toThrow("cutout_image.method: must be one of quick, ai");
    expect(() => cutout({ enabled: true, stroke: { style: "chalk" } })).toThrow(
      "cutout_image.stroke.style: must be one of",
    );
    expect(() => cutout({ enabled: true, stroke: { style: "glow", size: 80 } })).toThrow(
      "cutout_image.stroke.size: must be a number from 0 to 60",
    );
    expect(
      cutout({ enabled: true, stroke: { style: "outline", size: 10, color: "#FFFFFF" } }).steps[0]?.args,
    ).toMatchObject({
      stroke: { style: "outline", size: 10, color: "#FFFFFF" },
    });
  });
});

describe("auto_captions", () => {
  const captions = (a: Record<string, unknown> = {}) => run({ block: "auto_captions", as: "caps", ...a });

  it("recognises speech on this computer by default, free", () => {
    const out = captions();
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({
      tool: "generate_captions_in_project",
      args: { projectId: { $ref: "project" } },
      saveAs: "caps",
      quote: false,
      upload: false,
      revision: true,
    });
    expect(out.notes.join(" ")).toContain("download");
    expect(out.notes.join(" ")).toContain("get_job");
  });

  it("takes the engine, language, replacing and the caption look", () => {
    const out = captions({
      engine: "whisper_tiny",
      language: "en",
      replace_existing: true,
      caption_style: "default",
      font_size: 40,
      color: "#FFFFFF",
      y: 0.85,
    });
    expect(out.steps[0]?.args).toMatchObject({
      engine: "whisper_tiny",
      language: "en",
      replaceExisting: true,
      captionStyle: "default",
      fontSize: 40,
      color: "#FFFFFF",
      y: 0.85,
    });
    expect("captionStyle" in (captions({ caption_style: null }).steps[0]?.args ?? {})).toBe(false);
  });

  it("only some of the videos", () => {
    const out = captions({ items: [{ ref: "vids", index: 1 }, { ref: "vids" }] });
    expect(out.steps[0]?.args.itemIds).toEqual([ref("vids", 1), ref("vids", 0)]);
  });

  it("the cloud engine spends credits, uploads the audio and can translate", () => {
    const out = captions({ engine: "cloud", translate_language: "en", keep_original: false });
    expect(out.steps[0]).toMatchObject({
      args: { engine: "cloud", translateLanguage: "en", keepOriginal: false },
      quote: true,
      upload: true,
    });
    const note = out.notes.join(" ");
    expect(note).toContain("credits");
    expect(note).toContain("uploads");
  });

  it("translation belongs to the cloud engine", () => {
    expect(() => captions({ translate_language: "en" })).toThrow(
      "auto_captions.translate_language: only with engine cloud",
    );
    expect(() => captions({ engine: "whisper_base", keep_original: true })).toThrow(
      "auto_captions.keep_original: only with engine cloud",
    );
    expect(() => captions({ engine: "cloud", keep_original: true })).toThrow(
      "auto_captions.keep_original: needs translate_language",
    );
  });

  it("checks the engine and the language", () => {
    expect(() => captions({ engine: "whisper_huge" })).toThrow("auto_captions.engine: must be one of");
    expect(() => captions({ language: "x" })).toThrow("auto_captions.language: must be auto or a language code");
    expect(captions({ language: "zh" }).steps).toHaveLength(1);
  });
});

describe("AI transitions", () => {
  const ai = (a: Record<string, unknown>) => run({ block: "transitions", ref: "shots", count: 3, ...a });

  it("an AI style on the named clips only, each flagged for a quote and an upload", () => {
    const out = ai({ type: "ai:custom", prompt: "a paper plane flies across", only: [1] });
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({
      tool: "set_transition",
      args: {
        projectId: { $ref: "project" },
        itemId: ref("shots", 1),
        type: "ai:custom",
        prompt: "a paper plane flies across",
      },
      quote: true,
      upload: true,
    });
    expect("durationSec" in (out.steps[0]?.args ?? {})).toBe(false);
    const note = out.notes.join(" ");
    expect(note).toContain("credits");
    expect(note).toContain("get_job");
  });

  it("names the clips: an AI transition costs credits for each", () => {
    expect(() => ai({ type: "ai:custom", prompt: "x" })).toThrow(
      "transitions.only: AI transitions cost credits for each clip: name the clips",
    );
  });

  it("prompt is for ai:custom only and ai:custom needs it", () => {
    expect(() => ai({ type: "ai:custom", only: [0] })).toThrow("transitions.prompt: needed with ai:custom");
    expect(() => ai({ type: "ai:glow", prompt: "x", only: [0] })).toThrow("transitions.prompt: only for ai:custom");
    expect(ai({ type: "ai:glow", only: [0] }).steps).toHaveLength(1);
  });

  it("an AI style has no duration and a name of the right form", () => {
    expect(() => ai({ type: "ai:glow", only: [0], duration: 1 })).toThrow("transitions.duration: not for AI styles");
    expect(() => ai({ type: "ai:", only: [0] })).toThrow("transitions.type: an AI style looks like ai:custom");
  });

  it("end_image: the next clip, none, or a picture of an input; AI only", () => {
    expect(ai({ type: "ai:glow", only: [0], end_image: "none" }).steps[0]?.args.endImage).toBe("none");
    expect(
      run(
        { block: "transitions", ref: "shots", count: 3, type: "ai:glow", only: [0], end_picture: { $input: "end" } },
        { end: "C:/x/end.png" },
      ).steps[0]?.args.endImage,
    ).toBe("C:/x/end.png");
    expect(() =>
      run(
        {
          block: "transitions",
          ref: "shots",
          count: 3,
          type: "ai:glow",
          only: [0],
          end_image: "none",
          end_picture: { $input: "end" },
        },
        { end: "C:/x/end.png" },
      ),
    ).toThrow("give end_image or end_picture, not both");
    expect(() => ai({ type: "dissolve", end_image: "next" })).toThrow("transitions.end_image: only for AI styles");
  });

  it("only picks boundaries of free transitions too, within the clips", () => {
    const out = ai({ type: "dissolve", only: [1] });
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]?.args.itemId).toEqual(ref("shots", 1));
    expect(out.steps[0]?.quote).toBe(false);
    expect(() => ai({ type: "dissolve", only: [2] })).toThrow("transitions.only: each must be a clip from 0 to 1");
    expect(() => ai({ type: "dissolve", only: [0, 0] })).toThrow("transitions.only: 0 is listed twice");
  });
});

describe("pack check accepts the credit blocks with their flags", () => {
  it("a recipe using them passes the sequence rules", async () => {
    const { checkRecipe } = await import("../src/recipe/check.js");
    const p = {
      name: "demo",
      version: "0.1",
      dir: ".",
      inputs: [{ id: "photos", role: "photos", type: "image", count: 3 }],
      tokens: {},
      checklist: [],
      presets: {},
      vn: {
        credit_steps: ["AI cutout, AI transition, cloud captions"],
        uploads_user_media: ["the photos, frames of the clips, the audio"],
      },
    } as unknown as LoadedPack;
    const problems = checkRecipe(p, {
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
            { block: "cutout_image", ref: "shots", count: 2, enabled: true, method: "ai" },
            { block: "transitions", ref: "shots", count: 2, type: "ai:glow", only: [0] },
            { block: "auto_captions", as: "caps", engine: "cloud", translate_language: "en" },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe);
    expect(problems.map((x) => x.message)).toEqual([]);
  });
});

describe("review fixes", () => {
  const ai = (a: Record<string, unknown>) => run({ block: "transitions", ref: "shots", count: 3, ...a });
  const captions = (a: Record<string, unknown> = {}) => run({ block: "auto_captions", as: "caps", ...a });

  it("an AI transition adds a clip and makes the project longer: its steps are bound to the stage", () => {
    const out = ai({ type: "ai:glow", only: [0] });
    expect(out.steps[0]?.rebase).toBe("bound");
    expect(out.notes.join(" ")).toContain("project gets longer");
    expect(ai({ type: "dissolve" }).steps[0]?.rebase).toBe("safe");
  });

  it("an AI style may name the last clip of ref", () => {
    expect(ai({ type: "ai:custom", prompt: "fade out", only: [2] }).steps[0]?.args.itemId).toEqual(ref("shots", 2));
    // Whether a clip follows on the main track is VN's to decide: any AI style, with or without an end image.
    expect(ai({ type: "ai:glow", only: [2] }).steps).toHaveLength(1);
    expect(ai({ type: "ai:custom", prompt: "fade", only: [2], end_image: "next" }).steps).toHaveLength(1);
    expect(() => ai({ type: "dissolve", only: [2] })).toThrow("transitions.only: each must be a clip from 0 to 1");
  });

  it("only needs at least one clip", () => {
    expect(() => ai({ type: "dissolve", only: [] })).toThrow("transitions.only: needs at least one clip");
  });

  it("captions: a stroke width needs a stroke colour, and a style is one of VN's", () => {
    expect(() => captions({ engine: "cloud", stroke_width: 5 })).toThrow(
      "auto_captions.stroke_width: needs stroke_color",
    );
    expect(captions({ stroke_color: "#000000", stroke_width: 5 }).steps).toHaveLength(1);
    expect(() => captions({ caption_style: "fancy" })).toThrow("auto_captions.caption_style: must be one of default");
  });

  it("language codes are lower or upper case with a short region", () => {
    expect(captions({ language: "EN" }).steps).toHaveLength(1);
    expect(captions({ language: "zh-Hans" }).steps).toHaveLength(1);
    expect(() => captions({ language: "es-419" })).toThrow("auto_captions.language: must be auto or a language code");
  });
});

describe("a pack declares what costs credits and what is uploaded", () => {
  const withVn = (vn: Record<string, unknown>) =>
    ({
      name: "demo",
      version: "0.1",
      dir: ".",
      inputs: [{ id: "photos", role: "photos", type: "image", count: 3 }],
      tokens: {},
      checklist: [],
      presets: {},
      vn,
    }) as unknown as LoadedPack;
  const recipe = {
    name: "d",
    params: {},
    stages: {
      setup: { requires: [], record: [], blocks: [{ block: "media_clips", as: "shots", paths: { $input: "photos" } }] },
      rough: {
        requires: [],
        record: [],
        blocks: [
          { block: "cutout_image", ref: "shots", count: 2, enabled: true, method: "ai" },
          { block: "preview", times: [0.5], checkpoint: "rough_cut" },
        ],
      },
    },
  } as unknown as BuildRecipe;
  const messages = async (vn: Record<string, unknown>) => {
    const { checkRecipe } = await import("../src/recipe/check.js");
    return checkRecipe(withVn(vn), recipe).map((p) => p.message);
  };

  it("asks for vn.credit_steps and vn.uploads_user_media when a step spends credits or uploads", async () => {
    const out = (await messages({ credit_steps: [], uploads_user_media: [] })).join("\n");
    expect(out).toContain("set_cutout_image spends credits: declare it in vn.credit_steps");
    expect(out).toContain(
      "set_cutout_image sends the user's media to VN's server: declare it in vn.uploads_user_media",
    );
  });

  it("is satisfied by a declaration", async () => {
    expect(await messages({ credit_steps: ["AI cutout of the photos"], uploads_user_media: ["the photos"] })).toEqual(
      [],
    );
  });

  it("free steps need no declaration", async () => {
    const { checkRecipe } = await import("../src/recipe/check.js");
    const free = {
      ...recipe,
      stages: {
        ...recipe.stages,
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "cutout_image", ref: "shots", count: 2, enabled: true },
            { block: "preview", times: [0.5], checkpoint: "rough_cut" },
          ],
        },
      },
    } as unknown as BuildRecipe;
    expect(checkRecipe(withVn({ credit_steps: [], uploads_user_media: [] }), free)).toEqual([]);
  });
});
