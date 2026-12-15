import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { samplePixel } from "../src/media/ffmpeg.js";
import { probe } from "../src/media/ffprobe.js";
import { drawText, textWidth } from "../src/video/font.js";
import { encodePng } from "../src/video/png.js";
import { runCli } from "./helpers/cli.js";
import { ffmpegPath, makeFile, realIo } from "./helpers/ffmpeg.js";
import { makeCut } from "./helpers/video.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-vr-"));
const run = runCli;

describe("encodePng and drawText", () => {
  it("draws the digits of a label", () => {
    const px = new Uint8Array(40 * 12 * 3);
    drawText(px, 40, "1.5", 1, 1, 1, [255, 255, 255]);
    expect(px.some((v) => v === 255)).toBe(true);
    expect(textWidth("1.5", 2)).toBe(36);
    // characters the font does not have draw nothing and do not throw
    expect(() => drawText(px, 40, "?", 0, 0, 1, [255, 255, 255])).not.toThrow();
  });
});

describe.skipIf(!ffmpegPath)("png files", () => {
  it("encodePng gives a picture that other software reads back exactly", async () => {
    const dir = await tmp();
    const px = new Uint8Array(4 * 2 * 3);
    for (let i = 0; i < 4 * 2; i++) px.set([200, 30, 60], i * 3);
    const file = path.join(dir, "p.png");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(file, encodePng(px, 4, 2));
    expect(await probe(file, realIo)).toMatchObject({ width: 4, height: 2 });
    expect(await samplePixel(file, 3, 1, realIo)).toEqual([200, 30, 60]);
  });
});

describe.skipIf(!ffmpegPath)("analyze range", () => {
  it("shows a still stretch as one frame and a cut as the frames around it", async () => {
    const dir = await tmp();
    const file = makeCut(dir, "cut.mp4");
    const r = await run(["analyze", "range", file, "--start", "0", "--end", "2", "--out", path.join(dir, "o")]);
    expect(r.code).toBe(0);
    const res = JSON.parse(r.out);
    expect(res.of).toBeGreaterThanOrEqual(59);
    expect(res.frames).toBeLessThanOrEqual(4);
    const f = res.files[0];
    expect(f.times[0]).toBe(0);
    expect(f.times.some((t: number) => Math.abs(t - 1) < 0.04)).toBe(true);
    expect((await readFile(f.file)).subarray(1, 4).toString()).toBe("PNG");
    expect(f.tokens).toBeLessThan(1700);
  });

  it("--every-frame keeps every frame, --every samples, and the two cannot be mixed", async () => {
    const dir = await tmp();
    const file = makeCut(dir, "cut.mp4");
    const all = JSON.parse(
      (
        await run([
          "analyze",
          "range",
          file,
          "--start",
          "0.9",
          "--end",
          "1.1",
          "--every-frame",
          "--out",
          path.join(dir, "a"),
        ])
      ).out,
    );
    expect(all.frames).toBe(all.of);
    const some = JSON.parse(
      (
        await run([
          "analyze",
          "range",
          file,
          "--start",
          "0",
          "--end",
          "2",
          "--every",
          "0.5",
          "--out",
          path.join(dir, "b"),
        ])
      ).out,
    );
    expect(some.frames).toBe(4);
    const bad = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "1",
      "--every",
      "0.5",
      "--every-frame",
      "--out",
      path.join(dir, "c"),
    ]);
    expect(bad.code).toBe(2);
  });

  it("--crop shows only that part, enlarged to the cell width", async () => {
    const dir = await tmp();
    const file = makeFile(dir, "c.mp4", ["-f", "lavfi", "-i", "color=c=red:s=160x90:d=1:r=10", "-pix_fmt", "yuv420p"]);
    const r = JSON.parse(
      (
        await run([
          "analyze",
          "range",
          file,
          "--start",
          "0",
          "--end",
          "1",
          "--crop",
          "0,0,80,90",
          "--cell",
          "100",
          "--out",
          path.join(dir, "o"),
        ])
      ).out,
    );
    const f = r.files[0];
    const specs = await probe(f.file, realIo);
    // a still clip gives its first and last frame: two cells of 100 wide with a gap each side; an 80x90 part scaled to 100 wide is 113 high
    expect(specs?.width).toBe(212);
    expect(specs?.height).toBeGreaterThan(130);
  });

  it("rejects missing or odd arguments", async () => {
    expect((await run(["analyze", "range", "x.mp4", "--out", "o"])).code).toBe(2);
    expect((await run(["analyze", "range", "x.mp4", "--start", "2", "--end", "1", "--out", "o"])).code).toBe(2);
    expect(
      (await run(["analyze", "range", "x.mp4", "--start", "0", "--end", "1", "--crop", "1,2,3", "--out", "o"])).err,
    ).toContain("--crop must look like");
  });
});

