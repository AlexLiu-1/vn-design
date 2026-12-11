import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { imageSize, samplePixel, toHex } from "../src/media/ffmpeg.js";
import { ffmpegPath, makeImage, realIo } from "./helpers/ffmpeg.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-sh-"));
const run = async (args: string[], env: NodeJS.ProcessEnv = process.env) => {
  const io = memoryIo({ env });
  const code = await main(args, io);
  return { code, out: io.out.join(""), err: io.err.join("") };
};

/** A folder with frames of 64x32 in the given colors, named in the order of the list. */
async function frames(names: [string, string][]): Promise<string> {
  const dir = await tmp();
  for (const [name, color] of names) makeImage(dir, name, `color=c=${color}:s=64x32`);
  return dir;
}

describe.skipIf(!ffmpegPath)("analyze sheet", () => {
  it("builds a sheet from a folder of frames", async () => {
    const dir = await frames([
      ["a.png", "red"],
      ["b.png", "blue"],
      ["c.png", "green"],
      ["d.png", "yellow"],
    ]);
    const out = path.join(await tmp(), "sheet.png");
    const r = await run(["analyze", "sheet", dir, "--out", out, "--columns", "2", "--tile-width", "32"]);
    expect(r.code).toBe(0);
    // 2 columns of 32 px, 2 rows of 16 px
    expect(await imageSize(out, realIo)).toEqual({ width: 64, height: 32 });
  });

  it("sorts the frames by name", async () => {
    const dir = await frames([
      ["b.png", "blue"],
      ["a.png", "red"],
    ]);
    const out = path.join(await tmp(), "sheet.png");
    await run(["analyze", "sheet", dir, "--out", out, "--columns", "2", "--tile-width", "32"]);
    expect(toHex(await samplePixel(out, 2, 2, realIo))).toBe("#FF0000");
    expect(toHex(await samplePixel(out, 40, 2, realIo))).toBe("#0000FF");
  });

  it("pads the last row so the sheet is always columns wide", async () => {
    const dir = await frames([
      ["a.png", "red"],
      ["b.png", "blue"],
      ["c.png", "green"],
    ]);
    const out = path.join(await tmp(), "sheet.png");
    await run(["analyze", "sheet", dir, "--out", out, "--columns", "2", "--tile-width", "32"]);
    expect(await imageSize(out, realIo)).toEqual({ width: 64, height: 32 });
  });

  it("refuses more than 36 frames", async () => {
    const dir = await tmp();
    makeImage(dir, "f0.png", "color=c=red:s=8x8");
    for (let i = 1; i < 37; i++)
      await copyFile(path.join(dir, "f0.png"), path.join(dir, `f${String(i).padStart(2, "0")}.png`));
    const r = await run(["analyze", "sheet", dir, "--out", path.join(await tmp(), "s.png")]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("at most 36 frames, got 37");
  });

  it("a folder without pictures exits 2", async () => {
    const r = await run(["analyze", "sheet", await tmp(), "--out", path.join(await tmp(), "s.png")]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("no pictures");
  });

  it("needs --out", async () => {
    const r = await run(["analyze", "sheet", await tmp()]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("--out");
  });
});

describe.skipIf(!ffmpegPath)("analyze board", () => {
  it("uses the style board folder of the pack and writes board.png next to the pictures", async () => {
    const dir = await makePack();
    const board = path.join(dir, "00-style-board");
    await mkdir(board, { recursive: true });
    makeImage(board, "one.png", "color=c=red:s=64x32");
    makeImage(board, "two.png", "color=c=blue:s=64x32");
    const r = await run(["analyze", "board", dir, "--columns", "2"]);
    expect(r.code).toBe(0);
    expect((await imageSize(path.join(board, "board.png"), realIo)).width).toBe(2 * 320);
    // running it again does not put the old board into the new one
    const again = await run(["analyze", "board", dir, "--columns", "2"]);
    expect(JSON.parse(again.out).frames).toBe(2);
  });

  it("a pack without pictures in the board folder exits 2", async () => {
    const dir = await makePack();
    const r = await run(["analyze", "board", dir]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("00-style-board");
  });
});

describe.skipIf(!ffmpegPath)("without ffmpeg on the PATH", () => {
  it("analyze sheet exits 2 with the install hint", async () => {
    const dir = await frames([["a.png", "red"]]);
    const r = await run(["analyze", "sheet", dir, "--out", path.join(dir, "s.png")], {});
    expect(r.code).toBe(2);
    expect(r.err).toContain("ffmpeg not found on PATH");
  });

  it("analyze board exits 2 with the install hint", async () => {
    const dir = await makePack();
    const board = path.join(dir, "00-style-board");
    await mkdir(board, { recursive: true });
    makeImage(board, "one.png", "color=c=red:s=64x32");
    const r = await run(["analyze", "board", dir], {});
    expect(r.code).toBe(2);
    expect(r.err).toContain("ffmpeg not found on PATH");
  });
});
