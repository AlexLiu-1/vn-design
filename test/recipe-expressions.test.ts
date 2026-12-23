import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { checkRecipe } from "../src/recipe/check.js";
import { evaluateStage, MAX_LOOP } from "../src/recipe/engine.js";
import { resolveValue } from "../src/recipe/refs.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import type { Facts } from "../src/sequence/types.js";
import { samplePackDir } from "./helpers/pack.js";

const dir = samplePackDir("character", "bust-face-expressions");
const pack = {
  name: "demo",
  version: "0.1",
  dir,
  assets: ["reusable/hat-beard.svg"],
  inputs: [{ id: "title", role: "title", type: "text" }],
  tokens: {},
  presets: {},
  kinds: [],
} as unknown as LoadedPack;

/** The stop every stage must end at. */
const stop = { block: "preview", times: [0.5], checkpoint: "rough_cut" };
const recipe = (blocks: unknown[], extra: Partial<BuildRecipe> = {}): BuildRecipe =>
  ({
    name: "demo",
    params: { ten: 10 },
    stages: { rough: { requires: [], record: [], blocks: [...blocks, stop] } },
    ...extra,
  }) as BuildRecipe;
const run = (blocks: unknown[], extra: Partial<BuildRecipe> = {}, facts: Facts = {}) =>
  evaluateStage({ pack, recipe: recipe(blocks, extra), inputs: { title: "T" }, facts }, "rough");
/** A colour clip for each entry: the colour is what shows what an expression came to. */
const clip = (color: unknown, as = "c") => ({ block: "color_clip", as, color, duration: 1 });
const colors = (steps: { tool: string; args: Record<string, unknown> }[]) =>
  steps.filter((s) => s.tool === "add_clips").map((s) => (s.args.clips as Array<{ color: string }>)[0]?.color);
const value = (v: unknown, vars: Record<string, unknown> = {}, facts: unknown = {}) =>
  resolveValue(
    v,
    {
      params: { ten: 10 },
      inputs: {},
      inputIds: new Set(),
      facts,
      vars: new Map(Object.entries(vars)),
      tokens: {},
      presets: {},
    },
    "t",
  );

describe("expressions", () => {
  it("work out numbers: degrees for sin and cos, rounding to digits, a positive remainder, absolute value", () => {
    expect(value({ $sin: [30] })).toBeCloseTo(0.5, 12);
    expect(value({ $cos: [60] })).toBeCloseTo(0.5, 12);
    expect(value({ $round: [{ $div: [1, 3] }, 4] })).toBe(0.3333);
    expect(value({ $round: [2.5] })).toBe(3);
    expect(value({ $mod: [-1, 3] })).toBe(2);
    expect(value({ $abs: [-2.5] })).toBe(2.5);
  });

  it("cut plain arithmetic to six decimals, as always, and keep every digit inside a function", () => {
    expect(value({ $add: [0.1, 0.2] })).toBe(0.3);
    expect(value({ $div: [1, 3] })).toBe(0.333333);
    const out = run([clip({ $if: [{ $eq: [{ $call: ["third", {}] }, 1 / 3] }, "#00FF00", "#FF0000"] })], {
      defs: { third: { params: [], return: { $div: [1, 3] } } },
    });
    expect(colors(out.steps)).toEqual(["#00FF00"]);
  });

  it("take a list written alone as one argument, and refuse what comes to no value", () => {
    expect(value({ $len: { $var: "l" } }, { l: [{ a: 1, b: 2 }, { c: 3 }, {}] })).toBe(3);
    expect(value({ $len: [{ $var: "l" }] }, { l: [1, 2] })).toBe(2);
    expect(() => value({ $at: [[1, 2], 2] })).toThrow("$at: no item 2 in a list of 2");
    expect(() => value({ $at: [[1, 2], -1] })).toThrow("no item -1");
    expect(() => value({ $mod: [3, 0] })).toThrow("$mod does not come to a number");
    expect(() => value({ $div: [1, 0] })).toThrow("$div does not come to a number");
  });

  it("read lists and objects: at, len, get, merge, with a clear error for a missing key", () => {
    expect(value({ $at: [[5, 6, 7], 1] })).toBe(6);
    expect(value({ $len: [[5, 6, 7]] })).toBe(3);
    expect(value({ $get: [{ a: 1, b: 2 }, "b"] })).toBe(2);
    expect(value({ $merge: [{ a: 1 }, { b: 2 }, { a: 3 }] })).toEqual({ a: 3, b: 2 });
    expect(() => value({ $get: [{ a: 1 }, "z"] })).toThrow("$get: no z (there is a)");
  });

  it("compare and choose: eq, lt, gt, if (only the branch taken is worked out), default", () => {
    expect(value({ $eq: [1, 1] })).toBe(true);
    expect(value({ $lt: [1, 2] })).toBe(true);
    expect(value({ $gt: [1, 2] })).toBe(false);
    expect(value({ $if: [{ $lt: [1, 2] }, "a", { $get: [{}, "never"] }] })).toBe("a");
    expect(value({ $default: [{ $fact: "none" }, 7] })).toBe(7);
    expect(value({ $default: [{ $fact: "x" }, 7] }, {}, { x: 0 })).toBe(0);
  });

  it("$var takes a name and a path into its value", () => {
    expect(value({ $var: "e.t0" }, { e: { t0: 4 } })).toBe(4);
    expect(value({ $var: "e.missing" }, { e: {} })).toBeUndefined();
    expect(() => value({ $var: "nope" })).toThrow("$var nope is used before it is defined");
  });
});