describe.skipIf(!ffmpegPath)("analyze range --follow and --trace", () => {
  const ORANGE = "#F84B1F";

  it("follows a moving square: where it is in each frame and how fast it goes", async () => {
    const dir = await tmp();
    const file = makeFile(dir, "move.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=160x90:d=2:r=10",
      "-f",
      "lavfi",
      "-i",
      "color=c=0xF84B1F:s=20x20:d=2:r=10",
      "-filter_complex",
      "[0][1]overlay=x='t*40':y=20",
      "-pix_fmt",
      "yuv420p",
    ]);
    const r = JSON.parse(
      (
        await run([
          "analyze",
          "range",
          file,
          "--start",
          "0",
          "--end",
          "1",
          "--follow",
          ORANGE,
          "--out",
          path.join(dir, "o"),
        ])
      ).out,
    );
    expect(r.follow.seen).toBe(10);
    const spots = JSON.parse(await readFile(r.follow.file, "utf8"));
    // 40 px a second: the centre of a 20 px square that starts at x=0 is at 10 + 40 t
    expect(spots[5].cx).toBeGreaterThan(29);
    expect(spots[5].cx).toBeLessThan(31.5);
    expect(spots[5].cy).toBeCloseTo(30, 0);
    expect(spots[5].width).toBeGreaterThan(18);
    expect(spots[5].width).toBeLessThan(21);
    expect(r.follow.speed.avgPxPerSec).toBeGreaterThan(35);
    expect(r.follow.speed.avgPxPerSec).toBeLessThan(45);
  });

  it("reads the direction of a long thin shape, and says nothing for a round one", async () => {
    const dir = await tmp();
    const bar = (name: string, w: number, h: number) =>
      makeFile(dir, name, [
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=160x90:d=1:r=10",
        "-f",
        "lavfi",
        "-i",
        `color=c=0xF84B1F:s=${w}x${h}:d=1:r=10`,
        "-filter_complex",
        "[0][1]overlay=x=40:y=20",
        "-pix_fmt",
        "yuv420p",
      ]);
    const angleOf = async (file: string) => {
      const r = JSON.parse(
        (
          await run([
            "analyze",
            "range",
            file,
            "--start",
            "0",
            "--end",
            "0.5",
            "--follow",
            ORANGE,
            "--out",
            path.join(dir, "o"),
          ])
        ).out,
      );
      return (JSON.parse(await readFile(r.follow.file, "utf8")) as { angle: number | null }[])[0]?.angle;
    };
    expect(await angleOf(bar("h.mp4", 60, 8))).toBeLessThan(3);
    expect(await angleOf(bar("v.mp4", 8, 60))).toBeGreaterThan(87);
    expect(await angleOf(bar("s.mp4", 30, 30))).toBeNull();
  });

  it("traces the outline of a disc as a closed path of the right size", async () => {
    const dir = await tmp();
    const file = makeFile(dir, "disc.mp4", [
      "-f",
      "lavfi",
      "-i",
      "nullsrc=s=160x90:d=1:r=10,geq=r='if(lt(hypot(X-80,Y-45),30),248,0)':g='if(lt(hypot(X-80,Y-45),30),75,0)':b='if(lt(hypot(X-80,Y-45),30),31,0)',format=yuv420p",
    ]);
    const r = JSON.parse(
      (
        await run([
          "analyze",
          "range",
          file,
          "--start",
          "0",
          "--end",
          "0.5",
          "--trace",
          ORANGE,
          "--out",
          path.join(dir, "o"),
        ])
      ).out,
    );
    const frames = JSON.parse(await readFile(r.trace.file, "utf8")) as { t: number; d: string }[];
    expect(frames).toHaveLength(5);
    const pts = [...(frames[0]?.d ?? "").matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    expect(frames[0]?.d.startsWith("M")).toBe(true);
    expect(frames[0]?.d.endsWith("Z")).toBe(true);
    let area = 0;
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length] as readonly [number, number];
      area += x * ny - nx * y;
    });
    // a disc of radius 30 has an area of about 2827
    expect(Math.abs(area) / 2).toBeGreaterThan(2500);
    expect(Math.abs(area) / 2).toBeLessThan(3100);
    expect(pts.length).toBeLessThan(80);
  });

  it("needs a colour it can read", async () => {
    expect(
      (await run(["analyze", "range", "x.mp4", "--start", "0", "--end", "1", "--follow", "orange", "--out", "o"])).err,
    ).toContain("--follow must be a colour");
  });
});

