import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { numberFlag } from "../src/cli/args.js";
import { writeFileEnsured } from "../src/pack/files.js";
import { round2, round3 } from "../src/util/round.js";
import { spanOf, startsOf } from "../src/util/spans.js";

describe("round", () => {
  it("rounds to hundredths and thousandths", () => {
    expect(round2(1.005 + 0.2349)).toBe(1.24);
    expect(round3(0.30000000000000004)).toBe(0.3);
    expect(round3(2.0005)).toBe(2.001);
  });
});

describe("numberFlag", () => {
  const f = (v: string | undefined, rule = {}) => numberFlag({ n: v }, "n", rule);

  it("returns nothing for a flag that is not given, unless it is required", () => {
    expect(f(undefined)).toBeUndefined();
    expect(() => f(undefined, { required: true })).toThrow("give --n");
  });

  it("reads a number, and refuses what is not one", () => {
    expect(f("2.5")).toBe(2.5);
    for (const bad of ["abc", "", "-1", "Infinity"])
      expect(() => f(bad), bad).toThrow("--n must be a number of 0 or more");
  });

  it("applies positive, integer and max, and names the rule in the message", () => {
    expect(() => f("0", { positive: true })).toThrow("--n must be a positive number: 0");
    expect(() => f("2.5", { integer: true })).toThrow("--n must be a whole number of 0 or more: 2.5");
    expect(() => f("0", { positive: true, integer: true })).toThrow("--n must be a positive whole number: 0");
    expect(f("3", { positive: true, integer: true })).toBe(3);
    expect(() => f("1.5", { max: 1 })).toThrow("--n must be a number from 0 to 1: 1.5");
    expect(f("0.0005", { max: 1 })).toBe(0.0005);
  });
});

describe("spans", () => {
  it("spanOf accepts a time range and refuses the rest, naming where", () => {
    expect(spanOf({ startSec: 1, endSec: 2, id: "x" }, "a")).toEqual({ startSec: 1, endSec: 2 });
    for (const bad of [
      null,
      5,
      {},
      { startSec: 2, endSec: 2 },
      { startSec: -1, endSec: 2 },
      { startSec: 1, endSec: Number.NaN },
    ]) {
      expect(() => spanOf(bad, "clips[3]")).toThrow("clips[3] needs startSec and endSec");
    }
  });

  it("startsOf gives where each length starts when they play one after another", () => {
    expect(startsOf([10, 12, 8])).toEqual([0, 10, 22]);
    expect(startsOf([0.1, 0.2, 0.3])).toEqual([0, 0.1, 0.3]);
    expect(startsOf([])).toEqual([]);
  });
});

describe("writeFileEnsured", () => {
  it("makes the folders and writes the file", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-w-"));
    const file = path.join(dir, "a", "b", "c.txt");
    await writeFileEnsured(file, "hello");
    expect(await readFile(file, "utf8")).toBe("hello");
    await writeFileEnsured(file, "again");
    expect(await readFile(file, "utf8")).toBe("again");
  });
});
