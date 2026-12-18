import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { splitSentences } from "../../../../src/analyze/sentences.js";
import { formatSrt, parseSrt } from "../../../../src/analyze/srt.js";
import { buildSequence } from "../../../../src/flows/index.js";
import { snapshotProblems } from "../../../../src/flows/snapshot.js";
import { checkPack } from "../../../../src/pack/check/index.js";
import { type LoadedPack, loadPack } from "../../../../src/pack/load.js";
import { planProduction, planText } from "../../../../src/plan/plan.js";
import type { Facts } from "../../../../src/sequence/types.js";
import { candidates } from "../../../../src/slice/candidates.js";
import { clipCaptions } from "../../../../src/slice/captions.js";
import { checkSelection, type SelectedClip } from "../../../../src/slice/check.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const example = (name: string) => path.join(dir, "example", name);
const json = async (file: string) => JSON.parse(await readFile(file, "utf8"));

let pack: LoadedPack;
let clips: SelectedClip[];
let inputs: Record<string, string>;
beforeAll(async () => {
  pack = await loadPack(dir);
  clips = (await json(example("selection.json"))).clips;
  inputs = {
    source_video: example("source.mp4"),
    transcript: example("transcript.srt"),
    clip_captions: example("clip-c1.srt"),
  };
});

const source = { path: "C:/talk.mp4", width: 1920, height: 1080, durationSec: 240 };
const factsOf = (c: SelectedClip) => ({ id: c.id, startSec: c.startSec, endSec: c.endSec, title: c.title });

describe("the sample pack panel-talk-clips", () => {
  it("pack check --public passes", async () => {
    const r = await checkPack(dir, { public: true });
    expect(r.problems).toEqual([]);
  });

  it("plan reports up to 5 projects and no credits", async () => {
    const plan = await planProduction({ pack, inputs });
    expect(plan.inputProblems).toEqual([]);
    expect(plan.projects).toMatchObject({ min: 1, max: 5, perClip: true });
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.checkpoints).toEqual(["rough_cut", "styled", "pre_export"]);
    const text = planText(plan);
    expect(text).toContain("up to 5 projects, one per clip");
    expect(text).toContain("--mode single-project");
  });

  it("rough builds a trim of the clip with a vertical crop and imports the clip captions", () => {
    const c = clips[0] as SelectedClip;
    const facts: Facts = { projectId: "p", source, clip: factsOf(c) };
    const seq = buildSequence({ pack, inputs, facts, stage: "rough" });
    expect(seq.steps.map((s) => s.tool)).toEqual(["add_clips", "import_srt", "preview_frames"]);
    const [add, caps] = seq.steps;
    const [clip] = (add?.args.clips ?? []) as Array<Record<string, unknown>>;
    expect(clip).toMatchObject({ path: inputs.source_video, trimStartSec: c.startSec, trimEndSec: c.endSec });
    const crop = clip?.crop as Record<string, number>;
    // 1920x1080 source: a 9:16 window 85% of the height is 0.2689 of the width, centred
    expect(crop.width).toBeCloseTo(0.2689, 3);
    expect(crop.x).toBeCloseTo(0.3655, 3);
    expect(add?.args.scaleMode).toBe("fill");
    expect(caps?.args.srtPaths).toEqual([inputs.clip_captions]);
    expect(seq.steps.find((s) => s.checkpoint)?.checkpoint).toBe("rough_cut");
  });

  it("style puts the clip title on a text and stops at the styled checkpoint", () => {
    const facts: Facts = { projectId: "p", source, clip: factsOf(clips[0] as SelectedClip) };
    const seq = buildSequence({ pack, inputs, facts, stage: "style" });
    expect(seq.steps[0]).toMatchObject({ tool: "add_text", args: { content: "How much light\nis enough" } });
    expect(seq.steps.at(-1)?.checkpoint).toBe("styled");
  });

  it("the example selection passes slice check against the example transcript", async () => {
    const { cues } = parseSrt(await readFile(example("transcript.srt"), "utf8"));
    const sentences = splitSentences(cues);
    expect(sentences).toHaveLength(30);
    expect(checkSelection(clips, sentences, { minSec: 20, maxSec: 60, maxClips: 5, sourceSec: 240 })).toEqual([]);
    expect(candidates(sentences, { minSec: 20, maxSec: 60 }).length).toBeGreaterThanOrEqual(5);
  });

  it("the example captions are what slice captions makes from the transcript and the selection", async () => {
    const { cues } = parseSrt(await readFile(example("transcript.srt"), "utf8"));
    const first = clips[0] as SelectedClip;
    const one = await readFile(example("clip-c1.srt"), "utf8");
    expect(one.replace(/\r\n/g, "\n")).toBe(formatSrt(clipCaptions(cues, first.startSec, first.endSec)));
    expect(one.startsWith("1\n00:00:00,000 -->")).toBe(true);
    let at = 0;
    const joined = clips.flatMap((c) => {
      const part = clipCaptions(cues, c.startSec, c.endSec).map((q) => ({
        ...q,
        startSec: Math.round((q.startSec + at) * 1000) / 1000,
        endSec: Math.round((q.endSec + at) * 1000) / 1000,
      }));
      at += c.endSec - c.startSec;
      return part;
    });
    expect((await readFile(example("clips-all.srt"), "utf8")).replace(/\r\n/g, "\n")).toBe(formatSrt(joined));
  });

  it("the committed sequence snapshots match dev sequences", async () => {
    expect(await snapshotProblems(pack)).toEqual([]);
  });

  it("the example video stays small", async () => {
    expect((await stat(example("source.mp4"))).size).toBeLessThan(1_500_000);
  });
});

