import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import {
  type Chunk,
  defaultVoEnd,
  parseChunks,
  parseNarration,
  parseSilences,
  sentenceTimes,
} from "../src/analyze/timing.js";
import { main } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

interface Row {
  start: number;
  end: number;
  pauses: [number, number][];
}
interface Fixture {
  sentences: string[];
  voEnd: number;
  silences: [number, number][];
  chunks: Chunk[];
  original: Row[];
  originalUnmatched: string[];
  expected: Row[];
  expectedUnmatched: string[];
}
const fixture: Fixture = JSON.parse(
  await readFile(path.resolve(import.meta.dirname, "fixtures", "i18n", "timing-narration.json"), "utf8"),
);
/** Chinese punctuation is written as code points: this repository holds English text only. */
const cp = (n: number) => String.fromCharCode(n);
const swapPunctuation = (text: string) =>
  [...text].map((ch) => ({ [cp(0xff1f)]: "?", [cp(0xff0c)]: ",", [cp(0x3002)]: "" })[ch] ?? ch).join("");
const sil = (list: [number, number][]) => list.map(([startSec, endSec]) => ({ startSec, endSec }));
const SILENCES = sil(fixture.silences);
const run = (over: { chunks?: Chunk[]; silences?: { startSec: number; endSec: number }[] } = {}) =>
  sentenceTimes({
    sentences: fixture.sentences,
    silences: over.silences ?? SILENCES,
    chunks: over.chunks,
    voEnd: fixture.voEnd,
  });
const starts = (t: { sentences: { startSec: number }[] }) => t.sentences.map((s) => s.startSec);
const ends = (t: { sentences: { endSec: number }[] }) => t.sentences.map((s) => s.endSec);

describe("sentence times from silences alone", () => {
  it("reproduces what the pack engine gave (the port is faithful)", () => {
    const t = run();
    expect(starts(t)).toEqual(fixture.original.map((r) => r.start));
    expect(ends(t)).toEqual(fixture.original.map((r) => r.end));
    expect(t.sentences.map((x) => x.pauses)).toEqual(fixture.original.map((r) => r.pauses));
    expect(t.unmatched).toEqual(fixture.originalUnmatched);
    expect(t.chunksUsed).toBe(false);
  });

  it("takes a comma pause for a sentence boundary here: from sentence 3 on it is off by more than 1.5 s", () => {
    const wrong = starts(run())[2] as number;
    expect(wrong - (fixture.expected[2] as Row).start).toBeGreaterThan(1.5);
  });

  it("a script the weights do not count (here Cyrillic) is split evenly, never NaN", () => {
    const t = sentenceTimes({
      sentences: [
        "\u041f\u0440\u0438\u0432\u0435\u0442 \u043c\u0438\u0440",
        "\u041a\u0430\u043a \u0434\u0435\u043b\u0430",
      ],
      silences: sil([[2, 2.5]]),
      voEnd: 5,
    });
    expect(t.sentences.every((x) => Number.isFinite(x.startSec) && Number.isFinite(x.endSec))).toBe(true);
    expect(t.sentences.map((x) => [x.startSec, x.endSec])).toEqual([
      [0, 2],
      [2.5, 5],
    ]);
    const unmatched = sentenceTimes({
      sentences: ["\u041f\u0440\u0438\u0432\u0435\u0442", "\u041a\u0430\u043a"],
      silences: [],
      voEnd: 6,
    });
    expect(unmatched.sentences.map((x) => [x.startSec, x.endSec])).toEqual([
      [0, 3],
      [3, 6],
    ]);
  });

  it("a single sentence, and no silences at all, still give times", () => {
    const one = sentenceTimes({ sentences: ["Only one sentence!"], silences: [], voEnd: 4 });
    expect(one.sentences).toEqual([{ text: "Only one sentence!", startSec: 0, endSec: 4, pauses: [] }]);
    const none = sentenceTimes({ sentences: ["First one!", "Second one!"], silences: [], voEnd: 6 });
    expect(none.unmatched).toContain("sentence boundary after #1 (estimated)");
    expect(none.sentences[0]?.endSec).toBeGreaterThan(0);
  });

  it("estimated boundaries follow one another: no sentence ends before it starts, and the shares match the weights", () => {
    // 10, 7 and 18 weighted characters: with no silence every boundary is estimated from the one before it.
    const r = sentenceTimes({
      sentences: ["Hello there.", "Welcome.", "More to say, then stop."],
      silences: [],
      voEnd: 9,
    });
    const times = r.sentences.map((s) => [s.startSec, s.endSec]);
    for (const [start, end] of times) expect(end as number).toBeGreaterThan(start as number);
    expect(times[1]?.[0]).toBe(times[0]?.[1]);
    expect(times[2]?.[0]).toBe(times[1]?.[1]);
    expect(times[1]?.[1]).toBeCloseTo(2.571 + ((9 - 2.571) * 7) / 25, 2);
  });
});

