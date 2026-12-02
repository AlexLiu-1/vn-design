import { describe, expect, it } from "vitest";
import { pagesEvenly, pagesFromTiming } from "../src/explain/pages.js";
import { parseScript, scriptSentences } from "../src/explain/script.js";

const script = [
  "# Why the sky is blue",
  "Sunlight looks white. It holds every colour.",
  "",
  "# What the air does",
  "Air scatters short waves most! Blue wins.",
  "Violet is scattered too, but our eyes see it less.",
  "",
  "# Sunset",
  "The light travels further. Red is left.",
].join("\n");

describe("parseScript", () => {
  it("parses headings and sentences", () => {
    const pages = parseScript(script);
    expect(pages.map((p) => p.title)).toEqual(["Why the sky is blue", "What the air does", "Sunset"]);
    expect(pages.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(pages[1]?.sentences).toEqual([
      "Air scatters short waves most!",
      "Blue wins.",
      "Violet is scattered too, but our eyes see it less.",
    ]);
  });

  it("does not split a number, joins the lines of a page and ignores blank lines", () => {
    const [page] = parseScript("# T\nIt is 3.5 km away\nand rising. Next one.\n\n\n");
    expect(page?.sentences).toEqual(["It is 3.5 km away and rising.", "Next one."]);
  });

  it("keeps a sentence without an end mark, and splits after full-width marks", () => {
    const stop = String.fromCharCode(0x3002);
    const [page] = parseScript(`# T\nOne${stop} Two${stop}Three no mark`);
    expect(page?.sentences).toEqual([`One${stop}`, `Two${stop}`, "Three no mark"]);
  });

  it("fails when a script has no heading", () => {
    expect(() => parseScript("Just some words.")).toThrow("no page heading");
  });

  it("fails when text comes before the first heading, or a page has no sentence", () => {
    expect(() => parseScript("Intro.\n# T\nBody.")).toThrow("before the first heading");
    expect(() => parseScript("# One\nBody.\n# Two\n\n# Three\nMore.")).toThrow('page "Two" has no sentence');
  });

  it("scriptSentences lists every sentence in reading order", () => {
    expect(scriptSentences(parseScript(script))).toHaveLength(7);
  });
});

describe("pagesFromTiming", () => {
  const pages = parseScript(script);
  const times = [
    [0, 3],
    [3.4, 6],
    [6.5, 9],
    [9.2, 10.5],
    [11, 14.5],
    [15, 18],
    [18.2, 20],
  ].map(([startSec, endSec]) => ({ startSec: startSec as number, endSec: endSec as number }));

  it("pages tile the narration without gaps and the last page keeps a tail", () => {
    const out = pagesFromTiming(pages, times);
    expect(out.map((p) => [p.startSec, p.endSec])).toEqual([
      [0, 6.5],
      [6.5, 15],
      [15, 20.5],
    ]);
    for (let i = 1; i < out.length; i++) expect(out[i]?.startSec).toBe(out[i - 1]?.endSec);
    const total = out.reduce((n, p) => n + p.durationSec, 0);
    expect(total).toBeCloseTo(20.5, 6);
    expect(out[0]).toMatchObject({ id: "p1", title: "Why the sky is blue", durationSec: 6.5 });
    expect(out[0]?.text).toBe("Sunlight looks white. It holds every colour.");
  });

  it("takes the tail from the option", () => {
    expect(pagesFromTiming(pages, times, { tailSec: 2 }).at(-1)?.endSec).toBe(22);
    expect(pagesFromTiming(pages, times, { tailSec: 0 }).at(-1)?.endSec).toBe(20);
  });

  it("fails when the script and the timing disagree on the number of sentences", () => {
    expect(() => pagesFromTiming(pages, times.slice(0, 6))).toThrow("script has 7 sentences but the timing has 6");
    expect(() => pagesFromTiming(pages, [...times, { startSec: 20, endSec: 21 }])).toThrow(
      "7 sentences but the timing has 8",
    );
  });

  it("a page with a single sentence still gets a duration", () => {
    const one = parseScript("# A\nOnly this.\n# B\nAnd that.");
    const out = pagesFromTiming(one, [
      { startSec: 0, endSec: 2 },
      { startSec: 2.5, endSec: 4 },
    ]);
    expect(out.map((p) => p.durationSec)).toEqual([2.5, 2]);
  });

  it("rejects times that run backwards", () => {
    const bad = times.map((t) => ({ ...t }));
    (bad[3] as { startSec: number }).startSec = 1;
    expect(() => pagesFromTiming(pages, bad)).toThrow("out of order");
  });
});

describe("cards without narration", () => {
  it("a script may have headings with no text when asked to", () => {
    const pages = parseScript("# One\n# Two\nA line.\n# Three", { bodyOptional: true });
    expect(pages.map((p) => p.sentences)).toEqual([[], ["A line."], []]);
    expect(() => parseScript("# One\n# Two\nA line.")).toThrow('page "One" has no sentence');
  });

  it("pagesEvenly gives every page the same length, one after another from 0", () => {
    const pages = pagesEvenly(parseScript("# A\nFirst. Second.\n# B\n# C\nThird.", { bodyOptional: true }), 2.5);
    expect(pages.map((p) => [p.startSec, p.endSec, p.durationSec])).toEqual([
      [0, 2.5, 2.5],
      [2.5, 5, 2.5],
      [5, 7.5, 2.5],
    ]);
    expect(pages.map((p) => p.text)).toEqual(["First. Second.", "", "Third."]);
    expect(pages.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
  });

  it("rounds to thousandths so the pages still tile", () => {
    const pages = pagesEvenly(parseScript("# A\n# B\n# C", { bodyOptional: true }), 0.1 + 0.2);
    expect(pages.map((p) => p.startSec)).toEqual([0, 0.3, 0.6]);
    expect(pages.at(-1)?.endSec).toBe(0.9);
  });

  it("refuses a length that is not above 0", () => {
    const one = parseScript("# A", { bodyOptional: true });
    expect(() => pagesEvenly(one, 0)).toThrow("each-sec");
    expect(() => pagesEvenly(one, Number.NaN)).toThrow("each-sec");
  });
});
