import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { ffmpegPath, makeImage } from "./helpers/ffmpeg.js";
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

describe("without ffmpeg", () => {
  it("analyze colors and video exit 2 with the install hint", async () => {
    const video = await run(["analyze", "video", "x.mp4", "--out", "o"], {});
    expect(video.code).toBe(2);
    expect(video.err).toContain("ffmpeg not found on PATH");
    const colors = await run(["analyze", "colors", "x.png", "--at", "1,1"], {});
    expect(colors.code).toBe(2);
    expect(colors.err).toContain("ffmpeg not found on PATH");
  });
});
