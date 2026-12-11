import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { validateFacts } from "../src/sequence/facts.js";
import type { Facts, Sequence } from "../src/sequence/types.js";

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "packs",
  "video-style",
  "bust-face-expressions",
);
const inputs = { title: "Rig" };
let pack: LoadedPack;

type Effect = { name?: string; t0: number; D: number; react: string; hold: string; hats: string[] };
const timeline = (effects: Effect[], total = 15) => ({ total_sec: total, intro: { D: 0.5, expr: "faceA" }, effects });
/** How many items the rig adds: the character, the greeting face, two faces and the headwear of each effect. */
const count = (effects: Effect[]) => 4 + effects.reduce((n, e) => n + 2 + e.hats.length, 0);
const rough = (tl?: unknown): Sequence =>
  buildSequence({ pack, inputs, facts: { projectId: "p", ...(tl ? { timeline: tl } : {}) } as Facts, stage: "rough" });
const styleOf = (tl: unknown, n: number): Sequence =>
  buildSequence({
    pack,
    inputs,
    facts: { projectId: "p", timeline: tl, items: { rig: Array.from({ length: n }, (_, i) => `rig-${i}`) } } as Facts,
    stage: "style",
  });
const style = (effects: Effect[], total = 15): Sequence => styleOf(timeline(effects, total), count(effects));
const keyframesOf = (seq: Sequence, index: number) =>
  seq.steps
    .filter((s) => s.tool === "set_keyframes" && (s.args.itemId as { index: number }).index === index)
    .flatMap((s) => s.args.keyframes as Array<Record<string, number | string>>);
const overlays = (seq: Sequence) =>
  seq.steps
    .filter((s) => s.tool === "add_overlay")
    .flatMap((s) => s.args.overlays as Array<{ path: string; atSec: number; durationSec: number }>);

const one: Effect = { name: "Santa Hat", t0: 0.5, D: 1.5, react: "faceL", hold: "faceA", hats: ["SantaA"] };
const two: Effect = { name: "Tree Hat", t0: 2.5, D: 1.5, react: "faceS", hold: "faceB", hats: ["TreeHat", "Beard"] };

beforeAll(async () => {
  pack = await loadPack(dir);
});

describe("effect_rig: the pack's own timeline", () => {
  it("adds a background clip, then the character, the greeting face, two faces for each effect and the headwear", () => {
    const seq = rough();
    expect(seq.steps[0]).toMatchObject({ tool: "add_clips", saveAs: "rig_main" });
    expect(seq.steps[0]?.args).toMatchObject({ clips: [{ color: "#1B2644", durationSec: 15 }] });
    const list = overlays(seq);
    expect(list).toHaveLength(35);
    const files = list.map((o) => path.basename(o.path));
    expect(files.slice(0, 3)).toEqual(["character-hair-back.svg", "character-body.svg", "character-head.svg"]);
    expect(files[3]).toBe("expression-a-grin.svg");
    expect(files.slice(4, 24).every((f) => f.startsWith("expression-"))).toBe(true);
    expect(files.slice(24).every((f) => f.startsWith("hat-"))).toBe(true);
    // the reaction face ends when the held one starts, so there is one switch and no overlap
    expect(list[4]).toMatchObject({ atSec: 0.5, durationSec: 0.6 });
    expect(list[5]).toMatchObject({ atSec: 1.1, durationSec: 0.9 });
    // VN puts the overlays of one call on rows without seeing the others of that call: the character, the faces and the
    // headwear are three calls, saved under one name
    const adds = seq.steps.filter((s) => s.tool === "add_overlay");
    expect(adds.map((s) => (s.args.overlays as unknown[]).length)).toEqual([3, 21, 11]);
    expect(adds.map((s) => s.saveAs)).toEqual(["rig", "rig", "rig"]);
  });

  it("writes the keyframes the pack's first engine wrote for the head and the headwear", () => {
    const seq = style(
      [
        { t0: 0.5, D: 1.5, react: "faceL", hold: "faceA", hats: ["SantaA"] },
        { t0: 2, D: 2, react: "faceS", hold: "faceL", hats: ["SantaC", "Beard"] },
      ],
      4,
    );
    const head = keyframesOf(seq, 2);
    expect(head.slice(0, 5)).toEqual([
      { atSec: 0, x: 0.5, y: 0.5185, rotation: 0 },
      { atSec: 0.5, x: 0.5, y: 0.5185, rotation: 0, easing: "cubic" },
      { atSec: 1.1, x: 0.4914, y: 0.5191, rotation: -3, easing: "cubic" },
      { atSec: 1.58, x: 0.5201, y: 0.5214, rotation: 7, easing: "cubic" },
      { atSec: 2, x: 0.5, y: 0.5185, rotation: 0, easing: "cubic" },
    ]);
    // the first piece of headwear: transparent, small, lower and turned, then it pops to its place and follows the tilt
    const santa = keyframesOf(seq, 8);
    expect(santa).toEqual([
      { atSec: 0.5, x: 0.501, y: 0.2962, rotation: -13, opacity: 0, scale: 0.55 },
      { atSec: 0.75, x: 0.501, y: 0.2545, rotation: -3, opacity: 1, scale: 1, easing: "back-out" },
      { atSec: 1.1, x: 0.4854, y: 0.2552, rotation: -6, opacity: 1, scale: 1, easing: "cubic" },
      { atSec: 1.58, x: 0.5374, y: 0.2592, rotation: 4, opacity: 1, scale: 1, easing: "cubic" },
      { atSec: 2, x: 0.501, y: 0.2545, rotation: -3, opacity: 1, scale: 1, easing: "cubic" },
    ]);
  });
});

