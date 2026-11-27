import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { cutStats } from "../src/analyze/cuts.js";
import { parseSrt, transcriptStats } from "../src/analyze/srt.js";
import { main } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

describe("parseSrt", () => {
  it("parses commas and dots in the times", () => {
    const { cues } = parseSrt("1\n00:00:01,500 --> 00:00:03.250\nHello world\n");
    expect(cues).toEqual([{ index: 1, startSec: 1.5, endSec: 3.25, text: "Hello world" }]);
  });

  it("ignores a BOM and CRLF line ends and joins the lines of a cue", () => {
    const { cues } = parseSrt(
      `${String.fromCharCode(0xfeff)}1\r\n00:00:00,000 --> 00:00:02,000\r\nfirst line\r\nsecond line\r\n\r\n`,
    );
    expect(cues[0]?.text).toBe("first line second line");
  });

  it("skips cues without text or without length and counts them", () => {
    const text = [
      "1\n00:00:01,000 --> 00:00:01,000\nzero length",
      "2\n00:00:02,000 --> 00:00:03,000\n",
      "3\n00:00:04,000 --> 00:00:05,000\nkept",
    ].join("\n\n");
    const r = parseSrt(text);
    expect(r.cues.map((c) => c.text)).toEqual(["kept"]);
    expect(r.skipped).toBe(2);
  });
});

describe("transcriptStats", () => {
  const cues = (list: [number, number, string][]) =>
    list.map(([startSec, endSec, text], i) => ({ index: i + 1, startSec, endSec, text }));

  it("counts words, and every CJK character as one", () => {
    const s = transcriptStats(cues([[0, 2, `Hello world ${String.fromCharCode(0x4f60, 0x597d)}`]]));
    expect(s.unitsPerMinute).toEqual([4]);
  });

  it("counts the units of each whole minute by the cue's start", () => {
    const s = transcriptStats(
      cues([
        [30, 40, "one two three"],
        [70, 80, "one two three four"],
      ]),
    );
    expect(s.unitsPerMinute).toEqual([3, 4]);
    expect(s).toMatchObject({ cues: 2, durationSec: 80, avgCueSec: 10, longestCueSec: 10 });
  });

  it("counts sentences by their end marks", () => {
    const s = transcriptStats(cues([[0, 5, "One. Two! Three? Four"]]));
    expect(s.sentences).toBe(4);
  });

  it("an empty list gives zeros", () => {
    expect(transcriptStats([])).toMatchObject({ cues: 0, durationSec: 0, unitsPerMinute: [], sentences: 0 });
  });
});

describe("cutStats", () => {
  it("computes shot lengths from cuts", () => {
    expect(cutStats([2, 5], 8)).toEqual({
      count: 2,
      shotSec: { avg: 2.67, median: 3, min: 2, max: 3 },
      cutsPerMinute: 15,
    });
  });

  it("no cuts is one shot as long as the video", () => {
    expect(cutStats([], 8)).toEqual({ count: 0, shotSec: { avg: 8, median: 8, min: 8, max: 8 }, cutsPerMinute: 0 });
  });

  it("rejects cuts that are unsorted or outside the video", () => {
    for (const cuts of [[5, 2], [0], [8], [-1], [2, 2]]) {
      expect(() => cutStats(cuts, 8)).toThrow("cuts must be increasing and inside the video");
    }
  });
});

async function file(name: string, text: string): Promise<string> {
  const f = path.join(await mkdtemp(path.join(os.tmpdir(), "vnd-an-")), name);
  await writeFile(f, text);
  return f;
}

describe("analyze commands", () => {
  it("analyze transcript prints the statistics", async () => {
    const f = await file("a.srt", "1\n00:00:00,000 --> 00:00:04,000\nHello there. Bye.\n");
    const io = memoryIo();
    expect(await main(["analyze", "transcript", f], io)).toBe(0);
    expect(JSON.parse(io.out.join("")).stats).toMatchObject({ cues: 1, sentences: 2 });
  });

  it("analyze cuts reads the duration from the file or the flag", async () => {
    const withDuration = await file("c.json", '{ "durationSec": 8, "cutsSec": [2, 5] }');
    const io = memoryIo();
    expect(await main(["analyze", "cuts", withDuration], io)).toBe(0);
    expect(JSON.parse(io.out.join("")).stats.count).toBe(2);
    const without = await file("d.json", '{ "cutsSec": [2, 5] }');
    const bad = memoryIo();
    expect(await main(["analyze", "cuts", without], bad)).toBe(2);
    expect(bad.err.join("")).toContain("durationSec");
    expect(await main(["analyze", "cuts", without, "--duration", "8"], memoryIo())).toBe(0);
  });

  it("a missing file exits 2", async () => {
    const io = memoryIo();
    expect(await main(["analyze", "transcript", path.join(os.tmpdir(), "vnd-none.srt")], io)).toBe(2);
    expect(io.err.join("")).toContain("not found");
  });
});
