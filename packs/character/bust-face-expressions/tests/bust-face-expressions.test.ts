import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts, Sequence } from "../../../../src/sequence/types.js";
import { auditSvg } from "../../../../src/svg/audit.js";

/**
 * The sample pack bust-face-expressions builds its character with the expression layer of recipes (let, for_each,
 * when, assert, defs and $call): no block of its own. The keyframes are the numbers of the pack's first engine.
 */
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inputs = { title: "Bust face expressions" };
let pack: LoadedPack;

type Effect = { name?: string; t0: number; D: number; react: string; hold: string; hats: string[] };
const timeline = (effects: Effect[], total = 15, params?: Record<string, number>) => ({
  total_sec: total,
  intro: { D: 0.5, expr: "faceA" },
  ...(params ? { params } : {}),
  effects,
});
const ids = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}-${i}`);
/** The ids the rough stage saves, as the agent records them. */
const items = (effects: Effect[]) => ({
  rig_main: ids("main", 1),
  rig_char: ids("char", 3),
  rig_faces: ids("face", 1 + 2 * effects.length),
  rig_hats: ids(
    "hat",
    effects.reduce((n, e) => n + e.hats.length, 0),
  ),
});
let own: Effect[];
const rough = (tl?: unknown): Sequence =>
  buildSequence({ pack, inputs, facts: { projectId: "p", ...(tl ? { timeline: tl } : {}) } as Facts, stage: "rough" });
const style = (tl?: { effects: Effect[] }): Sequence =>
  buildSequence({
    pack,
    inputs,
    facts: { projectId: "p", ...(tl ? { timeline: tl } : {}), items: items(tl?.effects ?? own) } as Facts,
    stage: "style",
  });
const overlays = (seq: Sequence) =>
  seq.steps
    .filter((s) => s.tool === "add_overlay")
    .flatMap((s) => s.args.overlays as Array<{ path: string; atSec: number; durationSec: number }>);
/** The keyframes written to the item saved under `ref` (the index-th), joined over the calls that write them. */
const keyframesOf = (seq: Sequence, ref: string, index = 0) =>
  seq.steps
    .filter((s) => s.tool === "set_keyframes")
    .filter((s) => {
      const id = s.args.itemId as { $ref: string; index: number };
      return id.$ref === ref && id.index === index;
    })
    .flatMap((s) => s.args.keyframes as Array<Record<string, number | string>>);

const one: Effect = { name: "Santa Hat", t0: 0.5, D: 1.5, react: "faceL", hold: "faceA", hats: ["SantaA"] };
const two: Effect = { name: "Tree Hat", t0: 2.5, D: 1.5, react: "faceS", hold: "faceB", hats: ["TreeHat", "Beard"] };

beforeAll(async () => {
  pack = await loadPack(dir);
  own = JSON.parse(await readFile(path.join(dir, "example", "timeline-120bpm.json"), "utf8")).effects;
});

describe("the sample pack bust-face-expressions", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("is a template with one input; nothing is spent or uploaded", async () => {
    expect(pack.inputs.map((i) => i.id)).toEqual(["title"]);
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });

  it("adds a background clip, the character, the greeting face, two faces for each effect, then the headwear", () => {
    const seq = rough();
    expect(seq.steps[0]).toMatchObject({ tool: "add_clips", saveAs: "rig_main" });
    expect(seq.steps[0]?.args).toMatchObject({ clips: [{ color: "#1B2644", durationSec: 15 }] });
    const list = overlays(seq);
    expect(list).toHaveLength(35);
    const files = list.map((o) => path.basename(o.path));
    expect(files.slice(0, 4)).toEqual([
      "character-hair-back.svg",
      "character-body.svg",
      "character-head.svg",
      "expression-a-grin.svg",
    ]);
    expect(files.slice(4, 24).every((f) => f.startsWith("expression-"))).toBe(true);
    expect(files.slice(24).every((f) => f.startsWith("hat-"))).toBe(true);
    // the reaction face ends when the held one starts: one switch, no overlap
    expect(list[4]).toMatchObject({ atSec: 0.5, durationSec: 0.6 });
    expect(list[5]).toMatchObject({ atSec: 1.1, durationSec: 0.9 });
    // three calls, the character, the faces and the headwear, so that each group gets the row above the one before
    expect(seq.steps.filter((s) => s.tool === "add_overlay").map((s) => (s.args.overlays as unknown[]).length)).toEqual(
      [3, 21, 11],
    );
  });

  it("writes the keyframes the pack's first engine wrote for the head and the headwear", () => {
    const seq = style();
    // the head in one call, the greeting face, two faces for each effect and each piece of headwear: 33 calls
    expect(seq.steps.filter((s) => s.tool === "set_keyframes")).toHaveLength(33);
    expect(keyframesOf(seq, "rig_char", 2).slice(0, 5)).toEqual([
      { atSec: 0, x: 0.5, y: 0.5185, rotation: 0 },
      { atSec: 0.5, x: 0.5, y: 0.5185, rotation: 0, easing: "cubic" },
      { atSec: 1.1, x: 0.4914, y: 0.5191, rotation: -3, easing: "cubic" },
      { atSec: 1.58, x: 0.5201, y: 0.5214, rotation: 7, easing: "cubic" },
      { atSec: 2, x: 0.5, y: 0.5185, rotation: 0, easing: "cubic" },
    ]);
    // 32 keyframes on the head: the last effect ends at the end, so the closing keyframe is not written twice
    expect(keyframesOf(seq, "rig_char", 2)).toHaveLength(32);
    // the first piece of headwear: transparent, small, lower and turned, then it pops to its place and follows the tilt
    expect(keyframesOf(seq, "rig_hats", 0)).toEqual([
      { atSec: 0.5, x: 0.501, y: 0.2962, rotation: -13, opacity: 0, scale: 0.55 },
      { atSec: 0.75, x: 0.501, y: 0.2545, rotation: -3, opacity: 1, scale: 1, easing: "back-out" },
      { atSec: 1.1, x: 0.4854, y: 0.2552, rotation: -6, opacity: 1, scale: 1, easing: "cubic" },
      { atSec: 1.58, x: 0.5374, y: 0.2592, rotation: 4, opacity: 1, scale: 1, easing: "cubic" },
      { atSec: 2, x: 0.501, y: 0.2545, rotation: -3, opacity: 1, scale: 1, easing: "cubic" },
    ]);
    const head = keyframesOf(seq, "rig_char", 2) as Array<{ rotation: number }>;
    expect(Math.max(...head.map((k) => Math.abs(k.rotation)))).toBe(7);
  });

  it("changes only the background in a theme", async () => {
    const snow = await loadPack(dir, undefined, "snow");
    const clip = (p: LoadedPack) =>
      buildSequence({ pack: p, inputs, facts: { projectId: "p" }, stage: "rough" }).steps[0]?.args;
    expect(clip(pack)).toMatchObject({ clips: [{ color: "#1B2644" }] });
    expect(clip(snow)).toMatchObject({ clips: [{ color: "#DCE7F5" }] });
  });

  it("ships original SVG files that each say why VN cannot make them", async () => {
    const folder = path.join(dir, "reusable");
    const files = (await readdir(folder)).filter((f) => f.endsWith(".svg"));
    expect(files).toHaveLength(25);
    for (const f of files) expect(auditSvg(await readFile(path.join(folder, f), "utf8")).problems, f).toEqual([]);
  });
});

describe("a timeline in the facts", () => {
  it("replaces the pack's own: the clip is as long as the timeline and each effect gets its own items", () => {
    const seq = rough(timeline([one, two], 5));
    expect(seq.steps[0]?.args).toMatchObject({ clips: [{ durationSec: 5 }] });
    expect(overlays(seq)).toHaveLength(3 + 1 + 4 + 3);
  });

  it("tilts to alternate sides, starting with the side the timeline says, with its own tilt", () => {
    const tilts = (tl: { effects: Effect[] }) =>
      keyframesOf(style(tl), "rig_char", 2)
        .map((k) => k.rotation as number)
        .filter((r) => r !== 0);
    expect(tilts(timeline([one, two], 5))).toEqual([-3, 7, 3, -7]);
    expect(tilts(timeline([one, two], 5, { start_sign: -1, tilt_deg: 10 }))).toEqual([3, -10, -3, 10]);
  });

  it("says what is wrong with a timeline the rig cannot build", () => {
    const bad = (tl: unknown) => () => rough(tl);
    expect(bad(timeline([{ ...one, react: "faceZ" }]))).toThrow("$get: no faceZ");
    expect(bad(timeline([{ ...one, hats: ["Crown"] }]))).toThrow("$get: no Crown");
    expect(bad(timeline([one, { ...two, t0: 1 }]))).toThrow(
      "(e 1).blocks[0]: an effect starts before the effect before it ends",
    );
    expect(bad(timeline([one], 1.5))).toThrow("an effect ends after total_sec");
  });

  it("is counted by plan --facts", async () => {
    const plan = await planProduction({ pack, inputs, facts: { timeline: timeline([one], 3) } as Facts });
    expect(plan.inputProblems).toEqual([]);
    // rough: the clip, three calls of overlays and the preview; style: the head, the greeting face, 2 faces, 1 hat, the preview
    expect(plan.stages.map((s) => s.steps)).toEqual([1, 5, 6, 2]);
    const wrong = await planProduction({
      pack,
      inputs,
      facts: { timeline: timeline([{ ...one, hats: ["Crown"] }]) } as Facts,
    });
    expect(wrong.inputProblems.join(" ")).toContain("no Crown");
  });
});
