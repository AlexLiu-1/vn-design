import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { parseSrt } from "../src/analyze/srt.js";
import { groupCaptionWords } from "../src/captions/group.js";
import { main } from "../src/cli/main.js";
import type { LoadedPack } from "../src/pack/load.js";
import { evaluateStage, placeholderFacts } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { validateFacts } from "../src/sequence/facts.js";
import type { Facts, Stage } from "../src/sequence/types.js";
import { memoryIo } from "./helpers/io.js";

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [],
  tokens: {},
  checklist: [],
  presets: {},
  vn: {},
} as unknown as LoadedPack;

const callout = (id: string, startSec: number, endSec: number, title = "47%", text = "Motion graphics") => ({
  id,
  title,
  text,
  startSec,
  endSec,
  durationSec: endSec - startSec,
});

const recipe = (blocks: Record<string, unknown>[], stage: Stage = "rough"): BuildRecipe =>
  ({ name: "demo", params: {}, stages: { [stage]: { requires: [], record: [], blocks } } }) as unknown as BuildRecipe;
const run = (blocks: Record<string, unknown>[], facts: Facts = {}, stage: Stage = "rough") =>
  evaluateStage({ pack, recipe: recipe(blocks, stage), inputs: {}, facts: { projectId: "p", ...facts } }, stage);

const panels = [callout("c1", 1.2, 3.76), callout("c2", 7.32, 12.24, "3 out of 4", "lack editing skills")];

describe("callouts in the facts", () => {
  it("are lists of timed callouts by kind, each like a page: an id, a title, a text and its time", () => {
    const f = validateFacts({
      callouts: { panel: panels, takeover: [callout("t1", 3.8, 7.3, "62%", "Static content")] },
    });
    expect(f.callouts?.panel).toHaveLength(2);
    expect(f.callouts?.takeover?.[0]?.title).toBe("62%");
  });

  it("refuses an unknown kind, a bad callout and a repeated id", () => {
    expect(() => validateFacts({ callouts: { banner: panels } })).toThrow("facts.callouts.banner");
    expect(() => validateFacts({ callouts: { panel: [callout("c1", 3, 3)] } })).toThrow("facts.callouts.panel[0]");
    expect(() => validateFacts({ callouts: { panel: [callout("c1", 1, 2), callout("c1", 3, 4)] } })).toThrow(
      "c1 is used twice",
    );
    expect(() => validateFacts({ callouts: [] })).toThrow("facts.callouts");
  });

  it("a dry run has one callout of every kind, so a recipe that uses them can be checked", () => {
    const f = placeholderFacts();
    expect(Object.keys(f.callouts ?? {}).sort()).toEqual(["brand", "panel", "side", "takeover"]);
    for (const list of Object.values(f.callouts ?? {})) expect(list.length).toBeGreaterThan(0);
  });
});

