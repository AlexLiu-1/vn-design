import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import { snapshotProblems } from "../src/flows/snapshot.js";
import { checkPack } from "../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import type { Facts, Sequence, Step } from "../src/sequence/types.js";
import { estimateWidth } from "../src/text/width.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "packs", "video-style");
const dir = path.join(root, "swiss-grid-stat-cards");
const example = (file: string) => path.join(dir, "example", file);

type Args = Record<string, unknown>;
type Callouts = NonNullable<Facts["callouts"]>;

let pack: LoadedPack;
let callouts: Callouts;
const SOURCE = { path: "talk.mp4", width: 1920, height: 1080, durationSec: 16.04 };
const inputs = () => ({
  title: "Ten Videos",
  subtitle: "What viewers told us",
  a_roll: "talk.mp4",
  backdrop: path.join(dir, "reusable", "grid-bg.png"),
  captions: example("captions.srt"),
});
const rough = (c: Callouts = callouts): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", source: SOURCE, callouts: c }, stage: "rough" });
const overlay = (seq: Sequence, saveAs: string) =>
  (seq.steps.find((s) => s.saveAs === saveAs)?.args.overlays as Args[] | undefined)?.[0];
const text = (seq: Sequence, saveAs: string) => seq.steps.find((s) => s.saveAs === saveAs)?.args as Args;
const frame = (o: Args | undefined) => o?.frame as Record<string, number>;
const px = (v: number | undefined, of: number) => Math.round((v ?? 0) * of);

/** The ids rough saves, as the agent records them: one for each card of its kind. */
function itemsFor(c: Callouts): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const add = (ref: string, count: number) => {
    if (count > 0) out[ref] = Array.from({ length: count }, (_, i) => `${ref}-${i}`);
  };
  for (const ref of ["roll_shadow", "aroll", "roll_corners", "intro_line", "intro_title", "intro_subtitle"])
    add(ref, 1);
  const parts = ["shadow", "card", "edge", "value", "label"];
  for (const kind of ["panel", "takeover", "side"] as const) {
    for (const part of parts) add(`${kind}_${part}`, c[kind]?.length ?? 0);
  }
  for (const ref of ["bar_edge", "bar_track", "bar_fill"]) add(ref, c.takeover?.length ?? 0);
  for (let i = 0; i < 4; i++) add(`square_${i}_edge`, c.side?.length ?? 0);
  for (let i = 0; i < 3; i++) add(`square_${i}_fill`, c.side?.length ?? 0);
  return out;
}
/** The keyframes of the item saved as `ref`. */
const keyframesOf = (seq: Sequence, ref: string) =>
  seq.steps.find((s) => s.tool === "set_keyframes" && (s.args.itemId as { $ref: string }).$ref === ref)?.args
    .keyframes as Array<Record<string, number>>;
const style = (c: Callouts = callouts) =>
  buildSequence({
    pack,
    inputs: inputs(),
    facts: { projectId: "p", source: SOURCE, callouts: c, items: itemsFor(c) },
    stage: "style",
  });

beforeAll(async () => {
  pack = await loadPack(dir);
  callouts = JSON.parse(await readFile(example("callouts.json"), "utf8")).callouts;
});

describe("the sample pack swiss-grid-stat-cards", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("is a wide talking-head edit: a video, a title, a line, a backdrop and optional captions", () => {
    expect(pack.kinds).toEqual(["video-style"]);
    const byId = Object.fromEntries(pack.inputs.map((i) => [i.id, i]));
    expect(byId.a_roll).toMatchObject({ type: "video" });
    expect(byId.backdrop).toMatchObject({ type: "image" });
    expect(byId.captions).toMatchObject({ type: "subtitles", optional: true });
    expect(byId.title).toBeDefined();
    expect(byId.subtitle).toBeDefined();
  });

  it("the plan spends nothing and uploads nothing", async () => {
    // a real video file of the repository stands in for a talking-head video
    const a_roll = path.join(root, "..", "clip-slicing", "panel-talk-clips", "example", "source.mp4");
    const plan = await planProduction({ pack, inputs: { ...inputs(), a_roll } });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });
});

