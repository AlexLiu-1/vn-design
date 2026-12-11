import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

const script = "# Intro\nHello there. Welcome.\n\n# Next\nMore to say, then stop.\n";
// the file `analyze timing --out` writes
const timing = {
  method: "measured",
  vo_end: 9,
  sentences: [
    { text: "Hello there.", start: 0, end: 2, pauses: [] },
    { text: "Welcome.", start: 2.4, end: 4, pauses: [] },
    { text: "More to say, then stop.", start: 4.6, end: 9, pauses: [] },
  ],
  unmatched: [],
};

async function setup(withTiming = true) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-explain-"));
  const scriptFile = path.join(dir, "script.md");
  const timingFile = path.join(dir, "timing.json");
  await writeFile(scriptFile, script);
  if (withTiming) await writeFile(timingFile, JSON.stringify(timing));
  return { dir, scriptFile, timingFile };
}

describe("explain commands", () => {
  it("explain sentences lists the sentences in reading order, ready for analyze timing", async () => {
    const { dir, scriptFile } = await setup(false);
    const out = path.join(dir, "narration.json");
    const io = memoryIo();
    expect(await main(["explain", "sentences", "--script", scriptFile, "--out", out], io)).toBe(0);
    expect(JSON.parse(await readFile(out, "utf8"))).toEqual({
      narration: ["Hello there.", "Welcome.", "More to say, then stop."],
    });
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, pages: 2, sentences: 3 });
  });

  it("explain pages writes pages.json and prints a summary", async () => {
    const { dir, scriptFile, timingFile } = await setup();
    const out = path.join(dir, "pages.json");
    const io = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile, "--timing", timingFile, "--out", out], io)).toBe(0);
    const file = JSON.parse(await readFile(out, "utf8"));
    expect(file.format).toBe("vn-design.pages/1");
    expect(file.pages.map((p: { startSec: number; endSec: number }) => [p.startSec, p.endSec])).toEqual([
      [0, 4.6],
      [4.6, 9.5],
    ]);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, pages: 2, durationSec: 9.5 });
  });

  it("reads the file analyze timing really writes: sentences, then timing, then pages and captions", async () => {
    const { dir, scriptFile } = await setup(false);
    const narration = path.join(dir, "narration.json");
    const silences = path.join(dir, "silences.json");
    const timingOut = path.join(dir, "timing.out.json");
    await writeFile(silences, JSON.stringify({ silence: [] }));
    expect(await main(["explain", "sentences", "--script", scriptFile, "--out", narration], memoryIo())).toBe(0);
    const analyzed = ["analyze", "timing", "--narration", narration, "--silences", silences];
    expect(await main([...analyzed, "--vo-end", "9", "--out", timingOut], memoryIo())).toBe(0);

    const pagesOut = path.join(dir, "pages.json");
    expect(
      await main(["explain", "pages", "--script", scriptFile, "--timing", timingOut, "--out", pagesOut], memoryIo()),
    ).toBe(0);
    const pages = JSON.parse(await readFile(pagesOut, "utf8")).pages as { startSec: number; endSec: number }[];
    expect(pages).toHaveLength(2);
    expect(pages[0]?.startSec).toBe(0);
    expect(pages[0]?.endSec).toBe(pages[1]?.startSec);
    expect(pages[1]?.endSec).toBe(9.5);

    const srt = path.join(dir, "captions.srt");
    expect(await main(["explain", "captions", "--timing", timingOut, "--out", srt], memoryIo())).toBe(0);
    expect(await readFile(srt, "utf8")).toContain("Welcome.");
  });

  it("explain pages takes --tail-sec", async () => {
    const { dir, scriptFile, timingFile } = await setup();
    const out = path.join(dir, "pages.json");
    expect(
      await main(
        ["explain", "pages", "--script", scriptFile, "--timing", timingFile, "--tail-sec", "2", "--out", out],
        memoryIo(),
      ),
    ).toBe(0);
    expect(JSON.parse(await readFile(out, "utf8")).pages[1].endSec).toBe(11);
  });

  it("explain pages exits 2 when the script file is missing and names the path", async () => {
    const { dir, timingFile } = await setup();
    const missing = path.join(dir, "nope.md");
    const io = memoryIo();
    expect(await main(["explain", "pages", "--script", missing, "--timing", timingFile], io)).toBe(2);
    expect(io.err.join("")).toContain("nope.md");
  });

  it("explain pages exits 2 when the sentence counts differ", async () => {
    const { dir, scriptFile } = await setup();
    const short = path.join(dir, "short.json");
    await writeFile(short, JSON.stringify({ ...timing, sentences: timing.sentences.slice(0, 2) }));
    const io = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile, "--timing", short], io)).toBe(2);
    expect(io.err.join("")).toContain("3 sentences but the timing has 2");
  });

  it("explain pages needs both files and refuses a bad tail", async () => {
    const { scriptFile, timingFile } = await setup();
    const a = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile], a)).toBe(2);
    expect(a.err.join("")).toContain("--timing");
    const b = memoryIo();
    expect(
      await main(["explain", "pages", "--script", scriptFile, "--timing", timingFile, "--tail-sec", "-1"], b),
    ).toBe(2);
    expect(b.err.join("")).toContain("--tail-sec");
  });

  it("explain pages --each-sec makes pages of the same length from the script alone, headings may stand alone", async () => {
    const { dir } = await setup(false);
    const cards = path.join(dir, "cards.md");
    await writeFile(cards, "# One\n\n# Two\nA small line.\n\n# Three\n");
    const out = path.join(dir, "cards.json");
    const io = memoryIo();
    expect(await main(["explain", "pages", "--script", cards, "--each-sec", "4", "--out", out], io)).toBe(0);
    const file = JSON.parse(await readFile(out, "utf8"));
    expect(file.format).toBe("vn-design.pages/1");
    expect(file.pages.map((p: { startSec: number; endSec: number }) => [p.startSec, p.endSec])).toEqual([
      [0, 4],
      [4, 8],
      [8, 12],
    ]);
    expect(file.pages[1].text).toBe("A small line.");
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, pages: 3, durationSec: 12 });
  });

  it("explain pages takes a timing or --each-sec, not both and not neither, and --tail-sec only with a timing", async () => {
    const { scriptFile, timingFile } = await setup();
    const both = memoryIo();
    expect(
      await main(["explain", "pages", "--script", scriptFile, "--timing", timingFile, "--each-sec", "3"], both),
    ).toBe(2);
    expect(both.err.join("")).toContain("--each-sec");
    const none = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile], none)).toBe(2);
    expect(none.err.join("")).toContain("--each-sec");
    const tail = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile, "--each-sec", "3", "--tail-sec", "1"], tail)).toBe(
      2,
    );
    expect(tail.err.join("")).toContain("--tail-sec");
    const bad = memoryIo();
    expect(await main(["explain", "pages", "--script", scriptFile, "--each-sec", "0"], bad)).toBe(2);
    expect(bad.err.join("")).toContain("--each-sec");
  });

  it("explain captions writes an SRT", async () => {
    const { dir, timingFile } = await setup();
    const out = path.join(dir, "captions.srt");
    const io = memoryIo();
    expect(await main(["explain", "captions", "--timing", timingFile, "--out", out], io)).toBe(0);
    const text = await readFile(out, "utf8");
    expect(text.startsWith("1\n00:00:00,000 --> 00:00:02,000\nHello there.\n")).toBe(true);
    expect(text).toContain("3\n00:00:04,600 --> 00:00:09,000\nMore to say, then stop.");
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, cues: 3 });
  });

  it("explain captions takes --max-chars", async () => {
    const { dir, timingFile } = await setup();
    const out = path.join(dir, "c.srt");
    expect(
      await main(["explain", "captions", "--timing", timingFile, "--out", out, "--max-chars", "12"], memoryIo()),
    ).toBe(0);
    expect((await readFile(out, "utf8")).split("\n\n").length).toBeGreaterThan(3);
  });

  it("explain captions needs the text of every sentence", async () => {
    const { dir } = await setup();
    const noText = path.join(dir, "notext.json");
    await writeFile(noText, JSON.stringify({ sentences: [{ start: 0, end: 2 }] }));
    const io = memoryIo();
    expect(await main(["explain", "captions", "--timing", noText, "--out", path.join(dir, "c.srt")], io)).toBe(2);
    expect(io.err.join("")).toContain("text");
  });

  it("a timing file that is not a timing file is a usage error", async () => {
    const { dir } = await setup();
    const bad = path.join(dir, "bad.json");
    await writeFile(bad, JSON.stringify({ sentences: [{ text: "x" }] }));
    const io = memoryIo();
    expect(await main(["explain", "captions", "--timing", bad, "--out", path.join(dir, "c.srt")], io)).toBe(2);
    expect(io.err.join("")).toContain("start");
  });
});
