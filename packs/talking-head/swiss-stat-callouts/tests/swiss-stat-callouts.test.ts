import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { parseSrt } from "../../../../src/analyze/srt.js";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import { validateFacts } from "../../../../src/sequence/facts.js";
import type { Facts, Sequence, Step } from "../../../../src/sequence/types.js";

// the packs folder
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dir = path.join(root, "talking-head", "swiss-stat-callouts");
const example = (file: string) => path.join(dir, "example", file);
// A real video file of the repository, standing in for a talking-head video.
const video = path.join(root, "clip-slicing", "panel-talk-clips", "example", "source.mp4");

type Args = Record<string, unknown>;
type Callouts = NonNullable<Facts["callouts"]>;

let pack: LoadedPack;
let callouts: Callouts;
const inputs = () => ({ title: "Ten videos", a_roll: video, captions: example("captions.srt") });
const rough = (c: Callouts = callouts): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", callouts: c }, stage: "rough" });
const overlay = (seq: Sequence, saveAs: string) =>
  (seq.steps.find((s) => s.saveAs === saveAs)?.args.overlays as Args[] | undefined)?.[0];
const text = (seq: Sequence, saveAs: string) => seq.steps.find((s) => s.saveAs === saveAs)?.args;

/** The ids rough saves, one per callout of its kind, as the agent records them. */
function itemsFor(c: Callouts): Record<string, string[]> {
  const kinds: Record<string, keyof Callouts | null> = {
    aroll: null,
    panel_bg: "panel",
    panel_bar: "panel",
    panel_value: "panel",
    panel_label: "panel",
    take_bg: "takeover",
    take_column: "takeover",
    take_value: "takeover",
    take_label: "takeover",
    side_bg: "side",
    side_bar: "side",
    side_value: "side",
    side_label: "side",
    brand_name: "brand",
    brand_line: "brand",
    curtain_in: "takeover",
    curtain_out: "takeover",
  };
  const out: Record<string, string[]> = {};
  for (const [ref, kind] of Object.entries(kinds)) {
    const n = kind === null ? 1 : (c[kind]?.length ?? 0);
    if (n > 0) out[ref] = Array.from({ length: n }, (_, i) => `${ref}-${i}`);
  }
  return out;
}
const style = (c: Callouts = callouts) =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", callouts: c, items: itemsFor(c) }, stage: "style" });
const animationOf = (seq: Sequence, ref: string) =>
  seq.steps.find((s: Step) => s.tool === "set_animation" && (s.args.itemId as { $ref: string }).$ref === ref)?.args;

beforeAll(async () => {
  pack = await loadPack(dir);
  callouts = JSON.parse(await readFile(example("callouts.json"), "utf8")).callouts;
});

describe("the sample pack swiss-stat-callouts", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("is a talking-head edit: a video input, optional captions, no narration", () => {
    expect(pack.kinds).toEqual(["video-style"]);
    const byId = Object.fromEntries(pack.inputs.map((i) => [i.id, i]));
    expect(byId.a_roll).toMatchObject({ type: "video" });
    expect(byId.a_roll?.optional).toBeFalsy();
    expect(byId.captions).toMatchObject({ type: "subtitles", optional: true });
    expect(Object.keys(byId)).not.toContain("narration");
  });

  it("the example callouts are valid facts with one of every kind, and the example captions are at most 3 words", async () => {
    expect(() => validateFacts({ callouts })).not.toThrow();
    expect(Object.keys(callouts).sort()).toEqual(["brand", "panel", "side", "takeover"]);
    const cues = parseSrt(await readFile(example("captions.srt"), "utf8")).cues;
    expect(cues.length).toBeGreaterThan(5);
    expect(cues.every((c) => c.text.split(/\s+/).length <= 3)).toBe(true);
    for (let i = 1; i < cues.length; i++) expect(cues[i]?.startSec).toBeGreaterThanOrEqual(cues[i - 1]?.endSec ?? 0);
  });

  it("the plan spends nothing and uploads nothing", async () => {
    const plan = await planProduction({ pack, inputs: inputs() });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.checkpoints).toEqual(["rough_cut", "styled", "pre_export"]);
  });
});

