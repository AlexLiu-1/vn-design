import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { ffmpegPath, makeImage } from "./helpers/ffmpeg.js";
import { memoryIo } from "./helpers/io.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-cmp-"));
const run = async (args: string[]) => {
  const io = memoryIo({ env: process.env });
  const code = await main(args, io);
  return { code, out: io.out.join(""), err: io.err.join("") };
};
const compare = (refs: string[], outs: string[], extra: string[] = []) => [
  "compare",
  "--reference",
  ...refs,
  "--output",
  ...outs,
  ...extra,
];

// ffmpeg starts slowly when the whole suite runs at once, so a rare failure is retried.
describe.skipIf(!ffmpegPath)("compare", { retry: 2 }, () => {
  it("identical pictures pass every check", async () => {
    const dir = await tmp();
    const a = makeImage(dir, "a.png", "testsrc2=s=128x128");
    const r = await run(compare([a], [a], ["--accent", "#FF0000", "--region", "0,0,64,64"]));
    expect(r.code).toBe(0);
    const [pair] = JSON.parse(r.out).pairs;
    expect(pair.brightness.ok).toBe(true);
    expect(pair.detail.ok).toBe(true);
    expect(pair.accent.ok).toBe(true);
    expect(pair.regionHeight.ok).toBe(true);
  });

  it("a darker output fails brightness and exits 1", async () => {
    const dir = await tmp();
    const ref = makeImage(dir, "ref.png", "color=c=0xC0C0C0:s=64x64");
    const out = makeImage(dir, "out.png", "color=c=0x202020:s=64x64");
    const r = await run(compare([ref], [out]));
    expect(r.code).toBe(1);
    const [pair] = JSON.parse(r.out).pairs;
    expect(pair.brightness.ok).toBe(false);
    expect(pair.brightness.reference).toBeGreaterThan(pair.brightness.output);
  });

  it("a flat output fails detail against a detailed reference", async () => {
    const dir = await tmp();
    const ref = makeImage(dir, "ref.png", "testsrc2=s=128x128");
    const out = makeImage(dir, "out.png", "color=c=gray:s=128x128");
    const [pair] = JSON.parse((await run(compare([ref], [out]))).out).pairs;
    expect(pair.detail.ok).toBe(false);
  });

  it("accent share is compared when an accent is given, and left out when not", async () => {
    const dir = await tmp();
    const ref = makeImage(dir, "ref.png", "color=c=red:s=32x32,pad=64:32:0:0:color=black");
    const out = makeImage(dir, "out.png", "color=c=black:s=64x32");
    const withAccent = JSON.parse((await run(compare([ref], [out], ["--accent", "#FF0000"]))).out).pairs[0];
    expect(withAccent.accent.reference).toBeCloseTo(0.5, 1);
    expect(withAccent.accent.output).toBe(0);
    expect(withAccent.accent.ok).toBe(false);
    const without = JSON.parse((await run(compare([ref], [out]))).out).pairs[0];
    expect(without.accent).toBeNull();
    expect(without.regionHeight).toBeNull();
  });

  it("region height is compared when a region is given", async () => {
    const dir = await tmp();
    const ref = makeImage(dir, "ref.png", "color=c=white:s=32x32,drawbox=x=0:y=0:w=32:h=16:color=black:t=fill");
    const out = makeImage(dir, "out.png", "color=c=black:s=32x32");
    const [pair] = JSON.parse((await run(compare([ref], [out], ["--region", "0,0,32,32"]))).out).pairs;
    expect(pair.regionHeight.reference).toBeCloseTo(0.5, 1);
    expect(pair.regionHeight.output).toBe(0);
    expect(pair.regionHeight.ok).toBe(false);
  });

  it("the result has no combined score", async () => {
    const dir = await tmp();
    const a = makeImage(dir, "a.png", "color=c=red:s=16x16");
    const r = await run(compare([a], [a]));
    expect(r.out).not.toContain("score");
  });
});

describe("compare arguments", () => {
  it("more than four pairs is a usage error", async () => {
    const files = ["a.png", "b.png", "c.png", "d.png", "e.png"];
    const r = await run(compare(files, files));
    expect(r.code).toBe(2);
    expect(r.err).toContain("at most 4 pairs");
  });

  it("unequal counts is a usage error", async () => {
    const r = await run(compare(["a.png", "b.png"], ["a.png"]));
    expect(r.code).toBe(2);
    expect(r.err).toContain("as many --output as --reference pictures");
  });

  it("needs both lists, a good accent and good tolerances", async () => {
    expect((await run(["compare", "--reference", "a.png"])).code).toBe(2);
    expect((await run(compare(["a.png"], ["a.png"], ["--accent", "red"]))).err).toContain(
      "--accent must look like #RRGGBB",
    );
    expect((await run(compare(["a.png"], ["a.png"], ["--brightness-tol", "x"]))).err).toContain(
      "--brightness-tol must be a number",
    );
    expect((await run(compare(["a.png"], ["a.png"], ["--nope", "1"]))).code).toBe(2);
  });
});
