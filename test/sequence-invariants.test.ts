import { describe, expect, it } from "vitest";
import { checkSequence, REVISION_TOOLS } from "../src/sequence/invariants.js";
import { SEQUENCE_FORMAT, type Sequence, type Stage, type Step } from "../src/sequence/types.js";

let n = 0;
function step(tool: string, args: Record<string, unknown> = {}, extra: Partial<Step> = {}): Step {
  n += 1;
  return {
    id: `s${String(n).padStart(2, "0")}`,
    tool,
    args,
    saveAs: null,
    targets: [],
    rebase: "safe",
    checkpoint: null,
    quote: false,
    upload: false,
    revision: REVISION_TOOLS.has(tool),
    ...extra,
  };
}

function seq(stage: Stage, steps: Step[]): Sequence {
  return {
    format: SEQUENCE_FORMAT,
    pack: "demo",
    packVersion: "0.1",
    flow: "grid-beat",
    stage,
    steps,
    needsFacts: [],
    notes: [],
  };
}

const project = { $ref: "project" };
const cell = (index: number) => ({ $ref: "grid", index });

function valid(): Sequence {
  return seq("rough", [
    step("create_project", { title: "t", aspectRatio: "9:16" }, { saveAs: "project" }),
    step("add_clips", { projectId: project, clips: [{ color: "black", durationSec: 12 }] }, { saveAs: "background" }),
    step("add_overlay", { projectId: project, overlays: [{ path: "a.png", atSec: 1 }] }, { saveAs: "grid" }),
    step("preview_frames", { projectId: project, timesSec: [1], maxSize: 480 }, { checkpoint: "rough_cut" }),
  ]);
}

const rules = (s: Sequence, knownItems: string[] = []) => checkSequence(s, { knownItems }).map((v) => v.rule);

