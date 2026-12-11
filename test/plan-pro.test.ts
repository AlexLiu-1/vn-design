import { describe, expect, it } from "vitest";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { planProduction } from "../src/plan/plan.js";
import { makePack } from "./helpers/pack.js";

const times = [0.5];
const stage = (blocks: unknown[]) => ({ requires: [], record: [], blocks });

/** A pack that cuts its photo with a custom mask, a VN Pro feature. */
async function maskPack(shape: string, extra: Record<string, unknown>, vn: Record<string, unknown> = {}) {
  const build = {
    name: "masked",
    params: { aspect: "9:16" },
    expect: { duration_sec: 3, aspect: "9:16", resolution: 720 },
    stages: {
      setup: stage([
        { block: "create_project", aspect: { $param: "aspect" } },
        { block: "color_clip", as: "bg", color: "black", duration: 3 },
      ]),
      rough: stage([
        { block: "clip_mask", ref: "bg", count: 1, shape, ...extra },
        { block: "preview", times, checkpoint: "rough_cut" },
      ]),
      style: stage([{ block: "preview", times, checkpoint: "styled" }]),
      export: stage([
        { block: "preview", times, checkpoint: "pre_export" },
        { block: "export_video", resolution: 720 },
      ]),
    },
  };
  const dir = await makePack({
    manifest: {
      inputs: [{ id: "title", role: "title", type: "text", count: 1 }],
      build,
      ...(Object.keys(vn).length
        ? {
            vn: {
              min_version: "0.6.4",
              verified_on: null,
              pro_required: [],
              credit_steps: [],
              uploads_user_media: [],
              ...vn,
            },
          }
        : {}),
    },
    files: { "example/inputs.json": JSON.stringify({ title: "Hi" }) },
  });
  return loadPack(dir);
}

const triangle = [
  { x: 0.5, y: 0.1 },
  { x: 0.9, y: 0.9 },
  { x: 0.1, y: 0.9 },
];

describe("plan and VN Pro", () => {
  it("warns that a custom mask needs VN Pro", async () => {
    const plan = await planProduction({
      pack: await maskPack("custom", { points: triangle }),
      inputs: { title: "Hi" },
    });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.warnings).toContain(
      "rough: set_mask with the custom shape needs VN Pro (a free account gets pro_required)",
    );
  });

  it("says nothing for an ordinary mask", async () => {
    const plan = await planProduction({ pack: await maskPack("circle", {}), inputs: { title: "Hi" } });
    expect(plan.warnings.join(" ")).not.toContain("VN Pro");
  });
});

describe("pack check and VN Pro", () => {
  const dirOf = async (vn: Record<string, unknown>) => (await maskPack("custom", { points: triangle }, vn)).dir;

  it("asks for a declaration of the custom mask in vn.pro_required", async () => {
    const r = await checkPack(await dirOf({}), { public: false });
    expect(r.problems.map((p) => p.message)).toContain(
      "build.stages.rough: set_mask with the custom shape needs VN Pro: declare it in vn.pro_required (kind mask) with a free fallback",
    );
  });

  it("is satisfied by a mask entry with a free fallback", async () => {
    const entry = { resource: "custom mask", kind: "mask", free_fallback: "circle mask", note: "" };
    const r = await checkPack(await dirOf({ pro_required: [entry] }), { public: false });
    expect(r.problems.map((p) => p.message).filter((m) => m.includes("VN Pro"))).toEqual([]);
  });
});
