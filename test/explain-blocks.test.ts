import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { validateFacts } from "../src/sequence/facts.js";
import { checkSequence, newSequenceState, REVISION_TOOLS } from "../src/sequence/invariants.js";
import { type Facts, SEQUENCE_FORMAT, type Sequence, type Stage, type Step } from "../src/sequence/types.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "narration", role: "voice", type: "audio", count: 1, optional: true },
    { id: "narration_text", role: "text", type: "text", count: 1, optional: true },
    { id: "page_media", role: "pictures", type: "image", count: "any", optional: true },
    { id: "captions", role: "subtitles", type: "subtitles", count: 1, optional: true },
  ],
  tokens: {},
  checklist: [],
  presets: {},
  vn: {},
} as unknown as LoadedPack;

const page = (i: number, startSec: number, endSec: number) => ({
  id: `p${i}`,
  title: `Page ${i}`,
  text: `Text of page ${i}.`,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});
const pages3 = [page(1, 0, 4), page(2, 4, 9.5), page(3, 9.5, 12)];
const many = (n: number) => Array.from({ length: n }, (_, i) => page(i + 1, i * 2, i * 2 + 2));

const recipe = (blocks: Record<string, unknown>[], stage: Stage = "rough"): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { [stage]: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], inputs: Record<string, unknown> = {}, facts: Facts = {}) =>
  evaluateStage(
    { pack, recipe: recipe(blocks), inputs: inputs as never, facts: { projectId: "p", pages: pages3, ...facts } },
    "rough",
  );

describe("facts for an explainer video", () => {
  it("validateFacts accepts pages and a narration", () => {
    const f = validateFacts({ pages: pages3, narration: { path: "C:/n.m4a", durationSec: 12 } });
    expect(f.pages).toHaveLength(3);
    expect(f.narration?.durationSec).toBe(12);
    expect(validateFacts({ narration: { durationSec: 5 } }).narration?.path).toBeUndefined();
  });

  it("rejects overlapping ids, a page that ends before it starts and a bad narration", () => {
    expect(() => validateFacts({ pages: [page(1, 0, 2), page(1, 2, 4)] })).toThrow(
      "facts.pages[1].id: p1 is used twice",
    );
    expect(() => validateFacts({ pages: [page(1, 3, 3)] })).toThrow("facts.pages[0]");
    expect(() => validateFacts({ pages: [] })).toThrow("facts.pages");
    expect(() => validateFacts({ pages: [{ ...page(1, 0, 4), title: "  " }] })).toThrow("facts.pages[0]");
    expect(() => validateFacts({ pages: [{ ...page(1, 0, 2), title: 5 }] })).toThrow("facts.pages[0]");
    expect(() => validateFacts({ pages: [{ ...page(1, 0, 4), durationSec: 9 }] })).toThrow(
      "facts.pages[0].durationSec",
    );
    expect(() => validateFacts({ narration: { durationSec: 0 } })).toThrow("facts.narration");
    expect(() => validateFacts({ narration: { path: 5, durationSec: 3 } })).toThrow("facts.narration");
  });
});

describe("page_clips", () => {
  const clips = (extra: Record<string, unknown> = {}, inputs: Record<string, unknown> = {}, facts: Facts = {}) =>
    run([{ block: "page_clips", as: "pages", pages: { $fact: "pages" }, color: "navy", ...extra }], inputs, facts);

  it("adds one clip per page with the page duration", () => {
    const out = clips({ media: { $input: "page_media" } }, { page_media: ["a.png", "b.png", "c.png"] });
    expect(out.steps).toHaveLength(1);
    const s = out.steps[0];
    expect(s?.tool).toBe("add_clips");
    expect(s?.saveAs).toBe("pages");
    expect(s?.args.clips).toEqual([
      { path: "a.png", durationSec: 4 },
      { path: "b.png", durationSec: 5.5 },
      { path: "c.png", durationSec: 2.5 },
    ]);
  });

  it("uses a colour card for a page without media", () => {
    const out = clips({ media: { $input: "page_media" } }, { page_media: ["a.png"] });
    expect(out.steps[0]?.args.clips).toEqual([
      { path: "a.png", durationSec: 4 },
      { color: "navy", durationSec: 5.5 },
      { color: "navy", durationSec: 2.5 },
    ]);
    // no media at all: every page is a card
    const cards = (clips().steps[0]?.args.clips ?? []) as object[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => "color" in c)).toBe(true);
  });

  it("refuses more media files than pages", () => {
    expect(() => clips({ media: { $input: "page_media" } }, { page_media: ["a", "b", "c", "d"] })).toThrow(
      "page_clips.media: 4 files for 3 pages",
    );
  });

  it("splits more than 30 pages into several add_clips calls", () => {
    const out = clips({}, {}, { pages: many(65) });
    expect(out.steps.map((s) => (s.args.clips as unknown[]).length)).toEqual([30, 30, 5]);
    expect(out.steps.every((s) => s.saveAs === "pages")).toBe(true);
    const all = out.steps.flatMap((s) => s.args.clips as Array<{ durationSec: number }>);
    expect(all).toHaveLength(65);
    expect(all.reduce((n, c) => n + c.durationSec, 0)).toBe(130);
  });

  it("needs pages in the facts and a real colour", () => {
    expect(() => run([{ block: "page_clips", as: "p", pages: { $fact: "nope" }, color: "navy" }])).toThrow(
      "page_clips.pages",
    );
    expect(() => clips({ color: "not-a-colour" })).toThrow("page_clips.color");
  });
});