describe("checkSequence", () => {
  it("accepts a valid sequence", () => {
    expect(checkSequence(valid(), { knownItems: [] })).toEqual([]);
  });

  it("seq.ref_undefined", () => {
    const s = seq("style", [step("set_animation", { projectId: project, itemId: cell(0) }, { checkpoint: "styled" })]);
    expect(rules(s)).toEqual(["seq.ref_undefined", "seq.ref_undefined"]);
    expect(rules(s, ["project", "grid"])).toEqual([]);
  });

  it("seq.overlay_set_crop", () => {
    const s = valid();
    s.steps.splice(3, 0, step("set_crop", { projectId: project, itemId: cell(0) }, { targets: [cell(0)] }));
    expect(rules(s)).toEqual(["seq.overlay_set_crop"]);
  });

  it("seq.replace_without_crop", () => {
    const s = seq("replace", [
      step("replace_media", { projectId: project, itemId: cell(0), path: "b.png" }, { targets: [cell(0)] }),
    ]);
    expect(rules(s, ["project", "grid"])).toEqual(["seq.replace_without_crop"]);
    s.steps.push(
      step("update_overlay", { projectId: project, itemId: cell(0), frame: {}, crop: {} }, { targets: [cell(0)] }),
    );
    expect(rules(s, ["project", "grid"])).toEqual([]);
  });

  it("seq.aspect_without_crop_reset", () => {
    const s = valid();
    s.steps.splice(3, 0, step("set_aspect_ratio", { projectId: project, aspectRatio: "1:1" }));
    expect(rules(s)).toEqual(["seq.aspect_without_crop_reset"]);
  });

  it("seq.caption_text", () => {
    const s = valid();
    s.steps.splice(3, 0, step("add_text", { projectId: project, atSec: 0, content: "hi", type: "caption" }));
    expect(rules(s)).toEqual(["seq.caption_text"]);
  });

  it("seq.text_type", () => {
    const s = valid();
    s.steps.splice(3, 0, step("add_text", { projectId: project, atSec: 0, content: "hi", type: "title" }));
    expect(rules(s)).toEqual(["seq.text_type"]);
  });

  it("seq.revision_flag", () => {
    const s = valid();
    (s.steps[0] as Step).revision = true;
    (s.steps[1] as Step).revision = false;
    expect(rules(s)).toEqual(["seq.revision_flag", "seq.revision_flag"]);
  });

  it("seq.burn_tool", () => {
    const s = valid();
    s.steps.splice(3, 0, step("burn_srt_captions", { path: "a.mp4" }));
    expect(rules(s)).toEqual(["seq.burn_tool"]);
  });

  it("seq.main_clip_animation", () => {
    const s = valid();
    s.steps.splice(3, 0, step("set_animation", { projectId: project, itemId: { $ref: "background", index: 0 } }));
    expect(rules(s)).toEqual(["seq.main_clip_animation"]);
  });

  it("seq.overlay_only_look", () => {
    const item = (ref: string) => ({ projectId: project, itemId: { $ref: ref, index: 0 } });
    const bad = valid();
    bad.steps.splice(3, 0, step("set_clip_appearance", { ...item("background"), blendMode: "screen" }));
    bad.steps.splice(4, 0, step("set_clip_appearance", { ...item("background"), chromaKey: { color: "#00FF00" } }));
    expect(rules(bad)).toEqual(["seq.overlay_only_look", "seq.overlay_only_look"]);
    const good = valid();
    good.steps.splice(3, 0, step("set_clip_appearance", { ...item("grid"), blendMode: "screen" }));
    good.steps.splice(4, 0, step("set_clip_appearance", { ...item("background"), opacity: 0.5 }));
    expect(rules(good)).toEqual([]);
  });

  it("seq.update_overlay_target", () => {
    const edit = (ref: string) =>
      step("update_overlay", { projectId: project, itemId: { $ref: ref, index: 0 }, atSec: 2 });
    const bad = valid();
    bad.steps.splice(3, 0, edit("background"));
    expect(rules(bad)).toEqual(["seq.update_overlay_target"]);
    const good = valid();
    good.steps.splice(3, 0, edit("grid"));
    expect(rules(good)).toEqual([]);
  });

  it("seq.tts_twice", () => {
    const s = valid();
    const tts = () => step("generate_tts", { projectId: project }, { quote: true, upload: true });
    s.steps.splice(3, 0, tts(), tts());
    expect(rules(s)).toEqual(["seq.tts_twice"]);
  });

  it("seq.quote_flag", () => {
    const s = valid();
    s.steps.splice(3, 0, step("set_transition", { projectId: project, type: "ai:custom" }));
    expect(rules(s)).toEqual(["seq.quote_flag"]);
  });

  it("seq.upload_flag", () => {
    const s = valid();
    s.steps.splice(
      3,
      0,
      step("generate_tts", { projectId: project, text: "Hi", voiceId: "v" }, { quote: true, upload: false }),
    );
    expect(rules(s)).toEqual(["seq.upload_flag"]);
  });

  it("seq.agent_argument", () => {
    const s = valid();
    s.steps.splice(
      3,
      0,
      step(
        "generate_tts",
        { projectId: project, text: "Hi", voiceId: "v", maxCredits: 5 },
        { quote: true, upload: true },
      ),
    );
    expect(rules(s)).toEqual(["seq.agent_argument"]);
  });

  it("seq.preview_size", () => {
    const s = valid();
    (s.steps[3] as Step).args.maxSize = 720;
    expect(rules(s)).toEqual(["seq.preview_size"]);
  });

  it("seq.overlay_batch", () => {
    const s = valid();
    (s.steps[2] as Step).args.overlays = Array.from({ length: 31 }, () => ({ path: "a.png", atSec: 1 }));
    expect(rules(s)).toEqual(["seq.overlay_batch"]);
  });

  it("seq.checkpoint_missing", () => {
    const s = valid();
    (s.steps[3] as Step).checkpoint = null;
    expect(rules(s)).toEqual(["seq.checkpoint_missing"]);
    const exp = seq("export", [step("export_project", { projectId: project })]);
    expect(rules(exp, ["project"])).toEqual(["seq.checkpoint_missing"]);
  });

  it("seq.unknown_tool", () => {
    const s = valid();
    s.steps.splice(3, 0, step("make_it_pop", {}));
    expect(rules(s)).toEqual(["seq.unknown_tool"]);
  });

  it("reports the step id and a message", () => {
    const s = valid();
    s.steps.splice(3, 0, step("make_it_pop", {}, { id: "x9" }));
    expect(checkSequence(s, { knownItems: [] })).toEqual([
      { rule: "seq.unknown_tool", stepId: "x9", message: "make_it_pop is not a VN tool vn-design supports" },
    ]);
  });
});
