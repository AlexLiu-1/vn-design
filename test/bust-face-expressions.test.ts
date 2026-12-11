import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSequence } from "../src/flows/index.js";
import { snapshotProblems } from "../src/flows/snapshot.js";
import { checkPack } from "../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import type { Sequence, Step } from "../src/sequence/types.js";
import { auditSvg } from "../src/svg/audit.js";

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "packs",
  "video-style",
  "bust-face-expressions",
);
const inputs = { title: "Bust face expressions" };
let pack: LoadedPack;
const stage = (name: "setup" | "rough" | "style" | "export"): Sequence =>
  buildSequence({
    pack,
    inputs,
    facts: {
      projectId: "p",
      items: { rig_main: ["rig_main-0"], rig: Array.from({ length: 35 }, (_, i) => `rig-${i}`) },
    },
    stage: name,
  });
const args = (s: Step) => s.args as Record<string, unknown>;

beforeAll(async () => {
  pack = await loadPack(dir);
});

describe("the sample pack bust-face-expressions", () => {
  it("pack check --public passes and the committed sequence snapshots match what build generates", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("is a timeline template: one input, nothing spent and nothing uploaded", async () => {
    expect(pack.inputs.map((i) => i.id)).toEqual(["title"]);
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
  });

  it("tilts the head 7 degrees at most and pops each piece of headwear in from small and transparent", () => {
    const style = stage("style");
    const keyframes = style.steps.filter((s) => s.tool === "set_keyframes");
    // the head, the greeting face, two faces for each effect and the headwear
    expect(keyframes).toHaveLength(33);
    const head = args(keyframes[0] as Step).keyframes as Array<{ rotation?: number }>;
    expect(Math.max(...head.map((k) => Math.abs(k.rotation ?? 0)))).toBe(7);
    const hat = args(keyframes[22] as Step).keyframes as Array<Record<string, number | string>>;
    expect(hat[0]).toMatchObject({ opacity: 0, scale: 0.55 });
    expect(hat[1]).toMatchObject({ opacity: 1, scale: 1, easing: "back-out" });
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
    for (const f of files) {
      const audit = auditSvg(await readFile(path.join(folder, f), "utf8"));
      expect(audit.problems, f).toEqual([]);
    }
  });
});