describe("what the frame-swiss-grid template measures, rebuilt", () => {
  it("is 16:9 with the five colours of the template", () => {
    const setup = buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" });
    expect(setup.steps[0]?.args.aspectRatio).toBe("16:9");
    const colours = Object.values(pack.tokens.colors as Record<string, { value: string }>).map((c) => c.value);
    expect(colours.sort()).toEqual(["#0A1E3D", "#D4A017", "#E0E0E0", "#F2F2F2", "#F5F5F5"]);
  });

  it("puts the grid picture on the main track as long as the video, and the talking head over it in a 960 x 840 frame", () => {
    const seq = rough();
    const clip = seq.steps[0];
    expect(clip).toMatchObject({ tool: "add_clips", saveAs: "backdrop" });
    expect(((clip?.args.clips ?? []) as Args[])[0]?.durationSec).toBe(SOURCE.durationSec);
    const roll = overlay(seq, "aroll") as Args;
    expect(roll.path).toBe("talk.mp4");
    expect(roll.trimEndSec).toBe(SOURCE.durationSec);
    const f = frame(roll);
    expect([px(f.x, 1920), px(f.y, 1080), px(f.width, 1920), px(f.height, 1080)]).toEqual([480, 120, 960, 840]);
  });

  it("opens with an off-white card over everything, a navy rule 1200 px long and the title and its line at 160 px", () => {
    const seq = rough();
    expect(overlay(seq, "intro_cover")).toMatchObject({
      color: "#F5F5F5",
      atSec: 0,
      durationSec: 1.86,
      frame: { x: 0, y: 0, width: 1, height: 1 },
    });
    const line = frame(overlay(seq, "intro_line"));
    expect([px(line.x, 1920), px(line.width, 1920)]).toEqual([160, 1200]);
    for (const [ref, font] of [
      ["intro_title", "Inter-Black"],
      ["intro_subtitle", "Inter-Light"],
    ] as const) {
      const t = text(seq, ref);
      expect(t).toMatchObject({ font, textCase: "upper", color: "#0A1E3D", alignment: "left" });
      const width = estimateWidth(String(t.content), {
        size: t.fontSize as number,
        em: 0.003,
        letterSpacing: t.letterSpacing as number,
        textCase: "upper",
      });
      expect((t.x as number) - width / 2).toBeCloseTo(160 / 1920, 2);
    }
  });

  it("puts a stat card in the grid: columns 2 to 5 and rows 3 to 6 on the left, columns 7 to 11 on the right", () => {
    const seq = rough();
    const left = frame(overlay(seq, "panel_card"));
    expect([px(left.x, 1920), px(left.y, 1080), px(left.width, 1920), px(left.height, 1080)]).toEqual([
      228, 237, 573, 293,
    ]);
    const right = frame(overlay(seq, "side_card"));
    expect([px(right.x, 1920), px(right.width, 1920)]).toEqual([970, 722]);
    expect(overlay(seq, "panel_card")).toMatchObject({ color: "#F2F2F2" });
  });

  it("gives a card a gold edge 10 px wide and a navy shadow 20 px right and down at 10%", () => {
    const seq = rough();
    const card = frame(overlay(seq, "panel_card"));
    const edge = frame(overlay(seq, "panel_edge"));
    expect(overlay(seq, "panel_edge")).toMatchObject({ color: "#D4A017" });
    expect(px(edge.width, 1920)).toBe(10);
    expect(edge.x).toBe(card.x);
    const shadow = overlay(seq, "panel_shadow");
    expect(shadow).toMatchObject({ color: "#0A1E3D", opacity: 0.1 });
    expect(px((frame(shadow).x ?? 0) - (card.x ?? 0), 1920)).toBe(20);
    expect(px((frame(shadow).y ?? 0) - (card.y ?? 0), 1080)).toBe(20);
  });

  it("sets the number in gold and the label in navy capitals, both starting 50 px inside the card", () => {
    const seq = rough();
    const value = text(seq, "panel_value");
    const label = text(seq, "panel_label");
    expect(value).toMatchObject({ font: "Inter-Black", color: "#D4A017", content: "52%" });
    expect(label).toMatchObject({ font: "Inter-Light", color: "#0A1E3D", textCase: "upper" });
    const left = (frame(overlay(seq, "panel_card")).x ?? 0) + 50 / 1920;
    for (const t of [value, label]) {
      const width = estimateWidth(String(t.content), {
        size: t.fontSize as number,
        em: 0.003,
        letterSpacing: t.letterSpacing as number,
        textCase: t.textCase as string,
      });
      expect((t.x as number) - width / 2).toBeCloseTo(left, 2);
    }
    expect(value.fontSize as number).toBeGreaterThan(label.fontSize as number);
  });

  it("draws a bar under the label of a takeover: a navy outline, a grey track and a gold fill at 62%", () => {
    const seq = rough();
    const edge = frame(overlay(seq, "bar_edge"));
    const track = frame(overlay(seq, "bar_track"));
    const fill = frame(overlay(seq, "bar_fill"));
    expect(overlay(seq, "bar_edge")).toMatchObject({ color: "#0A1E3D" });
    expect(overlay(seq, "bar_track")).toMatchObject({ color: "#E0E0E0" });
    expect(overlay(seq, "bar_fill")).toMatchObject({ color: "#D4A017" });
    expect(px(edge.height, 1080)).toBe(24);
    expect((fill.width ?? 0) / (track.width ?? 1)).toBeCloseTo(0.62, 2);
  });

  it("draws four squares under the label of a side card: three gold with a navy outline and one navy", () => {
    const seq = rough();
    const edges = [0, 1, 2, 3].map((i) => overlay(seq, `square_${i}_edge`));
    expect(edges.every((o) => o?.color === "#0A1E3D")).toBe(true);
    expect(px(frame(edges[0]).width, 1920)).toBe(80);
    expect(px((frame(edges[1]).x ?? 0) - (frame(edges[0]).x ?? 0), 1920)).toBe(100);
    for (const i of [0, 1, 2]) expect(overlay(seq, `square_${i}_fill`)).toMatchObject({ color: "#D4A017" });
    expect(overlay(seq, "square_3_fill")).toBeUndefined();
    expect(px(frame(overlay(seq, "square_0_fill")).width, 1920)).toBe(74);
  });

  it("sets captions in a navy box with off-white bold capitals, outline off", () => {
    const captions = rough().steps.find((s) => s.tool === "import_srt")?.args as Args;
    expect(captions).toMatchObject({
      font: "Inter-Bold",
      color: "#F2F2F2",
      backgroundColor: "#0A1E3D",
      textCase: "upper",
      strokeColor: "none",
    });
  });

  it("a video with one kind of card only draws that kind", () => {
    const only = { panel: callouts.panel } as Callouts;
    const saved = new Set(rough(only).steps.map((s) => s.saveAs));
    for (const ref of ["takeover_card", "bar_edge", "side_card", "square_0_edge"]) expect(saved.has(ref)).toBe(false);
    expect(saved.has("panel_card")).toBe(true);
  });
});