describe("effect_rig: a timeline in the facts", () => {
  it("replaces the pack's own: the clip is as long as the timeline and each effect gets its own items", () => {
    const seq = rough(timeline([one, two], 5));
    expect(seq.steps[0]?.args).toMatchObject({ clips: [{ durationSec: 5 }] });
    expect(overlays(seq)).toHaveLength(count([one, two]));
  });

  it("tilts to alternate sides, starting with the side the timeline says", () => {
    const tilts = (tl: Record<string, unknown>) =>
      keyframesOf(styleOf(tl, count([one, two])), 2)
        .map((k) => k.rotation as number)
        .filter((r) => r !== 0);
    const base = timeline([one, two], 5);
    expect(tilts(base)).toEqual([-3, 7, 3, -7]);
    expect(tilts({ ...base, params: { start_sign: -1 } })).toEqual([3, -7, -3, 7]);
  });

  it("writes more than 50 keyframes of the head in several calls", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ ...one, t0: i * 1.5, hats: ["SantaA"] }));
    const seq = style(many, 30);
    const calls = seq.steps.filter(
      (s) => s.tool === "set_keyframes" && (s.args.itemId as { index: number }).index === 2,
    );
    expect(calls.map((s) => (s.args.keyframes as unknown[]).length)).toEqual([50, 11]);
  });

  it("refuses what cannot be built", () => {
    const bad =
      (effects: Effect[], total = 15) =>
      () =>
        rough(timeline(effects, total));
    expect(bad([{ ...one, react: "faceZ" }])).toThrow("not an expression of the rig");
    expect(bad([{ ...one, hats: ["Crown"] }])).toThrow("not headwear of the rig");
    expect(bad([one, { ...two, t0: 1 }])).toThrow("starts before the effect before it ends");
    expect(bad([one], 1.5)).toThrow("ends at 2 s, after total_sec");
    expect(() => style([{ ...one, D: 0.5 }])).toThrow("too close");
    expect(() =>
      buildSequence({ pack, inputs, facts: { projectId: "p", items: { rig: ["a"] } }, stage: "style" }),
    ).toThrow("facts.items.rig with 35 ids is required");
  });
});

describe("a timeline in the facts, checked early", () => {
  it("validateFacts refuses a timeline of the wrong shape before any stage is built", () => {
    const bad = (t: unknown) => () => validateFacts({ timeline: t });
    expect(bad({})).toThrow("facts.timeline.total_sec");
    expect(bad(timeline([]))).toThrow("facts.timeline.effects: needs at least one effect");
    expect(bad(timeline([{ ...one, t0: 14, D: 3 }]))).toThrow("ends at 17 s, after total_sec (15 s)");
    expect(bad(timeline([one, { ...two, t0: 1 }]))).toThrow("starts before the effect before it ends");
    expect(bad({ ...timeline([one]), params: { tilt_deg: 90 } })).toThrow("facts.timeline.params.tilt_deg");
    expect(bad({ ...timeline([one]), params: { sway: 1 } })).toThrow("facts.timeline.params.sway: unknown");
    expect(validateFacts({ timeline: timeline([one, two]) }).timeline).toBeDefined();
  });

  it("the rig's own names are checked when the stage is built", () => {
    expect(() => validateFacts({ timeline: timeline([{ ...one, react: "faceZ" }]) })).not.toThrow();
    expect(() => rough(timeline([{ ...one, react: "faceZ" }]))).toThrow("not an expression of the rig");
  });
});

describe("plan with the facts of a timeline", () => {
  const stepsOf = async (facts?: Facts) => {
    const plan = await planProduction({ pack, inputs, facts });
    expect(plan.inputProblems).toEqual([]);
    return plan.stages.map((s) => s.steps);
  };

  it("counts the pack's own timeline without facts, and the timeline of the facts with them", async () => {
    const own = await stepsOf();
    // rough: the background clip, three calls of overlays and the preview; style: 33 keyframe calls and the preview
    expect(own).toEqual([1, 5, 34, 2]);
    const short = await stepsOf({ timeline: timeline([one], 3) } as Facts);
    // one effect: a head, the greeting face, two faces and one piece of headwear
    expect(short).toEqual([1, 5, 6, 2]);
  });

  it("leaves out the project, its revision and the item ids of the facts", async () => {
    const withIds = await stepsOf({ projectId: "real", revision: "r-1", items: { rig: ["only-one"] } });
    expect(withIds).toEqual([1, 5, 34, 2]);
  });

  it("reports a timeline the rig cannot build as an input problem", async () => {
    const plan = await planProduction({
      pack,
      inputs,
      facts: { timeline: timeline([{ ...one, hats: ["Crown"] }]) } as Facts,
    });
    expect(plan.ok).toBe(false);
    expect(plan.inputProblems.join(" ")).toContain("not headwear of the rig");
  });
});
