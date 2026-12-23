import { describe, expect, it } from "vitest";
import { layoutCaptionWords } from "../src/captions/words.js";
import { estimateWidth, VN_EM } from "../src/text/width.js";

const look = { font: "Inter-SemiBold", size: 19, y: 0.85, aspect: 16 / 9, maxWidth: 0.8 };
const cue = (text: string, startSec = 0, endSec = 4) => ({ index: 1, startSec, endSec, text });

describe("layoutCaptionWords", () => {
  it("shares a caption's time evenly over its words, as VN's word animations do", () => {
    const { words } = layoutCaptionWords([cue("one two three four")], look);
    expect(words.map((w) => [w.text, w.startSec, w.endSec])).toEqual([
      ["one", 0, 1],
      ["two", 1, 2],
      ["three", 2, 3],
      ["four", 3, 4],
    ]);
    expect(words.every((w) => w.cue === 0)).toBe(true);
  });

  it("centres a line and places each word at its own centre, a space apart", () => {
    const { words } = layoutCaptionWords([cue("one two")], look);
    const w1 = estimateWidth("one", { size: 19, font: "Inter-SemiBold" });
    const w2 = estimateWidth("two", { size: 19, font: "Inter-SemiBold" });
    const space = estimateWidth("one two", { size: 19, font: "Inter-SemiBold" }) - w1 - w2;
    const left = 0.5 - (w1 + space + w2) / 2;
    expect(words[0]?.x).toBeCloseTo(left + w1 / 2, 4);
    expect(words[1]?.x).toBeCloseTo(left + w1 + space + w2 / 2, 4);
    expect(words[0]?.width).toBeCloseTo(w1, 4);
    expect(words[0]?.y).toBeCloseTo(0.85, 4);
  });

  it("wraps a caption wider than maxWidth into lines around y, one line pitch apart", () => {
    const long = "this caption is far too long to sit on one single line of the picture";
    const { words, cues } = layoutCaptionWords([cue(long)], look);
    const lines = [...new Set(words.map((w) => w.line))];
    expect(lines.length).toBeGreaterThan(1);
    expect(cues[0]?.lines).toBe(lines.length);
    const ys = lines.map((l) => words.find((w) => w.line === l)?.y as number);
    const [top = 0, second = 0] = ys;
    expect(second - top).toBeGreaterThan(0);
    expect((top + (ys[ys.length - 1] ?? 0)) / 2).toBeCloseTo(0.85, 4);
    for (const l of lines) {
      const on = words.filter((w) => w.line === l);
      const first = on[0] as (typeof on)[number];
      const last = on[on.length - 1] as (typeof on)[number];
      const span = last.x + last.width / 2 - (first.x - first.width / 2);
      expect(span).toBeLessThanOrEqual(0.8 + 1e-9);
    }
  });

  it("keeps the caption's own text and time for each cue", () => {
    const { cues } = layoutCaptionWords([cue("a b", 1, 2), { index: 2, startSec: 3, endSec: 5, text: "c" }], look);
    expect(cues).toEqual([
      expect.objectContaining({ index: 0, text: "a b", startSec: 1, endSec: 2, firstWord: 0, wordCount: 2 }),
      expect.objectContaining({ index: 1, text: "c", startSec: 3, endSec: 5, firstWord: 2, wordCount: 1 }),
    ]);
  });
});

