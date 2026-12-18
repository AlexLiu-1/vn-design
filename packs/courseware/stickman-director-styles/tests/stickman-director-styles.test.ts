import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import "../../../../src/commands.js";
import { main } from "../../../../src/cli/main.js";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { packBrief } from "../../../../src/pack/brief.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { loadPack } from "../../../../src/pack/load.js";
import { planProduction } from "../../../../src/plan/plan.js";
import type { Facts, Sequence, Stage } from "../../../../src/sequence/types.js";
import { memoryIo } from "../../../../test/helpers/io.js";

// The sample pack with variants: eight stickman explainer styles after the directing-stickman-videos skill.
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STYLES = [
  "minimal",
  "colorful",
  "classic-light",
  "classic-dark",
  "whiteboard",
  "pixel",
  "modern-studio",
  "retro-tv",
];
const json = async (file: string) => JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
type Args = Record<string, unknown>;

async function sequence(variant: string, stage: Stage): Promise<Sequence> {
  const facts = (await json(path.join(dir, "example", variant, `facts.${stage}.json`))) as Facts;
  const raw = (await json(path.join(dir, "example", variant, "inputs.json"))) as Record<string, string | string[]>;
  const abs = (p: string) => path.resolve(dir, "example", variant, p);
  const inputs = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [
      k,
      k === "scene_svgs" ? (v as string[]).map(abs) : k === "captions" ? abs(v as string) : v,
    ]),
  );
  return buildSequence({ pack: await loadPack(dir, variant), inputs, facts, stage });
}
const step = (seq: Sequence, tool: string) => (seq.steps.find((s) => s.tool === tool)?.args ?? {}) as Args;

