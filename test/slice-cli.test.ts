import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

const stamp = (s: number) => `00:00:${String(s).padStart(2, "0")},000`;
// 10 sentences of 6 s: 0-6 ... 54-60 (the last ends at 00:00:59 to stay inside the format)
const transcript = Array.from(
  { length: 10 },
  (_, i) => `${i + 1}\n${stamp(i * 6)} --> ${stamp(Math.min(i * 6 + 6, 59))}\nLine ${i + 1}.\n`,
).join("\n");

async function setup(): Promise<{ dir: string; srt: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-slice-"));
  const srt = path.join(dir, "t.srt");
  await writeFile(srt, transcript);
  return { dir, srt };
}

const check = (selection: string, srt: string) => [
  "slice",
  "check",
  "--selection",
  selection,
  "--transcript",
  srt,
  "--min-sec",
  "10",
  "--max-sec",
  "30",
];

describe("slice commands", () => {
  it("slice candidates writes the file and prints a summary", async () => {
    const { dir, srt } = await setup();
    const out = path.join(dir, "cands.json");
    const io = memoryIo();
    const args = ["slice", "candidates", "--transcript", srt, "--min-sec", "10", "--max-sec", "30", "--out", out];
    expect(await main(args, io)).toBe(0);
    const summary = JSON.parse(io.out.join(""));
    expect(summary).toMatchObject({ wrote: out, sentences: 10 });
    expect(summary.candidates).toBeGreaterThan(0);
    const file = JSON.parse(await readFile(out, "utf8"));
    expect(file.format).toBe("vn-design.candidates/1");
    expect(file).toMatchObject({ transcript: srt, minSec: 10, maxSec: 30 });
    expect(file.candidates[0].id).toBe("c1");
    // The candidates hold the text: the sentences are not repeated in the file.
    expect(file).not.toHaveProperty("sentences");
    expect(file.sentenceCount).toBe(10);
  });

  it("slice candidates without --out prints the whole file", async () => {
    const { srt } = await setup();
    const io = memoryIo();
    expect(await main(["slice", "candidates", "--transcript", srt, "--min-sec", "10", "--max-sec", "30"], io)).toBe(0);
    expect(JSON.parse(io.out.join("")).format).toBe("vn-design.candidates/1");
  });

  it("slice candidates needs its flags and a transcript that exists", async () => {
    const { srt, dir } = await setup();
    const a = memoryIo();
    expect(await main(["slice", "candidates", "--transcript", srt], a)).toBe(2);
    expect(a.err.join("")).toContain("--min-sec");
    const b = memoryIo();
    const missing = path.join(dir, "no.srt");
    expect(await main(["slice", "candidates", "--transcript", missing, "--min-sec", "1", "--max-sec", "9"], b)).toBe(2);
    expect(b.err.join("")).toContain("no.srt");
  });

  it("slice check exits 1 with problems and 0 when clean", async () => {
    const { dir, srt } = await setup();
    const good = path.join(dir, "good.json");
    const bad = path.join(dir, "bad.json");
    await writeFile(good, JSON.stringify({ clips: [{ id: "a", startSec: 0, endSec: 12, title: "T" }] }));
    await writeFile(bad, JSON.stringify({ clips: [{ id: "a", startSec: 0, endSec: 14, title: "T" }] }));
    const ok = memoryIo();
    expect(await main(check(good, srt), ok)).toBe(0);
    expect(JSON.parse(ok.out.join("")).problems).toEqual([]);
    const no = memoryIo();
    expect(await main(check(bad, srt), no)).toBe(1);
    expect(JSON.parse(no.out.join("")).problems[0].rule).toBe("slice.end_mid_sentence");
  });

  it("slice check rejects a selection file that is not {clips: [...]}", async () => {
    const { dir, srt } = await setup();
    const f = path.join(dir, "s.json");
    await writeFile(f, JSON.stringify({ clips: [{ id: "a" }] }));
    const io = memoryIo();
    expect(await main(check(f, srt), io)).toBe(2);
    expect(io.err.join("")).toContain("startSec");
  });

  it("slice captions --selection joins the captions of every clip on one timeline", async () => {
    const { dir, srt } = await setup();
    const sel = path.join(dir, "sel.json");
    await writeFile(
      sel,
      JSON.stringify({
        clips: [
          { id: "a", startSec: 0, endSec: 12, title: "A" },
          { id: "b", startSec: 18, endSec: 30, title: "B" },
        ],
      }),
    );
    const out = path.join(dir, "all.srt");
    const io = memoryIo();
    expect(await main(["slice", "captions", "--transcript", srt, "--selection", sel, "--out", out], io)).toBe(0);
    const text = await readFile(out, "utf8");
    expect(text).toContain("3\n00:00:12,000 --> 00:00:18,000\nLine 4.");
    expect(text).toContain("4\n00:00:18,000 --> 00:00:24,000\nLine 5.");
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, cues: 4 });
  });

  it("slice captions takes a range or a selection, not both and not neither", async () => {
    const { dir, srt } = await setup();
    const out = path.join(dir, "x.srt");
    const none = memoryIo();
    expect(await main(["slice", "captions", "--transcript", srt, "--out", out], none)).toBe(2);
    expect(none.err.join("")).toContain("--selection");
    const both = memoryIo();
    const args = [
      "slice",
      "captions",
      "--transcript",
      srt,
      "--start",
      "0",
      "--end",
      "5",
      "--selection",
      "s.json",
      "--out",
      out,
    ];
    expect(await main(args, both)).toBe(2);
  });

  it("slice captions writes an SRT that starts at 00:00:00", async () => {
    const { dir, srt } = await setup();
    const out = path.join(dir, "c.srt");
    const io = memoryIo();
    expect(
      await main(["slice", "captions", "--transcript", srt, "--start", "6", "--end", "18", "--out", out], io),
    ).toBe(0);
    const text = await readFile(out, "utf8");
    expect(text.startsWith("1\n00:00:00,000 --> 00:00:06,000\nLine 2.\n")).toBe(true);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, cues: 2 });
  });
});

