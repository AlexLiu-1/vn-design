import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { planProduction, planText } from "../src/plan/plan.js";
import { makeExplainPack } from "./helpers/explain-pack.js";

async function files() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-explain-plan-"));
  const audio = path.join(dir, "narration.m4a");
  await writeFile(audio, "a");
  return { audio };
}

describe("the explainer test pack", () => {
  it("is a valid pack", async () => {
    const r = await checkPack(await makeExplainPack(), { public: false });
    expect(r.problems).toEqual([]);
  });
});

describe("plan for an explainer video", () => {
  it("plan shows no credits when a narration is given", async () => {
    const pack = await loadPack(await makeExplainPack());
    const { audio } = await files();
    const plan = await planProduction({ pack, inputs: { title: "Demo", narration: audio } });
    expect(plan.ok).toBe(true);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.permissions).toMatchObject({ credits: false, uploads: false });
    expect(plan.stages.find((s) => s.stage === "setup")?.tools).toMatchObject({ add_audio: 1 });
    expect(plan.permissions.tools).not.toContain("generate_tts");
  });

  it("plan lists the TTS quote and upload when no narration is given", async () => {
    const pack = await loadPack(await makeExplainPack());
    const plan = await planProduction({ pack, inputs: { title: "Demo", narration_text: "Hello there. Welcome." } });
    expect(plan.ok).toBe(true);
    expect(plan.quoteSteps).toEqual(["setup: generate_tts"]);
    expect(plan.uploadSteps).toEqual(["setup: generate_tts"]);
    expect(plan.permissions).toMatchObject({ credits: true, uploads: true });
    expect(plan.permissions.tools).toContain("generate_tts");
    expect(planText(plan)).toContain("credits: setup: generate_tts");
  });

  it("a recording wins over a text", async () => {
    const pack = await loadPack(await makeExplainPack());
    const { audio } = await files();
    const plan = await planProduction({ pack, inputs: { title: "Demo", narration: audio, narration_text: "Hello." } });
    expect(plan.quoteSteps).toEqual([]);
  });

  it("asks for a narration or its text, and says so as an input problem", async () => {
    const pack = await loadPack(await makeExplainPack());
    const plan = await planProduction({ pack, inputs: { title: "Demo" } });
    expect(plan.ok).toBe(false);
    expect(plan.inputProblems.join(" ")).toContain("narration_audio: give own_path or tts_text");
  });

  it("with no voice chosen yet, the plan asks for one rather than leaving the quote out", async () => {
    const pack = await loadPack(await makeExplainPack({ voice: null }));
    const plan = await planProduction({ pack, inputs: { title: "Demo", narration_text: "Hello." } });
    expect(plan.ok).toBe(false);
    expect(plan.inputProblems.join(" ")).toContain("narration_audio.voice_id");
    const { audio } = await files();
    expect((await planProduction({ pack, inputs: { title: "Demo", narration: audio } })).ok).toBe(true);
  });

  it("plan reports the number of pages it cannot know yet as a note, not as a failure", async () => {
    const pack = await loadPack(await makeExplainPack());
    const { audio } = await files();
    const plan = await planProduction({ pack, inputs: { title: "Demo", narration: audio } });
    expect(plan.ok).toBe(true);
    expect(plan.warnings.join(" ")).toContain("pages");
    expect(plan.warnings.join(" ")).toContain("explain pages");
    expect(plan.stages.map((s) => s.stage)).toEqual(["setup", "rough", "style", "export"]);
  });
});

describe("placeholderFacts for an explainer video", () => {
  it("holds pages that tile a narration, only when asked", async () => {
    const { placeholderFacts } = await import("../src/recipe/engine.js");
    expect(placeholderFacts()).not.toHaveProperty("pages");
    const f = placeholderFacts({ explainer: true });
    expect(f.pages).toHaveLength(3);
    expect(f.narration?.durationSec).toBe(15);
    for (let i = 1; i < (f.pages?.length ?? 0); i++) expect(f.pages?.[i]?.startSec).toBe(f.pages?.[i - 1]?.endSec);
  });
});