describe("how the pieces move", () => {
  const animation = (seq: Sequence, ref: string) =>
    seq.steps.find((s: Step) => s.tool === "set_animation" && (s.args.itemId as { $ref: string }).$ref === ref)?.args;

  it("reveals the blocks of a left card from the left and out to the right, and a right card the other way", () => {
    const seq = style();
    expect(animation(seq, "panel_card")).toMatchObject({
      in: { id: "reveal-from-left", durationSec: 0.25 },
      out: { id: "reveal-from-right", durationSec: 0.25 },
    });
    expect(animation(seq, "side_card")).toMatchObject({
      in: { id: "reveal-from-right" },
      out: { id: "reveal-from-left" },
    });
    expect(animation(seq, "panel_value")?.in).toMatchObject({ id: "slide-from-left" });
    expect(animation(seq, "side_value")?.in).toMatchObject({ id: "slide-from-right" });
  });

  it("grows the fill of the bar from the left over 1.5 s, and the rule of the intro in 0.4 s", () => {
    const seq = style();
    expect(animation(seq, "bar_fill")?.in).toEqual({ id: "reveal-from-left", durationSec: 1.5 });
    expect(animation(seq, "intro_line")?.in).toEqual({ id: "reveal-from-left", durationSec: 0.4 });
  });

  it("refuses a takeover card that is too short for the fill of its bar, before any VN call", () => {
    const short = {
      ...callouts,
      takeover: [{ id: "c2", title: "61%", text: "x", startSec: 4.68, endSec: 6.68, durationSec: 2 }],
    };
    expect(() => style(short as Callouts)).toThrow("animate_items.duration: 1.5 s is more than half of c2 (2 s)");
  });

  it("moves the talking head to the side that is free at each card, and to the middle at the end", () => {
    const keyframes = keyframesOf(style(), "aroll") as Array<Record<string, number>>;
    const at = (t: number) => keyframes.find((k) => Math.abs((k.atSec ?? 0) - t) < 0.02);
    expect(at(0)).toMatchObject({ x: 0.5, y: 0.5, scale: 1 });
    // a card on the left: the head goes right and smaller, 0.25 s after the card starts
    expect(at(1.86 + 0.25)).toMatchObject({ x: 0.75, scale: 0.75 });
    // the second card on the left (the one with the bar): a little higher and larger
    expect(at(4.68 + 0.25)).toMatchObject({ x: 0.75, scale: 0.8125 });
    // a card on the right: the head goes left
    expect(at(8.88 + 0.25)).toMatchObject({ x: 0.25, scale: 0.75 });
    // after the last card: the middle, larger
    expect(at(14.2 + 0.25)).toMatchObject({ x: 0.5, y: 0.5, scale: 1.5 });
  });

  it("a video with no callouts keeps the talking head where it starts", () => {
    const frames = keyframesOf(style({}), "aroll");
    expect(frames).toHaveLength(1);
  });
});