describe("let, for_each, when and assert", () => {
  it("let works values out one after the other, and for_each repeats entries with the item and its place", () => {
    const out = run([
      { let: { a: 2, b: { $mul: [{ $var: "a" }, 3] } } },
      {
        for_each: [10, 20, 30],
        item: "x",
        index: "n",
        blocks: [clip({ $if: [{ $eq: [{ $var: "n" }, 1] }, "#00FF00", "#FF0000"] })],
      },
      clip("#0000FF", "d"),
    ]);
    expect(colors(out.steps)).toEqual(["#FF0000", "#00FF00", "#FF0000", "#0000FF"]);
  });

  it("loops can nest, and the loop names are given back after the loop", () => {
    const out = run([
      { let: { x: "outer" } },
      { for_each: [1, 2], item: "x", blocks: [{ for_each: [1, 2, 3], item: "y", blocks: [clip("#111111")] }] },
      clip({ $if: [{ $eq: [{ $var: "x" }, "outer"] }, "#222222", "#333333"] }, "d"),
    ]);
    expect(colors(out.steps)).toHaveLength(7);
    expect(colors(out.steps).at(-1)).toBe("#222222");
  });

  it("when runs an entry only when its expression is true; a for_each over a list that is empty does nothing", () => {
    const out = run([
      { for_each: [], blocks: [clip("#111111")] },
      { ...clip("#222222"), when: { $lt: [1, 0] } },
      { ...clip("#333333", "d"), when: { $lt: [0, 1] } },
    ]);
    expect(colors(out.steps)).toEqual(["#333333"]);
  });

  it("assert stops the build with its message and the place of the entry", () => {
    expect(() =>
      run([{ for_each: [1, 2, 3], blocks: [{ assert: { $lt: [{ $var: "item" }, 3] }, message: "too big" }] }]),
    ).toThrow("build.stages.rough[0](item 2).blocks[0]: too big");
  });

  it("a loop over more than MAX_LOOP items, or a list that is not one, is refused", () => {
    expect(() => run([{ for_each: Array.from({ length: MAX_LOOP + 1 }, () => 0), blocks: [] }])).toThrow("more than");
    expect(() => run([{ for_each: 5, blocks: [] }])).toThrow("for_each: must be a list");
  });

  it("a recipe that runs more entries than the stage may is stopped", () => {
    const loop = { for_each: Array.from({ length: 400 }, () => 0), blocks: [{ let: { z: 1 } }] };
    expect(() => run(Array.from({ length: 14 }, () => loop))).toThrow("more than 5000 entries");
  });
});

