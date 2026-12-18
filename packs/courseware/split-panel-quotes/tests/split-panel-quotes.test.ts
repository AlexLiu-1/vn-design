import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts, Sequence } from "../../../../src/sequence/types.js";
import { estimateWidth } from "../../../../src/text/width.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type Page = NonNullable<Facts["pages"]>[number];
type Args = Record<string, unknown>;

let pack: LoadedPack;
let pages: Page[];
const inputs = () => ({ title: "Four voices" });
const rough = (): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages }, stage: "rough" });
const texts = (seq: Sequence, ref: string) =>
  seq.steps.filter((s) => s.tool === "add_text" && s.saveAs === ref).map((s) => s.args as Args);
const overlays = (seq: Sequence, ref: string) =>
  (seq.steps.find((s) => s.saveAs === ref)?.args.overlays ?? []) as Args[];
const REFS = ["pages", "panel", "seam", "quote_above", "quote_below", "name", "role", "brand_top", "brand_bottom"];
const itemsFor = (list: Page[]) => Object.fromEntries(REFS.map((r) => [r, list.map((_, i) => `${r}-${i}`)]));
const round2 = (v: number) => Math.round(v * 100) / 100;

beforeAll(async () => {
  pack = await loadPack(dir);
  pages = JSON.parse(await readFile(path.join(dir, "example", "pages.json"), "utf8")).pages;
});

describe("the sample pack split-panel-quotes", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("has no narration, no captions and no picture: only a title and the own music of the user", () => {
    expect(pack.inputs.map((i) => i.id)).toEqual(["title", "music"]);
    expect(pack.kinds).toEqual(["courseware"]);
  });

  it("the plan spends nothing and uploads nothing", async () => {
    const plan = await planProduction({ pack, inputs: inputs() });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });
});