describe("what the vignelli example measures, rebuilt", () => {
  it("is 9:16 with the four colours of the example", () => {
    const setup = buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" });
    expect(setup.steps[0]?.args.aspectRatio).toBe("9:16");
    const colours = Object.values(pack.tokens.colors as Record<string, { value: string }>).map((c) => c.value);
    expect(colours.sort()).toEqual(["#000000", "#1A1A1A", "#CC0000", "#FFFFFF"]);
  });

  it("puts the talking-head video full screen first, then black capital captions on white", () => {
    const seq = rough();
    expect(seq.steps[0]).toMatchObject({ tool: "add_clips", saveAs: "aroll", args: { scaleMode: "fill" } });
    expect(seq.steps[1]?.tool).toBe("import_srt");
    expect(seq.steps[1]?.args).toMatchObject({ color: "#000000", backgroundColor: "#FFFFFF", textCase: "upper" });
    // VN's caption preset outlines its text (black, width 10 in a run on Windows); the example's captions have none,
    // and a black outline on black type bloats it.
    expect(seq.steps[1]?.args.strokeColor).toBe("none");
  });

  it("makes a panel a white half-width box at the bottom left with a red bar, a number and a capital label", () => {
    const seq = rough();
    const p = callouts.panel?.[0] as { startSec: number; durationSec: number };
    expect(overlay(seq, "panel_bg")).toEqual({
      color: "#FFFFFF",
      atSec: p.startSec,
      durationSec: p.durationSec,
      frame: { x: 0, y: 0.7708, width: 0.5, height: 0.125 },
    });
    expect(overlay(seq, "panel_bar")).toMatchObject({ color: "#CC0000", frame: { x: 0, width: 0.0185 } });
    expect(text(seq, "panel_value")).toMatchObject({ content: "40%", font: "Inter-Black", color: "#000000" });
    expect(text(seq, "panel_label")).toMatchObject({ content: "Jump cuts", textCase: "upper", color: "#000000" });
  });

  it("makes a takeover a full charcoal picture with a red column on the right sixth and a huge white number", () => {
    const seq = rough();
    expect(overlay(seq, "take_bg")).toMatchObject({ color: "#1A1A1A", frame: { x: 0, y: 0, width: 1, height: 1 } });
    expect(overlay(seq, "take_column")).toMatchObject({
      color: "#CC0000",
      frame: { x: 0.8333, y: 0, width: 0.1667, height: 1 },
    });
    const value = text(seq, "take_value") as Args;
    expect(value).toMatchObject({ color: "#FFFFFF", font: "Inter-Black" });
    expect(value.fontSize as number).toBeGreaterThan((text(seq, "panel_value") as Args).fontSize as number);
    expect(text(seq, "take_label")?.content).toBe("Average\nshot");
  });

  it("makes a side note a white box at the top right with a black bar and a red highlight, set right", () => {
    const seq = rough();
    expect(overlay(seq, "side_bg")).toMatchObject({ color: "#FFFFFF", frame: { x: 0.6667, width: 0.3333 } });
    expect(overlay(seq, "side_bar")).toMatchObject({ color: "#000000" });
    expect(text(seq, "side_value")).toMatchObject({ content: "3 of 10", color: "#CC0000", alignment: "right" });
    expect(text(seq, "side_label")).toMatchObject({ color: "#000000", alignment: "right" });
  });

  it("sweeps a charcoal curtain just before each takeover and a red one just after it", () => {
    const seq = rough();
    const t = callouts.takeover?.[0] as { startSec: number; endSec: number };
    expect(overlay(seq, "curtain_in")).toMatchObject({
      color: "#1A1A1A",
      atSec: Math.round((t.startSec - 0.4) * 1000) / 1000,
      durationSec: 0.8,
    });
    expect(overlay(seq, "curtain_out")).toMatchObject({
      color: "#CC0000",
      atSec: Math.round((t.endSec - 0.3) * 1000) / 1000,
      durationSec: 0.8,
    });
  });

  it("closes with a spaced capital brand name and a red rule", () => {
    const seq = rough();
    expect(text(seq, "brand_name")).toMatchObject({ textCase: "upper", letterSpacing: 10 });
    expect(overlay(seq, "brand_line")).toMatchObject({ color: "#CC0000" });
  });

  it("pushes the colour blocks in and out solid, from the edge they sit on, the way the example does", () => {
    // VN's reveal moves no picture and does not fade: a box at the edge of the picture looks pushed in, solid.
    const seq = style();
    expect(animationOf(seq, "panel_bg")).toMatchObject({
      in: { id: "reveal-from-left", durationSec: 0.8 },
      out: { id: "reveal-from-right", durationSec: 0.6 },
    });
    expect(animationOf(seq, "take_bg")).toMatchObject({
      in: { id: "reveal-from-right", durationSec: 0.8 },
      out: { id: "reveal-from-right", durationSec: 0.8 },
    });
    expect(animationOf(seq, "side_bg")).toMatchObject({
      in: { id: "reveal-from-right", durationSec: 0.8 },
      out: { id: "reveal-from-left", durationSec: 0.6 },
    });
    expect(animationOf(seq, "curtain_in")).toMatchObject({
      in: { id: "reveal-from-left", durationSec: 0.2 },
      out: { id: "reveal-from-left", durationSec: 0.4 },
    });
    expect(animationOf(seq, "brand_line")?.in).toEqual({ id: "reveal-from-left", durationSec: 0.8 });
  });

  it("slides the texts with their boxes, and lifts the takeover's number", () => {
    const seq = style();
    expect(animationOf(seq, "panel_value")?.in).toEqual({ id: "slide-from-left", durationSec: 0.8 });
    expect(animationOf(seq, "side_value")?.in).toEqual({ id: "slide-from-right", durationSec: 0.8 });
    expect(animationOf(seq, "take_value")?.in).toEqual({ id: "slide-from-bottom", durationSec: 1 });
  });

  it("keeps the takeover's label clear of the captions", () => {
    const seq = rough();
    const label = text(seq, "take_label") as Args;
    const captions = seq.steps.find((s) => s.tool === "import_srt")?.args as Args;
    expect((captions.y as number) - (label.y as number)).toBeGreaterThan(0.05);
  });

  it("a video with panels only gets panels: no takeover, curtains, side note or brand", () => {
    const only = { panel: callouts.panel } as Callouts;
    const r = rough(only);
    const saved = new Set(r.steps.map((s) => s.saveAs));
    for (const ref of ["take_bg", "curtain_in", "curtain_out", "side_bg", "brand_name"])
      expect(saved.has(ref)).toBe(false);
    expect(saved.has("panel_bg")).toBe(true);
    const s = style(only);
    expect(s.steps.filter((x) => x.tool === "set_animation")).toHaveLength(4);
  });
});