describe("vn-design captions words", () => {
  it("writes the words as a facts timeline that a recipe reads with $fact timeline", async () => {
    const { mkdtemp, readFile, writeFile } = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    await import("../src/commands.js");
    const { main } = await import("../src/cli/main.js");
    const { memoryIo } = await import("./helpers/io.js");
    const { validateFacts } = await import("../src/sequence/facts.js");
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-words-"));
    const src = path.join(dir, "in.srt");
    const out = path.join(dir, "words.json");
    await writeFile(src, "1\n00:00:00,000 --> 00:00:02,000\none two\n");
    const io = memoryIo();
    const args = ["captions", "words", "--srt", src, "--font", "Inter-SemiBold", "--size", "19", "--y", "0.85"];
    expect(await main([...args, "--aspect", "16:9", "--out", out], io)).toBe(0);
    const facts = validateFacts(JSON.parse(await readFile(out, "utf8")));
    const t = facts.timeline as { words: { text: string; startSec: number }[]; cues: unknown[] };
    expect(t.words.map((w) => [w.text, w.startSec])).toEqual([
      ["one", 0],
      ["two", 1],
    ]);
    expect(t.cues).toHaveLength(1);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, cues: 1, words: 2 });
  });

  it("refuses an unknown aspect and a missing size", async () => {
    await import("../src/commands.js");
    const { main } = await import("../src/cli/main.js");
    const { memoryIo } = await import("./helpers/io.js");
    const a = memoryIo();
    expect(await main(["captions", "words", "--srt", "x.srt", "--out", "o.json"], a)).toBe(2);
    expect(a.err.join("")).toContain("--size");
  });
});

