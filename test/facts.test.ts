import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { validateFacts } from "../src/sequence/facts.js";

describe("validateFacts", () => {
  it("accepts well-formed facts", () => {
    const facts = {
      projectId: "p",
      revision: "r1",
      image: { path: "a.png", width: 1080, height: 1920 },
      music: { itemId: "m", beatsSec: [0.5, 1], beatSource: "vn" },
      items: { grid: ["a", "b"] },
    };
    expect(validateFacts(facts)).toEqual(facts);
  });

  it.each([
    [[], "facts must be a JSON object"],
    [{ projectId: 123 }, "facts.projectId must be a string"],
    [{ revision: 5 }, "facts.revision must be a string"],
    [
      { image: { path: "a.png", width: "1080", height: 1920 } },
      "facts.image needs path (string), width and height (positive numbers)",
    ],
    [{ music: { beatsSec: "0.5,1" } }, "facts.music.beatsSec must be a list of numbers"],
    [{ music: { beatsSec: [1, "x"] } }, "facts.music.beatsSec must be a list of numbers"],
    [{ music: { beatSource: "guess" } }, "facts.music.beatSource must be one of vn, vn-auto, bpm, interval"],
    [{ music: null }, "facts.music must be an object"],
    [{ items: { grid: "abcdefghi" } }, "facts.items.grid must be a list of strings"],
    [{ items: [] }, "facts.items must be an object of id lists"],
  ])("%j -> %s", (raw, message) => {
    expect(() => validateFacts(raw)).toThrow(UsageError);
    expect(() => validateFacts(raw)).toThrow(message);
  });
});
