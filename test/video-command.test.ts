import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { analysisMarkdown, estimateTokens, MAX_ROWS, type VideoAnalysis, withAdvice } from "../src/video/report.js";
import { runCli } from "./helpers/cli.js";
import { ffmpegPath, makeFile } from "./helpers/ffmpeg.js";
import { makeXfade } from "./helpers/video.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-vc-"));
const run = runCli;

describe("analyze video usage", () => {
  it("needs an output folder", async () => {
    const r = await run(["analyze", "video", "x.mp4"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("give --out");
  });
});

describe.skipIf(!ffmpegPath)("analyze video", () => {
  it("writes a small entry file and the data, and prints only a summary", async () => {
    const dir = await tmp();
    const file = makeXfade(dir, "w.mp4", "wipeleft");
    const out = path.join(dir, "a");
    const r = await run(["analyze", "video", file, "--out", out, "--format", "text"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 boundaries");
    expect(r.out).toContain("analysis.md");
    expect(r.out.split("\n").length).toBeLessThan(6);
    const md = await readFile(path.join(out, "analysis.md"), "utf8");
    expect(md).toContain("wipe left");
    expect(md).toContain("set_transition wipe-left");
    const json = JSON.parse(await readFile(path.join(out, "analysis.json"), "utf8"));
    expect(json.boundaries[0]).toMatchObject({ kind: "wipe", direction: "left", vn: { type: "wipe-left" } });
  });
  it("draws a wipe that no preset covers as a cover SVG and points the table at it", async () => {
    const dir = await tmp();
    const file = makeXfade(dir, "d.mp4", "wipetl");
    const out = path.join(dir, "d");
    await mkdir(path.join(out, "transitions"), { recursive: true });
    await writeFile(path.join(out, "transitions", "9.svg"), "<svg/>");
    await mkdir(path.join(out, "sections"), { recursive: true });
    await writeFile(path.join(out, "sections", "9.md"), "old");
    const r = await run(["analyze", "video", file, "--out", out, "--format", "text"]);
    expect(r.code).toBe(0);
    // a cover left by an earlier analysis of another video is gone
    await expect(stat(path.join(out, "transitions", "9.svg"))).rejects.toThrow();
    await expect(stat(path.join(out, "sections", "9.md"))).rejects.toThrow();
    const json = JSON.parse(await readFile(path.join(out, "analysis.json"), "utf8"));
    const b = json.boundaries[0];
    expect(b.kind).toBe("wipe");
    expect(b.shape).toMatchObject({ form: "sweep" });
    expect(b.vn).toMatchObject({ support: "unsupported", file: "transitions/1.svg" });
    const svg = await readFile(path.join(out, "transitions", "1.svg"), "utf8");
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 160 90"/);
    const md = await readFile(path.join(out, "analysis.md"), "utf8");
    expect(md).toContain("add_svg transitions/1.svg");
  });
});

describe("analysisMarkdown", () => {
  const base: VideoAnalysis = {
    file: "v.mp4",
    durationSec: 30,
    fps: 30,
    width: 720,
    height: 1280,
    analysedWidth: 96,
    boundaries: [],
    sections: [],
  };

  it("stays small and says how many boundaries it left out", () => {
    const many = withAdvice(
      Array.from({ length: 200 }, (_, i) => ({
        kind: "cut" as const,
        startFrame: i,
        endFrame: i,
        startSec: i / 30,
        endSec: i / 30,
        durationSec: 0,
        strength: 0.5,
      })),
    );
    const md = analysisMarkdown({ ...base, boundaries: many });
    expect(md.split("\n").filter((l) => l.startsWith("| ")).length).toBe(MAX_ROWS + 1);
    expect(md).toContain("140 more in analysis.json");
    expect(estimateTokens(md)).toBeLessThan(2000);
  });

  it("says how big each section file is, so that the reader knows what is worth opening", () => {
    const md = analysisMarkdown({
      ...base,
      sections: [
        {
          index: 1,
          startSec: 0,
          endSec: 3,
          events: [],
          tones: [],
          sequences: [],
          statics: [],
          keyFrames: [],
          layer: null,
          camera: null,
        },
      ] as unknown as VideoAnalysis["sections"],
    });
    expect(md).toContain("| section | from | to | events | file | ~tokens |");
    expect(md).toMatch(/\| 1 \| 0 \| 3 \| 0 \| sections\/1\.md \| \d+ \|/);
  });

  it("marks a weak reading with its fit", () => {
    const md = analysisMarkdown({
      ...base,
      boundaries: withAdvice([
        {
          kind: "wipe",
          direction: "left",
          fit: 0.46,
          startFrame: 3,
          endFrame: 8,
          startSec: 1,
          endSec: 1.2,
          durationSec: 0.2,
          strength: 0.3,
        },
      ]),
    });
    expect(md).toContain("wipe left (fit 0.46)");
  });

  it("lists the readings the frames did not settle, each with the command that shows it frame by frame", () => {
    const at = (startSec: number, extra: object) => ({
      kind: "cut" as const,
      startFrame: 0,
      endFrame: 0,
      startSec,
      endSec: startSec,
      durationSec: 0,
      strength: 0.3,
      ...extra,
    });
    const boundaries = withAdvice([
      at(1, {}),
      at(2.5, { note: "the picture keeps changing after the cut" }),
      at(4, { kind: "uncertain" }),
    ]);
    expect(boundaries.map((b) => b.confidence)).toEqual(["high", "low", "low"]);
    const md = analysisMarkdown({ ...base, boundaries });
    expect(md).toContain("Look at these before you build");
    expect(md).toContain("`vn-design analyze range v.mp4 --start 2.30 --end 2.70 --every-frame --out <work>`");
    expect(md).not.toContain("--start 0.80");
    expect(withAdvice([at(1, { kind: "mask" })])[0]).toMatchObject({ confidence: "low", source: "inferred" });
  });
});

describe.skipIf(!ffmpegPath)("analyze video on a part", () => {
  it("--start and --end look at that part only, with times of the whole file", async () => {
    const dir = await tmp();
    const file = makeXfade(dir, "w.mp4", "wipeleft");
    const part = await run(["analyze", "video", file, "--out", path.join(dir, "p"), "--start", "0.5", "--end", "1.5"]);
    expect(JSON.parse(await readFile(path.join(dir, "p", "analysis.json"), "utf8")).boundaries[0]).toMatchObject({
      kind: "wipe",
    });
    expect(part.code).toBe(0);
    const before = await run(["analyze", "video", file, "--out", path.join(dir, "q"), "--start", "0", "--end", "0.8"]);
    expect(JSON.parse(before.out).boundaries).toBe(0);
    expect(
      (await run(["analyze", "video", file, "--out", path.join(dir, "r"), "--start", "2", "--end", "1"])).code,
    ).toBe(2);
  });
});

describe.skipIf(!ffmpegPath)("analyze video sections", () => {
  it("writes a file per stretch between boundaries, with the events and key frames in it", async () => {
    const dir = await tmp();
    const file = makeXfade(dir, "w.mp4", "wipeleft");
    const out = path.join(dir, "a");
    await run(["analyze", "video", file, "--out", out]);
    const json = JSON.parse(await readFile(path.join(out, "analysis.json"), "utf8"));
    expect(json.sections.map((s: { index: number }) => s.index)).toEqual([1, 2]);
    expect(json.sections[0].startSec).toBe(0);
    expect(json.sections[1].endSec).toBeGreaterThan(2.9);
    const md = await readFile(path.join(out, "sections", "1.md"), "utf8");
    expect(md).toContain("# Section 1");
    expect(md).toContain("Key frames (s):");
    expect(await readFile(path.join(out, "analysis.md"), "utf8")).toContain("sections/2.md");
  });
});

describe.skipIf(!ffmpegPath)("analyze video on a letterboxed clip", () => {
  it("reports the bars and measures inside them", async () => {
    const dir = await tmp();
    // a wipe clip with a 10 percent black bar above and below
    const file = makeFile(dir, "lb.mp4", [
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=160x90:d=2:r=30",
      "-vf",
      "drawbox=x=0:y=0:w=160:h=9:color=black:t=fill,drawbox=x=0:y=81:w=160:h=9:color=black:t=fill",
      "-pix_fmt",
      "yuv420p",
    ]);
    const out = path.join(dir, "lb");
    const r = await run(["analyze", "video", file, "--out", out, "--format", "text"]);
    expect(r.code).toBe(0);
    const json = JSON.parse(await readFile(path.join(out, "analysis.json"), "utf8"));
    expect(json.layout.border.top).toBeGreaterThan(0.05);
    expect(json.layout.border.bottom).toBeGreaterThan(0.05);
    const md = await readFile(path.join(out, "analysis.md"), "utf8");
    expect(md).toContain("Bars that never change");
  });
});