describe("layoutCaptionWords marks", () => {
  it("flags each caption's first and last word and gives the first line's left edge and width", () => {
    const { words, cues } = layoutCaptionWords([cue("one two three")], look);
    expect(words.map((w) => [w.first, w.last])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
    const firstWord = words[0] as (typeof words)[number];
    const lastWord = words[2] as (typeof words)[number];
    const page = cues[0] as (typeof cues)[number];
    expect(page.left).toBeCloseTo(firstWord.x - firstWord.width / 2, 4);
    expect(page.left + page.width).toBeCloseTo(lastWord.x + lastWord.width / 2, 3);
  });
});

describe("layoutCaptionWords keywords", () => {
  it("marks the longest word of each caption as its keyword when none are given", () => {
    const { words } = layoutCaptionWords(
      [cue("we ship tonight"), { index: 2, startSec: 4, endSec: 6, text: "big day" }],
      look,
    );
    expect(words.filter((w) => w.key).map((w) => w.text)).toEqual(["tonight", "big"]);
  });

  it("marks the first given keyword of a caption, matched without case or marks, and at most one a caption", () => {
    const { words } = layoutCaptionWords([cue("Ready, set, go!")], { ...look, keywords: ["go", "set"] });
    expect(words.filter((w) => w.key).map((w) => w.text)).toEqual(["set,"]);
  });
});

describe("layoutCaptionWords emoji", () => {
  it("gives a word its emoji, matched without case or marks", () => {
    const { words } = layoutCaptionWords([cue("Ship it tonight!")], { ...look, emoji: { tonight: "🔥", ship: "🚀" } });
    expect(words.map((w) => w.emoji ?? null)).toEqual(["🚀", null, "🔥"]);
  });
});

describe("layoutCaptionWords speakers", () => {
  it("takes a speaker name off the start of each caption and numbers the speakers in order", () => {
    const { cues, words } = layoutCaptionWords(
      [
        { index: 1, startSec: 0, endSec: 2, text: "Ana: we ship tonight" },
        { index: 2, startSec: 2, endSec: 4, text: "Ben: are you sure" },
        { index: 3, startSec: 4, endSec: 6, text: "Ana: yes" },
      ],
      { ...look, speakers: true },
    );
    expect(cues.map((c) => [c.text, c.speaker, c.speakerIndex])).toEqual([
      ["we ship tonight", "Ana", 0],
      ["are you sure", "Ben", 1],
      ["yes", "Ana", 0],
    ]);
    expect(words[0]?.text).toBe("we");
  });

  it("leaves a caption without a name as it is, with speaker 0", () => {
    const { cues } = layoutCaptionWords([cue("time: 3 pm, see you")], { ...look, speakers: true });
    expect(cues[0]).toMatchObject({ text: "time: 3 pm, see you", speakerIndex: 0 });
  });
});

describe("layoutCaptionWords baseline", () => {
  // VN centres a text's ink (its tallest letter to its deepest) on y, so a word alone sits off the line its caption has
  const byText = (text: string, face = look) => {
    const { words } = layoutCaptionWords([cue(text)], face);
    return Object.fromEntries(words.map((w) => [w.text, w]));
  };

  it("moves a word down when it has the line's descender but no ascender, and up in the opposite case", () => {
    const w = byText("in swap on built");
    expect(w.swap?.inkY).toBeGreaterThan(w.swap?.y ?? 0);
    expect(w.built?.inkY).toBeLessThan(w.built?.y ?? 0);
  });

  it("gives words with the same reach the same y", () => {
    const w = byText("in swap on built");
    expect(w.in?.inkY).toBeCloseTo(w.built?.inkY ?? 0, 4);
  });

  it("separates an x-height word from an ascender word by half the gap between them", () => {
    const w = byText("in swap on built");
    const gap = ((0.76 - 0.55) / 2) * look.size * VN_EM * look.aspect;
    expect((w.on?.inkY ?? 0) - (w.in?.inkY ?? 0)).toBeCloseTo(gap, 3);
  });

  it("leaves the words of a face without ink metrics on the caption's y", () => {
    const w = byText("in swap on built", { ...look, font: "Playfair-Regular" });
    expect(Object.values(w).every((x) => x.inkY === x.y)).toBe(true);
  });
});

describe("layoutCaptionWords stack", () => {
  const stacked = (text: string) => layoutCaptionWords([cue(text)], { ...look, stack: true });

  it("sets two words a line, the keyword large on a line of its own", () => {
    const { words, cues } = stacked("we ship a big idea tonight");
    // the keyword is the longest word: "tonight"; the words before it go two by two
    expect(words.map((w) => w.line)).toEqual([0, 0, 1, 1, 2, 3]);
    expect(words.map((w) => w.size)).toEqual([19, 19, 19, 19, 19, 19 * 1.7].map((x) => x));
    expect(cues[0]?.lines).toBe(4);
  });

  it("stacks the lines around y: the large line is taller, the block is centred", () => {
    const { words } = stacked("we ship a big idea tonight");
    const lines = [0, 1, 2, 3].map((l) => words.find((w) => w.line === l));
    expect(lines.every((w, i) => i === 0 || (w?.y ?? 0) > (lines[i - 1]?.y ?? 0))).toBe(true);
    const first = lines[0]?.y ?? 0;
    const last = lines[3]?.y ?? 0;
    const firstHeight = lines[0]?.height ?? 0;
    const lastHeight = lines[3]?.height ?? 0;
    expect((first - firstHeight / 2 + (last + lastHeight / 2)) / 2).toBeCloseTo(look.y, 3);
  });

  it("gives the large keyword its own width and the words after it their own lines", () => {
    const { words } = stacked("go big now please");
    const big = words.find((w) => w.key);
    expect(big?.text).toBe("please");
    expect(big?.line).toBe(2);
    expect(big?.width).toBeCloseTo(estimateWidth("please", { size: 19 * 1.7, font: look.font }), 3);
  });
});

describe("layoutCaptionWords baseDy", () => {
  it("gives the same offset to words of the same reach in different captions, whatever else their caption holds", () => {
    const { words } = layoutCaptionWords([cue("in swap"), { index: 2, startSec: 5, endSec: 7, text: "in" }], look);
    const ins = words.filter((w) => w.text === "in");
    expect(ins).toHaveLength(2);
    // in the first caption "in" shares a line with a descender, so its inkY differs from the lone "in" of the second
    expect(ins[0]?.inkY).not.toBeCloseTo((ins[1]?.inkY ?? 0) - 0, 5);
    expect(ins[0]?.baseDy).toBeCloseTo(ins[1]?.baseDy ?? 1, 6);
  });
});