describe("page_titles", () => {
  const titles = (extra: Record<string, unknown> = {}) =>
    run([{ block: "page_titles", as: "titles", pages: { $fact: "pages" }, y: 0.12, font_size: 40, ...extra }]);

  it("adds one text at each page start, as long as the page", () => {
    const out = titles();
    expect(out.steps.map((s) => s.tool)).toEqual(["add_text", "add_text", "add_text"]);
    expect(out.steps.map((s) => [s.args.content, s.args.atSec, s.args.durationSec])).toEqual([
      ["Page 1", 0, 4],
      ["Page 2", 4, 5.5],
      ["Page 3", 9.5, 2.5],
    ]);
    expect(out.steps[0]).toMatchObject({ saveAs: "titles", args: { y: 0.12, fontSize: 40 } });
  });

  it("says once, not for every page, that no title font is chosen", () => {
    const notes = titles().notes.filter((n) => n.includes("No title font preset"));
    expect(notes).toHaveLength(1);
  });

  it("wraps a long title and takes the look of a title", () => {
    const out = run(
      [{ block: "page_titles", as: "t", pages: { $fact: "pages" }, wrap: 3, color: "#FFFFFF", y: 0.1, font_size: 40 }],
      {},
      { pages: [{ ...page(1, 0, 4), title: "One two three four" }] },
    );
    expect(out.steps[0]?.args.content).toBe("One\ntwo\nthree\nfour");
    expect(out.steps[0]?.args.color).toBe("#FFFFFF");
  });
});

describe("narration_audio", () => {
  const narration = (extra: Record<string, unknown> = {}, inputs: Record<string, unknown> = {}, facts: Facts = {}) =>
    run(
      [
        {
          block: "narration_audio",
          as: "voice",
          own_path: { $input: "narration" },
          tts_text: { $input: "narration_text" },
          voice_id: "voice-1",
          duration: { $fact: "narration.durationSec" },
          ...extra,
        },
      ],
      inputs,
      facts,
    );

  it("adds the own recording when one is given, free and uploading nothing", () => {
    const out = narration({}, { narration: "C:/n.m4a" }, { narration: { path: "C:/n.m4a", durationSec: 12 } });
    expect(out.steps).toHaveLength(1);
    const s = out.steps[0] as Step;
    expect(s.tool).toBe("add_audio");
    expect(s.args).toMatchObject({ path: "C:/n.m4a", atSec: 0, durationSec: 12, kind: "music" });
    expect(s.saveAs).toBe("voice");
    expect([s.quote, s.upload]).toEqual([false, false]);
    expect(out.notes.join(" ")).toContain("music item");
  });

  it("falls back to generate_tts, flagged as a quote and an upload", () => {
    const out = narration({}, { narration_text: "Hello there. Welcome." });
    expect(out.steps).toHaveLength(1);
    const s = out.steps[0] as Step;
    expect(s.tool).toBe("generate_tts");
    expect(s.args).toMatchObject({ text: "Hello there. Welcome.", voiceId: "voice-1" });
    expect([s.quote, s.upload]).toEqual([true, true]);
  });

  it("the own recording wins over the text", () => {
    const out = narration({}, { narration: "C:/n.m4a", narration_text: "x" }, { narration: { durationSec: 3 } });
    expect(out.steps.map((s) => s.tool)).toEqual(["add_audio"]);
  });

  it("needs a recording or a text, and a length for a recording", () => {
    expect(() => narration()).toThrow("narration_audio: give own_path or tts_text");
    expect(() => narration({}, { narration: "C:/n.m4a" })).toThrow("narration_audio.duration");
  });

  it("asks for a voice when the text is to be read and none is chosen, instead of leaving the quote out", () => {
    expect(() => narration({ voice_id: null }, { narration_text: "Hello." })).toThrow("narration_audio.voice_id");
    // a recording needs no voice
    const own = narration({ voice_id: null }, { narration: "C:/n.m4a" }, { narration: { durationSec: 3 } });
    expect(own.steps.map((s) => s.tool)).toEqual(["add_audio"]);
  });
});