describe("what the frame-electric-studio template measures, rebuilt", () => {
  it("is 16:9 with a white colour card for each quote, as long as the quote", () => {
    const seq = rough();
    const clips = seq.steps.find((s) => s.saveAs === "pages")?.args.clips as Args[];
    expect(clips).toHaveLength(pages.length);
    expect(clips.every((c) => c.color === "#FFFFFF")).toBe(true);
    expect(clips.map((c) => c.durationSec)).toEqual(pages.map((p) => p.durationSec));
    expect(buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" }).steps[0]?.args.aspectRatio).toBe(
      "16:9",
    );
  });

  it("covers the lower half with a blue panel from 0.1 s into each card, to the end of the card", () => {
    const panel = overlays(rough(), "panel");
    expect(panel[0]).toMatchObject({ color: "#4361EE", atSec: 0.1, frame: { x: 0, y: 0.5, width: 1, height: 0.5 } });
    expect(panel.map((o) => round2((o.atSec as number) + (o.durationSec as number)))).toEqual(
      pages.map((p) => p.endSec),
    );
  });

  it("puts a near black bar of 320 x 8 px on the seam at the left, 0.9 s into each card", () => {
    const bar = overlays(rough(), "seam")[0] as Args;
    const f = bar.frame as Record<string, number>;
    expect(bar).toMatchObject({ color: "#0A0A0A", atSec: 0.9 });
    expect([f.x, f.width].map((v) => Math.round((v ?? 0) * 1920))).toEqual([96, 320]);
    expect(Math.round((f.height ?? 0) * 1080)).toBe(8);
    expect(Math.round(((f.y ?? 0) + (f.height ?? 0) / 2) * 1080)).toBe(540);
  });

  it("cuts the quote at the seam: the lines above are near black, the lines below white, none lost", () => {
    const seq = rough();
    const above = texts(seq, "quote_above");
    const below = texts(seq, "quote_below");
    expect(above).toHaveLength(pages.length);
    expect(below).toHaveLength(pages.length);
    for (const [i, a] of above.entries()) {
      const b = below[i] as Args;
      expect(a).toMatchObject({ color: "#0A0A0A", font: "Inter-Black", fontSize: 18 });
      expect(b).toMatchObject({ color: "#FFFFFF", font: "Inter-Black", fontSize: 18 });
      // every word of the quote is in one of the two, in order
      const words = `${a.content} ${b.content}`.split(/\s+/);
      expect(words).toEqual((pages[i]?.text ?? "").split(/\s+/));
      // the upper text is above the seam and the lower one below it
      expect(a.y as number).toBeLessThan(0.5);
      expect(b.y as number).toBeGreaterThan(0.5);
    }
  });

  it("holds the left edge of the quote at 96 px", () => {
    const seq = rough();
    // the quote is set in Inter Black, about 10% wider than the 0.003 of the other texts
    const wide = (s: string) => estimateWidth(s, { size: 18, em: 0.0033 });
    for (const ref of ["quote_above", "quote_below"]) {
      for (const t of texts(seq, ref)) {
        const longest = Math.max(...String(t.content).split("\n").map(wide));
        // the text is as wide as its longest line; its middle is its left edge plus half of it
        expect((t.x as number) - longest / 2).toBeCloseTo(96 / 1920, 2);
      }
    }
  });

  it("starts the quote 1.0 s (above) and 1.3 s (below), the name and its line 2.2 s, the marks 2.5 s and 2.6 s into the card", () => {
    const seq = rough();
    const at = (ref: string) => texts(seq, ref).map((t) => round2(t.atSec as number));
    const starts = pages.map((p) => p.startSec);
    expect(at("quote_above")).toEqual(starts.map((s) => s + 1.0));
    expect(at("quote_below")).toEqual(starts.map((s) => s + 1.3));
    expect(at("name")).toEqual(starts.map((s) => s + 2.2));
    expect(at("role")).toEqual(starts.map((s) => s + 2.2));
    expect(at("brand_top")).toEqual(starts.map((s) => s + 2.5));
    expect(at("brand_bottom")).toEqual(starts.map((s) => s + 2.6));
    // all of them end with their card
    for (const ref of ["quote_above", "quote_below", "name", "role", "brand_top", "brand_bottom"]) {
      const ends = texts(seq, ref).map((t) => round2((t.atSec as number) + (t.durationSec as number)));
      expect(ends).toEqual(pages.map((p) => p.endSec));
    }
  });

  it("sets the name in white bold and, under it, a dim line of capitals; the marks at the right edge", () => {
    const seq = rough();
    expect(texts(seq, "name").map((t) => t.content)).toEqual(pages.map((p) => p.title));
    expect(texts(seq, "name")[0]).toMatchObject({ color: "#FFFFFF", font: "Inter-Bold" });
    expect(texts(seq, "role")[0]).toMatchObject({ content: "Guest", opacity: 0.7, textCase: "upper" });
    expect((texts(seq, "role")[0]?.y as number) > (texts(seq, "name")[0]?.y as number)).toBe(true);
    const top = texts(seq, "brand_top")[0] as Args;
    const bottom = texts(seq, "brand_bottom")[0] as Args;
    expect(top).toMatchObject({ color: "#0A0A0A" });
    expect(bottom).toMatchObject({ color: "#FFFFFF", opacity: 0.6 });
    expect(top.y as number).toBeLessThan(0.1);
    expect(bottom.y as number).toBeGreaterThan(0.9);
  });

  it("the music of the user runs under all the cards and is not analysed", () => {
    const music = path.join(dir, "example", "cards.md");
    const seq = buildSequence({
      pack,
      inputs: { ...inputs(), music },
      facts: { projectId: "p", pages },
      stage: "rough",
    });
    const audio = seq.steps.filter((s) => s.tool === "add_audio");
    expect(audio).toHaveLength(1);
    expect(audio[0]?.args).toMatchObject({ path: music, atSec: 0, kind: "music" });
    expect(seq.steps.map((s) => s.tool)).not.toContain("analyze_music");
  });

  it("refuses a quote of one line, which cannot cross the seam, before any VN call", () => {
    const short = pages.map((p, i) => (i === 0 ? { ...p, text: "Hi" } : p));
    expect(() =>
      buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages: short }, stage: "rough" }),
    ).toThrow("at least two lines");
  });

  it("refuses cards too short for their delays", () => {
    const short = pages.map((p, i) => ({ ...p, startSec: i * 2, endSec: (i + 1) * 2, durationSec: 2 }));
    expect(() =>
      buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages: short }, stage: "rough" }),
    ).toThrow("delay");
  });

  it("raises the blue panel, grows the bar, raises the quote and fades the rest in, for every card", () => {
    const style = buildSequence({
      pack,
      inputs: inputs(),
      facts: { projectId: "p", pages, items: itemsFor(pages) },
      stage: "style",
    });
    const of = (ref: string) =>
      style.steps.filter((s) => s.tool === "set_animation" && (s.args.itemId as { $ref: string }).$ref === ref);
    for (const ref of REFS.filter((r) => r !== "pages")) expect(of(ref)).toHaveLength(pages.length);
    expect(of("panel")[0]?.args.in).toEqual({ id: "reveal-from-bottom", durationSec: 0.9 });
    expect(of("seam")[0]?.args.in).toEqual({ id: "reveal-from-left", durationSec: 0.8 });
    expect(of("quote_above")[0]?.args.in).toEqual({ id: "slide-from-bottom", durationSec: 0.7 });
    expect(of("name")[0]?.args.in).toEqual({ id: "fade", durationSec: 0.7 });
    expect(of("brand_bottom")[0]?.args.in).toEqual({ id: "fade", durationSec: 0.6 });
  });
});
