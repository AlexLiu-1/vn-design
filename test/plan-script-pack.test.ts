import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { packBrief } from "../src/pack/brief.js";
import { loadPack } from "../src/pack/load.js";
import { planProduction, planText } from "../src/plan/plan.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

/** A pack that draws its pictures with its own engine: no `build` recipe, a voice input and a TTS credit step. */
async function scriptPack() {
  return makePack({
    manifest: {
      inputs: [
        { id: "topic_script", role: "topic and script", type: "text", count: 1 },
        { id: "voice", role: "narration voice", type: "vn-tts-voice", count: 1 },
      ],
      vn: {
        min_version: "0.6.4",
        verified_on: null,
        pro_required: [],
        credit_steps: ["generate_tts: 0.008 credits per character"],
        uploads_user_media: ["generate_tts sends the narration text to VN's cloud"],
      },
    },
  });
}

describe("plan for a pack that its own engine builds (no build recipe)", () => {
  it("is a plan, not a failure: it says vn-design does not plan the VN calls", async () => {
    const pack = await loadPack(await scriptPack());
    const plan = await planProduction({ pack, inputs: { topic_script: "hello", voice: "sage" } });
    expect(plan.ok).toBe(true);
    expect(plan.scriptDriven).toBe(true);
    expect(plan.flow).toBeNull();
    expect(plan.inputProblems).toEqual([]);
    const text = planText(plan);
    expect(text).toContain("script-driven");
    expect(text).toContain("vn-design does not plan its VN calls");
    expect(text).not.toContain("no build block");
    expect(text).not.toContain("incomplete");
  });

  it("lists what the pack declares for credits and uploads, as declared and not planned", async () => {
    const pack = await loadPack(await scriptPack());
    const plan = await planProduction({ pack, inputs: { topic_script: "hello", voice: "sage" } });
    expect(plan.declared.credits).toEqual(["generate_tts: 0.008 credits per character"]);
    expect(plan.declared.uploads).toEqual(["generate_tts sends the narration text to VN's cloud"]);
    expect(plan.quoteSteps).toEqual([]);
    expect(planText(plan)).toContain("credits declared by the pack");
    expect(planText(plan)).toContain("generate_tts: 0.008 credits per character");
  });

  it("an input marked not used (the user brings their own voice-over) is not required", async () => {
    const pack = await loadPack(await scriptPack());
    const without = await planProduction({ pack, inputs: { topic_script: "hello" } });
    expect(without.inputProblems).toEqual(["voice: required"]);
    const plan = await planProduction({ pack, inputs: { topic_script: "hello" }, unused: ["voice"] });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.unusedInputs).toEqual(["voice"]);
    expect(planText(plan)).toContain("\ninputs not used in this run: voice\n");
  });

  it("a recipe pack does not accept that an input its flow needs is not used", async () => {
    const dir = await makePack({
      manifest: { build: { name: "x", params: {}, stages: {} } },
    });
    const pack = await loadPack(dir);
    const plan = await planProduction({ pack, inputs: {}, unused: ["title"] });
    expect(plan.inputProblems).toContain("title: required");
    expect(plan.unusedInputs).toEqual([]);
  });

  it("null in inputs.json means not used", async () => {
    const dir = await scriptPack();
    const file = path.join(path.dirname(dir), "inputs.json");
    await writeFile(file, JSON.stringify({ topic_script: "hello", voice: null }));
    const io = memoryIo();
    expect(await main(["plan", dir, "--inputs", file, "--format", "text"], io)).toBe(0);
    expect(io.out.join("")).toContain("inputs not used in this run: voice");
  });
});

describe("the brief of a pack that its own engine builds", () => {
  it("says there is no recipe and how to say an input is not used", async () => {
    const brief = packBrief(await loadPack(await scriptPack()));
    expect(brief).toContain("## Build");
    expect(brief).toContain("script-driven");
    expect(brief).toContain("null");
  });
});

