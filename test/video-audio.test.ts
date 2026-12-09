import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cutsOnBeat, envelope, readAudio, tempo, transients } from "../src/video/audio.js";
import { ffmpegPath, makeFile, realIo } from "./helpers/ffmpeg.js";

/** A loudness track of `seconds` with a short loud pulse every `period` s starting at `first`. */
function pulses(seconds: number, period: number, first = 0.2): number[] {
  const env: number[] = Array.from({ length: Math.round(seconds * 100) }, () => -60);
  for (let t = first; t < seconds; t += period) for (let k = 0; k < 3; k++) env[Math.round(t * 100) + k] = -12 - k * 6;
  return env;
}

describe("transients", () => {
  it("finds the loud pulses with their times and a coarse kind", () => {
    const t = transients(pulses(4, 0.5));
    expect(t.length).toBe(8);
    expect(t[0]?.t).toBeCloseTo(0.2, 2);
    expect(t[0]?.kind).toBe("click");
    expect(t[0]?.rise).toBeGreaterThan(40);
  });

  it("finds none in steady sound", () => {
    expect(transients(Array.from({ length: 400 }, () => -30))).toEqual([]);
  });
});

describe("tempo", () => {
  it("reads the beats a minute and where the beats fall", () => {
    const tp = tempo(pulses(12, 0.5));
    expect(tp?.bpm).toBeGreaterThan(118);
    expect(tp?.bpm).toBeLessThan(122);
    expect(tp?.beats[0]).toBeCloseTo(0.2, 1);
  });

  it("says nothing about a track with no pulse", () => {
    expect(tempo(Array.from({ length: 1200 }, () => -40))).toBeNull();
  });
});

describe("tempo over a long track", () => {
  it("keeps the beat grid on the real beats at a tempo that is not a whole number of windows", () => {
    // 128 beats a minute is a period of 0.46875 s, which is 46.875 windows: a whole-window grid would drift off in half a minute
    const period = 60 / 128;
    const env: number[] = Array.from({ length: 6000 }, () => -60);
    const cuts: number[] = [];
    for (let t = 0.2; t < 59; t += period) {
      for (let k = 0; k < 3; k++) env[Math.round(t * 100) + k] = -12 - k * 6;
      cuts.push(Math.round(t * 1000) / 1000);
    }
    const tp = tempo(env);
    expect(tp?.bpm).toBeGreaterThan(127);
    expect(tp?.bpm).toBeLessThan(129);
    expect(cutsOnBeat(cuts, tp?.beats ?? [])?.synced).toBe(true);
  });
});

describe("cutsOnBeat", () => {
  const beats = Array.from({ length: 20 }, (_, i) => 0.2 + i * 0.5);

  it("says cuts are synced when they land on the beat far more than chance", () => {
    const r = cutsOnBeat([0.21, 1.2, 2.19, 3.22, 4.2, 5.19], beats);
    expect(r?.synced).toBe(true);
    expect(r?.share).toBe(1);
    expect(r?.chance).toBeCloseTo(0.24, 2);
  });

  it("does not, for cuts off the beat or too few of them", () => {
    expect(cutsOnBeat([0.45, 1.45, 2.45, 3.45, 4.45], beats)?.synced).toBe(false);
    expect(cutsOnBeat([0.2, 0.7], beats)).toBeNull();
  });
});

describe.skipIf(!ffmpegPath)("readAudio", () => {
  it("reads the loudness of a file, and null for a file without sound", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-au-"));
    const withSound = makeFile(dir, "a.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=64x64:d=2:r=10",
      "-f",
      "lavfi",
      "-i",
      "aevalsrc='0.8*sin(2*PI*440*t)*gt(mod(t,0.5),0.45)':d=2:s=8000",
      "-shortest",
      "-pix_fmt",
      "yuv420p",
    ]);
    const samples = await readAudio(withSound, realIo);
    expect(samples).not.toBeNull();
    const t = transients(envelope(samples as Float32Array));
    expect(t.length).toBeGreaterThanOrEqual(3);
    const silent = makeFile(dir, "s.mp4", [
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=64x64:d=2:r=10",
      "-pix_fmt",
      "yuv420p",
    ]);
    expect(await readAudio(silent, realIo)).toBeNull();
  });
});
