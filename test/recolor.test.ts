import { describe, expect, it } from "vitest";
import { colourMap, recolor, themeMap } from "../src/project/recolor.js";

const map = colourMap({ "#F24D1F": "#2F6BFF", "#11110f": "#000000" });
const files: Record<string, string> = {
  "C:/ring.svg": '<svg xmlns="http://www.w3.org/2000/svg"><circle stroke="#F24D1F" fill="#FFFFFF"/></svg>',
};
const read = async (f: string) => files[f];

const dump = {
  format: "vn-design.project-dump/1",
  durationSec: 4,
  main: [
    { itemId: "m0", type: "color", startSec: 0, endSec: 2, color: "#F24D1F" },
    { itemId: "m1", type: "color", startSec: 2, endSec: 4, color: "#E4E0D7" },
  ],
  overlays: [
    { itemId: "o0", type: "color", atSec: 0, durationSec: 1, color: "#F24D1F" },
    {
      itemId: "o1",
      type: "color",
      atSec: 0,
      durationSec: 4,
      color: "#F24D1F",
      keyframes: [
        { atSec: 0, x: 0.1 },
        { atSec: 4, x: 0.9 },
      ],
    },
    { itemId: "o2", type: "svg", source: "ring", atSec: 0, durationSec: 2 },
    {
      type: "sticker",
      stickerId: "s",
      atSec: 0,
      durationSec: 1,
      svgColors: [{ original: "#FFFFFF", color: "#F24D1F" }],
    },
  ],
  texts: [
    { itemId: "t0", content: "A", atSec: 0, durationSec: 1, color: "#11110F", strokeColor: "#11110F00" },
    {
      itemId: "t1",
      content: "B",
      atSec: 1,
      durationSec: 1,
      color: "#11110F",
      keyframes: [
        { atSec: 1, x: 0.2 },
        { atSec: 2, x: 0.8, color: "#F24D1F" },
      ],
    },
  ],
  assets: { ring: "C:/ring.svg" },
};

describe("recolor", () => {
  it("gives each kind of item the call VN takes for its colour", async () => {
    const r = await recolor(dump, map, "p1", read);
    const calls = r.steps.map((s) => [s.tool, s.args.itemId]);
    expect(calls).toEqual([
      ["set_clip_appearance", "m0"],
      ["set_clip_appearance", "o0"],
      ["set_clip_appearance", "o1"],
      ["update_overlay", "o2"],
      ["update_text", "t0"],
      ["set_keyframes", "t1"],
    ]);
    expect(r.steps[0]?.args).toEqual({ projectId: "p1", itemId: "m0", color: "#2F6BFF" });
    // steps as a sequence has them: VN checks the revision on each, and each says what it changes
    expect(r.steps[0]).toMatchObject({ id: "s01", revision: true, quote: false, note: "main clip 0: the new colour" });
  });

  it("recolours a moving block with one call: VN's Replace keeps its keyframes", async () => {
    const r = await recolor(dump, map, "p1", read);
    expect(r.steps.filter((s) => s.args.itemId === "o1").map((s) => s.args)).toEqual([
      { projectId: "p1", itemId: "o1", color: "#2F6BFF" },
    ]);
  });

  it("recolours an SVG from the colours its file has, and keeps an alpha byte", async () => {
    const r = await recolor(dump, map, "p1", read);
    expect(r.steps.find((s) => s.args.itemId === "o2")?.args.svgColors).toEqual([
      { original: "#F24D1F", color: "#2F6BFF" },
    ]);
    expect(r.steps.find((s) => s.args.itemId === "t0")?.args).toMatchObject({
      color: "#000000",
      strokeColor: "#00000000",
    });
  });

  it("gives a text with keyframes its colours at every keyframe", async () => {
    const r = await recolor(dump, map, "p1", read);
    expect(r.steps.find((s) => s.args.itemId === "t1")?.args.keyframes).toEqual([
      { atSec: 1, color: "#000000" },
      { atSec: 2, color: "#2F6BFF" },
    ]);
  });

  it("lists what it cannot reach instead of guessing", async () => {
    const r = await recolor(dump, map, "p1", read);
    expect(r.skipped).toEqual([{ what: "overlay 3", why: "the dump gives no itemId" }]);
  });

  it("maps a pack's colour roles to a theme's values", () => {
    const tokens = { colors: { orange: { value: "#F24D1F" }, ink: { value: "#11110F" } } };
    expect([...themeMap(tokens, { colors: { orange: { value: "#2F6BFF" } } })]).toEqual([["#F24D1F", "#2F6BFF"]]);
  });

  it("refuses a colour map that is not #RRGGBB to #RRGGBB", () => {
    expect(() => colourMap({ red: "#000000" })).toThrow(/not #RRGGBB/);
  });
});