describe("review findings for the script-driven plan", () => {
  it("permissions say that credits and uploads are declared, so an agent reading only them is not told it is free", async () => {
    const pack = await loadPack(await scriptPack());
    const plan = await planProduction({ pack, inputs: { topic_script: "hello" }, unused: ["voice"] });
    expect(plan.permissions.credits).toBe(true);
    expect(plan.permissions.uploads).toBe(true);
    expect(plan.permissions.complete).toBe(false);
    const free = await planProduction({
      pack: { ...pack, vn: { ...pack.vn, credit_steps: [], uploads_user_media: [] } },
      inputs: { topic_script: "hello" },
      unused: ["voice"],
    });
    expect(free.permissions.credits).toBe(false);
    expect(free.permissions.uploads).toBe(false);
  });

  it("an object among the declared steps is shown as JSON", async () => {
    const pack = await loadPack(await scriptPack());
    const plan = await planProduction({
      pack: { ...pack, vn: { ...pack.vn, credit_steps: [{ tool: "generate_tts", credits: 1.5 }] } },
      inputs: { topic_script: "hello" },
      unused: ["voice"],
    });
    expect(plan.declared.credits).toEqual(['{"tool":"generate_tts","credits":1.5}']);
  });

  it("a build block of the wrong shape is a problem, not a script-driven pack", async () => {
    const dir = await makePack({ manifest: { build: { name: "x" } } });
    const pack = await loadPack(dir);
    const plan = await planProduction({ pack, inputs: { title: "t" } });
    expect(plan.scriptDriven).toBe(false);
    expect(plan.ok).toBe(false);
    expect(plan.inputProblems.join("\n")).toContain("invalid build block");
  });

  it("says what null did not do: an id that is not an input, and a recipe pack", async () => {
    const pack = await loadPack(await scriptPack());
    const bogus = await planProduction({ pack, inputs: { topic_script: "hello" }, unused: ["voice", "bogus"] });
    expect(bogus.warnings.join("\n")).toContain("bogus: not an input of this pack");
    const recipe = await loadPack(await makePack({ manifest: { build: { name: "x", params: {}, stages: {} } } }));
    const plan = await planProduction({ pack: recipe, inputs: {}, unused: ["title"] });
    expect(plan.warnings.join("\n")).toContain("title: null is only for a pack that its own engine builds");
  });

  it("shows the media checks of the inputs in the text too", async () => {
    const dir = await makePack({
      manifest: {
        inputs: [{ id: "narration", role: "voice-over", type: "audio", count: 1, constraints: { minSec: 5 } }],
      },
    });
    const audio = path.join(path.dirname(dir), "voice.m4a");
    await writeFile(audio, "x");
    const plan = await planProduction({ pack: await loadPack(dir), inputs: { narration: audio } });
    expect(plan.agentChecks).toHaveLength(1);
    expect(planText(plan)).toContain("check before starting:\n- narration: run inspect_media and check minSec 5");
  });

  it("one go-ahead rule for uploads, the same words as for a recipe pack", async () => {
    const pack = await loadPack(await scriptPack());
    const text = planText(await planProduction({ pack, inputs: { topic_script: "hello" }, unused: ["voice"] }));
    expect(text).toContain("approving this plan approves these; credit steps are still priced one by one");
  });
});

describe("the numbers of a script-driven plan", () => {
  it("plans nothing: no steps, no read calls, no project to create", async () => {
    const pack = await loadPack(await scriptPack());
    const plan = await planProduction({ pack, inputs: { topic_script: "hello" }, unused: ["voice"] });
    expect(plan.stages).toEqual([]);
    expect(plan.totalSteps).toEqual({ min: 0, max: 0 });
    expect(plan.readCalls).toBe(0);
    expect(plan.checkpoints).toEqual([]);
    expect(plan.projectsToCreate).toBe(0);
  });
});