describe("captions_srt without a file", () => {
  const caps = (extra: Record<string, unknown>, inputs: Record<string, unknown> = {}) =>
    run([{ block: "captions_srt", as: "caps", srt_paths: { $input: "captions" }, ...extra }], inputs);

  it("skips the import when the input is empty and the block is optional", () => {
    const out = caps({ optional: true });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("voiced captions");
    expect(caps({ optional: true }, { captions: "a.srt" }).steps[0]?.tool).toBe("import_srt");
  });

  it("still needs the file when the block is not optional", () => {
    expect(() => caps({})).toThrow("captions_srt.srt_paths");
  });
});

describe("seq.tts_twice counts across stages", () => {
  let n = 0;
  const tts = (): Step => {
    n += 1;
    return {
      id: `s${n}`,
      tool: "generate_tts",
      args: { projectId: { $ref: "project" }, text: "Hi.", voiceId: "v" },
      saveAs: "voice",
      targets: [],
      rebase: "bound",
      checkpoint: null,
      quote: true,
      upload: true,
      revision: REVISION_TOOLS.has("generate_tts"),
    };
  };
  const seq = (stage: Stage, steps: Step[]): Sequence => ({
    format: SEQUENCE_FORMAT,
    pack: "demo",
    packVersion: "0.1",
    flow: "x",
    stage,
    steps,
    needsFacts: [],
    notes: [],
  });

  it("flags a second generate_tts in a later stage of the same project", () => {
    const state = newSequenceState();
    expect(checkSequence(seq("setup", [tts()]), { knownItems: ["project"], state }).map((v) => v.rule)).not.toContain(
      "seq.tts_twice",
    );
    const later = checkSequence(seq("rough", [tts()]), { knownItems: ["project"], state }).map((v) => v.rule);
    expect(later).toContain("seq.tts_twice");
  });

  it("still flags two in one stage, and allows one per project", () => {
    expect(checkSequence(seq("setup", [tts(), tts()]), { knownItems: ["project"] }).map((v) => v.rule)).toContain(
      "seq.tts_twice",
    );
    expect(checkSequence(seq("setup", [tts()]), { knownItems: ["project"] }).map((v) => v.rule)).not.toContain(
      "seq.tts_twice",
    );
  });

  it("pack check dry-runs the stages in order, so a recipe that voices twice is refused", () => {
    const twice = {
      name: "demo",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [{ block: "voice_over", as: "v1", text: "Hi.", voice_id: "v" }],
        },
        rough: {
          requires: [],
          record: [],
          blocks: [
            { block: "voice_over", as: "v2", text: "Hi again.", voice_id: "v", replace_existing: true },
            { block: "preview", times: [1], checkpoint: "rough_cut" },
          ],
        },
      },
    };
    const problems = checkRecipe(pack, twice).map((p) => p.message);
    expect(problems.some((m) => m.includes("seq.tts_twice"))).toBe(true);
  });
});

describe("length_of", () => {
  it("gives the number of items of a list, to size a block that works on every page", () => {
    const out = run([
      { block: "length_of", as: "n", list: { $fact: "pages" } },
      { block: "preview", times: [{ $var: "n" }] },
    ]);
    expect(out.steps[0]?.args.timesSec).toEqual([3]);
  });

  it("refuses what is not a list", () => {
    expect(() => run([{ block: "length_of", as: "n", list: 5 }])).toThrow("length_of.list");
  });
});

describe("transitions between the pages", () => {
  // The pages are made in rough; the transitions and the titles come in style, when the ids of the clips are known.
  const style = (extra: Record<string, unknown> = {}, facts: Facts = {}) =>
    run(
      [
        { block: "length_of", as: "page_count", list: { $fact: "pages" } },
        {
          block: "transitions",
          ref: "pages",
          count: { $var: "page_count" },
          type: "dissolve",
          duration: 0.6,
          ...extra,
        },
      ],
      {},
      { items: { pages: ["c1", "c2", "c3", "c4", "c5"] }, pages: many(5), ...facts },
    );

  it("a script of one page sets no transition and says so", () => {
    const out = style({ allow_single: true }, { items: { pages: ["c1"] }, pages: many(1) });
    expect(out.steps).toEqual([]);
    expect(out.notes.join(" ")).toContain("one clip");
  });

  it("sets a dissolve on every page but the last, with the same length", () => {
    const out = style();
    expect(out.steps.map((s) => s.tool)).toEqual([
      "set_transition",
      "set_transition",
      "set_transition",
      "set_transition",
    ]);
    expect(out.steps.map((s) => s.args)).toEqual(
      [0, 1, 2, 3].map((i) => ({
        projectId: { $ref: "project" },
        itemId: { $ref: "pages", index: i },
        type: "dissolve",
        durationSec: 0.6,
      })),
    );
    expect(out.steps.every((s) => !s.quote && !s.upload)).toBe(true);
  });

  it("needs the ids of the page clips from the rough stage", () => {
    expect(() => style({}, { items: {} })).toThrow("facts.items.pages");
  });
});