describe("sentence times anchored to VN's voice chunks", () => {
  it("every sentence start, end and pause matches the checked times", () => {
    const t = run({ chunks: fixture.chunks });
    expect(t.chunksUsed).toBe(true);
    expect(t.warnings).toEqual([]);
    expect(t.sentences.map((x) => ({ start: x.startSec, end: x.endSec, pauses: x.pauses }))).toEqual(fixture.expected);
    expect(t.unmatched).toEqual(fixture.expectedUnmatched);
  });

  it("a chunk end with no silence at it is still the sentence boundary, and is not reported as estimated", () => {
    const silences = SILENCES.filter((s) => s.startSec !== 9.42);
    const t = run({ chunks: fixture.chunks, silences });
    expect(t.sentences[1]?.endSec).toBeCloseTo(9.639, 2);
    expect(t.sentences[2]?.startSec).toBeCloseTo(9.639, 2);
    expect(t.unmatched.some((u) => u.startsWith("sentence boundary"))).toBe(false);
  });

  it("changed punctuation and spaces in the chunk text do not matter", () => {
    const loose = fixture.chunks.map((c) => ({
      ...c,
      text: `${cp(0x3000)}${swapPunctuation(c.text)}${cp(0x200b)}`,
    }));
    expect(starts(run({ chunks: loose }))).toEqual(starts(run({ chunks: fixture.chunks })));
  });

  it("a chunk that ends in the middle of a sentence is merged with the next one", () => {
    const [c1, c2, c3, c4] = fixture.chunks as [Chunk, Chunk, Chunk, Chunk];
    const cut = c2.text.indexOf(cp(0xff0c), 8) + 1;
    const halves: Chunk[] = [
      c1,
      { text: c2.text.slice(0, cut), startSec: c2.startSec, endSec: 11.4 },
      { text: c2.text.slice(cut), startSec: 11.4, endSec: c2.endSec },
      c3,
      c4,
    ];
    const t = run({ chunks: halves });
    expect(t.chunksUsed).toBe(true);
    expect(starts(t)).toEqual(starts(run({ chunks: fixture.chunks })));
  });

  it("silences that end just before a chunk end are the seam, not a boundary inside the chunk", () => {
    const s = ["Today the weather is fine we went to the park!", "Let us go!", "Then home for dinner and sleep!"];
    const chunks: Chunk[] = [
      { text: `${s[0]} ${s[1]}`, startSec: 0, endSec: 5 },
      { text: s[2] as string, startSec: 5, endSec: 8 },
    ];
    const t = sentenceTimes({
      sentences: s,
      silences: sil([
        [3.5, 3.7],
        [4.2, 4.99],
      ]),
      chunks,
      voEnd: 8,
    });
    expect([starts(t), ends(t)]).toEqual([
      [0, 3.7, 4.99],
      [3.5, 4.2, 8],
    ]);
  });
});