describe("slice commands refuse input that holds nothing", () => {
  it("a file with no subtitle cues is a usage error, not an empty result", async () => {
    const { dir } = await setup();
    const notSrt = path.join(dir, "notes.srt");
    await writeFile(notSrt, "this is not a subtitle file\n");
    const sel = path.join(dir, "sel.json");
    await writeFile(sel, JSON.stringify({ clips: [{ id: "a", startSec: 0, endSec: 12, title: "T" }] }));
    for (const args of [
      ["slice", "candidates", "--transcript", notSrt, "--min-sec", "10", "--max-sec", "30"],
      ["slice", "check", "--selection", sel, "--transcript", notSrt, "--min-sec", "10", "--max-sec", "30"],
      ["slice", "captions", "--transcript", notSrt, "--start", "0", "--end", "5", "--out", path.join(dir, "o.srt")],
    ]) {
      const io = memoryIo();
      expect(await main(args, io), args.join(" ")).toBe(2);
      expect(io.err.join("")).toContain("no subtitle cues");
    }
  });

  it("slice captions fails, and writes nothing, when nothing is said inside the range", async () => {
    const { dir, srt } = await setup();
    const out = path.join(dir, "empty.srt");
    const io = memoryIo();
    expect(
      await main(["slice", "captions", "--transcript", srt, "--start", "200", "--end", "230", "--out", out], io),
    ).toBe(1);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ cues: 0 });
    await expect(readFile(out, "utf8")).rejects.toThrow();
  });

  it("--max-clips and --limit must be whole numbers", async () => {
    const { srt, dir } = await setup();
    const sel = path.join(dir, "sel.json");
    await writeFile(sel, JSON.stringify({ clips: [{ id: "a", startSec: 0, endSec: 12, title: "T" }] }));
    const a = memoryIo();
    expect(await main([...check(sel, srt), "--max-clips", "2.5"], a)).toBe(2);
    expect(a.err.join("")).toContain("--max-clips");
    const b = memoryIo();
    expect(
      await main(
        ["slice", "candidates", "--transcript", srt, "--min-sec", "10", "--max-sec", "30", "--limit", "3.5"],
        b,
      ),
    ).toBe(2);
    expect(b.err.join("")).toContain("--limit");
  });
});
