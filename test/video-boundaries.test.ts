import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectBoundaries } from "../src/video/boundaries.js";
import { readFrames } from "../src/video/frames.js";
import { ffmpegPath, realIo } from "./helpers/ffmpeg.js";
import { makeCut, makeXfade } from "./helpers/video.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-vb-"));
const read = async (file: string) => readFrames(file, realIo, { width: 96 });

describe.skipIf(!ffmpegPath)("detectBoundaries", () => {
  it("finds a hard cut at the frame where the new picture starts", async () => {
    const b = detectBoundaries(await read(makeCut(await tmp(), "cut.mp4")));
    expect(b).toHaveLength(1);
    expect(b[0]?.kind).toBe("cut");
    expect(b[0]?.startSec).toBeCloseTo(1.0, 1);
    expect(b[0]?.durationSec).toBe(0);
  });

  it("finds nothing in a clip that never changes", async () => {
    const dir = await tmp();
    const b = detectBoundaries(
      await read(makeXfade(dir, "same.mp4", "fade", 0.01)).then((f) => ({
        ...f,
        count: 20,
        data: f.data.slice(0, 20),
      })),
    );
    expect(b).toEqual([]);
  });

  const cases: [string, Record<string, unknown>][] = [
    ["fade", { kind: "dissolve" }],
    ["fadeblack", { kind: "fade", via: "black" }],
    ["fadewhite", { kind: "fade", via: "white" }],
    ["dissolve", { kind: "dissolve" }],
    ["wipeleft", { kind: "wipe", direction: "left" }],
    ["wiperight", { kind: "wipe", direction: "right" }],
    ["wipeup", { kind: "wipe", direction: "up" }],
    ["wipedown", { kind: "wipe", direction: "down" }],
    ["slideleft", { kind: "slide", direction: "left", mode: "push" }],
    ["slideright", { kind: "slide", direction: "right", mode: "push" }],
    ["slideup", { kind: "slide", direction: "up", mode: "push" }],
    ["slidedown", { kind: "slide", direction: "down", mode: "push" }],
    ["coverleft", { kind: "slide", direction: "left", mode: "cover" }],
    ["revealright", { kind: "slide", direction: "right", mode: "reveal" }],
    ["circleopen", { kind: "wipe", direction: "center_out" }],
    ["circleclose", { kind: "wipe", direction: "edges_in" }],
  ];
  for (const [name, want] of cases) {
    it(`reads xfade ${name}`, async () => {
      const b = detectBoundaries(await read(makeXfade(await tmp(), `${name}.mp4`, name)));
      expect(b).toHaveLength(1);
      expect(b[0]).toMatchObject(want);
      expect(b[0]?.startSec).toBeGreaterThan(0.95);
      expect(b[0]?.startSec).toBeLessThan(1.2);
      expect(b[0]?.durationSec).toBeGreaterThan(0.15);
      expect(b[0]?.durationSec).toBeLessThan(0.5);
    });
  }
});
