import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { pagesEvenly } from "../src/explain/pages.js";
import { parseScript } from "../src/explain/script.js";
import { buildSequence } from "../src/flows/index.js";
import { snapshotProblems } from "../src/flows/snapshot.js";
import { checkPack } from "../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import type { Facts, Sequence } from "../src/sequence/types.js";
import { estimateWidth } from "../src/text/width.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "packs", "courseware");

type Page = NonNullable<Facts["pages"]>[number];
type Args = Record<string, unknown>;

const PACKS = ["film-chapter-cards"] as const;
const ASPECT = { "film-chapter-cards": "2.35:1" } as const;

describe.each(PACKS)("the sample pack %s: cards without narration", (name) => {
  const dir = path.join(root, name);
  const example = (file: string) => path.join(dir, "example", file);
  let pack: LoadedPack;
  let pages: Page[];
  let total: number;
  let inputs: Record<string, string>;

  const build = (stage: "setup" | "rough" | "style" | "export", extra: Record<string, string> = {}, facts?: Facts) =>
    buildSequence({
      pack,
      inputs: { ...inputs, ...extra },
      facts: facts ?? {
        projectId: "p",
        pages,
        items: {
          pages: pages.map((_, i) => `c${i}`),
          kickers: pages.map((_, i) => `k${i}`),
          titles: pages.map((_, i) => `t${i}`),
        },
      },
      stage,
    });
  const steps = (seq: Sequence, tool: string) => seq.steps.filter((s) => s.tool === tool);

  beforeAll(async () => {
    pack = await loadPack(dir);
    pages = JSON.parse(await readFile(example("pages.json"), "utf8")).pages;
    total = (pages.at(-1) as Page).endSec;
    inputs = { title: "Cards" };
    if (name === "film-chapter-cards") inputs.backdrop = path.join(dir, "reusable", "glow-warm.jpg");
  });

  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("the example pages are what explain pages --each-sec makes from the example cards", async () => {
    const script = parseScript(await readFile(example("cards.md"), "utf8"), { bodyOptional: true });
    expect(pagesEvenly(script, (pages[0] as Page).durationSec)).toEqual(pages);
    expect(pages.length).toBeGreaterThanOrEqual(4);
    expect(pages.every((p) => p.text.trim() !== "")).toBe(true);
  });

  it("has no narration and no captions input: the cards are silent, music is the user's own", () => {
    const ids = pack.inputs.map((i) => i.id);
    expect(ids).not.toContain("narration");
    expect(ids).not.toContain("captions");
    expect(ids).toContain("music");
  });

  it("the plan spends nothing and uploads nothing", async () => {
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.checkpoints).toEqual(["rough_cut", "styled", "pre_export"]);
  });

  it("setup only makes the project, in the pack's aspect", () => {
    const seq = build("setup", {}, {});
    expect(seq.steps.map((s) => s.tool)).toEqual(["create_project"]);
    expect(seq.steps[0]?.args.aspectRatio).toBe(ASPECT[name]);
  });

  it("rough makes one clip for each card, as long as the card, and previews the middle of the video", () => {
    const rough = build("rough", {}, { projectId: "p", pages });
    const clips = steps(rough, "add_clips")[0]?.args.clips as Args[];
    expect(clips.map((c) => c.durationSec)).toEqual(pages.map((p) => p.durationSec));
    expect(rough.steps.find((s) => s.checkpoint === "rough_cut")?.args.timesSec).toEqual([1, total / 2]);
    expect(rough.needsFacts).toEqual([
      "items.pages",
      "items.kickers",
      "items.titles",
      "items.labels",
      "items.scratch_a",
      "items.scratch_b",
      "items.scratch_c",
      "items.chip_tl",
      "items.chip_tc",
      "items.chip_tr",
      "items.chip_bl",
      "items.chip_bc",
      "items.chip_br",
      "revision",
    ]);
  });

  it("rough shows the title and the line of every card as texts that start and end with the card", () => {
    const texts = steps(build("rough", {}, { projectId: "p", pages }), "add_text");
    const of = (ref: string) => texts.filter((s) => s.saveAs === ref);
    const titles = of("titles");
    const labels = of("labels");
    expect(titles).toHaveLength(pages.length);
    expect(labels).toHaveLength(pages.length);
    expect(titles.map((s) => s.args.content)).toEqual(pages.map((p) => p.title));
    expect(labels.map((s) => s.args.content)).toEqual(pages.map((p) => p.text));
    for (const [i, s] of [...titles, ...labels].entries()) {
      const p = pages[i % pages.length] as Page;
      expect([s.args.atSec, s.args.durationSec]).toEqual([p.startSec, p.durationSec]);
    }
  });

  it("the user's own music runs under all the cards and is not analysed", () => {
    const music = example("cards.md");
    const rough = build("rough", { music }, { projectId: "p", pages });
    const audio = steps(rough, "add_audio");
    expect(audio).toHaveLength(1);
    expect(audio[0]?.args).toMatchObject({ path: music, atSec: 0, durationSec: total, kind: "music" });
    expect(typeof audio[0]?.args.volume).toBe("number");
    expect(rough.steps.map((s) => s.tool)).not.toContain("analyze_music");
    expect(steps(build("rough", {}, { projectId: "p", pages }), "add_audio")).toEqual([]);
  });

  it("style gives every title an entrance, and the export stage exports", () => {
    const style = build("style");
    const anim = steps(style, "set_animation");
    // the title and the small line above it, one each for every card
    expect(anim).toHaveLength(pages.length * 2);
    expect(anim.every((s) => typeof (s.args.in as { id: string }).id === "string")).toBe(true);
    expect(() => build("style", {}, { projectId: "p", pages, items: { pages: ["a"] } })).toThrow("facts.items.kickers");
    expect(build("export").steps.at(-1)?.tool).toBe("export_project");
  });
});