describe.skipIf(!ffmpegPath)("analyze range --curve", () => {
  it("gives the brightness of the picture, or of a crop, in every frame", async () => {
    const dir = await tmp();
    // a grey picture that fades in from black over 10 frames, with a bright strip on the left that never changes
    const file = makeFile(dir, "fade.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0x808080:s=64x64:d=1:r=10,fade=in:0:10,drawbox=x=0:y=0:w=16:h=64:color=white:t=fill",
      "-pix_fmt",
      "yuv420p",
    ]);
    const out = path.join(dir, "o");
    const r = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "1",
      "--out",
      out,
      "--curve",
      "--format",
      "text",
    ]);
    expect(r.code).toBe(0);
    const points = JSON.parse(await readFile(path.join(out, "curve-0-1.json"), "utf8")) as {
      t: number;
      luma: number;
    }[];
    expect(points).toHaveLength(10);
    expect(points[0]?.t).toBe(0);
    expect(points[9]?.luma).toBeGreaterThan((points[0]?.luma ?? 0) + 20);
    const crop = path.join(dir, "c");
    await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "1",
      "--out",
      crop,
      "--curve",
      "--crop",
      "0,0,16,64",
    ]);
    const strip = JSON.parse(await readFile(path.join(crop, "curve-0-1.json"), "utf8")) as { luma: number }[];
    expect(Math.max(...strip.map((p) => p.luma)) - Math.min(...strip.map((p) => p.luma))).toBeLessThan(3);
    expect(r.out).toContain("brightness");
  });
});

describe.skipIf(!ffmpegPath)("analyze range --grade", () => {
  it("measures the grade of a picture or a crop", async () => {
    const dir = await tmp();
    const file = makeFile(dir, "g.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0xF84B1F:s=64x64:d=0.5:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    const r = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "0.5",
      "--out",
      path.join(dir, "o"),
      "--grade",
    ]);
    expect(r.code).toBe(0);
    const g = JSON.parse(r.out).grade;
    expect(g.saturation).toBeGreaterThan(60);
    expect(g.contrast).toBeLessThan(5);
  });
});

describe.skipIf(!ffmpegPath)("analyze range --cue", () => {
  it("reads when something is drawn in a box and how it looks", async () => {
    const dir = await tmp();
    const file = makeFile(dir, "cue.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0x141414:s=320x180:d=2:r=30,drawbox=x=100:y=70:w=120:h=40:color=0xF84B1F:t=fill:enable='between(t,0.5,1.5)'",
      "-pix_fmt",
      "yuv420p",
    ]);
    const r = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "2",
      "--out",
      path.join(dir, "o"),
      "--crop",
      "60,40,200,100",
      "--cue",
    ]);
    expect(r.code).toBe(0);
    const c = JSON.parse(r.out).cue;
    expect(c.t0).toBeGreaterThan(0.4);
    expect(c.t0).toBeLessThan(0.6);
    expect(c.t1).toBeGreaterThan(1.4);
    expect(c.enter).toBe("cut");
    expect(c.style.fill.toLowerCase()).toMatch(/^#f[0-9a-f]4[0-9a-f]1[0-9a-f]$/);
    expect(c.style.inkHeightPx).toBeGreaterThan(30);
    const bad = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "2",
      "--out",
      path.join(dir, "o"),
      "--cue",
    ]);
    expect(bad.code).toBe(2);
  });
});

describe.skipIf(!ffmpegPath)("analyze range with several stretches and a transcript", () => {
  it("--ranges looks at each stretch in a folder of its own", async () => {
    const dir = await tmp();
    const file = makeCut(dir, "cut.mp4");
    const r = await run(["analyze", "range", file, "--ranges", "0-0.5,0.8-1.3", "--out", path.join(dir, "o")]);
    expect(r.code).toBe(0);
    const json = JSON.parse(r.out);
    expect(json.ranges.map((x: { start: number; end: number }) => [x.start, x.end])).toEqual([
      [0, 0.5],
      [0.8, 1.3],
    ]);
    const second = json.ranges[1].result.files[0].file as string;
    expect(second).toContain(path.join("o", "r2"));
    expect((await readFile(second)).length).toBeGreaterThan(100);
  });

  it("--ranges refuses a stretch that ends before it starts", async () => {
    const dir = await tmp();
    const r = await run([
      "analyze",
      "range",
      makeCut(dir, "cut.mp4"),
      "--ranges",
      "1-0.5",
      "--out",
      path.join(dir, "o"),
    ]);
    expect(r.code).toBe(2);
  });

  it("--transcript says what is heard at the time of each picture", async () => {
    const dir = await tmp();
    const file = makeCut(dir, "cut.mp4");
    const srt = path.join(dir, "t.srt");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      srt,
      "1\n00:00:00,000 --> 00:00:00,900\nfirst words\n\n2\n00:00:00,950 --> 00:00:02,000\nsecond words\n",
    );
    const r = await run([
      "analyze",
      "range",
      file,
      "--start",
      "0",
      "--end",
      "1.5",
      "--every",
      "0.5",
      "--transcript",
      srt,
      "--out",
      path.join(dir, "o"),
    ]);
    expect(r.code).toBe(0);
    const words = JSON.parse(r.out).words as { t: number; text: string }[];
    expect(words.map((w) => w.text)).toEqual(["first words", "first words", "second words"]);
    expect(words.map((w) => w.t)).toEqual([0, 0.5, 1]);
  });
});
