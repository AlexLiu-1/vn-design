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
const inputs = () => ({ title: "Four steps", backdrop: path.join(dir, "reusable", "stage-dark.png") });
const rough = (): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages }, stage: "rough" });
const texts = (seq: Sequence, ref: string) =>
  seq.steps.filter((s) => s.tool === "add_text" && s.saveAs === ref).map((s) => s.args as Args);

beforeAll(async () => {
  pack = await loadPack(dir);
  pages = JSON.parse(await readFile(path.join(dir, "example", "pages.json"), "utf8")).pages;
});

describe("the sample pack signal-card-promo", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("has no narration and no captions input: the cards are silent, music is the user's own", () => {
    const ids = pack.inputs.map((i) => i.id);
    expect(ids).toEqual(["title", "backdrop", "music"]);
    expect(pack.kinds).toEqual(["courseware"]);
  });

  it("the plan spends nothing and uploads nothing", async () => {
    const plan = await planProduction({ pack, inputs: inputs() });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });
});

describe("what the frame-bold-signal template measures, rebuilt", () => {
  it("is 16:9 with the dark stage picture on every card, as long as the card", () => {
    const seq = rough();
    const clips = seq.steps.find((s) => s.saveAs === "pages")?.args.clips as Args[];
    expect(clips).toHaveLength(pages.length);
    expect(clips.every((c) => String(c.path).endsWith("stage-dark.png"))).toBe(true);
    expect(buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" }).steps[0]?.args.aspectRatio).toBe(
      "16:9",
    );
  });

  it("puts an orange card of 1180 x 600 px at the right edge, from 22% of the height, on each card's time", () => {
    const cards = rough().steps.find((s) => s.saveAs === "card")?.args.overlays as Args[];
    expect(cards).toHaveLength(pages.length);
    expect(cards[0]).toMatchObject({ color: "#FF5722", atSec: 0 });
    const f = cards[0]?.frame as Record<string, number>;
    expect([f.x, f.width, f.y, f.height].map((v) => Math.round((v ?? 0) * 1000) / 1000)).toEqual([
      0.385, 0.615, 0.222, 0.556,
    ]);
    expect(Math.round(((f.x ?? 0) + (f.width ?? 0)) * 1000)).toBe(1000);
  });

  it("sets a padded number and a dim total, both white, at the top left", () => {
    const seq = rough();
    expect(texts(seq, "number").map((t) => t.content)).toEqual(["01", "02", "03", "04"]);
    expect(texts(seq, "number_total").map((t) => t.content)).toEqual(["/04", "/04", "/04", "/04"]);
    expect(texts(seq, "number_total")[0]).toMatchObject({
      opacity: 0.3,
      color: "#FFFFFF",
      y: texts(seq, "number")[0]?.y,
    });
    const n = texts(seq, "number")[0] as Args;
    const width = estimateWidth("01", { size: n.fontSize as number, em: 0.003 });
    expect((n.x as number) - width / 2).toBeCloseTo(96 / 1920, 2);
  });

  it("sets a row of all the names at the top right, the name of the card orange and the others dim", () => {
    const nav = texts(rough(), "nav");
    expect(nav).toHaveLength(pages.length * pages.length);
    const first = nav.slice(0, pages.length);
    expect(first.map((t) => t.content)).toEqual(pages.map((p) => p.title));
    expect(first.map((t) => [t.color, t.opacity])).toEqual([
      ["#FF5722", 1],
      ["#FFFFFF", 0.35],
      ["#FFFFFF", 0.35],
      ["#FFFFFF", 0.35],
    ]);
    expect(first.every((t) => t.textCase === "upper" && t.alignment === "right")).toBe(true);
    // the row ends 96 px from the right edge
    const last = first.at(-1) as Args;
    const width = estimateWidth(String(last.content), { size: last.fontSize as number, em: 0.003, textCase: "upper" });
    expect((last.x as number) + width / 2).toBeCloseTo(1 - 96 / 1920, 2);
  });

  it("puts the small line above the title, in dark capitals, both from 44.3% of the width", () => {
    const seq = rough();
    const label = texts(seq, "label")[0] as Args;
    const title = texts(seq, "title")[0] as Args;
    expect(label).toMatchObject({ color: "#1A1A1A", textCase: "upper", content: "Signal · 2026" });
    expect(title).toMatchObject({
      color: "#1A1A1A",
      font: "Inter-Black",
      content: pages[0]?.text.replace("Bring your ", "Bring your\n"),
    });
    expect(label.y as number).toBeLessThan(title.y as number);
    for (const t of [label, title]) {
      const width = estimateWidth(String(t.content), {
        size: t.fontSize as number,
        em: 0.003,
        letterSpacing: t.letterSpacing as number,
        textCase: t.textCase as string,
      });
      expect((t.x as number) - width / 2).toBeCloseTo(850 / 1920, 2);
    }
  });

  it("keeps an orange tick and a dim footer line for the whole video", () => {
    const seq = rough();
    const total = (pages.at(-1) as Page).endSec;
    const tick = ((seq.steps.find((s) => s.saveAs === "footer_tick")?.args.overlays ?? []) as Args[])[0] as Args;
    expect(tick).toMatchObject({ color: "#FF5722", atSec: 0, durationSec: total, opacity: 0.35 });
    expect(texts(seq, "footer")[0]).toMatchObject({ atSec: 0, durationSec: total, opacity: 0.35, textCase: "upper" });
  });

  it("the user's own music runs under all the cards and is not analysed", () => {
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

  it("refuses cards that are too short for their entrances, before any VN call", () => {
    const short = pages.map((p, i) => ({ ...p, startSec: i * 1.5, endSec: (i + 1) * 1.5, durationSec: 1.5 }));
    const n = pages.length;
    const items = {
      pages: pages.map((_, i) => `c${i}`),
      card: pages.map((_, i) => `k${i}`),
      number: pages.map((_, i) => `n${i}`),
      number_total: pages.map((_, i) => `t${i}`),
      nav: Array.from({ length: n * n }, (_, i) => `v${i}`),
      label: pages.map((_, i) => `l${i}`),
      title: pages.map((_, i) => `h${i}`),
    };
    expect(() =>
      buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages: short, items }, stage: "style" }),
    ).toThrow("more than half");
  });

  it("fades the texts in, slides the card in from the right, and animates every item of a kind", () => {
    const n = pages.length;
    const items = {
      pages: pages.map((_, i) => `c${i}`),
      card: pages.map((_, i) => `k${i}`),
      number: pages.map((_, i) => `n${i}`),
      number_total: pages.map((_, i) => `t${i}`),
      nav: Array.from({ length: n * n }, (_, i) => `v${i}`),
      label: pages.map((_, i) => `l${i}`),
      title: pages.map((_, i) => `h${i}`),
    };
    const style = buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages, items }, stage: "style" });
    const of = (ref: string) =>
      style.steps.filter((s) => s.tool === "set_animation" && (s.args.itemId as { $ref: string }).$ref === ref);
    // rounded corners on the left: a rectangle mask wider than the card, so the right corners fall outside the picture
    const masks = style.steps.filter((s) => s.tool === "set_mask");
    expect(masks).toHaveLength(n);
    expect(masks[0]?.args).toMatchObject({ shape: "rectangle", x: 0.55, width: 1.1, height: 1, cornerRadius: 14 });
    expect(of("card")).toHaveLength(n);
    expect(of("card")[0]?.args.in).toEqual({ id: "reveal-from-right", durationSec: 0.9 });
    expect(of("nav")).toHaveLength(n * n);
    expect(of("title")[0]?.args.in).toEqual({ id: "fade", durationSec: 0.8 });
    expect(of("number")[0]?.args.in).toEqual({ id: "fade", durationSec: 0.7 });
  });
});
