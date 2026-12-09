import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { droppedFrames } from "../src/video/compare.js";
import { runCli } from "./helpers/cli.js";
import { ffmpegPath, makeFile } from "./helpers/ffmpeg.js";
import { memoryIo } from "./helpers/io.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-vcmp-"));
const run = runCli;

/** A square that moves right, then a second square that moves down: the picture is different at every moment. */
const motion = (dir: string, name: string, extra: string[] = [], colour = "0xF84B1F") =>
  makeFile(dir, name, [
    ...extra,
    "-f",
    "lavfi",
    "-i",
    "color=c=black:s=160x90:d=4:r=10",
    "-f",
    "lavfi",
    "-i",
    `color=c=${colour}:s=24x24:d=4:r=10`,
    "-filter_complex",
    "[0][1]overlay=x='t*30':y='10+t*15'",
    "-pix_fmt",
    "yuv420p",
  ]);

describe("compare video usage", () => {
  it("needs both videos", async () => {
    const r = await run(["compare", "video", "--reference", "a.mp4"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("give --reference <video> and --output <video>");
  });
});

describe.skipIf(!ffmpegPath)("compare video", () => {
  it("scores a video against itself as the same, with no timing offset", async () => {
    const dir = await tmp();
    const a = motion(dir, "a.mp4");
    const r = JSON.parse((await run(["compare", "video", "--reference", a, "--output", a])).out);
    expect(r.score).toBeGreaterThan(0.97);
    expect(r.offsetSec).toBe(0);
  });

  it("finds that a recreation starts half a second early and says so", async () => {
    const dir = await tmp();
    const a = motion(dir, "a.mp4");
    // the same picture shown from 0.5 s on: the output reaches every moment half a second sooner
    const early = makeFile(dir, "early.mp4", ["-ss", "0.5", "-i", a, "-pix_fmt", "yuv420p"]);
    const r = await run(["compare", "video", "--reference", a, "--output", early, "--format", "text"]);
    expect(r.out).toContain("0.5 s early");
    expect(
      JSON.parse((await run(["compare", "video", "--reference", a, "--output", early])).out).offsetSec,
    ).toBeCloseTo(-0.5, 5);
  });

  it("scores a different picture lower and names the frames that differ most, with a side-by-side picture", async () => {
    const dir = await tmp();
    const a = motion(dir, "a.mp4");
    const other = motion(dir, "b.mp4", [], "0x2060F0");
    const same = JSON.parse((await run(["compare", "video", "--reference", a, "--output", a])).out);
    const out = path.join(dir, "o");
    const r = JSON.parse(
      (await run(["compare", "video", "--reference", a, "--output", other, "--out", out, "--worst", "3"])).out,
    );
    expect(r.score).toBeLessThan(same.score);
    expect(r.worst).toHaveLength(3);
    expect((await readFile(r.sheet)).subarray(1, 4).toString()).toBe("PNG");
    expect(JSON.parse(await readFile(path.join(out, "compare.json"), "utf8")).frames.length).toBeGreaterThan(30);
  });
});

describe("droppedFrames", () => {
  const solid = (v: number): Uint8Array => new Uint8Array(12 * 12 * 3).fill(v);
  const clip = (values: number[]) => ({
    width: 12,
    height: 12,
    fps: 30,
    count: values.length,
    startSec: 0,
    data: values.map(solid),
    timeOf: (i: number) => i / 30,
  });
  const ref = clip([100, 100, 100, 100, 100, 100]);

  it("finds one frame of the output that drops out while the rest tracks the reference", () => {
    expect(droppedFrames(ref, clip([100, 100, 100, 240, 100, 100]))).toEqual([0.1]);
  });

  it("does not report a frame the reference also has, or an output that is far off anyway", () => {
    expect(droppedFrames(clip([100, 100, 100, 240, 100, 100]), clip([100, 100, 100, 240, 100, 100]))).toEqual([]);
    expect(droppedFrames(ref, clip([200, 40, 220, 30, 210, 60]))).toEqual([]);
  });

  it("allows for an output that runs late", () => {
    expect(droppedFrames(ref, clip([100, 100, 100, 100, 240, 100, 100]), 1)).toEqual([0.1]);
  });
});

describe.skipIf(!ffmpegPath)("compare video drops with different frame rates", () => {
  it("finds the frame that drops out of a 60 fps output, against a 30 fps reference", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-cf-"));
    const src = (rate: number) => `testsrc2=s=160x90:d=2:r=${rate}`;
    const a = makeFile(dir, "a.mp4", ["-f", "lavfi", "-i", src(30), "-pix_fmt", "yuv420p"]);
    const b = makeFile(dir, "b.mp4", [
      "-f",
      "lavfi",
      "-i",
      `${src(60)},drawbox=enable='between(t,1.0,1.01)':x=0:y=0:w=160:h=90:color=white:t=fill`,
      "-pix_fmt",
      "yuv420p",
    ]);
    const io = memoryIo({ env: process.env });
    const code = await main(["compare", "video", "--reference", a, "--output", b], io);
    expect(code).toBe(0);
    const r = JSON.parse(io.out.join(""));
    expect(r.dropped).toHaveLength(1);
    expect(Math.abs(r.dropped[0] - 1.0)).toBeLessThan(0.05);
  });
});

describe.skipIf(!ffmpegPath)("compare video advice", () => {
  it("says which way a moved shape is off, with the time", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-ca-"));
    const clip = (x: number) =>
      makeFile(dir, `s${x}.mp4`, [
        "-f",
        "lavfi",
        "-i",
        `color=c=0x12120F:s=160x90:d=2:r=10,drawbox=x=${x}:y=30:w=30:h=30:color=0xF84B1F:t=fill`,
        "-pix_fmt",
        "yuv420p",
      ]);
    const io = memoryIo({ env: process.env });
    const code = await main(["compare", "video", "--reference", clip(30), "--output", clip(90)], io);
    expect(code).toBe(0);
    const r = JSON.parse(io.out.join(""));
    expect(r.advice.length).toBeGreaterThan(0);
    expect(r.advice[0].lines.join(" ")).toContain("too far right");
  });
});

describe.skipIf(!ffmpegPath)("compare video --retime", () => {
  it("lines a clip up with the reference and gives speed points", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-rt-"));
    const mk = (name: string) =>
      makeFile(dir, name, ["-f", "lavfi", "-i", "testsrc2=s=96x54:d=3:r=15", "-pix_fmt", "yuv420p"]);
    const io = memoryIo({ env: process.env });
    const code = await main(["compare", "video", "--reference", mk("a.mp4"), "--output", mk("b.mp4"), "--retime"], io);
    expect(code).toBe(0);
    const r = JSON.parse(io.out.join(""));
    expect(r.retime.points.length).toBeGreaterThan(3);
    expect(r.retime.points[1].speed).toBeGreaterThan(0.5);
    expect(r.retime.points[1].speed).toBeLessThan(1.6);
  });
});
