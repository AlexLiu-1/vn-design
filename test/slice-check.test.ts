import { describe, expect, it } from "vitest";
import { splitSentences } from "../src/analyze/sentences.js";
import { type Cue, formatSrt, parseSrt } from "../src/analyze/srt.js";
import { clipCaptions } from "../src/slice/captions.js";
import { checkSelection, type SelectedClip } from "../src/slice/check.js";

const cue = (index: number, startSec: number, endSec: number, text: string): Cue => ({ index, startSec, endSec, text });
// 10 sentences of 6 s each: 0-6, 6-12, ... 54-60
const sentences = splitSentences(Array.from({ length: 10 }, (_, i) => cue(i + 1, i * 6, i * 6 + 6, `Line ${i + 1}.`)));
const range = { minSec: 10, maxSec: 30 };
const clip = (id: string, startSec: number, endSec: number, title = "A title"): SelectedClip => ({
  id,
  startSec,
  endSec,
  title,
});
const rules = (clips: SelectedClip[], opts = {}) =>
  checkSelection(clips, sentences, { ...range, ...opts }).map((p) => p.rule);

describe("checkSelection", () => {
  it("accepts clips that start and end on sentence edges", () => {
    expect(rules([clip("a", 0, 12), clip("b", 18, 36)])).toEqual([]);
  });

  it("rejects a clip that ends mid-sentence", () => {
    expect(rules([clip("a", 0, 14)])).toEqual(["slice.end_mid_sentence"]);
  });

  it("rejects a clip that starts mid-sentence", () => {
    expect(rules([clip("a", 3, 18)])).toEqual(["slice.start_mid_sentence"]);
  });

  it("accepts a clip whose edges are within the tolerance", () => {
    expect(rules([clip("a", 0.2, 12.2)])).toEqual([]);
    expect(rules([clip("a", 0.4, 12)])).toEqual(["slice.start_mid_sentence"]);
    expect(rules([clip("a", 0.4, 12)], { toleranceSec: 0.5 })).toEqual([]);
  });

  it("reports a clip that is too short or too long", () => {
    expect(rules([clip("a", 0, 6)])).toEqual(["slice.too_short"]);
    expect(rules([clip("a", 0, 36)])).toEqual(["slice.too_long"]);
  });

  it("reports overlap, duplicate ids, a missing title, too many clips and a clip past the end", () => {
    expect(rules([clip("a", 0, 12), clip("b", 6, 18)])).toEqual(["slice.overlap"]);
    expect(rules([clip("a", 0, 12), clip("a", 18, 30)])).toEqual(["slice.duplicate_id"]);
    expect(rules([clip("a", 0, 12, "  ")])).toEqual(["slice.title_missing"]);
    expect(rules([clip("a", 0, 12), clip("b", 18, 30)], { maxClips: 1 })).toEqual(["slice.too_many"]);
    expect(rules([clip("a", 48, 60)], { sourceSec: 50 })).toEqual(["slice.out_of_range"]);
  });

  it("names the clip in each problem", () => {
    const p = checkSelection([clip("x", 0, 14)], sentences, range);
    expect(p[0]).toMatchObject({ clip: "x", rule: "slice.end_mid_sentence" });
    expect(p[0]?.message).toContain("x");
  });
});

describe("clipCaptions", () => {
  const cues = [cue(1, 8, 12, "before and after"), cue(2, 12, 16, "inside"), cue(3, 16, 22, "runs past the end")];

  it("cuts cues at the clip edges and starts at zero", () => {
    const out = clipCaptions(cues, 10, 20);
    expect(out).toEqual([
      { index: 1, startSec: 0, endSec: 2, text: "before and after" },
      { index: 2, startSec: 2, endSec: 6, text: "inside" },
      { index: 3, startSec: 6, endSec: 10, text: "runs past the end" },
    ]);
    for (const c of out) expect(c.startSec).toBeGreaterThanOrEqual(0);
  });

  it("drops a cue shorter than the minimum after cutting", () => {
    const out = clipCaptions(cues, 11.9, 20);
    expect(out.map((c) => c.text)).toEqual(["inside", "runs past the end"]);
    expect(clipCaptions(cues, 10, 20, { minCueSec: 3 }).map((c) => c.text)).toEqual(["inside", "runs past the end"]);
  });

  it("does not flash the caption of the neighbour sentence when a clip edge is within the tolerance", () => {
    // The clip starts 0.25 s before the second cue: the first cue overlaps by 0.25 s, which is no caption.
    const near = [
      cue(1, 0, 7.75, "previous sentence."),
      cue(2, 8, 12, "first of the clip."),
      cue(3, 12, 15.75, "last."),
    ];
    expect(clipCaptions(near, 7.75, 15.9).map((c) => c.text)).toEqual(["first of the clip.", "last."]);
    expect(clipCaptions(near, 8, 15.9).map((c) => c.text)).toEqual(["first of the clip.", "last."]);
    expect(
      clipCaptions([cue(1, 0, 8.25, "previous sentence."), cue(2, 8, 12, "next.")], 8, 12).map((c) => c.text),
    ).toEqual(["next."]);
  });

  it("returns nothing when no cue is inside", () => {
    expect(clipCaptions(cues, 100, 120)).toEqual([]);
  });

  it("writes an SRT that parses back to the same cues", () => {
    const text = formatSrt(clipCaptions(cues, 10, 20));
    expect(text.startsWith("1\n00:00:00,000 --> 00:00:02,000\nbefore and after\n")).toBe(true);
    expect(parseSrt(text).cues).toHaveLength(3);
  });
});
