import { describe, expect, it } from "vitest";
import { charSet, isCjk } from "../src/text/chars.js";

describe("charSet", () => {
  it("takes marks and code points and makes one set", () => {
    const s = charSet(".", "?", 0x3002, 0xff1f);
    expect([...s]).toEqual([".", "?", String.fromCharCode(0x3002), String.fromCharCode(0xff1f)]);
    expect(s.has("!")).toBe(false);
  });

  it("takes no argument", () => {
    expect(charSet().size).toBe(0);
  });
});

describe("isCjk", () => {
  it("is true for a Chinese, Japanese kana or Korean character and false for Latin text and marks", () => {
    for (const cp of [0x4f60, 0x3042, 0x30ab, 0xac00, 0x3400])
      expect(isCjk(String.fromCodePoint(cp)), String(cp)).toBe(true);
    for (const ch of ["a", "Z", "5", ".", " ", String.fromCharCode(0x3002), String.fromCharCode(0xff0c)]) {
      expect(isCjk(ch), ch).toBe(false);
    }
  });
});
