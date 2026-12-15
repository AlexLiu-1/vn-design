import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectBoundaries, detectChanges } from "../src/video/boundaries.js";
import { readFrames } from "../src/video/frames.js";
import { ffmpegPath, realIo } from "./helpers/ffmpeg.js";
import {
  makeBuildUp,
  makeCut,
  makeFlash,
  makeLoneBlock,
  makePushIn,
  makeTitleSwap,
  makeXfade,
} from "./helpers/video.js";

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

  it.each([
    ["columns", { lead: false, columns: true }],
    ["cells", { lead: false }],
  ])("does not turn pieces that appear one after another (%s) into boundaries", async (name, opts) => {
    const b = detectBoundaries(await read(makeBuildUp(await tmp(), `${name}.mp4`, opts)));
    expect(b).toEqual([]);
  });

  it("reads a cut to a black picture whose pieces then appear as one cut, not as a fade or more cuts", async () => {
    const b = detectBoundaries(await read(makeBuildUp(await tmp(), "cells.mp4", { lead: true })));
    expect(b).toHaveLength(1);
    expect(b[0]?.kind).toBe("cut");
    expect(b[0]?.startSec).toBeCloseTo(1.0, 1);
  });

  it("keeps a lone small change as a cut: only pieces that follow one another are left to the events", async () => {
    const b = detectBoundaries(await read(makeLoneBlock(await tmp(), "lone.mp4")));
    expect(b).toHaveLength(1);
    expect(b[0]?.kind).toBe("cut");
    expect(b[0]?.startSec).toBeCloseTo(1.0, 1);
  });

  it("keeps a new title on the same template as a cut", async () => {
    const b = detectBoundaries(await read(makeTitleSwap(await tmp(), "title.mp4")));
    expect(b).toHaveLength(1);
    expect(b[0]?.kind).toBe("cut");
    expect(b[0]?.startSec).toBeCloseTo(1.0, 1);
  });

  it("reads two white frames between two pictures as one change through white", async () => {
    const b = detectBoundaries(await read(makeFlash(await tmp(), "flash.mp4")));
    expect(b).toHaveLength(1);
    // a flash and a fade through white both become VN's fade-white
    expect(b[0]).toSatisfy((x: (typeof b)[number]) => x.kind === "flash" || (x.kind === "fade" && x.via === "white"));
    expect(b[0]?.startSec).toBeCloseTo(1.0, 1);
  });

  it("finds no boundary in a slow push in", async () => {
    const b = detectBoundaries(await read(makePushIn(await tmp(), "push.mp4")));
    expect(b).toEqual([]);
  });

  // a slow transition changes every frame a little, so no single frame stands out from the frames around it
  const slow: [string, Record<string, unknown>][] = [
    ["fade", { kind: "dissolve" }],
    ["wipeleft", { kind: "wipe", direction: "left" }],
    ["slideleft", { kind: "slide", direction: "left" }],
  ];
  for (const [name, want] of slow) {
    it(`reads a 0.8 s xfade ${name}`, async () => {
      const b = detectBoundaries(await read(makeXfade(await tmp(), `${name}-slow.mp4`, name, 0.8)));
      expect(b).toHaveLength(1);
      expect(b[0]).toMatchObject(want);
      expect(b[0]?.startSec).toBeGreaterThan(0.95);
      expect(b[0]?.durationSec).toBeGreaterThan(0.6);
    });
  }

  it("lists the VN transitions a change looks like: a plain blend looks like dissolve", async () => {
    const b = detectBoundaries(await read(makeXfade(await tmp(), "blend.mp4", "fade")));
    expect(b[0]?.vnMatches?.[0]?.type).toBe("dissolve");
    expect(b[0]?.vnMatches?.length).toBeGreaterThan(1);
  });

  it("keeps the small changes it left out of the boundaries, with their times", async () => {
    const { boundaries, inner } = detectChanges(
      await read(makeBuildUp(await tmp(), "inner.mp4", { lead: false, columns: true })),
    );
    expect(boundaries).toEqual([]);
    expect(inner.length).toBe(5);
    expect(inner[0]?.startSec).toBeCloseTo(0.3, 1);
    expect(inner.every((c) => c.share > 0.1 && c.share < 0.25)).toBe(true);
  });
});
