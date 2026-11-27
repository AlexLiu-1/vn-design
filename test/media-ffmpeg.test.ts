import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import {
  imageSize,
  regionAverage,
  runFfmpeg,
  samplePixel,
  sceneChanges,
  ToolMissingError,
  toHex,
} from "../src/media/ffmpeg.js";
import { ffmpegPath, makeFile, makeImage, realIo } from "./helpers/ffmpeg.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-ff-"));

describe("without ffmpeg", () => {
  it("says what to install when ffmpeg is missing", async () => {
    const io = { env: {}, platform: "win32" as const, home: os.homedir() };
    await expect(runFfmpeg(["-version"], io)).rejects.toThrow(ToolMissingError);
    await expect(runFfmpeg(["-version"], io)).rejects.toThrow(
      "ffmpeg not found on PATH. Install it with: winget install Gyan.FFmpeg",
    );
    await expect(runFfmpeg(["-version"], { ...io, platform: "darwin" })).rejects.toThrow("brew install ffmpeg");
  });

  it("a missing tool is a usage error (exit 2)", () => {
    expect(new ToolMissingError("x")).toBeInstanceOf(UsageError);
  });
});

describe("toHex", () => {
  it("writes upper case #RRGGBB", () => {
    expect(toHex([238, 92, 18])).toBe("#EE5C12");
    expect(toHex([0, 0, 0])).toBe("#000000");
  });
});

describe.skipIf(!ffmpegPath)("with ffmpeg", () => {
  it("samples a pixel", async () => {
    const img = makeImage(await tmp(), "c.png", "color=c=0xEE5C12:s=16x16");
    expect(toHex(await samplePixel(img, 3, 3, realIo))).toBe("#EE5C12");
  });

  it("averages a region", async () => {
    const img = makeImage(await tmp(), "half.png", "color=c=red:s=8x8,pad=16:8:0:0:color=blue");
    expect(toHex(await regionAverage(img, { x: 0, y: 0, width: 8, height: 8 }, realIo))).toBe("#FF0000");
    expect(toHex(await regionAverage(img, { x: 8, y: 0, width: 8, height: 8 }, realIo))).toBe("#0000FF");
  });

  it("rejects a point outside the picture", async () => {
    const img = makeImage(await tmp(), "c.png", "color=c=red:s=16x16");
    await expect(samplePixel(img, 100, 3, realIo)).rejects.toThrow("point 100,3 is outside the 16x16 picture");
    await expect(regionAverage(img, { x: 10, y: 10, width: 10, height: 10 }, realIo)).rejects.toThrow(
      "region 10,10,10,10 is outside the 16x16 picture",
    );
  });

  it("reads the size of a picture", async () => {
    const img = makeImage(await tmp(), "s.png", "color=c=red:s=24x12");
    expect(await imageSize(img, realIo)).toEqual({ width: 24, height: 12 });
  });

  it("finds no scene change in a still video and one change in a video that switches color", async () => {
    const dir = await tmp();
    const still = makeFile(dir, "still.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x64:d=2:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    expect((await sceneChanges(still, 0.0005, realIo)).timesSec).toEqual([]);
    const switching = makeFile(dir, "switch.mp4", [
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
    const { timesSec } = await sceneChanges(switching, 0.0005, realIo);
    expect(timesSec).toHaveLength(1);
    expect(timesSec[0]).toBeGreaterThan(0.8);
    expect(timesSec[0]).toBeLessThan(1.2);
  });

  it("works on a file whose name has spaces and CJK", async () => {
    const img = makeImage(await tmp(), `a b ${String.fromCharCode(0x53c2, 0x8003)} [1].png`, "color=c=0x112233:s=8x8");
    expect(toHex(await samplePixel(img, 1, 1, realIo))).toBe("#112233");
  });
});
