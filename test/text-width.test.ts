import { describe, expect, it } from "vitest";
import { estimateWidth, LETTER_SPACING_UNIT, textUnits } from "../src/text/width.js";

describe("textUnits: how wide a text is, in ems", () => {
  it("is the sum of what each letter takes: narrow letters little, wide letters much", () => {
    expect(textUnits("i")).toBeLessThan(textUnits("n"));
    expect(textUnits("n")).toBeLessThan(textUnits("m"));
    expect(textUnits("I")).toBeLessThan(textUnits("M"));
    expect(textUnits("il")).toBeLessThan(textUnits("mw"));
  });

  it("matches the widths measured in a run of an italic serif face, within a few percent", () => {
    // Title width / (size 36 x units) was 0.00293 to 0.00301 for four titles: the same ratio for all of them.
    const measured: Array<[string, number]> = [
      ["The Harbour", 0.553],
      ["The Return", 0.484],
      ["A Quiet Year", 0.554],
      ["The Market", 0.497],
    ];
    const ratios = measured.map(([s, w]) => w / (36 * textUnits(s)));
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    for (const r of ratios) expect(Math.abs(r - mean) / mean).toBeLessThan(0.03);
  });

  it("counts a Chinese, Japanese or Korean character as 0.87 of a Latin em, as measured in VN, and a digit as half", () => {
    // In a run, VN set a character of its Chinese face 0.26% of the picture's width wide for a size unit, where its
    // Latin faces take 0.29 to 0.30% for an em: 0.87.
    const zh = String.fromCodePoint(0x6cd5, 0x76ca);
    expect(textUnits(zh)).toBeCloseTo(2 * 0.87, 5);
    expect(textUnits("12")).toBeCloseTo(1, 5);
  });

  it("counts a full-width mark of a Chinese text like the characters around it", () => {
    const marks = String.fromCodePoint(0xff0c, 0x3002, 0x300c, 0x300d, 0xff08, 0xff09);
    expect(textUnits(marks)).toBeCloseTo(6 * 0.87, 5);
  });

  it("gives a space and a mark a small width, and an unknown character half an em", () => {
    expect(textUnits(" ")).toBeLessThan(textUnits("n"));
    expect(textUnits(",")).toBeLessThan(textUnits("n"));
    expect(textUnits("é")).toBeGreaterThan(0);
  });

  it("an empty text has no width", () => {
    expect(estimateWidth("", { size: 10, em: 0.003 })).toBe(0);
  });
});

describe("estimateWidth: the width of a text in VN, as a fraction of the picture's width", () => {
  it("is the width in ems of the widest line, times the size and the width of one em", () => {
    expect(estimateWidth("The Harbour", { size: 36, em: 0.0029 })).toBeCloseTo(
      textUnits("The Harbour") * 36 * 0.0029,
      6,
    );
    expect(estimateWidth("An\nAnother one", { size: 10, em: 0.003 })).toBeCloseTo(
      textUnits("Another one") * 10 * 0.003,
      6,
    );
  });

  it("adds the letter spacing between the letters: VN's unit is the same at every size, measured at 0.00268", () => {
    const base = estimateWidth("REEL", { size: 3, em: 0.0029 });
    expect(estimateWidth("REEL", { size: 3, em: 0.0029, letterSpacing: 10 }) - base).toBeCloseTo(
      3 * 10 * LETTER_SPACING_UNIT,
      6,
    );
    expect(LETTER_SPACING_UNIT).toBeCloseTo(0.00268, 5);
  });

  it("measures capitals when the text is shown in capitals, and small letters when in small letters", () => {
    expect(estimateWidth("mm", { size: 10, em: 0.003, textCase: "upper" })).toBeCloseTo(
      textUnits("MM") * 10 * 0.003,
      6,
    );
    expect(estimateWidth("MM", { size: 10, em: 0.003, textCase: "lower" })).toBeCloseTo(
      textUnits("mm") * 10 * 0.003,
      6,
    );
  });

  it("monospaced: every letter is one em, so the widest line is the longest", () => {
    expect(estimateWidth("iiii\nMM", { size: 4, em: 0.001, monospaced: true })).toBeCloseTo(4 * 4 * 0.001, 6);
  });
});

describe("estimateWidth with a face whose glyph widths are known", () => {
  // Measured in VN for Windows 0.7.0.300 on a 16:9 picture shown 1080 px wide: the width of each text's background box.
  const measured: Array<[string, string, number, number]> = [
    ["Agy line one", "Inter-Regular", 5, 83 / 1080],
    ["Phone viewers left twice", "Inter-SemiBold", 6, 203 / 1080],
    ["Agy nbsp", "Inter-Regular", 5, 64 / 1080],
    ["Agy braille", "Inter-Regular", 5, 71 / 1080],
  ];

  it("gives VN's width within 1.5% from the face's own glyph widths, with no em to give", () => {
    for (const [text, font, size, width] of measured) {
      const got = estimateWidth(text, { size, font });
      expect(Math.abs(got - width) / width, `${font} ${text}`).toBeLessThan(0.015);
    }
  });

  it("tells a narrow line from a wide one of the same length", () => {
    const narrow = estimateWidth("iiiiiiiiii", { size: 5, font: "Inter-Regular" });
    const wide = estimateWidth("mmmmmmmmmm", { size: 5, font: "Inter-Regular" });
    expect(wide).toBeGreaterThan(narrow * 3);
  });

  it("falls back to the letter estimate for a letter the face has no width for", () => {
    const accented = estimateWidth("é", { size: 5, font: "Inter-Regular" });
    expect(accented).toBeGreaterThan(0);
  });

  it("keeps the old estimate for a face it has no widths for", () => {
    const look = { size: 5, em: 0.0029 };
    expect(estimateWidth("Agy line one", { ...look, font: "PlayfairDisplay-Regular" })).toBe(
      estimateWidth("Agy line one", look),
    );
  });

  it("uses VN's em with the face's widths: an em given was tuned for the letter estimate, not for real widths", () => {
    expect(estimateWidth("Agy line one", { size: 5, font: "Inter-Regular", em: 0.0033 })).toBe(
      estimateWidth("Agy line one", { size: 5, font: "Inter-Regular" }),
    );
  });
});
