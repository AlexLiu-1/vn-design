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
  "typed-cursor-cards",
);
type Page = NonNullable<Facts["pages"]>[number];
type Args = Record<string, unknown>;

let pack: LoadedPack;
let pages: Page[];
const inputs = () => ({ title: "Typed cards" });
const rough = (): Sequence =>
  buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages }, stage: "rough" });
const texts = (seq: Sequence, ref: string) =>
  seq.steps.filter((s) => s.tool === "add_text" && s.saveAs === ref).map((s) => s.args as Args);

beforeAll(async () => {
  pack = await loadPack(dir);
  pages = JSON.parse(await readFile(path.join(dir, "example", "pages.json"), "utf8")).pages;
});

describe("the sample pack typed-cursor-cards", () => {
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

describe("what the vfx-text-cursor template measures, rebuilt", () => {
  it("is 16:9 with the backdrop picture on every card, as long as the card", () => {
    const seq = buildSequence({
      pack,
      inputs: { ...inputs(), backdrop: path.join(dir, "reusable", "cursor-bg.jpg") },
      facts: { projectId: "p", pages },
      stage: "rough",
    });
    const clips = seq.steps.find((s) => s.saveAs === "pages")?.args.clips as Args[];
    expect(clips).toHaveLength(pages.length);
    expect(clips.map((c) => c.durationSec)).toEqual(pages.map((p) => p.durationSec));
    expect(clips.every((c) => String(c.path).endsWith("cursor-bg.jpg"))).toBe(true);
    expect(buildSequence({ pack, inputs: inputs(), facts: {}, stage: "setup" }).steps[0]?.args.aspectRatio).toBe(
      "16:9",
    );
  });

  it("sets the text of each card once, white, in the middle, at 108 px of 1920 with a line height of 1.05", () => {
    const list = texts(rough(), "title");
    expect(list).toHaveLength(pages.length);
    expect(list[0]).toMatchObject({ color: "#F5F5F7", x: 0.5, font: "Inter-Black", alignment: "center" });
    expect(list[0]?.shadowColor).toBeUndefined();
    // one unit of VN's size of Inter Black is 0.002577 of the picture's width an em (measured in VN, see verification.json)
    const px = 1920 * 0.002577 * (list[0]?.fontSize as number);
    expect(Math.abs(px - 108)).toBeLessThan(2);
    expect(list[0]?.lineSpacing).toBe(-17);
  });

  it("types the text of every card with VN's typing animation for the same number of seconds", () => {
    const seq = buildSequence({
      pack,
      inputs: inputs(),
      facts: {
        projectId: "p",
        pages,
        items: {
          pages: pages.map((_, i) => `c${i}`),
          byline: pages.map((_, i) => `b${i}`),
          title: pages.map((_, i) => `t${i}`),
        },
      },
      stage: "style",
    });
    const anim = seq.steps.filter((s) => s.tool === "set_animation");
    expect(anim).toHaveLength(pages.length);
    for (const s of anim) expect(s.args.textAnimation).toEqual({ id: "typewriter-cursor", durationSec: 3 });
  });

  it("refuses a card shorter than the typing, and a card without a text, before any VN call", () => {
    const items = { pages: ["c0"], byline: ["b0"], title: ["t0"] };
    const short = [{ id: "p1", title: "A", text: "Hello", startSec: 0, endSec: 2, durationSec: 2 }];
    expect(() =>
      buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages: short, items }, stage: "style" }),
    ).toThrow("text_duration: 3 s is longer than p1 (2 s)");
    const bare = [{ id: "p1", title: "A", text: "", startSec: 0, endSec: 6, durationSec: 6 }];
    expect(() =>
      buildSequence({ pack, inputs: inputs(), facts: { projectId: "p", pages: bare }, stage: "rough" }),
    ).toThrow("page p1 has no text");
  });

  it("puts a small line under the text and a row of small texts at the top and the bottom, the middle of the bottom one pink", () => {
    const seq = rough();
    const byline = texts(seq, "byline")[0] as Args;
    const total = (pages.at(-1) as Page).endSec;
    expect(byline).toMatchObject({ content: pages[0]?.title, opacity: 0.6, x: 0.5 });
    expect((byline.y as number) > ((texts(seq, "title")[0] as Args).y as number)).toBe(true);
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
    expect(texts(seq, "footer_center")[0]?.color).toBe("#FF3B6F");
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
