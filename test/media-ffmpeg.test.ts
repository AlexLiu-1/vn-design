import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { imageSize, regionAverage, runFfmpeg, samplePixel, ToolMissingError, toHex } from "../src/media/ffmpeg.js";
import { ffmpegPath, makeImage, realIo } from "./helpers/ffmpeg.js";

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

  it("works on a file whose name has spaces and CJK", async () => {
    const img = makeImage(await tmp(), `a b ${String.fromCharCode(0x53c2, 0x8003)} [1].png`, "color=c=0x112233:s=8x8");
    expect(toHex(await samplePixel(img, 1, 1, realIo))).toBe("#112233");
  });
});
