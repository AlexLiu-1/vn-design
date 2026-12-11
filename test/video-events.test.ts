import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { motionEvents } from "../src/video/events.js";
import { readFrames } from "../src/video/frames.js";
import { ffmpegPath, makeFile, realIo } from "./helpers/ffmpeg.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-ev-"));
const frames = async (file: string) => readFrames(file, realIo, { width: 160, fps: 10 });
const square = (dir: string, name: string, overlay: string) =>
  makeFile(dir, name, [
    "-f",
    "lavfi",
    "-i",
    "color=c=black:s=160x90:d=3:r=10",
    "-f",
    "lavfi",
    "-i",
    "color=c=0xF84B1F:s=30x30:d=3:r=10",
    "-filter_complex",
    `[0][1]overlay=${overlay}`,
    "-pix_fmt",
    "yuv420p",
  ]);

describe.skipIf(!ffmpegPath)("motionEvents", () => {
  it("finds an element that appears: when, where, what colour", async () => {
    const m = motionEvents(await frames(square(await tmp(), "a.mp4", "x=40:y=20:enable='gte(t,1)'")));
    expect(m.events).toHaveLength(1);
    const e = m.events[0];
    expect(e?.kind).toBe("appear");
    expect(e?.t0).toBeGreaterThan(0.9);
    expect(e?.t0).toBeLessThan(1.2);
    expect(e?.box[0]).toBeCloseTo(0.25, 1);
    expect(e?.box[1]).toBeCloseTo(0.22, 1);
    expect(e?.colour).toMatch(/^#F[0-9A-F]4[0-9A-F]2[0-9A-F]$|^#F[0-9A-F][0-9A-F][0-9A-F]{3}$/);
    expect(e?.easing).toBe("instant");
    expect(m.layer).toBeNull();
  });

  it("finds an element that travels, and which way", async () => {
    const right = motionEvents(await frames(square(await tmp(), "r.mp4", "x='t*40':y=30")));
    expect(right.events.some((e) => e.slide === "right")).toBe(true);
    const down = motionEvents(await frames(square(await tmp(), "d.mp4", "x=60:y='t*20'")));
    expect(down.events.some((e) => e.slide === "down")).toBe(true);
  });

  it("finds nothing in a still picture, and names the places that keep moving as one layer", async () => {
    const dir = await tmp();
    const still = makeFile(dir, "s.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=0x336699:s=160x90:d=2:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    expect(motionEvents(await frames(still))).toMatchObject({ events: [], layer: null });
    const drift = makeFile(dir, "w.mp4", [
      "-f",
      "lavfi",
      "-i",
      "nullsrc=s=160x90:d=3:r=10,geq=r='128+100*sin(X/10+T*8)':g=40:b=40",
      "-pix_fmt",
      "yuv420p",
    ]);
    const m = motionEvents(await frames(drift));
    expect(m.events).toEqual([]);
    expect(m.layer?.share).toBeGreaterThan(0.8);
  });

  it("gives the key frames of a move: the first, where it starts and settles, the last", async () => {
    const m = motionEvents(await frames(square(await tmp(), "k.mp4", "x=40:y=20:enable='gte(t,1)'")));
    expect(m.keyFrames[0]).toBe(0);
    expect(m.keyFrames.some((t) => Math.abs(t - 0.9) < 0.15)).toBe(true);
    expect(m.keyFrames[m.keyFrames.length - 1]).toBeGreaterThan(2.8);
    expect(m.keyFrames.length).toBeLessThanOrEqual(12);
  });
});