describe("page_blocks", () => {
  const blocks = (extra: Record<string, unknown> = {}, facts: Facts = { callouts: { panel: panels } }) =>
    run(
      [
        {
          block: "page_blocks",
          as: "panel_bg",
          pages: { $fact: "callouts.panel" },
          color: "#FFFFFF",
          frame: { x: 0, y: 0.77, width: 0.5, height: 0.125 },
          ...extra,
        },
      ],
      facts,
    );

  it("puts a colour block over the time of each item, with its frame", () => {
    const out = blocks();
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]?.tool).toBe("add_overlay");
    expect(out.steps[0]?.saveAs).toBe("panel_bg");
    expect(out.steps[0]?.args.overlays).toEqual([
      { color: "#FFFFFF", atSec: 1.2, durationSec: 2.56, frame: { x: 0, y: 0.77, width: 0.5, height: 0.125 } },
      { color: "#FFFFFF", atSec: 7.32, durationSec: 4.92, frame: { x: 0, y: 0.77, width: 0.5, height: 0.125 } },
    ]);
  });

  it("can start at the end of each item, earlier or later by an offset, for a set length (a wipe across a cut)", () => {
    const out = blocks({ from: "end", offset: -0.2, duration: 0.6 });
    const overlays = out.steps[0]?.args.overlays as Array<Record<string, unknown>>;
    expect(overlays.map((o) => [o.atSec, o.durationSec])).toEqual([
      [3.56, 0.6],
      [12.04, 0.6],
    ]);
    const before = blocks({ offset: -0.3, duration: 0.6 }).steps[0]?.args.overlays as Array<Record<string, unknown>>;
    expect(before.map((o) => o.atSec)).toEqual([0.9, 7.02]);
  });

  it("a block that starts later than its page and has no length of its own ends with the page", () => {
    const overlays = blocks({ offset: 0.5 }).steps[0]?.args.overlays as Array<Record<string, unknown>>;
    expect(overlays.map((o) => [o.atSec, o.durationSec])).toEqual([
      [1.7, 2.06],
      [7.82, 4.42],
    ]);
    expect(() => blocks({ offset: 2.55 })).toThrow("page_blocks.offset");
  });

  it("never starts before 0", () => {
    const out = blocks({ offset: -5, duration: 0.6 });
    const overlays = (out.steps[0]?.args.overlays ?? []) as Array<Record<string, unknown>>;
    expect(overlays[0]?.atSec).toBe(0);
  });

  it("does nothing when the list is not there and the block is optional, and fails when it is not", () => {
    const none = blocks({ optional: true }, {});
    expect(none.steps).toEqual([]);
    expect(() => blocks({}, {})).toThrow("page_blocks.pages");
  });

  it("checks the colour and the frame", () => {
    expect(() => blocks({ color: "pink-ish" })).toThrow("page_blocks.color");
    expect(() => blocks({ frame: { x: 0, y: 0, width: 0 } })).toThrow("page_blocks.frame");
  });
});

describe("a list that may be empty", () => {
  it("page_titles does nothing when the list is not there and the block is optional", () => {
    const out = run([{ block: "page_titles", as: "t", pages: { $fact: "callouts.side" }, optional: true }]);
    expect(out.steps).toEqual([]);
  });

  it("length_of gives 0 for a list that is not there when optional, and animate_items does nothing for 0", () => {
    const out = run(
      [
        { block: "length_of", as: "n", list: { $fact: "callouts.side" }, optional: true },
        { block: "animate_items", ref: "side_bg", count: { $var: "n" }, animation: "slide-from-right", duration: 0.8 },
      ],
      {},
      "style",
    );
    expect(out.steps).toEqual([]);
    expect(() => run([{ block: "length_of", as: "n", list: { $fact: "callouts.side" } }])).toThrow("length_of.list");
  });
});

