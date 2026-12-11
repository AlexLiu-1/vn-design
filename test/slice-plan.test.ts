import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { planProduction, planText } from "../src/plan/plan.js";
import { gridInputs, makeGridPack } from "./helpers/grid-pack.js";
import { memoryIo } from "./helpers/io.js";
import { makeSlicePack } from "./helpers/slice-pack.js";

async function files() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-slice-plan-"));
  const video = path.join(dir, "talk.mp4");
  const srt = path.join(dir, "clip.srt");
  await writeFile(video, "v");
  await writeFile(srt, "s");
  return { source_video: video, clip_captions: srt };
}

describe("the slice test pack", () => {
  it("is a valid pack", async () => {
    const r = await checkPack(await makeSlicePack(), { public: false });
    expect(r.problems).toEqual([]);
  });
});

describe("plan for a slicing pack", () => {
  it("a slicing pack plans up to max_clips projects and says what to do at the limit", async () => {
    const pack = await loadPack(await makeSlicePack({ params: { max_clips: 4 } }));
    const plan = await planProduction({ pack, inputs: await files() });
    expect(plan.ok).toBe(true);
    expect(plan.projects).toMatchObject({ min: 1, max: 4, perClip: true });
    expect(plan.projects.min).toBe(1);
    expect(plan.projects.limitHint).toContain("project_limit_reached");
    expect(plan.projects.limitHint).toContain("--mode single-project");
  });

  it("the text mentions --mode single-project and the number of projects", async () => {
    const pack = await loadPack(await makeSlicePack({ params: { max_clips: 4 } }));
    const text = planText(await planProduction({ pack, inputs: await files() }));
    expect(text).toContain("up to 4 projects, one per clip");
    expect(text).toContain("--mode single-project");
  });

  it("a pack that is not a slicing pack still plans one project", async () => {
    const dir = await makeGridPack({ inputs: gridInputs });
    const plan = await planProduction({
      pack: await loadPack(dir),
      inputs: { main_image: path.join(await mkdtemp(path.join(os.tmpdir(), "vnd-g-")), "x.png"), title: "t" },
    });
    expect(plan.projects).toEqual({ min: 1, max: 1, perClip: false, limitHint: null });
    expect(planText(plan)).not.toContain("--mode");
  });

  it("a slicing pack without max_clips plans one project and says so", async () => {
    const pack = await loadPack(await makeSlicePack({ params: { max_clips: undefined } }));
    const plan = await planProduction({ pack, inputs: await files() });
    expect(plan.projects.max).toBe(1);
    expect(plan.warnings.join(" ")).toContain("max_clips");
  });
});

describe("plan for single-project mode", () => {
  it("plans one project that holds every clip, with one trim_media per clip", async () => {
    const pack = await loadPack(await makeSlicePack({ params: { max_clips: 4 } }));
    const plan = await planProduction({ pack, inputs: await files(), mode: "single-project" });
    expect(plan.ok).toBe(true);
    expect(plan.mode).toBe("single-project");
    expect(plan.projects).toEqual({ min: 1, max: 1, perClip: false, limitHint: null });
    const exportStage = plan.stages.find((s) => s.stage === "export");
    expect(exportStage?.tools.trim_media).toBe(4);
    expect(plan.stages.find((s) => s.stage === "rough")?.tools.add_clips).toBe(1);
    const text = planText(plan);
    expect(text).toContain("one project that holds every clip (4 clips)");
    expect(text).not.toContain("up to");
  });

  it("takes the number of clips from the caller", async () => {
    const pack = await loadPack(await makeSlicePack({ params: { max_clips: 4 } }));
    const plan = await planProduction({ pack, inputs: await files(), mode: "single-project", clips: 3 });
    expect(plan.stages.find((s) => s.stage === "export")?.tools.trim_media).toBe(3);
    expect(planText(plan)).toContain("(3 clips)");
  });

  it("per-clip is still the default and says its mode", async () => {
    const pack = await loadPack(await makeSlicePack());
    const plan = await planProduction({ pack, inputs: await files() });
    expect(plan.mode).toBe("per-clip");
    expect(plan.stages.find((s) => s.stage === "export")?.tools.trim_media).toBeUndefined();
  });

  it("the command takes --mode and --clips and refuses bad values", async () => {
    const dir = await makeSlicePack({ params: { max_clips: 4 } });
    const inputs = path.join(path.dirname(dir), "inputs.json");
    await writeFile(inputs, JSON.stringify(await files()));
    const run = async (...extra: string[]) => {
      const io = memoryIo();
      const code = await main(["plan", dir, "--inputs", inputs, ...extra], io);
      return { code, out: io.out.join(""), err: io.err.join("") };
    };
    const ok = await run("--mode", "single-project", "--clips", "2");
    expect(ok.code).toBe(0);
    expect(JSON.parse(ok.out).mode).toBe("single-project");
    expect((await run("--mode", "bogus")).code).toBe(2);
    const alone = await run("--clips", "2");
    expect(alone.code).toBe(2);
    expect(alone.err).toContain("--clips");
    expect((await run("--mode", "single-project", "--clips", "0")).code).toBe(2);
    expect((await run("--mode", "single-project", "--clips", "2.5")).code).toBe(2);
  });
});