describe("the rounded frame of the talking head", () => {
  const toolOf = (seq: Sequence) => seq.steps.map((s) => (s.saveAs ? `${s.tool}:${s.saveAs}` : s.tool));

  it("adds the shadow below the talking head and the corners above it, as svg overlays of the template's 8 px and 0 20px 40px", () => {
    const order = toolOf(rough());
    const shadow = order.indexOf("add_svg:roll_shadow");
    const roll = order.indexOf("add_overlay:aroll");
    const corners = order.indexOf("add_svg:roll_corners");
    expect(shadow).toBeGreaterThan(-1);
    expect(shadow).toBeLessThan(roll);
    expect(roll).toBeLessThan(corners);
    // the intro card and the rest come after, so they cover it
    expect(order.indexOf("add_overlay:intro_cover")).toBeGreaterThan(corners);
    const svgOf = (ref: string) => String(rough().steps.find((s) => s.saveAs === ref)?.args.svg);
    expect(svgOf("roll_shadow")).toContain('dy="20" stdDeviation="20"');
    expect(svgOf("roll_shadow")).toContain('rx="8"');
    expect(svgOf("roll_corners")).toContain('fill="#F2F2F2"');
  });

  it("covers the whole video with both", () => {
    for (const ref of ["roll_shadow", "roll_corners"]) {
      expect(rough().steps.find((s) => s.saveAs === ref)?.args).toMatchObject({
        atSec: 0,
        durationSec: SOURCE.durationSec,
      });
    }
  });

  it("gives each svg the places and times of the talking head, with the size of its own box", () => {
    const seq = style();
    const head = keyframesOf(seq, "aroll");
    for (const [ref, box] of [
      ["roll_shadow", { width: 0.5625, height: 0.88891 }],
      ["roll_corners", { width: 0.5, height: 0.7778 }],
    ] as const) {
      const frames = keyframesOf(seq, ref);
      expect(frames.map((f) => [f.atSec, f.x, f.y])).toEqual(head.map((f) => [f.atSec, f.x, f.y]));
      expect(frames.map((f) => f.easing)).toEqual(head.map((f) => f.easing));
      for (const [i, f] of frames.entries()) {
        const scale = head[i]?.scale ?? 0;
        expect(f.width).toBeCloseTo(box.width * scale, 4);
        expect(f.height).toBeCloseTo(box.height * scale, 4);
        expect(f.scale).toBeUndefined();
      }
    }
  });

  it("keeps the boxes in step with the frame of the talking head: the shadow box is the frame and a margin of dy + blur", () => {
    const params = (pack.build?.params ?? {}) as Record<string, Record<string, number>>;
    const frame = params.roll_frame as Record<string, number>;
    const shadow = params.roll_shadow as Record<string, number>;
    const margin = (shadow.dy ?? 0) + (shadow.blur ?? 0);
    expect(params.roll_box?.width).toBeCloseTo(frame.width ?? 0, 4);
    expect(params.roll_box?.height).toBeCloseTo(frame.height ?? 0, 4);
    expect(params.roll_shadow_box?.width).toBeCloseTo((frame.width ?? 0) + (2 * margin) / 1920, 4);
    expect(params.roll_shadow_box?.height).toBeCloseTo((frame.height ?? 0) + (2 * margin) / 1080, 4);
  });
});