describe("what makes film-chapter-cards cinematic", () => {
  let pack: LoadedPack;
  let pages: Page[];
  let backdrop: string;
  beforeAll(async () => {
    const dir = path.join(root, "film-chapter-cards");
    pack = await loadPack(dir);
    pages = JSON.parse(await readFile(path.join(dir, "example", "pages.json"), "utf8")).pages;
    backdrop = path.join(dir, "reusable", "glow-warm.jpg");
  });
  const rough = (inputs: Record<string, string>) =>
    buildSequence({ pack, inputs: { title: "t", ...inputs }, facts: { projectId: "p", pages }, stage: "rough" });

  it("shows the same backdrop picture on every card, filled to the wide frame", () => {
    const call = rough({ backdrop }).steps.find((s) => s.tool === "add_clips");
    const clips = call?.args.clips as Args[];
    expect(clips).toHaveLength(pages.length);
    expect(clips.every((c) => c.path === backdrop)).toBe(true);
    expect(call?.args.scaleMode).toBe("fill");
  });

  it("is a dark warm card on each page when there is no backdrop", () => {
    const clips = rough({}).steps.find((s) => s.tool === "add_clips")?.args.clips as Args[];
    expect(clips.every((c) => c.color === "#1A0D08")).toBe(true);
  });

  const texts = (ref: string) => rough({ backdrop }).steps.filter((s) => s.tool === "add_text" && s.saveAs === ref);
  const first = (ref: string): Args => texts(ref)[0]?.args ?? {};
  const widthOf = (content: string, size: number, em: number, spacing = 0, monospaced = false) =>
    estimateWidth(content, {
      size,
      em,
      letterSpacing: spacing,
      monospaced,
      textCase: monospaced ? "upper" : undefined,
    });

  it("sets a serif italic title on the left and a small italic line under it, a little fainter, in cream", () => {
    const title = texts("titles")[0]?.args as Args;
    expect(title).toMatchObject({ font: "Lora-MediumItalic", color: "#F5E9D6", alignment: "left" });
    expect(title.x as number).toBeLessThan(0.5);
    expect(title.y as number).toBeGreaterThan(0.5);
    const line = texts("labels")[0]?.args as Args;
    expect(line).toMatchObject({ font: "Lora-Italic", color: "#F5E9D6", alignment: "left", opacity: 0.8 });
    expect(line.fontSize as number).toBeLessThan(title.fontSize as number);
    expect(line.y as number).toBeGreaterThan(title.y as number);
  });

  it("sizes the title as the template does: 5.25% of the width for an em", () => {
    // 5.5vw of a frame at most 1600 px wide, clamped to 84 px: 0.0525 of the width; VN's Lora italic takes 0.0029 for a unit
    const size = first("titles").fontSize as number;
    expect(size * 0.0029).toBeCloseTo(0.0525, 2);
  });

  it("starts the small line above, the title and the line under it at the same left edge, 8% from the left", () => {
    for (const [ref, mono] of [
      ["kickers", true],
      ["titles", false],
      ["labels", false],
    ] as const) {
      for (const s of texts(ref)) {
        const a = s.args as Args;
        const width = mono
          ? widthOf(String(a.content), a.fontSize as number, 0.00135, a.letterSpacing as number, true)
          : widthOf(String(a.content), a.fontSize as number, 0.0029);
        expect((a.x as number) - width / 2).toBeCloseTo(0.08, 2);
      }
    }
  });

  it("numbers the cards above their titles in Roman numerals, in small typewriter capitals", () => {
    const kickers = texts("kickers").map((s) => s.args as Args);
    expect(kickers.map((a) => a.content)).toEqual([
      "Chapter I",
      "Chapter II",
      "Chapter III",
      "Chapter IV",
      "Chapter V",
    ]);
    expect(kickers[0]).toMatchObject({ font: "SpecialElite-Regular", textCase: "upper", fontSize: 2, opacity: 0.7 });
    expect(kickers[0]?.y as number).toBeLessThan(first("titles").y as number);
  });

  it("runs three small captions along the top and three along the foot for the whole video, the foot fainter", () => {
    const chip = (ref: string) => texts(ref)[0]?.args as Args;
    for (const ref of ["chip_tl", "chip_tc", "chip_tr", "chip_bl", "chip_bc", "chip_br"]) {
      expect(texts(ref)).toHaveLength(1);
      expect(chip(ref)).toMatchObject({ atSec: 0, durationSec: pages.at(-1)?.endSec, font: "SpecialElite-Regular" });
    }
    expect(chip("chip_tl")).toMatchObject({ y: 0.05, alignment: "left", opacity: 0.7 });
    expect(chip("chip_tr")).toMatchObject({ y: 0.05, alignment: "right", opacity: 0.7 });
    expect(chip("chip_bl")).toMatchObject({ y: 0.95, alignment: "left", opacity: 0.5 });
    expect(chip("chip_tc")).toMatchObject({ x: 0.5, alignment: "center", content: "t" });
    // the outer ones sit 2.5% from the sides
    const left = chip("chip_tl");
    expect((left.x as number) - widthOf(String(left.content), 2, 0.00135, 1, true) / 2).toBeCloseTo(0.025, 2);
    const right = chip("chip_br");
    expect((right.x as number) + widthOf(String(right.content), 2, 0.00135, 1, true) / 2).toBeCloseTo(0.975, 2);
  });

  it("draws the template's three scratches: thin cream lines, each only part of the height, faint", () => {
    const overlays = rough({ backdrop })
      .steps.filter((s) => s.tool === "add_overlay")
      .map((s) => (s.args.overlays as Args[])[0] as Args);
    expect(overlays).toHaveLength(3);
    expect(overlays.map((o) => (o.frame as Args).x)).toEqual([0.14, 0.42, 0.71]);
    expect(overlays.map((o) => o.opacity)).toEqual([0.18, 0.12, 0.18]);
    expect(overlays.every((o) => o.color === "#F5E9D6" && (o.frame as Args).width === 0.0007)).toBe(true);
    expect(overlays.every((o) => ((o.frame as Args).height as number) < 1)).toBe(true);
  });

  it("fades each title and the small line above it in and out", () => {
    const style = buildSequence({
      pack,
      inputs: { title: "t" },
      facts: {
        projectId: "p",
        pages,
        items: {
          pages: pages.map((_, i) => `c${i}`),
          kickers: pages.map((_, i) => `k${i}`),
          titles: pages.map((_, i) => `t${i}`),
        },
      },
      stage: "style",
    });
    const anims = style.steps.filter((s) => s.tool === "set_animation");
    const refs = anims.map((s) => (s.args.itemId as { $ref: string }).$ref);
    expect(refs.filter((r) => r === "kickers")).toHaveLength(pages.length);
    expect(refs.filter((r) => r === "titles")).toHaveLength(pages.length);
    expect(anims[0]?.args.in).toEqual({ id: "fade", durationSec: 0.6 });
    expect(anims[0]?.args.out).toEqual({ id: "fade", durationSec: 0.6 });
  });
});