describe("a pack with variants", () => {
  it("lists its styles and has no recipe of its own until one is chosen", async () => {
    const pack = await loadPack(dir);
    expect(pack.variants.map((v) => v.id)).toEqual(STYLES);
    expect(pack.variants.every((v) => v.use.length > 40)).toBe(true);
    expect(pack.build).toBeNull();
    expect(pack.buildInvalid).toBe(false);
    expect(pack.variant).toBeUndefined();
  });

  it("loads the recipe of the variant asked for, and refuses one it does not have, naming the ones it has", async () => {
    const retro = await loadPack(dir, "retro-tv");
    expect(retro.variant).toBe("retro-tv");
    expect(retro.build?.name).toBe("stickman-retro-tv");
    await expect(loadPack(dir, "neon")).rejects.toThrow(
      "has no variant neon (variants: minimal, colorful, classic-light, classic-dark, whiteboard, pixel, modern-studio, retro-tv)",
    );
    const plain = path.join(dir, "..", "glitch-title-cards");
    await expect(loadPack(plain, "x")).rejects.toThrow("it has no variants");
    expect((await loadPack(plain)).variants).toEqual([]);
  });

  it("passes pack check --public, with the checklist and the rules counted for each style", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("names the example files of a variant in its snapshots by the folder of the variant", async () => {
    const seq = (await json(path.join(dir, "example", "minimal", "sequence.rough.json"))) as {
      steps: Array<{ args: Args }>;
    };
    const overlay = seq.steps.find((s) => Array.isArray(s.args.overlays));
    expect((((overlay?.args.overlays ?? []) as Args[])[0] as Args).path).toBe("<pack>/example/minimal/scene-1.svg");
  });

  it("keeps the example snapshots of every variant in step with what build generates", async () => {
    for (const variant of STYLES) {
      expect(await snapshotProblems(await loadPack(dir, variant)), variant).toEqual([]);
    }
  });

  it("plans each variant on its own, spending and uploading nothing", async () => {
    for (const variant of STYLES) {
      const plan = await planProduction({ pack: await loadPack(dir, variant), inputs: { title: "Stickman" } });
      expect(plan.quoteSteps, variant).toEqual([]);
      expect(plan.uploadSteps, variant).toEqual([]);
    }
  });
});

describe("each variant makes its own look from the same inputs", () => {
  it("puts a card of the style's paper under every scene and the animated SVG of the scene over it, for as long as the scene", async () => {
    const papers = {
      minimal: "#FDFDFC",
      colorful: "#F6EBD9",
      "classic-light": "#FFFFFF",
      "classic-dark": "#000000",
      whiteboard: "#FFFFFF",
      pixel: "#0C101C",
      "modern-studio": "#FFFFFF",
      "retro-tv": "#0B0C0E",
    } as const;
    for (const [variant, paper] of Object.entries(papers)) {
      const rough = await sequence(variant, "rough");
      expect(step(rough, "set_background"), variant).toMatchObject({ color: paper });
      const clips = step(rough, "add_clips").clips as Args[];
      expect(
        clips.map((c) => c.color),
        variant,
      ).toEqual([paper, paper, paper, paper]);
      const svgs = step(rough, "add_overlay").overlays as Args[];
      expect(
        svgs.map((o) => [String(o.path).endsWith(`scene-${svgs.indexOf(o) + 1}.svg`), o.atSec, o.durationSec]),
      ).toEqual([0, 6, 12, 18].map((at, i) => [true, at, 6 + 0 * i]));
      expect(svgs[0]).toMatchObject({ frame: { x: 0, y: 0, width: 1, height: 1 }, fit: "fit" });
    }
  });

  it("sets the captions of each style: ink plain, ink on an ivory label, black or white, pen grey, pixel with a hard shadow, white in capitals", async () => {
    const caption = async (v: string) => step(await sequence(v, "rough"), "import_srt");
    const minimal = await caption("minimal");
    expect(minimal).toMatchObject({ color: "#1B2A41", fontSize: 9 });
    expect(minimal.backgroundColor).toBeUndefined();
    expect(minimal.textCase).toBeUndefined();
    expect(await caption("colorful")).toMatchObject({ color: "#2A2F3A", backgroundColor: "#FFF8E7", fontSize: 11 });
    expect(await caption("classic-light")).toMatchObject({
      color: "#111111",
      strokeColor: "none",
      shadowColor: "none",
    });
    expect(await caption("classic-dark")).toMatchObject({ color: "#FFFFFF", strokeColor: "none", shadowColor: "none" });
    expect(await caption("whiteboard")).toMatchObject({ color: "#565656", y: 0.92 });
    expect(await caption("pixel")).toMatchObject({ color: "#FFF0CC", shadowColor: "#080E1C", shadowBlur: 0 });
    expect(await caption("modern-studio")).toMatchObject({
      color: "#1F2933",
      strokeColor: "none",
      shadowColor: "none",
    });
    expect(await caption("retro-tv")).toMatchObject({ color: "#F2F2F2", textCase: "upper" });
  });

  it("adds the analog finish (a vignette, contrast and VN's grain effect) to every scene of retro-tv only", async () => {
    const retro = await sequence("retro-tv", "style");
    const looks = retro.steps.filter((s) => s.tool === "set_clip_appearance");
    const target = (s: { args: Args }) => (s.args.itemId as { $ref: string }).$ref;
    // the vignette and contrast go to the cards, the grain effect over the scenes' SVGs
    expect(looks.every((s) => target(s) === "pages")).toBe(true);
    expect(looks).toHaveLength(4);
    // a positive vignette darkens the corners (a negative one lightens them)
    expect(looks[0]?.args).toMatchObject({ adjust: { vignette: 30, contrast: 8 } });
    const fx = retro.steps.filter((s) => s.tool === "set_clip_fx");
    // VN's effect lasts 3 s unless it is given the length of the scene
    expect(fx).toHaveLength(4);
    expect(fx[0]?.args).toMatchObject({ fxId: "20250609_retro_05", startSec: 0, durationSec: 6 });
    expect(fx.every((s) => target(s) === "scenes")).toBe(true);
    for (const style of STYLES.filter((v) => v !== "retro-tv")) {
      const seq = await sequence(style, "style");
      expect(
        seq.steps.map((s) => s.tool),
        style,
      ).toEqual(["preview_frames"]);
    }
  });

  it("needs the scenes of the style only where its recipe uses them", async () => {
    expect((await loadPack(dir, "minimal")).build?.stages.style?.requires).toEqual(["projectId", "pages"]);
    expect((await loadPack(dir, "retro-tv")).build?.stages.style?.requires).toEqual([
      "projectId",
      "pages",
      "items.pages",
      "items.scenes",
    ]);
  });
});

describe("the commands of a pack with variants", () => {
  const inputs = path.join(dir, "example", "minimal", "inputs.json");

  it("refuses build and plan without --variant, listing the styles", async () => {
    for (const args of [
      ["build", dir, "--stage", "setup", "--inputs", inputs],
      ["plan", dir, "--inputs", inputs],
    ]) {
      const io = memoryIo();
      expect(await main(args, io), args[0]).toBe(2);
      expect(io.err.join("")).toContain(
        "give --variant <id> (minimal, colorful, classic-light, classic-dark, whiteboard, pixel, modern-studio, retro-tv)",
      );
    }
  });

  it("builds and plans with --variant, and refuses a variant the pack does not have", async () => {
    const built = memoryIo();
    expect(await main(["build", dir, "--stage", "setup", "--inputs", inputs, "--variant", "colorful"], built)).toBe(0);
    expect(JSON.parse(built.out.join("")).flow).toBe("stickman-colorful");
    const planned = memoryIo();
    // the four example scenes are planned against four pages, not the usual three
    expect(await main(["plan", dir, "--inputs", inputs, "--variant", "retro-tv"], planned)).toBe(0);
    expect(planned.out.join("")).toContain("assume 4 pages");
    const bad = memoryIo();
    expect(await main(["build", dir, "--stage", "setup", "--inputs", inputs, "--variant", "neon"], bad)).toBe(2);
    expect(bad.err.join("")).toContain("has no variant neon");
  });

  it("lists only the acceptance items of the chosen style after an export check", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "vnd-verify-"));
    const spec = path.join(tmp, "spec.json");
    await writeFile(spec, JSON.stringify({ durationSec: 24, width: 1920, height: 1080, fps: 30, hasAudio: true }));
    const io = memoryIo();
    expect(await main(["verify-export", "--spec", spec, "--pack", dir, "--variant", "colorful"], io)).toBe(0);
    const ids = (JSON.parse(io.out.join("")) as { remainingChecks: string[] }).remainingChecks;
    const list = (await json(path.join(dir, "checklist.json"))) as { items: Array<{ id: string; variant?: string }> };
    const want = list.items.filter((i) => !i.variant || i.variant === "colorful").map((i) => i.id);
    expect(ids).toEqual(want);
    expect(ids.length).toBeLessThan(list.items.length);
  });

  it("checks the snapshots of all the variants with dev sequences, or of the one asked for", async () => {
    const all = memoryIo();
    expect(await main(["dev", "sequences", dir], all)).toBe(0);
    const one = memoryIo();
    expect(await main(["dev", "sequences", dir, "--variant", "retro-tv"], one)).toBe(0);
  });

  it("shows the styles in the brief, and only the checks of the chosen style once one is chosen", async () => {
    const all = packBrief(await loadPack(dir));
    expect(all).toContain("Styles (variants)");
    for (const v of STYLES) expect(all).toContain(`- ${v}:`);
    expect(all).toContain("[minimal]");
    const retro = packBrief(await loadPack(dir, "retro-tv"));
    expect(retro).not.toContain("Styles (variants)");
    expect(retro).toContain("variant: retro-tv");
    expect(retro).not.toContain("[minimal]");
    expect(retro).toContain("dark field");
    expect(retro).not.toContain("near-white paper (#FDFDFC)");
  });
});

