import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { type RefContext, resolveValue } from "../src/recipe/refs.js";

const ctx: RefContext = {
  params: { rows: 3, duration_sec: 12 },
  inputs: { title: "Night", photos: ["a.png", "b.png"] },
  inputIds: new Set(["title", "photos", "music"]),
  facts: { music: { beatsSec: [1, 2] }, image: { path: "a.png", width: 10, height: 20 } },
  vars: new Map<string, unknown>([["cells", [1, 2, 3]]]),
  tokens: { colors: { accent: { value: "#FFCC00" } } },
  presets: { music: { kind: "music", id: "m1" }, cell_in: { kind: "clip_animation", id: null, tool_value: null } },
};
const r = (v: unknown) => resolveValue(v, ctx, "build.stages.rough[0]");

describe("resolveValue", () => {
  it("resolves each reference kind", () => {
    expect(r({ $param: "rows" })).toBe(3);
    expect(r({ $input: "photos" })).toEqual(["a.png", "b.png"]);
    expect(r({ $input: "music" })).toBeUndefined();
    expect(r({ $fact: "music.beatsSec" })).toEqual([1, 2]);
    expect(r({ $fact: "music.missing" })).toBeUndefined();
    expect(r({ $var: "cells" })).toEqual([1, 2, 3]);
    expect(r({ $token: "colors.accent.value" })).toBe("#FFCC00");
    expect(r({ $token: "fonts.title.family" })).toBeUndefined();
    expect(r({ $preset: "music" })).toBe("m1");
    expect(r({ $preset: "cell_in", field: "tool_value" })).toBeNull();
  });

  it("does arithmetic, nested, without float noise", () => {
    expect(r({ $sub: [{ $param: "duration_sec" }, 0.5] })).toBe(11.5);
    expect(r({ $mul: [{ $param: "rows" }, 3] })).toBe(9);
    expect(r({ $div: [1, 2] })).toBe(0.5);
    expect(r({ $min: [0.3, 0.4] })).toBe(0.3);
    expect(r({ $max: [0.1, 0.2] })).toBe(0.2);
    expect(r({ $add: [0.1, 0.2] })).toBe(0.3);
  });

  it("resolves inside arrays and objects", () => {
    expect(r([{ $param: "rows" }, { a: { $input: "title" } }])).toEqual([3, { a: "Night" }]);
  });

  it.each([
    [{ $foo: 1 }, "build.stages.rough[0]: unknown reference $foo"],
    [{ $ref: "project" }, "build.stages.rough[0]: unknown reference $ref"],
    [{ $param: "cols" }, "build.stages.rough[0]: unknown param cols"],
    [{ $input: "logo" }, "build.stages.rough[0]: unknown input logo"],
    [{ $var: "order" }, "build.stages.rough[0]: $var order is used before it is defined"],
    [{ $preset: "font" }, "build.stages.rough[0]: preset role font is not in reusable/vn-presets.json"],
    [{ $add: [1, "x"] }, "build.stages.rough[0]: $add needs numbers"],
  ])("%j -> %s", (value, message) => {
    expect(() => r(value)).toThrow(UsageError);
    expect(() => r(value)).toThrow(message);
  });
});
