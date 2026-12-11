import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readFrames } from "../src/video/frames.js";
import { ffmpegPath, makeFile, realIo } from "./helpers/ffmpeg.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-vf-"));

describe.skipIf(!ffmpegPath)("readFrames", () => {
  it("returns every frame of a short clip as small rgb pictures with their times", async () => {
    const file = makeFile(await tmp(), "c.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=64x32:d=1:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    const frames = await readFrames(file, realIo, { width: 16 });
    expect(frames.width).toBe(16);
    expect(frames.height).toBe(8);
    expect(frames.count).toBe(10);
    expect(frames.fps).toBe(10);
    expect(frames.data[0]?.length).toBe(16 * 8 * 3);
    const px = frames.data[3] as Uint8Array;
    expect(px[0]).toBeGreaterThan(200);
    expect(px[1]).toBeLessThan(60);
    expect(frames.timeOf(3)).toBeCloseTo(0.3, 5);
  });

  it("reads a clip without colour tags as BT.709, so an exported orange stays orange", async () => {
    const file = makeFile(await tmp(), "u.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0xF84B1F:s=1280x720:d=0.3:r=10,scale=out_color_matrix=bt709:out_range=tv",
      "-pix_fmt",
      "yuv420p",
      "-bsf:v",
      "h264_metadata=matrix_coefficients=2:colour_primaries=2:transfer_characteristics=2",
    ]);
    const px = (await readFrames(file, realIo, { width: 8 })).data[1] as Uint8Array;
    expect(Math.abs((px[0] ?? 0) - 248)).toBeLessThan(6);
    expect(Math.abs((px[1] ?? 0) - 75)).toBeLessThan(6);
    expect(Math.abs((px[2] ?? 0) - 31)).toBeLessThan(6);
  });

  it("leaves a clip that is tagged BT.601 to its own tag", async () => {
    const file = makeFile(await tmp(), "t.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0xF84B1F:s=320x240:d=0.3:r=10,scale=out_color_matrix=bt601:out_range=tv",
      "-pix_fmt",
      "yuv420p",
      "-colorspace",
      "bt470bg",
    ]);
    const px = (await readFrames(file, realIo, { width: 8 })).data[1] as Uint8Array;
    expect(Math.abs((px[0] ?? 0) - 248)).toBeLessThan(6);
    expect(Math.abs((px[1] ?? 0) - 75)).toBeLessThan(6);
  });

  it("reads only the part asked for and keeps the clock of the whole file", async () => {
    const file = makeFile(await tmp(), "c.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=64x32:d=2:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    const frames = await readFrames(file, realIo, { width: 16, start: 0.5, duration: 0.5 });
    expect(frames.count).toBe(5);
    expect(frames.timeOf(0)).toBeCloseTo(0.5, 5);
  });
});