describe("defs and $call", () => {
  const defs = {
    twice: {
      params: ["n"],
      let: { m: { $mul: [{ $var: "n" }, 2] } },
      return: { $add: [{ $var: "m" }, { $param: "ten" }] },
    },
  };
  it("call a function with named arguments; it sees only its parameters and the recipe's params", () => {
    const out = run([clip({ $if: [{ $eq: [{ $call: ["twice", { n: 4 }] }, 18] }, "#00FF00", "#FF0000"] })], { defs });
    expect(colors(out.steps)).toEqual(["#00FF00"]);
    expect(() => run([clip({ $call: ["twice", {}] })], { defs })).toThrow("needs the argument n");
    expect(() => run([clip({ $call: ["nobody", {}] })], { defs })).toThrow("no such function");
  });

  it("a function with no parameters may be called with its name alone or in a list", () => {
    const one = { one: { params: [], return: "#00FF00" } };
    expect(colors(run([clip({ $call: ["one"] }), clip({ $call: "one" }, "d")], { defs: one }).steps)).toEqual([
      "#00FF00",
      "#00FF00",
    ]);
  });

  it("a function that calls itself stops", () => {
    const loop = { again: { params: [], return: { $call: ["again", {}] } } };
    expect(() => run([clip({ $call: ["again", {}] })], { defs: loop })).toThrow("too deep");
  });
});

describe("files named by an expression", () => {
  const overlay = (paths: unknown, extra: Record<string, unknown> = {}) => ({
    block: "overlays",
    as: "o",
    paths,
    at: 0,
    duration: 1,
    frame: { x: 0, y: 0, width: 1, height: 1 },
    ...extra,
  });
  it("may pick an asset of the pack from a map, and nothing else", () => {
    const ok = run([
      { let: { files: { beard: { $asset: "reusable/hat-beard.svg" } } } },
      overlay({ $get: [{ $var: "files" }, "beard"] }),
    ]);
    const overlays = (ok.steps[0]?.args.overlays ?? []) as Array<{ path: string }>;
    expect(overlays[0]?.path).toBe(path.join(dir, "reusable", "hat-beard.svg"));
    expect(() =>
      run([{ let: { files: { x: "C:/secret.svg" } } }, overlay({ $get: [{ $var: "files" }, "x"] })]),
    ).toThrow("neither an $input nor an $asset");
  });

  it("the check refuses a file argument that is a plain text, and accepts an expression for one", () => {
    const check = (blocks: unknown[]) => checkRecipe(pack, recipe(blocks)).map((p) => p.message);
    expect(check([overlay("C:/a.svg")]).join(" ")).toContain("must be an $input or $asset reference");
    expect(check([{ let: { f: { $asset: "reusable/hat-beard.svg" } } }, overlay({ $var: "f" })])).toEqual([]);
  });
});

describe("the check of a recipe with the new entries", () => {
  const problems = (blocks: unknown[], extra: Partial<BuildRecipe> = {}) =>
    checkRecipe(pack, recipe(blocks, extra)).map((p) => p.message);
  it("names a variable used before a let defines it, in the same let and elsewhere", () => {
    expect(problems([{ let: { a: { $var: "b" }, b: "#112233" } }]).join(" ")).toContain(
      "$var b is used before it is defined",
    );
    expect(problems([{ let: { a: "#112233", b: { $var: "a" } } }, clip({ $var: "b" })])).toEqual([]);
  });
  it("knows the loop names inside the loop only", () => {
    expect(problems([{ for_each: ["#112233"], item: "x", blocks: [clip({ $var: "x" })] }])).toEqual([]);
    expect(problems([{ for_each: ["#112233"], item: "x", blocks: [] }, clip({ $var: "x" })]).join(" ")).toContain(
      "$var x is used before it is defined",
    );
  });
  it("checks an entry in the order it runs: its let before its assert", () => {
    expect(problems([{ let: { x: 1 }, assert: { $lt: [{ $var: "x" }, 2] }, message: "small" }])).toEqual([]);
  });
  it("refuses an entry that is nothing, a for_each without blocks, an assert without a message and a bad function", () => {
    expect(problems([{}]).join(" ")).toContain("must name a block, or be a let, for_each or assert");
    expect(problems([{ for_each: [1] }]).join(" ")).toContain("a for_each needs the entries to repeat");
    expect(problems([{ assert: true }]).join(" ")).toContain("an assert needs what to say");
    expect(problems([], { defs: { f: { params: [1], return: 1 } } as never }).join(" ")).toContain(
      "params: must be a list of names",
    );
    expect(problems([clip({ $call: ["nobody", {}] })]).join(" ")).toContain("no such function in build.defs");
  });
});