describe("groupCaptionWords", () => {
  const cue = (text: string, startSec: number, endSec: number) => ({ index: 1, startSec, endSec, text });

  it("cuts a caption into groups of at most so many words, and shares its time by the letters", () => {
    const out = groupCaptionWords([cue("We asked what you needed.", 0, 2.5)], 3);
    expect(out.map((c) => c.text)).toEqual(["We asked what", "you needed."]);
    expect(out[0]?.startSec).toBe(0);
    expect(out.at(-1)?.endSec).toBe(2.5);
    expect(out[0]?.endSec).toBe(out[1]?.startSec);
    // 11 letters against 9: the first group is longer
    expect((out[0]?.endSec ?? 0) - (out[0]?.startSec ?? 0)).toBeCloseTo(2.5 * (11 / 20), 2);
  });

  it("ends a group after a comma or a sentence end, as a pause would", () => {
    const out = groupCaptionWords(
      [cue("Forty-seven percent said motion graphics, sixty-two said more. Then stop", 0, 6)],
      3,
    );
    expect(out.map((c) => c.text)).toEqual([
      "Forty-seven percent said",
      "motion graphics,",
      "sixty-two said more.",
      "Then stop",
    ]);
  });

  it("counts a Chinese character as a third of a word and joins them without spaces", () => {
    const zh = String.fromCodePoint(0x6211, 0x4eec, 0x95ee, 0x4e86, 0x4f60, 0x4eec, 0x9700, 0x8981, 0x4ec0, 0x4e48);
    const out = groupCaptionWords([cue(zh, 0, 3)], 3);
    expect(out.map((c) => c.text)).toEqual([zh.slice(0, 9), zh.slice(9)]);
  });

  it("keeps a Chinese quote or bracket with the character next to it: no space, no caption that starts with a closer", () => {
    const c = (...codes: number[]) => String.fromCodePoint(...codes);
    // he said, in corner quotes, "good." and then left
    const quoted = c(0x4ed6, 0x8bf4, 0x300c, 0x597d, 0x7684, 0x3002, 0x300d, 0x7136, 0x540e, 0x8d70, 0x4e86);
    const out = groupCaptionWords([cue(quoted, 0, 6)], 3);
    expect(out.map((g) => g.text)).toEqual([
      c(0x4ed6, 0x8bf4, 0x300c, 0x597d, 0x7684, 0x3002, 0x300d),
      c(0x7136, 0x540e, 0x8d70, 0x4e86),
    ]);
    // (the law) says so, in full-width brackets
    const bracketed = c(0xff08, 0x6cd5, 0x5f8b, 0xff09, 0x89c4, 0x5b9a, 0x5982, 0x6b64);
    expect(groupCaptionWords([cue(bracketed, 0, 6)], 3).map((g) => g.text)).toEqual([bracketed]);
    expect(out.every((g) => !g.text.includes(" "))).toBe(true);
  });

  it("keeps every cue's time and leaves a short caption as it is", () => {
    const out = groupCaptionWords([cue("Hello there", 1, 2), cue("Again", 2.5, 3)], 3);
    expect(out.map((c) => [c.text, c.startSec, c.endSec])).toEqual([
      ["Hello there", 1, 2],
      ["Again", 2.5, 3],
    ]);
    expect(out.map((c) => c.index)).toEqual([1, 2]);
  });
});

describe("vn-design captions group", () => {
  it("writes an SRT of short groups and says how many", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-cap-"));
    const src = path.join(dir, "in.srt");
    const out = path.join(dir, "out.srt");
    await writeFile(src, "1\n00:00:00,000 --> 00:00:02,500\nWe asked what you needed.\n");
    const io = memoryIo();
    expect(await main(["captions", "group", "--srt", src, "--max-words", "3", "--out", out], io)).toBe(0);
    expect(parseSrt(await readFile(out, "utf8")).cues.map((c) => c.text)).toEqual(["We asked what", "you needed."]);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ wrote: out, cues: 2, from: 1 });
  });

  it("needs a file, an output and a positive whole number of words", async () => {
    const a = memoryIo();
    expect(await main(["captions", "group", "--out", "x.srt"], a)).toBe(2);
    expect(a.err.join("")).toContain("--srt");
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-cap-"));
    const src = path.join(dir, "in.srt");
    await writeFile(src, "1\n00:00:00,000 --> 00:00:01,000\nHi.\n");
    const b = memoryIo();
    expect(await main(["captions", "group", "--srt", src, "--max-words", "0", "--out", "x.srt"], b)).toBe(2);
    expect(b.err.join("")).toContain("--max-words");
  });
});

