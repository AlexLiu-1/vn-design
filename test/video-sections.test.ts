import { describe, expect, it } from "vitest";
import { type Section, sectionMarkdown } from "../src/video/sections.js";

const base: Section = {
  index: 1,
  startSec: 0,
  endSec: 2,
  fps: 15,
  events: [],
  layer: null,
  keyFrames: [0],
  tones: [],
  sequences: [],
  statics: [],
  camera: null,
};

describe("sectionMarkdown camera line", () => {
  const camera = (kind: "zoom_in" | "zoom_out" | "zoom_pan" | "pan" | "shake") => ({
    kind,
    scale: 1.3,
    dx: 0.05,
    dy: 0,
    shake: 0,
    fit: 1,
    points: [{ t: 0, scale: 1, x: 0, y: 0 }],
  });

  it("names each kind of camera move plainly", () => {
    expect(sectionMarkdown({ ...base, camera: camera("zoom_in") })).toContain(
      "Camera over the whole stretch: zoom in:",
    );
    expect(sectionMarkdown({ ...base, camera: camera("zoom_out") })).toContain("zoom out:");
    expect(sectionMarkdown({ ...base, camera: camera("zoom_pan") })).toContain("zoom and pan");
    expect(sectionMarkdown({ ...base, camera: camera("shake") })).toContain("a shake");
  });

  it("lists staggers and blocks that never move", () => {
    const md = sectionMarkdown({
      ...base,
      sequences: [{ n: 5, kind: "appear", firstAt: 1, interval: 0.1, each: 0.2 }],
      statics: [{ box: [0.1, 0.8, 0.5, 0.02], colour: "#F84B1F" }],
    });
    expect(md).toContain("5 appear events from 1 s, every 0.1 s");
    expect(md).toContain("#F84B1F");
  });
});
