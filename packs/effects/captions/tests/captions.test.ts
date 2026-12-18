import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts } from "../../../../src/sequence/types.js";

const VARIANTS = ["underline", "marker", "redact", "dim-progress", "karaoke", "stamp", "drop", "emoji", "speaker"];
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = async (rel: string) => JSON.parse(await readFile(path.join(dir, rel), "utf8"));
type Frame = { atSec: number; opacity?: number; mask?: { x: number; width: number } };
type Word = { text: string; startSec: number; endSec: number; x: number; width: number; first: boolean; last: boolean };

describe("the effects pack captions", () => {
  it("passes pack check --public", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("lists every effect of the reference category; a supported one is a variant or one of VN's own", async () => {
    const f = (await json("feasibility.json")) as { effects: { id: string; status: string; vn: { tool: string } }[] };
    expect(f.effects).toHaveLength(31);
    const variants = (await json("manifest.json")).variants.map((v: { id: string }) => v.id);
    for (const e of f.effects.filter((x) => x.status === "supported")) {
      expect(variants.includes(e.id) || e.vn.tool === "set_animation", e.id).toBe(true);
    }
  });

  it("spends no credits, uploads nothing and keeps its example sequences in step with the builds", async () => {
    for (const v of VARIANTS) {
      const pack = await loadPack(dir, v);
      const plan = await planProduction({ pack, inputs: { captions: path.join(dir, "example", "captions.srt") } });
      expect(plan.quoteSteps, v).toEqual([]);
      expect(plan.uploadSteps, v).toEqual([]);
      expect(await snapshotProblems(pack), v).toEqual([]);
    }
  });

  it("underline: the bar sits under each word in its time and is hidden between captions", async () => {
    const pack = await loadPack(dir, "underline");
    const facts = (await json("example/facts.style.json")) as Facts;
    const words = (facts.timeline as { words: Word[] }).words;
    const seq = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "style" });
    const frames = seq.steps.filter((s) => s.tool === "set_keyframes").flatMap((s) => s.args.keyframes as Frame[]);
    for (const w of words) {
      const at = frames.find((f) => Math.abs(f.atSec - w.startSec) < 1e-6);
      expect(at?.mask, w.text).toMatchObject({ x: w.x, width: w.width });
      expect(at?.opacity, w.text).toBe(1);
    }
    // just after a caption's last word, and just before the next caption's first word, the bar is gone
    for (const w of words.filter((x) => x.last)) {
      expect(frames.find((f) => Math.abs(f.atSec - (w.endSec + 0.06)) < 1e-6)?.opacity, w.text).toBe(0);
    }
    const times = frames.map((f) => f.atSec);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (let i = 1; i < times.length; i++) expect((times[i] ?? 0) - (times[i - 1] ?? 0)).toBeGreaterThan(0.05);
  });

  it("marker: one highlighter a caption, behind its keyword, grown from the word's left edge", async () => {
    const pack = await loadPack(dir, "marker");
    const facts = (await json("example/facts.style.json")) as Facts;
    const words = (facts.timeline as { words: (Word & { key: boolean })[] }).words;
    const seq = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "style" });
    const frames = seq.steps.filter((s) => s.tool === "set_keyframes").flatMap((s) => s.args.keyframes as Frame[]);
    const keys = words.filter((w) => w.key);
    expect(keys).toHaveLength((facts.timeline as { cues: unknown[] }).cues.length);
    for (const w of keys) {
      const grown = frames.find((f) => Math.abs(f.atSec - (w.startSec + 0.25)) < 1e-6);
      expect(grown?.mask?.width, w.text).toBeCloseTo(w.width + 0.012, 4);
    }
  });

  it("karaoke and dim-progress: a copy over each caption whose mask ends at the caption's right edge", async () => {
    const facts = (await json("example/facts.style.json")) as Facts;
    const cues = (facts.timeline as { cues: unknown[] }).cues;
    for (const v of ["karaoke", "dim-progress"]) {
      const pack = await loadPack(dir, v);
      const rough = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "rough" });
      expect(
        rough.steps.filter((s) => s.tool === "add_text"),
        v,
      ).toHaveLength(cues.length);
      const style = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "style" });
      const calls = style.steps.filter((s) => s.tool === "set_keyframes");
      expect(calls, v).toHaveLength(cues.length);
      for (const c of calls) {
        const last = (c.args.keyframes as Frame[]).at(-1);
        expect(last?.mask?.width, v).toBeCloseTo(1, 2);
      }
    }
  });

  it("stamp: one stamp a caption, a hidden keyword, and a frame that slams down and settles at its own size", async () => {
    const pack = await loadPack(dir, "stamp");
    const facts = (await json("example/facts.style.json")) as Facts;
    const cues = (facts.timeline as { cues: unknown[] }).cues;
    const rough = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "rough" });
    expect(rough.steps.filter((s) => s.tool === "add_text")).toHaveLength(cues.length);
    const style = buildSequence({ pack, inputs: { captions: "c.srt" }, facts, stage: "style" });
    const masks = style.steps.filter((s) => s.tool === "set_mask");
    expect(masks.every((m) => m.args.invert === true)).toBe(true);
    const frames = style.steps.filter((s) => s.tool === "set_keyframes").flatMap((s) => s.args.keyframes as Frame[]);
    expect(frames.filter((f) => (f as { scale?: number }).scale === 1.6).length).toBeGreaterThan(0);
    expect((frames.at(-1) as { scale?: number }).scale).toBe(1);
  });
});