describe("pack check on variants", () => {
  let copy: string;
  beforeAll(async () => {
    copy = await mkdtemp(path.join(os.tmpdir(), "vnd-variants-"));
  });
  const fresh = async (edit: (m: Record<string, unknown>) => void) => {
    const to = await mkdtemp(path.join(copy, "pack-"));
    await cp(dir, to, { recursive: true });
    const file = path.join(to, "manifest.json");
    const manifest = await json(file);
    edit(manifest);
    await writeFile(file, JSON.stringify(manifest));
    return (await checkPack(to, { public: false })).problems.map((p) => p.message);
  };

  it("refuses a pack with variants and a build block, and a list that is empty", async () => {
    expect(await fresh((m) => (m.build = { name: "x", params: {}, stages: {} }))).toContain(
      "variants: a pack has variants or a build block, not both",
    );
    expect(await fresh((m) => (m.variants = []))).toContain("variants: must be a list of { id, use, build }");
  });

  it("refuses a variant without a sentence of use, a bad or repeated id, and a recipe file outside the pack or missing", async () => {
    const problems = await fresh((m) => {
      m.variants = [
        { id: "Minimal Style", use: "x", build: "builds/minimal.json" },
        { id: "colorful", use: "", build: "builds/colorful.json" },
        { id: "retro-tv", use: "a dark field", build: "../outside.json" },
        { id: "retro-tv", use: "a dark field", build: "builds/nothing.json" },
      ];
    });
    expect(problems).toContain("variants[0].id: must be lower case letters, digits and dashes");
    expect(problems).toContain("variants[1].use: must say in a sentence when to use this style");
    expect(problems).toContain("variants[2].build: must be a .json file inside the pack, such as builds/retro-tv.json");
    expect(problems).toContain("variants[3].id: retro-tv is used twice");
    expect(problems.some((p) => p.includes("builds/nothing.json is missing"))).toBe(true);
  });

  it("counts the checklist for each style: a style with too few items is refused", async () => {
    const to = await mkdtemp(path.join(copy, "few-"));
    await cp(dir, to, { recursive: true });
    const file = path.join(to, "checklist.json");
    const list = (await json(file)) as { items: Array<{ variant?: string }> };
    // leave the general items and one of the style's own: under the 8 a style needs
    let kept = 0;
    list.items = list.items.filter((i) => i.variant !== "colorful" || kept++ < 1);
    await writeFile(file, JSON.stringify(list));
    const problems = (await checkPack(to, { public: false })).problems.map((p) => p.message);
    expect(problems).toContain("checklist.json: style colorful: needs 8-12 items, found 6");
    expect(problems.some((p) => p.includes("style minimal"))).toBe(false);
  });

  it("refuses a checklist or rule item for a style the pack does not have", async () => {
    const to = await mkdtemp(path.join(copy, "typo-"));
    await cp(dir, to, { recursive: true });
    const file = path.join(to, "rules.json");
    const list = (await json(file)) as { items: Array<Record<string, unknown>> };
    list.items.push({ id: "R99", text: "A rule for a style that is not there.", variant: "retro" });
    await writeFile(file, JSON.stringify(list));
    const problems = (await checkPack(to, { public: false })).problems.map((p) => p.message);
    expect(
      problems.some((p) =>
        p.includes(
          "variant: retro is not a style of this pack (minimal, colorful, classic-light, classic-dark, whiteboard, pixel, modern-studio, retro-tv)",
        ),
      ),
    ).toBe(true);
  });

  it("does not read a recipe file outside the pack when a variant is loaded", async () => {
    const to = await mkdtemp(path.join(copy, "outside-"));
    await cp(dir, to, { recursive: true });
    await writeFile(path.join(copy, "outside.json"), await readFile(path.join(dir, "builds", "minimal.json"), "utf8"));
    const file = path.join(to, "manifest.json");
    const manifest = await json(file);
    (manifest.variants as Array<Record<string, unknown>>)[0] = {
      id: "minimal",
      use: "a style",
      build: "../outside.json",
    };
    await writeFile(file, JSON.stringify(manifest));
    const pack = await loadPack(to, "minimal");
    expect(pack.build).toBeNull();
    expect(pack.buildInvalid).toBe(true);
  });

  it("names the variant when its recipe is wrong", async () => {
    const to = await mkdtemp(path.join(copy, "broken-"));
    await cp(dir, to, { recursive: true });
    const recipe = path.join(to, "builds", "retro-tv.json");
    const body = await json(recipe);
    (body.stages as Record<string, { blocks: unknown[] }>).rough?.blocks.push({ block: "no_such_block" });
    await writeFile(recipe, JSON.stringify(body));
    const problems = (await checkPack(to, { public: false })).problems.map((p) => p.message);
    expect(problems.some((p) => p.startsWith("variant retro-tv: ") && p.includes("no_such_block"))).toBe(true);
  });

  it("checks the recipe of a repeated id too, from its own file", async () => {
    const to = await mkdtemp(path.join(copy, "twice-"));
    await cp(dir, to, { recursive: true });
    const body = await json(path.join(to, "builds", "retro-tv.json"));
    (body.stages as Record<string, { blocks: unknown[] }>).rough?.blocks.push({ block: "no_such_block" });
    await writeFile(path.join(to, "builds", "again.json"), JSON.stringify(body));
    const file = path.join(to, "manifest.json");
    const manifest = await json(file);
    (manifest.variants as Array<Record<string, unknown>>).push({
      id: "minimal",
      use: "a style",
      build: "builds/again.json",
    });
    await writeFile(file, JSON.stringify(manifest));
    const problems = (await checkPack(to, { public: false })).problems.map((p) => p.message);
    expect(problems.some((p) => p.endsWith("minimal is used twice"))).toBe(true);
    expect(problems.some((p) => p.startsWith("variant minimal: ") && p.includes("no_such_block"))).toBe(true);
  });

  it("reads the example inputs of a style from example/ when it has none of its own, and says when its own file is broken", async () => {
    const to = await mkdtemp(path.join(copy, "shared-"));
    await cp(dir, to, { recursive: true });
    const own = path.join(to, "example", "minimal", "inputs.json");
    await writeFile(path.join(to, "example", "inputs.json"), await readFile(own, "utf8"));
    await rm(own);
    const missing = await checkPack(to, { public: false });
    expect(missing.warnings.map((w) => w.message).filter((m) => m.includes("minimal"))).toEqual([]);
    expect(await snapshotProblems(await loadPack(to, "minimal"))).toEqual([]);
    // a file that is there but is not JSON is not replaced by the shared one without a word
    await writeFile(own, "{ not json");
    const broken = await checkPack(to, { public: false });
    expect(broken.problems.some((p) => p.message.startsWith("example/minimal/inputs.json: "))).toBe(true);
    expect((await snapshotProblems(await loadPack(to, "minimal"))).length).toBeGreaterThan(0);
  });

  it("writes the example paths of a snapshot without a '..'", async () => {
    const seq = await readFile(path.join(dir, "example", "classic-light", "sequence.rough.json"), "utf8");
    expect(seq).not.toContain("/../");
  });
});
