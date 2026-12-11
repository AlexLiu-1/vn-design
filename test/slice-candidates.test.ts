import { describe, expect, it } from "vitest";
import { splitSentences } from "../src/analyze/sentences.js";
import { type Cue, parseSrt } from "../src/analyze/srt.js";
import { candidates } from "../src/slice/candidates.js";

const cue = (index: number, startSec: number, endSec: number, text: string): Cue => ({ index, startSec, endSec, text });
const cp = (...codes: number[]) => String.fromCharCode(...codes);

describe("splitSentences", () => {
  it("splits sentences at pauses when the text has no punctuation", () => {
    const s = splitSentences([
      cue(1, 0, 2, "so what we found"),
      cue(2, 2.1, 4, "was that the mice slept"),
      cue(3, 5.2, 7, "next we looked at food"),
    ]);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ startSec: 0, endSec: 4, firstCue: 1, lastCue: 2 });
    expect(s[0]?.text).toBe("so what we found was that the mice slept");
    expect(s[1]).toMatchObject({ startSec: 5.2, endSec: 7, firstCue: 3, lastCue: 3 });
  });

  it("does not split at a short pause without punctuation", () => {
    const s = splitSentences([cue(1, 0, 2, "one two"), cue(2, 2.5, 4, "three four")]);
    expect(s).toHaveLength(1);
  });

  it("splits sentences at end punctuation, including full-width marks and closing quotes", () => {
    const s = splitSentences([
      cue(1, 0, 2, "It works."),
      cue(2, 2, 4, `He said "stop!"`),
      cue(3, 4, 6, `${cp(0x4eca, 0x5929, 0x5f88, 0x597d, 0x3002)}`),
      cue(4, 6, 8, `${cp(0x771f, 0x7684, 0x5417, 0xff1f)}`),
      cue(5, 8, 10, "still going"),
    ]);
    expect(s.map((x) => [x.firstCue, x.lastCue])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 5],
    ]);
  });

  it("sorts cues by start and ends a sentence at the latest end of its cues", () => {
    const s = splitSentences([cue(2, 5, 7, "second."), cue(1, 0, 9, "first, long."), cue(3, 9.1, 10, "third")]);
    expect(s.map((x) => [x.firstCue, x.lastCue, x.startSec, x.endSec])).toEqual([
      [1, 1, 0, 9],
      [2, 2, 5, 7],
      [3, 3, 9.1, 10],
    ]);
  });

  it("returns nothing for no cues", () => {
    expect(splitSentences([])).toEqual([]);
  });
});

describe("candidates", () => {
  // 20 sentences of 4 s, each starting right after the previous one.
  const sentences = splitSentences(
    Array.from({ length: 20 }, (_, i) => cue(i + 1, i * 4, i * 4 + 4, `Sentence number ${i + 1}.`)),
  );

  it("never starts or ends a candidate inside a sentence", () => {
    const list = candidates(sentences, { minSec: 10, maxSec: 25 });
    expect(list.length).toBeGreaterThan(5);
    const starts = new Set(sentences.map((x) => x.startSec));
    const ends = new Set(sentences.map((x) => x.endSec));
    for (const c of list) {
      expect(starts.has(c.startSec)).toBe(true);
      expect(ends.has(c.endSec)).toBe(true);
    }
  });

  it("keeps every candidate inside the duration range", () => {
    for (const c of candidates(sentences, { minSec: 10, maxSec: 25 })) {
      expect(c.durationSec).toBeGreaterThanOrEqual(10);
      expect(c.durationSec).toBeLessThanOrEqual(25);
      expect(c.endSec - c.startSec).toBeCloseTo(c.durationSec, 5);
    }
  });

  it("returns no candidates when no run fits", () => {
    expect(candidates(sentences, { minSec: 100, maxSec: 120 })).toEqual([]);
    expect(candidates(sentences, { minSec: 1, maxSec: 3 })).toEqual([]);
  });

  it("numbers candidates c1, c2 ... by start time and carries its text only", () => {
    const list = candidates(sentences, { minSec: 10, maxSec: 25 });
    expect(list[0]?.id).toBe("c1");
    expect(list[1]?.id).toBe("c2");
    for (let i = 1; i < list.length; i++) {
      expect((list[i] as { startSec: number }).startSec).toBeGreaterThanOrEqual(
        (list[i - 1] as { startSec: number }).startSec,
      );
    }
    expect(list[0]?.text.startsWith("Sentence number 1.")).toBe(true);
    expect(list[0]).not.toHaveProperty("firstText");
    expect(list[0]).not.toHaveProperty("lastText");
  });

  it("thins the list to the limit but keeps the first and last", () => {
    const all = candidates(sentences, { minSec: 10, maxSec: 25 });
    const some = candidates(sentences, { minSec: 10, maxSec: 25, limit: 4 });
    expect(some).toHaveLength(4);
    expect(some[0]?.startSec).toBe(all[0]?.startSec);
    expect(some[3]?.startSec).toBe(all[all.length - 1]?.startSec);
  });

  it("shortens a long text to its first and last 300 characters", () => {
    const long = splitSentences([cue(1, 0, 30, `${"word ".repeat(300)}end.`)]);
    const [c] = candidates(long, { minSec: 10, maxSec: 40 });
    expect(c?.text.length).toBeLessThan(700);
    expect(c?.text).toContain(" … ");
  });
});

describe("reading an SRT", () => {
  it("reads an SRT with a BOM and CJK text", () => {
    const text = `${cp(0xfeff)}1\n00:00:00,000 --> 00:00:03,000\n${cp(0x4f60, 0x597d)} world\n\n2\n00:00:05,000 --> 00:00:08,000\nnext one\n`;
    const { cues } = parseSrt(text);
    const s = splitSentences(cues);
    expect(s).toHaveLength(2);
    expect(s[0]?.text).toBe(`${cp(0x4f60, 0x597d)} world`);
  });
});

describe("candidates on a long transcript", () => {
  // The shortest and the longest run for every first sentence, found the slow obvious way.
  function slow(sentences: ReturnType<typeof splitSentences>, minSec: number, maxSec: number) {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < sentences.length; i++) {
      let shortest = -1;
      let longest = -1;
      for (let j = i; j < sentences.length; j++) {
        const dur = (sentences[j]?.endSec ?? 0) - (sentences[i]?.startSec ?? 0);
        if (dur > maxSec + 1e-9) break;
        if (dur >= minSec - 1e-9) {
          if (shortest === -1) shortest = j;
          longest = j;
        }
      }
      if (shortest !== -1) out.push([i, shortest]);
      if (longest !== -1 && longest !== shortest) out.push([i, longest]);
    }
    return out.map(([i, j]) => [sentences[i]?.startSec, sentences[j]?.endSec]);
  }

  it("finds the same runs as the slow way, for uneven sentence lengths", () => {
    let seed = 7;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    let t = 0;
    const cues: Cue[] = [];
    for (let i = 0; i < 1500; i++) {
      const len = 2 + rand() * 20;
      cues.push(cue(i + 1, t, t + len, `Sentence ${i}.`));
      t += len + rand() * 2;
    }
    const sentences = splitSentences(cues);
    for (const [minSec, maxSec] of [
      [20, 60],
      [5, 30],
      [30, 90],
      [1, 3],
    ] as const) {
      const fast = candidates(sentences, { minSec, maxSec, limit: 1_000_000 }).map((c) => [c.startSec, c.endSec]);
      expect(fast).toEqual(slow(sentences, minSec, maxSec));
    }
  });
});
