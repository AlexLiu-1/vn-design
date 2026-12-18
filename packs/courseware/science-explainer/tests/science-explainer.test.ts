import { mkdtemp, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { formatSrt } from "../../../../src/analyze/srt.js";
import { captionsFromTiming } from "../../../../src/explain/captions.js";
import { pagesFromTiming } from "../../../../src/explain/pages.js";
import { parseScript, scriptSentences } from "../../../../src/explain/script.js";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts } from "../../../../src/sequence/types.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const example = (name: string) => path.join(dir, "example", name);
const text = (name: string) => readFile(example(name), "utf8");
const json = async (name: string) => JSON.parse(await text(name));

let pack: LoadedPack;
let pages: NonNullable<Facts["pages"]>;
let timing: { vo_end: number; sentences: { text: string; start: number; end: number }[] };
let inputs: Record<string, string>;
beforeAll(async () => {
  pack = await loadPack(dir);
  pages = (await json("pages.json")).pages;
  timing = await json("timing.json");
  inputs = { title: "How a rainbow forms", narration: example("narration.m4a"), captions: example("captions.srt") };
});

const facts = (): Facts => ({
  projectId: "p",
  pages,
  narration: { path: example("narration.m4a"), durationSec: timing.vo_end },
});

describe("the sample pack science-explainer", () => {
  it("pack check --public passes", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("the example script and timing give the committed files", async () => {
    const script = parseScript(await text("script.md"));
    expect(script).toHaveLength(5);
    expect((await json("narration.json")).narration).toEqual(scriptSentences(script));
    const times = timing.sentences.map((s) => ({ text: s.text, startSec: s.start, endSec: s.end }));
    expect(pagesFromTiming(script, times)).toEqual(pages);
    expect((await text("captions.srt")).replace(/\r\n/g, "\n")).toBe(formatSrt(captionsFromTiming(times)));
    expect(timing.sentences.map((s) => s.text)).toEqual(scriptSentences(script));
  });

  it("the pages tile the placeholder narration", () => {
    expect(pages[0]?.startSec).toBe(0);
    for (let i = 1; i < pages.length; i++) expect(pages[i]?.startSec).toBe(pages[i - 1]?.endSec);
    expect((pages.at(-1)?.endSec ?? 0) - timing.vo_end).toBeCloseTo(0.5, 2);
  });

  it("plan with the narration shows no credits", async () => {
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.checkpoints).toEqual(["rough_cut", "styled", "pre_export"]);
    expect(plan.projects.min).toBe(1);
  });

  it("without a narration the plan and the setup stage ask for a quote", async () => {
    const without = { title: "How a rainbow forms", narration_text: "Hello there. Welcome." };
    // The voice is not chosen yet in the shipped presets: the plan asks for one.
    const asks = await planProduction({ pack, inputs: without });
    expect(asks.inputProblems.join(" ")).toContain("narration_audio.voice_id");
    // The agent chooses one in a copy of the pack: then the plan shows the quote.
    const chosen = {
      ...pack,
      presets: { ...pack.presets, narrator: { kind: "tts_voice", id: "voice-1", pro: false } },
    } as LoadedPack;
    const plan = await planProduction({ pack: chosen, inputs: without });
    expect(plan.quoteSteps).toEqual(["setup: generate_tts"]);
    expect(plan.uploadSteps).toEqual(["setup: generate_tts"]);
    const seq = buildSequence({ pack: chosen, inputs: without, facts: {}, stage: "setup" });
    const tts = seq.steps.find((s) => s.tool === "generate_tts");
    expect(tts).toMatchObject({
      quote: true,
      upload: true,
      args: { text: "Hello there. Welcome.", voiceId: "voice-1" },
    });
  });

  it("rough builds five page clips and imports the captions", () => {
    const seq = buildSequence({ pack, inputs, facts: facts(), stage: "rough" });
    expect(seq.steps.map((s) => s.tool)).toEqual(["add_clips", "import_srt", "preview_frames"]);
    const clips = seq.steps[0]?.args.clips as Array<Record<string, unknown>>;
    expect(clips).toHaveLength(5);
    expect(clips.map((c) => c.durationSec)).toEqual(pages.map((p) => p.durationSec));
    expect(clips.every((c) => c.color === "navy")).toBe(true);
    expect(seq.steps[1]?.args.srtPaths).toEqual([inputs.captions]);
    expect(seq.steps.find((s) => s.checkpoint)?.checkpoint).toBe("rough_cut");
    // Nothing later needs the ids of the captions: the stage records the pages only.
    expect(seq.needsFacts).toEqual(["items.pages", "revision"]);
  });

  it("rough puts a picture on each page that has one and a card on the others", () => {
    const media = [example("script.md"), example("captions.srt")];
    const seq = buildSequence({ pack, inputs: { ...inputs, page_media: media }, facts: facts(), stage: "rough" });
    const clips = seq.steps[0]?.args.clips as Array<Record<string, unknown>>;
    expect(clips.map((c) => ("path" in c ? "picture" : "card"))).toEqual([
      "picture",
      "picture",
      "card",
      "card",
      "card",
    ]);
  });

  it("style dissolves from each page into the next, then puts a title on every page", () => {
    const seq = buildSequence({
      pack,
      inputs,
      facts: { ...facts(), items: { pages: ["a", "b", "c", "d", "e"] } },
      stage: "style",
    });
    const cuts = seq.steps.filter((s) => s.tool === "set_transition");
    expect(cuts).toHaveLength(4);
    expect(cuts.every((s) => s.args.type === "dissolve" && s.args.durationSec === 0.6)).toBe(true);
    expect(cuts.map((s) => (s.args.itemId as { index: number }).index)).toEqual([0, 1, 2, 3]);
    expect(seq.steps.findIndex((s) => s.tool === "add_text")).toBeGreaterThan(3);
    expect(() => buildSequence({ pack, inputs, facts: facts(), stage: "style" })).toThrow("facts.items.pages");
  });

  it("style puts a title on every page, stops at the styled checkpoint, and rough needs the narration length", () => {
    const seq = buildSequence({
      pack,
      inputs,
      facts: { ...facts(), items: { pages: ["a", "b", "c", "d", "e"] } },
      stage: "style",
    });
    const titles = seq.steps.filter((s) => s.tool === "add_text");
    expect(titles.map((s) => s.args.content)).toEqual(pages.map((p) => p.title));
    expect(titles.map((s) => s.args.atSec)).toEqual(pages.map((p) => p.startSec));
    expect(seq.steps.at(-1)?.checkpoint).toBe("styled");
    expect(() => buildSequence({ pack, inputs, facts: { projectId: "p", pages }, stage: "rough" })).toThrow(
      "facts.narration",
    );
  });

  it("without a captions file the rough stage imports nothing", () => {
    const { captions: _drop, ...noCaptions } = inputs;
    const seq = buildSequence({ pack, inputs: noCaptions as Record<string, string>, facts: facts(), stage: "rough" });
    expect(seq.steps.map((s) => s.tool)).toEqual(["add_clips", "preview_frames"]);
  });

  it("the committed sequence snapshots match dev sequences", async () => {
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("the placeholder narration stays small", async () => {
    expect((await stat(example("narration.m4a"))).size).toBeLessThan(300_000);
    expect(await mkdtemp(path.join(os.tmpdir(), "vnd-x-"))).toBeTruthy();
  });
});
