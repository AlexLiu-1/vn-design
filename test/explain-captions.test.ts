import { describe, expect, it } from "vitest";
import { captionsFromTiming } from "../src/explain/captions.js";

describe("captionsFromTiming", () => {
  it("writes one cue per sentence with the sentence times", () => {
    const cues = captionsFromTiming([
      { text: "First one.", startSec: 0, endSec: 2.5 },
      { text: "Second one.", startSec: 3, endSec: 5 },
    ]);
    expect(cues).toEqual([
      { index: 1, startSec: 0, endSec: 2.5, text: "First one." },
      { index: 2, startSec: 3, endSec: 5, text: "Second one." },
    ]);
  });

  it("splits a very long sentence at a comma and shares the time by length", () => {
    const first = "Light from the sun looks white,";
    const second = " but it is really a mix of every colour that we can see";
    const cues = captionsFromTiming([{ text: first + second, startSec: 10, endSec: 20 }], { maxChars: 60 });
    expect(cues.map((c) => c.text)).toEqual([first, second.trim()]);
    expect(cues[0]?.startSec).toBe(10);
    expect(cues[1]?.endSec).toBe(20);
    expect(cues[0]?.endSec).toBe(cues[1]?.startSec);
    const share = first.length / (first.length + second.trim().length);
    expect(cues[0]?.endSec).toBeCloseTo(10 + 10 * share, 1);
  });

  it("splits at a space when there is no comma, and keeps splitting until every cue fits", () => {
    const text = "one two three four five six seven eight nine ten eleven twelve";
    const cues = captionsFromTiming([{ text, startSec: 0, endSec: 12 }], { maxChars: 20 });
    expect(cues.length).toBeGreaterThan(2);
    for (const c of cues) expect(c.text.length).toBeLessThanOrEqual(20);
    expect(cues.map((c) => c.text).join(" ")).toBe(text);
    for (let i = 1; i < cues.length; i++) expect(cues[i]?.startSec).toBe(cues[i - 1]?.endSec);
    expect(cues.map((c) => c.index)).toEqual(cues.map((_, i) => i + 1));
  });

  it("leaves a word longer than the limit whole", () => {
    const cues = captionsFromTiming([{ text: "Supercalifragilistic", startSec: 0, endSec: 2 }], { maxChars: 8 });
    expect(cues.map((c) => c.text)).toEqual(["Supercalifragilistic"]);
  });

  it("a sentence that fits is not split", () => {
    expect(captionsFromTiming([{ text: "Short, but fine.", startSec: 0, endSec: 2 }], { maxChars: 84 })).toHaveLength(
      1,
    );
  });
});