describe("a block in a mode", () => {
  it("is looked up even when the stage is built in the other mode, so a misspelt block fails in both", () => {
    expect(() =>
      run([{ block: "colr_clip", when_mode: "single-project", as: "c", color: "#000000", duration: 1 }]),
    ).toThrow("unknown block colr_clip");
  });
});

describe("$map, $flat and overlay_items", () => {
  it("$map works a body out for each item, with its place, and $flat takes the lists one level down", () => {
    expect(value({ $map: [[1, 2, 3], "x", { $mul: [{ $var: "x" }, 2] }] })).toEqual([2, 4, 6]);
    expect(value({ $map: [["a", "b"], ["x", "n"], { $var: "n" }] })).toEqual([0, 1]);
    expect(value({ $flat: [[1, 2], [3]] })).toEqual([1, 2, 3]);
    expect(value({ $flat: { $map: [[1, 2], "x", [{ $var: "x" }, { $var: "x" }]] } })).toEqual([1, 1, 2, 2]);
    // the names are the body's only: outside, the value of before
    expect(value({ $map: [[5], "y", { $var: "y" }] }, { y: 1 })).toEqual([5]);
    expect(() => value({ $map: [5, "x", 1] })).toThrow("$map needs a list");
    expect(() => value({ $flat: [1, 2] })).toThrow("$flat needs a list of lists");
  });

  const frame = { x: 0, y: 0, width: 0.5, height: 0.5 };
  const beard = { $asset: "reusable/hat-beard.svg" };
  it("overlay_items adds overlays one by one in as few calls as VN takes, each with its own start, length and frame", () => {
    const items = { $map: [[0, 1, 2], "n", { path: beard, at: { $var: "n" }, duration: 0.5, frame, fit: "fit" }] };
    const out = run([{ block: "overlay_items", as: "o", items }]);
    const added = out.steps.filter((s) => s.tool === "add_overlay");
    expect(added).toHaveLength(1);
    expect(((added[0]?.args.overlays ?? []) as Array<{ atSec: number }>).map((o) => o.atSec)).toEqual([0, 1, 2]);
    const many = { $map: [Array.from({ length: 31 }, (_, i) => i), "n", { color: "#000000", at: 0, duration: 1 }] };
    expect(
      run([{ block: "overlay_items", as: "o", items: many }]).steps.filter((s) => s.tool === "add_overlay"),
    ).toHaveLength(2);
  });

  it("overlay_items takes only the pack's files, however the list is built", () => {
    const items = (path: unknown) => [{ path, at: 0, duration: 1, frame, fit: "fit" }];
    expect(() =>
      run([
        { let: { p: "C:/elsewhere.svg" } },
        { block: "overlay_items", as: "o", items: { $map: [[1], "x", items({ $var: "p" })[0]] } },
      ]),
    ).toThrow("items.path: C:/elsewhere.svg is neither an $input nor an $asset");
    const problems = checkRecipe(pack, recipe([{ block: "overlay_items", as: "o", items: items("C:/a.svg") }])).map(
      (p) => p.message,
    );
    expect(problems.join(" ")).toContain("must be an $input or $asset reference");
    expect(() =>
      run([{ block: "overlay_items", as: "o", items: [{ path: beard, at: 0, duration: 1, size: 2 }] }]),
    ).toThrow("items[0].size: unknown field");
  });

  it("the check knows the names a $map gives its body, and only there", () => {
    const problems = (blocks: unknown[]) => checkRecipe(pack, recipe(blocks)).map((p) => p.message);
    const items = { $map: [["#112233"], "c", { color: { $var: "c" }, at: 0, duration: 1 }] };
    expect(problems([{ block: "overlay_items", as: "o", items }])).toEqual([]);
    expect(problems([{ block: "overlay_items", as: "o", items }, clip({ $var: "c" })]).join(" ")).toContain(
      "$var c is used before it is defined",
    );
  });
});

