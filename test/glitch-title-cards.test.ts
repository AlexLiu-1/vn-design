import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import { snapshotProblems } from "../src/flows/snapshot.js";
import { checkPack } from "../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import type { Facts, Sequence } from "../src/sequence/types.js";

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "packs",
  "courseware",
  "glitch-title-cards",
);
type Page = NonNullable<Facts["pages"]>[number];
type Args = Record<string, unknown>;

let pack: LoadedPack;
let pages: Page[];
const inputs = () => ({ title: "Signal lost" });
const rough = (): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages }, stage: "rough" });
const texts = (seq: Sequence, ref: string) =>
  seq.steps.filter((s) => s.tool === "add_text" && s.saveAs === ref).map((s) => s.args as Args);
const REFS = ["pages", "label", "title_base", "title_cyan", "title_magenta", "subtitle"];
const itemsFor = (list: Page[]) => Object.fromEntries(REFS.map((r) => [r, list.map((_, i) => `${r}-${i}`)]));

beforeAll(async () => {
  pack = await loadPack(dir);
  pages = JSON.parse(await readFile(path.join(dir, "example", "pages.json"), "utf8")).pages;
});

describe("the sample pack glitch-title-cards", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("has a title, an optional backdrop and optional music, and spends and uploads nothing", async () => {
    expect(pack.inputs.map((i) => i.id)).toEqual(["title", "backdrop", "music"]);
    const plan = await planProduction({ pack, inputs: inputs() });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });
});

describe("what the frame-glitch-title template measures, rebuilt", () => {
  it("is 16:9 with the backdrop picture on every card, as long as the card", () => {
    const seq = buildSequence({
      pack,
      inputs: { ...inputs(), backdrop: path.join(dir, "reusable", "signal-lost-bg.jpg") },
      facts: { projectId: "p", pages },
      stage: "rough",
    });
    const clips = seq.steps.find((s) => s.saveAs === "pages")?.args.clips as Args[];
    expect(clips).toHaveLength(pages.length);
    expect(clips.map((c) => c.durationSec)).toEqual(pages.map((p) => p.durationSec));
    expect(clips.every((c) => String(c.path).endsWith("signal-lost-bg.jpg"))).toBe(true);
    expect(buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" }).steps[0]?.args.aspectRatio).toBe(
      "16:9",
    );
  });

  it("sets the title three times: pale, cyan and magenta, the coloured copies 3 px to either side and mixed with screen", () => {
    const seq = rough();
    const [base, cyan, magenta] = ["title_base", "title_cyan", "title_magenta"].map((r) => texts(seq, r)[0] as Args);
    expect(base).toMatchObject({
      color: "#F5F5F7",
      x: 0.5,
      font: "Inter-Black",
      textCase: "upper",
      content: "Signal\nlost",
    });
    expect(base?.blendMode).toBeUndefined();
    expect(cyan).toMatchObject({ color: "#00F0FF", blendMode: "screen", content: base?.content });
    expect(magenta).toMatchObject({ color: "#FF2BD6", blendMode: "screen", content: base?.content });
    // 3 px of 1920 and 1 px of 1080, opposite ways
    expect(Math.round(((cyan?.x as number) - 0.5) * 1920)).toBe(-3);
    expect(Math.round(((magenta?.x as number) - 0.5) * 1920)).toBe(3);
    expect(Math.round(((cyan?.y as number) - (base?.y as number)) * 1080)).toBe(1);
    expect(Math.round(((magenta?.y as number) - (base?.y as number)) * 1080)).toBe(-1);
    // the copies are in the same order on the text track: pale first, so that the others mix over it
    expect(seq.steps.findIndex((s) => s.saveAs === "title_base")).toBeLessThan(
      seq.steps.findIndex((s) => s.saveAs === "title_cyan"),
    );
  });

  it("puts a small line above the title and a line in amber under it, in the middle", () => {
    const seq = rough();
    const label = texts(seq, "label")[0] as Args;
    const sub = texts(seq, "subtitle")[0] as Args;
    const title = texts(seq, "title_base")[0] as Args;
    expect(label).toMatchObject({ content: "— Transmission halted —", opacity: 0.6, x: 0.5 });
    expect(sub).toMatchObject({ content: pages[0]?.text, color: "#FFB547", x: 0.5 });
    expect(label.y as number).toBeLessThan(title.y as number);
    expect(sub.y as number).toBeGreaterThan(title.y as number);
  });

  it("keeps a row of three small texts at the top and at the bottom for the whole video, the middle of the bottom one magenta", () => {
    const seq = rough();
    const total = (pages.at(-1) as Page).endSec;
    for (const ref of [
      "header_left",
      "header_center",
      "header_right",
      "footer_left",
      "footer_center",
      "footer_right",
    ]) {
      expect(texts(seq, ref)[0], ref).toMatchObject({ atSec: 0, durationSec: total });
    }
    expect(texts(seq, "footer_center")[0]?.color).toBe("#FF2BD6");
    expect((texts(seq, "header_left")[0]?.y as number) < 0.1).toBe(true);
    expect((texts(seq, "footer_left")[0]?.y as number) > 0.9).toBe(true);
    // the left texts end where the edge puts them: held at 48 px
    expect(texts(seq, "header_left")[0]?.alignment).toBe("left");
    expect(texts(seq, "header_right")[0]?.alignment).toBe("right");
  });

  it("makes three bursts on each of the three copies in each card: at rest, four shakes 0.06 s apart, at rest, at 0.4, 2.1 and 3.7 s", () => {
    const style = buildSequence({
      pack,
      inputs: inputs(),
      facts: { projectId: "p", pages, items: itemsFor(pages) },
      stage: "style",
    });
    const keyframes = style.steps.filter((s) => s.tool === "set_keyframes");
    expect(keyframes).toHaveLength(3 * pages.length);
    const first = keyframes.find((s) => (s.args.itemId as { $ref: string }).$ref === "title_base");
    const f = first?.args.keyframes as Array<Record<string, number>>;
    expect(f.map((k) => k.atSec)).toEqual([
      0, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 2.1, 2.16, 2.22, 2.28, 2.34, 2.4, 3.7, 3.76, 3.82, 3.88, 3.94, 4,
    ]);
    // three times the template's -6 px, +8 px, -4 px and +4 px (it is quiet at 1080): -18, +24, -12, +12
    expect(f.slice(14, 18).map((k) => Math.round(((k.x as number) - 0.5) * 1920))).toEqual([-18, 24, -12, 12]);
    // back at rest at both ends
    expect([f[13]?.x, f[13]?.y]).toEqual([f[18]?.x, f[18]?.y]);
  });

  it("refuses a card that is too short for its burst, before any VN call", () => {
    const short = pages.map((p, i) => ({ ...p, startSec: i * 3, endSec: (i + 1) * 3, durationSec: 3 }));
    expect(() =>
      buildSequence({
        pack,
        inputs: inputs(),
        facts: { projectId: "p", pages: short, items: itemsFor(short) },
        stage: "style",
      }),
    ).toThrow("does not end before page");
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
});