describe("single-project mode of the sample pack", () => {
  const facts = (): Facts => ({ projectId: "p", source, clips: clips.map(factsOf) });
  const build = (stage: "setup" | "rough" | "style" | "export") =>
    buildSequence({
      pack,
      inputs: { ...inputs, clip_captions: example("clips-all.srt") },
      facts: facts(),
      stage,
      mode: "single-project",
    });

  it("single-project mode builds one project for three clips", () => {
    expect(build("setup").steps.filter((s) => s.tool === "create_project")).toHaveLength(1);
    const rough = build("rough");
    const adds = rough.steps.filter((s) => s.tool === "add_clips");
    expect(adds).toHaveLength(1);
    const parts = adds[0]?.args.clips as Array<Record<string, unknown>>;
    expect(parts.map((p) => [p.trimStartSec, p.trimEndSec])).toEqual(clips.map((c) => [c.startSec, c.endSec]));
    expect(rough.steps.filter((s) => s.tool === "import_srt")).toHaveLength(1);
    expect(rough.steps.find((s) => s.checkpoint)?.checkpoint).toBe("rough_cut");
  });

  it("style has the styled checkpoint but no per-clip title", () => {
    const seq = build("style");
    expect(seq.steps.map((s) => s.tool)).toEqual(["preview_frames"]);
    expect(seq.steps[0]?.checkpoint).toBe("styled");
    expect(seq.needsFacts).not.toContain("items.title");
  });

  it("export exports once and cuts one file per clip, as long as the clips together", () => {
    const seq = build("export");
    expect(seq.steps.filter((s) => s.tool === "export_project")).toHaveLength(1);
    const cuts = seq.steps.filter((s) => s.tool === "trim_media");
    expect(cuts).toHaveLength(3);
    const total = cuts.reduce((n, s) => n + ((s.args.endSec as number) - (s.args.startSec as number)), 0);
    const wanted = clips.reduce((n, c) => n + (c.endSec - c.startSec), 0);
    expect(total).toBeCloseTo(wanted, 3);
    expect(cuts[0]?.args.startSec).toBe(0);
    expect(seq.steps.at(-1)?.tool).toBe("trim_media");
  });

  it("per-clip mode needs the clip and single-project mode needs the clips", () => {
    expect(() => buildSequence({ pack, inputs, facts: { projectId: "p", source }, stage: "rough" })).toThrow(
      "facts.clip is required",
    );
    expect(() =>
      buildSequence({ pack, inputs, facts: { projectId: "p", source }, stage: "rough", mode: "single-project" }),
    ).toThrow("facts.clips is required");
  });
});
