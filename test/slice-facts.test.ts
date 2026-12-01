import { describe, expect, it } from "vitest";
import { validateFacts } from "../src/sequence/facts.js";

const source = { path: "C:/v/talk.mp4", width: 1920, height: 1080, durationSec: 600 };
const clip = { id: "c1", startSec: 12.5, endSec: 48, title: "Why sleep matters" };

describe("facts for slicing", () => {
  it("validateFacts accepts source, clip and clips", () => {
    const facts = validateFacts({ projectId: "p", source, clip, clips: [clip, { ...clip, id: "c2" }] });
    expect(facts.source?.width).toBe(1920);
    expect(facts.clip?.id).toBe("c1");
    expect(facts.clips).toHaveLength(2);
  });

  it("a clip needs no title", () => {
    expect(validateFacts({ clip: { id: "c1", startSec: 0, endSec: 5 } }).clip?.title).toBeUndefined();
  });

  it("rejects a clip whose start is not before its end", () => {
    expect(() => validateFacts({ clip: { ...clip, startSec: 50, endSec: 48 } })).toThrow("facts.clip");
    expect(() => validateFacts({ clips: [clip, { ...clip, startSec: 5, endSec: 5 }] })).toThrow("facts.clips[1]");
  });

  it("rejects a clip without an id or with a negative start", () => {
    expect(() => validateFacts({ clip: { startSec: 0, endSec: 5 } })).toThrow("facts.clip");
    expect(() => validateFacts({ clip: { id: "c1", startSec: -1, endSec: 5 } })).toThrow("facts.clip");
  });

  it("rejects a source without a path or with a zero size, and an empty clips list", () => {
    expect(() => validateFacts({ source: { ...source, width: 0 } })).toThrow("facts.source");
    expect(() => validateFacts({ source: { width: 1, height: 1, durationSec: 1 } })).toThrow("facts.source");
    expect(() => validateFacts({ clips: [] })).toThrow("facts.clips");
  });
});
