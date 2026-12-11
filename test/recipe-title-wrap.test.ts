import { describe, expect, it } from "vitest";
import { wrapTitle } from "../src/text/wrap.js";

const cp = (...codes: number[]) => String.fromCharCode(...codes);

describe("wrapTitle", () => {
  it("breaks a CJK title into lines of at most the given width, a character counting as 1", () => {
    // 13 characters, width 9 -> 9 + 4
    const title = cp(
      0x751f,
      0x547d,
      0x6743,
      0x548c,
      0x8d22,
      0x4ea7,
      0x6743,
      0x54ea,
      0x4e2a,
      0x66f4,
      0x91cd,
      0x8981,
      0x5417,
    );
    const out = wrapTitle(title, 9).split("\n");
    expect(out).toHaveLength(2);
    expect([...(out[0] as string)]).toHaveLength(9);
    expect(out.join("")).toBe(title);
  });

  it("breaks Latin text at a space, a letter counting as 0.55", () => {
    expect(wrapTitle("Water only when the soil is dry", 6.5)).toBe("Water only\nwhen the\nsoil is dry");
    expect(wrapTitle("Short", 9)).toBe("Short");
  });

  it("does not start a line with a closing mark", () => {
    const out = wrapTitle(`${cp(0x4e00, 0x4e8c, 0x4e09, 0x56db)}${cp(0xff0c)}${cp(0x4e94, 0x516d)}`, 4).split("\n");
    expect(out[1]?.startsWith(cp(0xff0c))).toBe(false);
  });

  it("keeps the line breaks the title already has", () => {
    expect(wrapTitle("one\ntwo", 20)).toBe("one\ntwo");
  });

  it("changes nothing without a width, and refuses a width under 2", () => {
    expect(wrapTitle("a long title with many words", undefined)).toBe("a long title with many words");
    expect(() => wrapTitle("x", 1)).toThrow("wrap");
  });
});

describe("title_text wrap", () => {
  it("is refused together with a template, which brings its own words", async () => {
    const { evaluateStage } = await import("../src/recipe/engine.js");
    const pack = { name: "d", version: "0", dir: ".", inputs: [], tokens: {}, checklist: [], presets: {}, vn: {} };
    const recipe = {
      name: "d",
      params: {},
      stages: {
        setup: {
          requires: [],
          record: [],
          blocks: [{ block: "title_text", as: "t", template_id: "tpl", wrap: 9, at: 0, duration: 2 }],
        },
      },
    };
    expect(() =>
      evaluateStage({ pack: pack as never, recipe: recipe as never, inputs: {}, facts: { projectId: "p" } }, "setup"),
    ).toThrow("title_text.wrap: not used with template_id");
  });
});

describe("wrapTitle with characters outside the basic plane", () => {
  it("counts an emoji and a rare Chinese character as wide, one per unit", () => {
    const smile = String.fromCodePoint(0x1f600);
    expect(wrapTitle(smile.repeat(5), 2)).toBe(`${smile.repeat(2)}\n${smile.repeat(2)}\n${smile}`);
    const rare = String.fromCodePoint(0x20bb7);
    expect(wrapTitle(rare.repeat(3), 2)).toBe(`${rare.repeat(2)}\n${rare}`);
  });

  it("still counts a letter as narrow", () => {
    expect(wrapTitle("abcd", 2)).toBe("abc\nd");
  });
});
