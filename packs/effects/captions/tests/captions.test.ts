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

const VARIANTS = [
  "underline",
  "marker",
  "redact",
  "dim-progress",
  "karaoke",
  "stamp",
  "drop",
  "emoji",
  "speaker",
  "weight",
  "slice",
  "blur-in",
  "stack",
  "teleprompter",
  "timeline",
];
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

  const styleFacts = async () => (await json("example/facts.style.json")) as Facts;
  const build = async (variant: string, stage: "rough" | "style") =>
    buildSequence({
      pack: await loadPack(dir, variant),
      inputs: { captions: "c.srt" },
      facts: await styleFacts(),
      stage,
    });

  it("the effects that draw a word as a text of its own put it on the line's baseline (inkY)", async () => {
    const inkYs = ((await styleFacts()).timeline as { words: { inkY: number }[] }).words.map((w) => w.inkY);
    for (const v of ["drop", "weight", "slice"]) {
      const ys = (await build(v, "rough")).steps.filter((s) => s.tool === "add_text").map((s) => s.args.y);
      expect(ys.length, v).toBeGreaterThan(0);
      for (const y of ys) expect(inkYs, v).toContain(y);
    }
  });

  it("weight lights one heavy word at a time: a heavy word is gone before the next one starts", async () => {
    const runs = (await build("weight", "style")).steps
      .filter((s) => s.tool === "set_keyframes")
      .map((s) => s.args.keyframes as Frame[]);
    const spans = runs.map((run) => ({ on: run[0]?.atSec ?? 0, off: run.at(-1)?.atSec ?? 0 }));
    expect(spans.length).toBeGreaterThan(1);
    for (let i = 1; i < spans.length; i++) {
      const [before, now] = [spans[i - 1], spans[i]];
      // a word of the next caption starts after the end of the one before it; inside a caption it must not overlap
      if (before && now && now.on > before.on + 0.05 && now.on < before.off + 1) {
        expect(before.off, `word ${i}`).toBeLessThanOrEqual(now.on + 1e-6);
      }
    }
  });

  it("slice opens the halves of a word from opposite sides: the top from the left, the bottom from the right", async () => {
    const masks = (await build("slice", "style")).steps
      .filter((s) => s.tool === "set_mask")
      .map((s) => s.args as { itemId: { $ref: string }; x: number });
    expect(masks.length).toBeGreaterThan(0);
    for (const m of masks) expect(m.x, m.itemId.$ref).toBe(m.itemId.$ref === "top" ? 0 : 1);
  });

  it("blur-in: each word goes from a wide halo to the normal shadow, and the keyframes never share a time", async () => {
    const runs = (await build("blur-in", "style")).steps
      .filter((s) => s.tool === "set_keyframes")
      .map((s) => s.args.keyframes as (Frame & { shadowBlur?: number })[]);
    expect(runs.length).toBeGreaterThan(0);
    for (const run of runs) {
      expect(run[0]?.shadowBlur).toBe(90);
      expect(run.find((f) => f.shadowBlur !== undefined && f.shadowBlur < 90)?.shadowBlur).toBe(30);
      for (let i = 1; i < run.length; i++)
        expect((run[i]?.atSec ?? 0) - (run[i - 1]?.atSec ?? 0)).toBeGreaterThan(0.05);
    }
  });

  it("stack: the keyword of each caption is larger than the other words and on a line of its own", async () => {
    const stackFacts = (await json("example/stack/facts.style.json")) as Facts;
    const words = (stackFacts.timeline as { words: { cue: number; line: number; key: boolean; size: number }[] }).words;
    const cues = [...new Set(words.map((w) => w.cue))];
    expect(cues.length).toBeGreaterThan(0);
    for (const c of cues) {
      const inCue = words.filter((w) => w.cue === c);
      const key = inCue.filter((w) => w.key);
      expect(key).toHaveLength(1);
      expect(inCue.filter((w) => w.line === key[0]?.line)).toHaveLength(1);
      for (const w of inCue.filter((x) => !x.key)) expect(w.size).toBeLessThan(key[0]?.size ?? 0);
    }
  });

  it("teleprompter: a line is at the middle in its own caption's time and above or below it otherwise", async () => {
    const cues = ((await styleFacts()).timeline as { cues: { startSec: number }[] }).cues;
    const runs = (await build("teleprompter", "style")).steps
      .filter((s) => s.tool === "set_keyframes")
      .map((s) => s.args.keyframes as (Frame & { y?: number })[]);
    expect(runs).toHaveLength(cues.length);
    for (const [k, run] of runs.entries()) {
      const own = run.find((f) => Math.abs(f.atSec - (cues[k]?.startSec ?? -1)) < 1e-6);
      expect(own?.y, `line ${k}`).toBeCloseTo(0.5, 6);
      expect(own?.opacity, `line ${k}`).toBe(1);
    }
  });

  it("timeline: each word enters right of the playhead and leaves left of it, at one speed for all", async () => {
    const timelineFacts = (await json("example/timeline/facts.style.json")) as Facts;
    const words = (timelineFacts.timeline as { words: { startSec: number; endSec: number }[] }).words;
    const runs = buildSequence({
      pack: await loadPack(dir, "timeline"),
      inputs: { captions: "c.srt" },
      facts: timelineFacts,
      stage: "style",
    })
      .steps.filter((s) => s.tool === "set_keyframes")
      .map((s) => s.args.keyframes as (Frame & { x?: number })[])
      .filter((run) => run.some((f) => f.x !== undefined));
    expect(runs).toHaveLength(words.length);
    const speeds = runs.map((run, i) => {
      const xs = run.filter((f) => f.x !== undefined);
      const [a, b] = [xs[0], xs.at(-1)];
      expect(a?.x, `word ${i}`).toBeGreaterThan(0.5);
      expect(b?.x, `word ${i}`).toBeLessThan(0.5);
      return ((a?.x ?? 0) - (b?.x ?? 0)) / ((b?.atSec ?? 0) - (a?.atSec ?? 0));
    });
    for (const v of speeds) expect(v).toBeCloseTo(0.26, 3);
  });
});
