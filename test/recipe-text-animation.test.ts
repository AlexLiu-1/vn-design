import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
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
      facts: { projectId: "p", items: { title: ["t1", "t2"], pips: ["o1"] } },
    },
    "rough",
  );
const animate = (a: Record<string, unknown>) => run({ block: "animate_items", ref: "title", count: 2, ...a });

describe("a text's own animation", () => {
  it("sends textAnimation with its length", () => {
    const out = animate({ text_animation: "typewriter-cursor", text_duration: 1.5 });
    expect(out.steps).toHaveLength(2);
    expect(out.steps[1]).toMatchObject({
      tool: "set_animation",
      args: { itemId: { $ref: "title", index: 1 }, textAnimation: { id: "typewriter-cursor", durationSec: 1.5 } },
    });
    expect(animate({ text_animation: "word-by-word" }).steps[0]?.args.textAnimation).toEqual({ id: "word-by-word" });
  });

  it("null skips it until the preset is chosen", () => {
    const out = animate({ text_animation: null });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("No animation preset");
  });

  it("goes with none, but not with an entrance, an exit or a loop", () => {
    expect(animate({ text_animation: "typewriter-cursor", animation: "none" }).steps).toHaveLength(2);
    expect(animate({ text_animation: "none", animation: "fade" }).steps).toHaveLength(2);
    for (const other of [{ animation: "fade" }, { out_animation: "fade" }, { loop_animation: "blink" }]) {
      expect(() => animate({ text_animation: "typewriter-cursor", ...other })).toThrow(
        "animate_items.text_animation: not with animation, out_animation or loop_animation",
      );
    }
  });

  it("none takes no length, and a length is at least 0.1 s", () => {
    expect(() => animate({ text_animation: "none", text_duration: 1 })).toThrow(
      "animate_items.text_duration: not with text_animation none",
    );
    expect(() => animate({ text_animation: "typewriter-cursor", text_duration: 0.05 })).toThrow(
      "animate_items.text_duration",
    );
    expect(animate({ text_animation: "typewriter-cursor", text_duration: 0.1 }).steps).toHaveLength(2);
  });

  it("goes with an exit or a loop that is none", () => {
    expect(
      animate({ text_animation: "typewriter-cursor", out_animation: "none", loop_animation: "none" }).steps,
    ).toHaveLength(2);
  });

  it("a length needs the animation", () => {
    expect(() => animate({ text_duration: 1 })).toThrow("animate_items.text_duration: needs text_animation");
  });

  it("a note says which ones take a length and that it is for texts", () => {
    const note = animate({ text_animation: "typewriter-cursor", text_duration: 1 }).notes.join(" ");
    expect(note).toContain("texts only");
    expect(note).toContain("typewriter-cursor");
  });
});

describe("the active word colour", () => {
  const edit = (a: Record<string, unknown>) => run({ block: "text_edit", ref: "title", ...a });

  it("text_edit keeps the words inside the 2000 characters VN on Windows takes", () => {
    expect(edit({ content: "a".repeat(2000) }).steps).toHaveLength(1);
    expect(() => edit({ content: "a".repeat(2001) })).toThrow("text_edit.content: 2001 characters, at most 2000");
  });

  it("text_edit sets the colour of the current word", () => {
    expect(edit({ active_word_color: "#FFD400" }).steps[0]?.args).toMatchObject({ activeWordColor: "#FFD400" });
    expect(edit({ active_word_color: "#FFD40080" }).steps[0]?.args).toMatchObject({ activeWordColor: "#FFD40080" });
  });

  it("is a colour, and a note says it needs an animation that paints it", () => {
    expect(() => edit({ active_word_color: "yellow" })).toThrow(
      "text_edit.active_word_color: must be #RRGGBB or #RRGGBBAA",
    );
    const note = edit({ active_word_color: "#FFD400" }).notes.join(" ");
    expect(note).toContain("active-word");
    expect(note).toContain("set_animation");
  });

  it("an empty or none colour is refused", () => {
    for (const bad of ["", "none"]) {
      expect(() => edit({ active_word_color: bad })).toThrow(
        "text_edit.active_word_color: must be #RRGGBB or #RRGGBBAA",
      );
    }
  });

  it("is a look field: not for one text of a template", () => {
    expect(() => edit({ text_index: 0, content: "x", active_word_color: "#FFD400" })).toThrow(
      "text_edit.active_word_color: a text template's look cannot be changed",
    );
  });
});