describe("$chars", () => {
  it("splits text into its characters, a whole character each", () => {
    expect(value({ $chars: ["VN Design"] })).toEqual(["V", "N", " ", "D", "e", "s", "i", "g", "n"]);
    expect(value({ $chars: "ab" })).toEqual(["a", "b"]);
    // an accent, an emoji with a joiner and a flag are one character each
    expect(value({ $chars: ["e\u0301👩\u200d💻🇨🇳"] })).toEqual(["e\u0301", "👩\u200d💻", "🇨🇳"]);
    expect(value({ $chars: [""] })).toEqual([]);
  });

  it("takes the text a reference gives, and is an error on anything but text", () => {
    expect(value({ $chars: [{ $var: "word" }] }, { word: "go" })).toEqual(["g", "o"]);
    expect(() => value({ $chars: [5] })).toThrow("$chars needs text");
  });

  it("gives one title_text per letter with for_each", () => {
    const letters = { $chars: "VN" };
    const out = run([
      {
        for_each: letters,
        item: "c",
        index: "i",
        blocks: [
          {
            block: "title_text",
            as: "letters",
            content: { $var: "c" },
            at: { $mul: [{ $var: "i" }, 0.1] },
            duration: 1,
            font_size: 20,
            x: 0.5,
            y: 0.5,
          },
        ],
      },
    ]);
    expect(out.steps.filter((s) => s.tool === "add_text").map((s) => s.args.content)).toEqual(["V", "N"]);
  });
});

describe("$text_width", () => {
  const look = { size: 10, font: "Inter-Bold" };
  it("is the width title_text holds an edge by, so a title and a pill can be sized by the same estimate", () => {
    const w = value({ $text_width: ["Motion is only", look] }) as number;
    expect(w).toBeGreaterThan(0);
    const out = run([
      {
        block: "title_text",
        as: "t",
        content: "Motion is only",
        at: 0,
        duration: 1,
        font: "Inter-Bold",
        font_size: 10,
        left: 0.2,
      },
    ]);
    const add = out.steps.find((s) => s.tool === "add_text");
    expect(add?.args.x).toBeCloseTo(0.2 + w / 2, 3);
  });
  it("grows with the words, the size and the letter spacing, and ignores nothing it was given", () => {
    const at = (text: string, extra: Record<string, unknown> = {}) =>
      value({ $text_width: [text, { ...look, ...extra }] }) as number;
    expect(at("Motion is only stills")).toBeGreaterThan(at("Motion is only"));
    expect(at("Motion", { size: 20 })).toBeCloseTo(at("Motion") * 2, 6);
    expect(at("Motion", { letter_spacing: 10 })).toBeGreaterThan(at("Motion"));
    expect(at("Motion", { text_case: "upper" })).not.toBe(at("Motion"));
  });
  it("needs a text and a size", () => {
    expect(() => value({ $text_width: [3, look] })).toThrow(/text_width/);
    expect(() => value({ $text_width: ["a", {}] })).toThrow(/text_width/);
  });
});

describe("$input index as an expression", () => {
  it("takes the entry a loop's place names", () => {
    const rows = resolveValue(
      { $map: [[0, 1, 2], "k", { $default: [{ $input: "words", index: { $var: "k" } }, "-"] }] },
      {
        params: {},
        inputs: { words: ["a", "b"] },
        inputIds: new Set(["words"]),
        facts: {},
        vars: new Map(),
        tokens: {},
        presets: {},
      },
      "t",
    );
    expect(rows).toEqual(["a", "b", "-"]);
  });
  it("still refuses an index that is not a whole number", () => {
    const ctx = {
      params: {},
      inputs: { words: ["a"] },
      inputIds: new Set(["words"]),
      facts: {},
      vars: new Map(),
      tokens: {},
      presets: {},
    };
    expect(() => resolveValue({ $input: "words", index: { $add: [0.5, 0] } }, ctx, "t")).toThrow(/whole number/);
    expect(() => resolveValue({ $input: "words", index: -1 }, ctx, "t")).toThrow(/whole number/);
  });
});