describe("chunks that do not fit are ignored, with a warning", () => {
  const same = (t: ReturnType<typeof run>) => {
    expect(t.chunksUsed).toBe(false);
    expect(starts(t)).toEqual(starts(run()));
  };

  it("text that is not the narration", () => {
    const t = run({
      chunks: [{ ...(fixture.chunks[0] as Chunk), text: "Something else entirely." }, ...fixture.chunks.slice(1)],
    });
    same(t);
    expect(t.warnings.join(" ")).toContain("chunk 1");
  });

  it("chunks that cover only some of the sentences", () => {
    const t = run({ chunks: fixture.chunks.slice(0, 3) });
    same(t);
    expect(t.warnings.join(" ")).toContain("cover 6 of 8");
  });

  it("chunk ends that go backwards or run past the end of the voice", () => {
    const [c1, c2, c3, c4] = fixture.chunks as [Chunk, Chunk, Chunk, Chunk];
    same(run({ chunks: [c1, { ...c2, endSec: 8 }, c3, c4] }));
    const late = run({ chunks: [c1, { ...c2, endSec: 40 }, c3, c4] });
    same(late);
    expect(late.warnings.join(" ")).toContain("chunk 2");
  });

  it("two chunk ends so close that a sentence would end before it starts", () => {
    const s = ["First one is here!", "Second one!", "Third one is last!"];
    const chunks: Chunk[] = [
      { text: s[0] as string, startSec: 0, endSec: 5 },
      { text: s[1] as string, startSec: 5, endSec: 5.4 },
      { text: s[2] as string, startSec: 5.4, endSec: 9 },
    ];
    const t = sentenceTimes({ sentences: s, silences: sil([[4.9, 5.5]]), chunks, voEnd: 9 });
    expect(t.chunksUsed).toBe(false);
    expect(t.warnings.join(" ")).toContain("do not fit");
    expect(t.sentences.every((x) => x.endSec > x.startSec)).toBe(true);
  });
});

describe("reading the files", () => {
  it("narration is a list of sentences or a storyboard with a narration list", () => {
    expect(parseNarration(["A!", "B!"])).toEqual(["A!", "B!"]);
    expect(parseNarration({ title: "t", narration: ["A!"] })).toEqual(["A!"]);
    expect(() => parseNarration({ shots: [] })).toThrow("narration");
    expect(() => parseNarration([])).toThrow("narration");
  });

  it("silences: objects, pairs, or an analyze_audio result", () => {
    expect(parseSilences([{ startSec: 1, endSec: 2 }, [3, 4]])).toEqual([
      { startSec: 1, endSec: 2 },
      { startSec: 3, endSec: 4 },
    ]);
    expect(parseSilences({ silence: [{ startSec: 1, endSec: 2 }] })).toHaveLength(1);
    expect(() => parseSilences([{ startSec: "a" }])).toThrow("silences");
    expect(() => parseSilences({ other: 1 })).toThrow("silences");
  });

  it("chunks: start/end or startSec/endSec, and only the voiced captions of a project", () => {
    expect(parseChunks([{ text: "A!", start: 0, end: 2 }])).toEqual([{ text: "A!", startSec: 0, endSec: 2 }]);
    const project = {
      captions: [
        { type: "srt", voiced: true, text: "A!", startSec: 0, endSec: 2 },
        { type: "srt", voiced: false, text: "short cue", startSec: 0, endSec: 1 },
        { type: "title", text: "A title", startSec: 0, endSec: 1 },
        { type: "srt", voiced: true, text: "B!", startSec: 2, endSec: 4 },
      ],
    };
    expect(parseChunks(project).map((c) => c.text)).toEqual(["A!", "B!"]);
    expect(() => parseChunks([{ text: "A!", startSec: 2, endSec: 1 }])).toThrow("chunks");
    expect(() => parseChunks("x")).toThrow("chunks");
  });

  it("the end of the voice: where the last silence begins, else the last chunk end", () => {
    const chunks: Chunk[] = [{ text: "A!", startSec: 0, endSec: 9 }];
    expect(
      defaultVoEnd(
        sil([
          [2, 3],
          [8.5, 20],
        ]),
        chunks,
      ),
    ).toBe(8.5);
    expect(defaultVoEnd(sil([[2, 3]]), chunks)).toBe(9);
    // the audio export may end a little before the last chunk does: its trailing silence still counts
    expect(
      defaultVoEnd(
        sil([
          [2, 3],
          [8.6, 8.9],
        ]),
        chunks,
      ),
    ).toBe(8.6);
    expect(defaultVoEnd(sil([[2, 3]]), undefined)).toBeUndefined();
  });
});

