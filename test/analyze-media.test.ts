import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { ffmpegPath, makeFile, makeImage } from "./helpers/ffmpeg.js";
import { memoryIo } from "./helpers/io.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-am-"));
/** The command line with the real PATH, so that ffmpeg is found. */
const run = async (args: string[], env: NodeJS.ProcessEnv = process.env) => {
  const io = memoryIo({ env });
  const code = await main(args, io);
  return { code, out: io.out.join(""), err: io.err.join("") };
};

describe.skipIf(!ffmpegPath)("analyze colors", () => {
  it("samples points and regions", async () => {
    const img = makeImage(await tmp(), "half.png", "color=c=red:s=8x8,pad=16:8:0:0:color=blue");
    const r = await run(["analyze", "colors", img, "--at", "1,1", "--at", "12,4", "--region", "8,0,8,8"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).colors).toEqual([
      { at: [1, 1], hex: "#FF0000" },
      { at: [12, 4], hex: "#0000FF" },
      { region: [8, 0, 8, 8], hex: "#0000FF" },
    ]);
  });

  it("needs a point or a region", async () => {
    const img = makeImage(await tmp(), "c.png", "color=c=red:s=8x8");
    const r = await run(["analyze", "colors", img]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("give at least one --at or --region");
  });

  it("rejects a point outside the picture and a badly written point", async () => {
    const img = makeImage(await tmp(), "c.png", "color=c=red:s=8x8");
    expect((await run(["analyze", "colors", img, "--at", "50,1"])).code).toBe(2);
    const bad = await run(["analyze", "colors", img, "--at", "a,b"]);
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("--at must look like x,y");
  });
});

describe.skipIf(!ffmpegPath)("analyze motion", () => {
  it("says a still video is still", async () => {
    const still = makeFile(await tmp(), "still.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x64:d=2:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    const r = await run(["analyze", "motion", still]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).motion).toEqual({ changedFrames: 0, firstChangeSec: null, still: true });
  });

  it("finds when a video changes", async () => {
    const dir = await tmp();
    const video = makeFile(dir, "switch.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x64:d=1:r=10",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=64x64:d=1:r=10",
      "-filter_complex",
      "[0][1]concat=n=2:v=1:a=0",
      "-pix_fmt",
      "yuv420p",
    ]);
    const { motion } = JSON.parse((await run(["analyze", "motion", video])).out);
    expect(motion.still).toBe(false);
    expect(motion.changedFrames).toBe(1);
    expect(motion.firstChangeSec).toBeGreaterThan(0.8);
  });

  it("rejects a threshold that is not a number between 0 and 1", async () => {
    const still = makeFile(await tmp(), "still.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x64:d=1:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    const r = await run(["analyze", "motion", still, "--threshold", "2"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("--threshold must be a number from 0 to 1");
  });
});

describe("without ffmpeg", () => {
  it("analyze motion and colors exit 2 with the install hint", async () => {
    const motion = await run(["analyze", "motion", "x.mp4"], {});
    expect(motion.code).toBe(2);
    expect(motion.err).toContain("ffmpeg not found on PATH");
    const colors = await run(["analyze", "colors", "x.png", "--at", "1,1"], {});
    expect(colors.code).toBe(2);
    expect(colors.err).toContain("ffmpeg not found on PATH");
  });
});
