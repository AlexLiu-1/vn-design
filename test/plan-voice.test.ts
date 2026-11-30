import { describe, expect, it } from "vitest";
import { loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { makePack } from "./helpers/pack.js";

const times = [0.5];
const stage = (blocks: unknown[]) => ({ requires: [], record: [], blocks });

/** A pack with a voice-over: its plan must say that it spends credits and sends the text to VN's server. */
async function voicePack(voiceId: string | null) {
  const build = {
    name: "talk",
    params: { aspect: "9:16" },
    expect: { duration_sec: 4, aspect: "9:16", resolution: 720 },
    stages: {
      setup: stage([
        { block: "create_project", aspect: { $param: "aspect" } },
        { block: "color_clip", as: "bg", color: "black", duration: 4 },
        { block: "voice_over", as: "spoken", text: { $input: "script" }, voice_id: { $preset: "voice" } },
      ]),
      rough: stage([{ block: "preview", times, checkpoint: "rough_cut" }]),
      style: stage([{ block: "preview", times, checkpoint: "styled" }]),
      export: stage([
        { block: "preview", times, checkpoint: "pre_export" },
        { block: "export_video", resolution: 720 },
      ]),
    },
  };
  const dir = await makePack({
    manifest: { inputs: [{ id: "script", role: "script", type: "text", count: 1 }], build },
    files: {
      "reusable/vn-presets.json": JSON.stringify({
        catalogVersion: null,
        presets: { voice: { kind: "tts_voice", id: voiceId, pro: false } },
      }),
      "example/inputs.json": JSON.stringify({ script: "Hello there." }),
    },
  });
  return loadPack(dir);
}

describe("plan with a voice-over", () => {
  it("reports the credits and the upload", async () => {
    const plan = await planProduction({ pack: await voicePack("voice-1"), inputs: { script: "Hello there." } });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.quoteSteps).toEqual(["setup: generate_tts"]);
    expect(plan.uploadSteps).toEqual(["setup: generate_tts"]);
    expect(plan.permissions).toMatchObject({ credits: true, uploads: true });
    expect(plan.permissions.tools).toContain("generate_tts");
  });

  it("reports nothing while the voice is not chosen", async () => {
    const plan = await planProduction({ pack: await voicePack(null), inputs: { script: "Hello there." } });
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.permissions).toMatchObject({ credits: false, uploads: false });
  });
});