describe("analyze timing", () => {
  async function files(extra: Record<string, unknown> = {}) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-timing-"));
    const put = async (name: string, value: unknown) => {
      await writeFile(path.join(dir, name), JSON.stringify(value));
      return path.join(dir, name);
    };
    return {
      dir,
      narration: await put("story.json", { narration: fixture.sentences, ...extra }),
      silences: await put("silences.json", { silence: SILENCES }),
      chunks: await put("captions.json", {
        captions: [
          ...fixture.chunks.map((c) => ({
            type: "srt",
            voiced: true,
            text: c.text,
            startSec: c.startSec,
            endSec: c.endSec,
          })),
          { type: "title", text: "x", startSec: 1, endSec: 2 },
        ],
      }),
    };
  }
  const go = async (args: string[], dir: string) => {
    const io = memoryIo({ cwd: dir });
    const code = await main(["analyze", "timing", ...args], io);
    return { code, out: io.out.join(""), err: io.err.join("") };
  };

  it("anchors on the chunks, finds the end of the voice itself and writes the pack engine's file", async () => {
    const f = await files();
    const r = await go(
      ["--narration", f.narration, "--silences", f.silences, "--chunks", f.chunks, "--out", "timing.json"],
      f.dir,
    );
    expect(r.code).toBe(0);
    const result = JSON.parse(r.out).timing;
    expect(result.chunksUsed).toBe(true);
    expect(result.voEnd).toBe(35.87);
    expect(result.sentences[2].startSec).toBeCloseTo(9.73, 2);
    const file = JSON.parse(await readFile(path.join(f.dir, "timing.json"), "utf8"));
    expect(file.method).toBe("measured");
    expect(file.vo_end).toBe(35.87);
    expect(file.sentences[2]).toMatchObject({ start: 9.73, end: 14.7 });
    expect(file.sentences[2].pauses).toEqual(fixture.expected[2]?.pauses);
  });

  it("text output lists each sentence with its times and the warnings", async () => {
    const f = await files();
    const io = memoryIo({ cwd: f.dir });
    await main(
      [
        "analyze",
        "timing",
        "--narration",
        f.narration,
        "--silences",
        f.silences,
        "--vo-end",
        "35.87",
        "--format",
        "text",
      ],
      io,
    );
    expect(io.out.join("")).toContain("1  0.00-3.79");
  });

  it("errors are usage errors that name the flag or the file", async () => {
    const f = await files();
    expect((await go(["--silences", f.silences], f.dir)).code).toBe(2);
    expect((await go(["--narration", f.narration], f.dir)).code).toBe(2);
    const missing = await go(["--narration", path.join(f.dir, "none.json"), "--silences", f.silences], f.dir);
    expect(missing.code).toBe(2);
    expect(missing.err).toContain("none.json");
    await writeFile(path.join(f.dir, "bad.json"), "{ not json");
    expect((await go(["--narration", path.join(f.dir, "bad.json"), "--silences", f.silences], f.dir)).code).toBe(2);
    const noEnd = await go(["--narration", f.narration, "--silences", f.silences, "--vo-end", "abc"], f.dir);
    expect(noEnd.code).toBe(2);
  });

  it("without --vo-end and without a trailing silence there is no end to guess", async () => {
    const f = await files();
    await writeFile(path.join(f.dir, "short.json"), JSON.stringify([[1, 2]]));
    const r = await go(["--narration", f.narration, "--silences", path.join(f.dir, "short.json")], f.dir);
    expect(r.code).toBe(2);
    expect(r.err).toContain("--vo-end");
  });
});