describe("follow_callouts: a picture that moves to a new place at each callout", () => {
  const S0 = { x: 0.5, y: 0.5, scale: 1 };
  const LEFT = { x: 0.75, y: 0.44, scale: 0.75 };
  const LEFT2 = { x: 0.75, y: 0.42, scale: 0.8 };
  const RIGHT = { x: 0.25, y: 0.44, scale: 0.75 };
  const END = { x: 0.5, y: 0.5, scale: 1.5 };
  const block = (extra: Record<string, unknown> = {}) => ({
    block: "follow_callouts",
    ref: "aroll",
    start: S0,
    states: { panel: [LEFT, LEFT2], side: [RIGHT] },
    move_sec: 0.25,
    easing: "quart-out",
    ...extra,
  });
  const facts = (callouts: Facts["callouts"]): Facts => ({ callouts, items: { aroll: ["a1"] } });
  const frames = (out: ReturnType<typeof run>) =>
    ((out.steps[0]?.args.keyframes ?? []) as Array<Record<string, unknown>>).map((f) => [
      f.atSec,
      f.x,
      f.y,
      f.scale,
      f.easing,
    ]);

  it("holds the place until a callout starts, then moves to the place of its kind in move_sec", () => {
    const out = run(
      [block()],
      facts({ panel: [callout("c1", 2, 5), callout("c2", 6, 9)], side: [callout("s1", 10, 12)] }),
    );
    expect(out.steps.map((s) => s.tool)).toEqual(["set_keyframes"]);
    expect(frames(out)).toEqual([
      [0, 0.5, 0.5, 1, undefined],
      [2, 0.5, 0.5, 1, undefined],
      [2.25, 0.75, 0.44, 0.75, "quart-out"],
      [6, 0.75, 0.44, 0.75, undefined],
      [6.25, 0.75, 0.42, 0.8, "quart-out"],
      [10, 0.75, 0.42, 0.8, undefined],
      [10.25, 0.25, 0.44, 0.75, "quart-out"],
    ]);
  });

  it("goes to the end place after the last callout, when one is given", () => {
    const out = run([block({ end: END })], facts({ panel: [callout("c1", 2, 5)] }));
    expect(frames(out).slice(-2)).toEqual([
      [5, 0.75, 0.44, 0.75, undefined],
      [5.25, 0.5, 0.5, 1.5, "quart-out"],
    ]);
  });

  it("uses the places of a kind in turn, and a kind without places is skipped", () => {
    const out = run(
      [block({ states: { panel: [LEFT, LEFT2] } })],
      facts({ panel: [callout("c1", 1, 2), callout("c2", 3, 4), callout("c3", 5, 6)], side: [callout("s1", 7, 8)] }),
    );
    const places = frames(out)
      .filter((f) => f[4] === "quart-out")
      .map((f) => f[3]);
    expect(places).toEqual([0.75, 0.8, 0.75]);
  });

  it("moves each callout in order of time whatever its kind, and never two keyframes within 0.05 s", () => {
    const out = run([block()], facts({ panel: [callout("c1", 4, 5)], side: [callout("s1", 1, 3.9)] }));
    const times = frames(out).map((f) => f[0] as number);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (let i = 1; i < times.length; i++)
      expect((times[i] as number) - (times[i - 1] as number)).toBeGreaterThan(0.05);
    // two callouts that start right after each other: the second move waits for the first
    const close = run([block()], facts({ panel: [callout("c1", 1, 1.1), callout("c2", 1.1, 2)] }));
    const t2 = frames(close).map((f) => f[0] as number);
    for (let i = 1; i < t2.length; i++) expect((t2[i] as number) - (t2[i - 1] as number)).toBeGreaterThan(0.05);
  });

  it("with no callouts only the first place is set", () => {
    expect(frames(run([block()], facts({})))).toEqual([[0, 0.5, 0.5, 1, undefined]]);
  });

  it("refuses a kind that is not a callout kind, a bad place and the wrong number of items", () => {
    expect(() => run([block({ states: { banner: [LEFT] } })], facts({}))).toThrow("follow_callouts.states.banner");
    expect(() => run([block({ start: { x: 0.5 } })], facts({}))).toThrow("follow_callouts.start");
    expect(() => run([block({ states: { panel: [] } })], facts({}))).toThrow("follow_callouts.states.panel");
    expect(() => run([block()], { callouts: {}, items: {} })).toThrow("facts.items.aroll");
  });
});
