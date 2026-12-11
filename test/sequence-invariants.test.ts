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

  it("set_crop on an overlay picture is fine (VN crops main-track and overlay video and photo clips)", () => {
    const s = valid();
    s.steps.splice(3, 0, step("set_crop", { projectId: project, itemId: cell(0) }, { targets: [cell(0)] }));
    expect(rules(s)).toEqual([]);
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

  it("add_text takes VN's text types (caption only picks the font)", () => {
    for (const type of ["title", "subtitle", "caption"]) {
      const s = valid();
      s.steps.splice(3, 0, step("add_text", { projectId: project, atSec: 0, content: "hi", type }));
      expect(rules(s)).toEqual([]);
    }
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

  it("seq.text_animation_target", () => {
    const anim = (ref: string, extra: Record<string, unknown>) =>
      step("set_animation", { projectId: project, itemId: { $ref: ref, index: 0 }, ...extra });
    const withStep = (st: Step) => {
      const s = valid();
      s.steps.splice(3, 0, st);
      return s;
    };
    // An overlay takes an entrance, but not a text animation.
    expect(rules(withStep(anim("grid", { textAnimation: { id: "word-by-word" } })))).toEqual([
      "seq.text_animation_target",
    ]);
    expect(rules(withStep(anim("grid", { in: { id: "fade" } })))).toEqual([]);
    // A main-track clip takes no animation at all: one report, not two.
    expect(rules(withStep(anim("background", { textAnimation: { id: "word-by-word" } })))).toEqual([
      "seq.main_clip_animation",
    ]);
    // A text may take it.
    const s = valid();
    s.steps.splice(
      3,
      0,
      step("add_text", { projectId: project, content: "Hi", atSec: 0, durationSec: 2 }, { saveAs: "title" }),
      anim("title", { textAnimation: { id: "word-by-word" } }),
    );
    expect(rules(s)).toEqual([]);
  });

  it("seq.text_animation_target: other targets", () => {
    const anim = (ref: string) =>
      step("set_animation", {
        projectId: project,
        itemId: { $ref: ref, index: 0 },
        textAnimation: { id: "word-by-word" },
      });
    const add = (tool: string, saveAs: string, args: Record<string, unknown> = {}) =>
      step(tool, { projectId: project, ...args }, { saveAs });
    const flagged = (steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    for (const tool of ["add_sticker", "add_mosaic", "add_magnifier"]) {
      expect(flagged([add(tool, "x"), anim("x")]), tool).toEqual(["seq.text_animation_target"]);
    }
    // Captions are texts: a wildcard ref to them is fine.
    expect(flagged([add("import_srt", "caps", { path: "a.srt" }), anim("caps")])).toEqual([]);
    expect(flagged([add("generate_captions_in_project", "caps"), anim("caps")])).toEqual([]);
    // A clip moved to an overlay lane is an overlay.
    expect(
      flagged([
        step(
          "move_to_track",
          { projectId: project, itemId: { $ref: "background", index: 0 }, target: "overlay" },
          { saveAs: "lifted" },
        ),
        anim("lifted"),
      ]),
    ).toEqual(["seq.text_animation_target"]);
    // A copy keeps what its original is.
    expect(
      flagged([
        step("duplicate_items", { projectId: project, itemIds: [{ $ref: "grid", index: 0 }] }, { saveAs: "copy" }),
        anim("copy"),
      ]),
    ).toEqual(["seq.text_animation_target"]);
  });

  it("seq.insert_shift", () => {
    const insert = step("add_clips", { projectId: project, clips: [{ color: "red", durationSec: 1 }], insertAt: 0 });
    const timed = step("add_text", { projectId: project, content: "Hi", atSec: 2, durationSec: 1 }, { saveAs: "t" });
    const rulesOf = (steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    // Something placed at a time first, then the main track shifts under it.
    expect(rulesOf([timed, insert])).toEqual(["seq.insert_shift"]);
    // A copy of a main-track clip goes right after it and moves the later clips too.
    expect(
      rulesOf([
        timed,
        step("duplicate_items", { projectId: project, itemIds: [{ $ref: "background", index: 0 }] }, { saveAs: "dup" }),
      ]),
    ).toEqual(["seq.insert_shift"]);
    // Inserting before anything is placed at a time is fine (this base has no timed step).
    const bare = (steps: Step[]) =>
      rules(
        seq("rough", [
          step("create_project", { title: "t" }, { saveAs: "project" }),
          step(
            "add_clips",
            { projectId: project, clips: [{ color: "black", durationSec: 12 }] },
            { saveAs: "background" },
          ),
          ...steps,
          step("preview_frames", { projectId: project, timesSec: [1], maxSize: 480 }, { checkpoint: "rough_cut" }),
        ]),
      );
    expect(bare([insert, timed])).toEqual([]);
    // A copy of an overlay goes on the overlay lanes: the main track does not move.
    expect(
      rulesOf([
        timed,
        step("duplicate_items", { projectId: project, itemIds: [{ $ref: "grid", index: 0 }] }, { saveAs: "dup" }),
      ]),
    ).toEqual([]);
  });

  it("a copy keeps the keyframes and the reversal of its original", () => {
    const s = valid();
    s.steps.splice(
      3,
      0,
      step(
        "set_keyframes",
        { projectId: project, itemId: { $ref: "grid", index: 0 }, keyframes: [{ atSec: 1, opacity: 1 }] },
        { targets: [{ $ref: "grid", index: 0 }] },
      ),
      step("duplicate_items", { projectId: project, itemIds: [{ $ref: "grid", index: 0 }] }, { saveAs: "dup" }),
      step(
        "set_clip_appearance",
        { projectId: project, itemId: { $ref: "dup", index: 0 }, opacity: 0.5 },
        { targets: [{ $ref: "dup", index: 0 }] },
      ),
    );
    expect(rules(s)).toContain("seq.keyframed_item");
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
    s.steps.splice(3, 0, step("set_transition", { projectId: project, type: "ai:custom" }, { upload: true }));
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

describe("review round 2 rules", () => {
  const onItem = (tool: string, ref: string, extra: Record<string, unknown> = {}) =>
    step(tool, { projectId: project, itemId: { $ref: ref, index: 0 }, ...extra });
  const msgs = (s: Sequence) => checkSequence(s, { knownItems: [] }).map((v) => `${v.rule}: ${v.message}`);

  it("the stale message names what happened", () => {
    const split = valid();
    split.steps.splice(3, 0, onItem("split_item", "background"), onItem("set_clip_zoom", "background"));
    expect(msgs(split).join("\n")).toContain("saved halves");
    const frozen = valid();
    frozen.steps.splice(3, 0, onItem("freeze_frame", "background"), onItem("set_clip_zoom", "background"));
    const text = msgs(frozen).join("\n");
    expect(text).toContain("seq.stale_item");
    expect(text).toContain("freeze_frame");
    expect(text).not.toContain("saved halves");
  });

  it("seq.keyframed_item: later calls the keyframes make VN refuse", () => {
    const kf = (frames: Record<string, unknown>[]) => onItem("set_keyframes", "background", { keyframes: frames });
    const runAfter = (first: Step, then: Step) => {
      const s = valid();
      s.steps.splice(3, 0, first, then);
      return rules(s);
    };
    const moving = kf([{ atSec: 0, x: 0.2 }]);
    expect(runAfter(moving, onItem("set_crop", "background"))).toEqual(["seq.keyframed_item"]);
    // VN moves a keyframed clip and keeps its keyframes (it only asks to look at the result).
    expect(runAfter(moving, onItem("move_to_track", "background", { target: "overlay" }))).toEqual([]);
    expect(runAfter(kf([{ atSec: 0, opacity: 0 }]), onItem("set_crop", "background"))).toEqual([]);
    expect(
      runAfter(kf([{ atSec: 0, opacity: 0 }]), onItem("set_clip_appearance", "background", { opacity: 0.5 })),
    ).toEqual(["seq.keyframed_item"]);
    expect(runAfter(kf([{ atSec: 0, opacity: 0 }]), onItem("set_clip_audio", "background", { volume: 1 }))).toEqual([
      "seq.keyframed_item",
    ]);
    expect(
      runAfter(kf([{ atSec: 0, opacity: 0 }]), onItem("set_clip_appearance", "background", { opacity: 1 })),
    ).toEqual(["seq.keyframed_item"]);
    expect(
      runAfter(kf([{ atSec: 0, opacity: 0 }]), onItem("set_clip_appearance", "background", { flipHorizontal: true })),
    ).toEqual([]);
    // Clearing the keyframes lifts the refusal.
    const cleared = valid();
    cleared.steps.splice(
      3,
      0,
      moving,
      onItem("set_keyframes", "background", { keyframes: [], replace: true }),
      onItem("set_crop", "background"),
    );
    expect(rules(cleared)).toEqual([]);
  });

  it("seq.keyframed_item: only what VN refuses on each kind of item", () => {
    const kf = (target: string, frames: Record<string, unknown>[]) =>
      onItem("set_keyframes", target, { keyframes: frames });
    const seqOf = (...steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    // Fades and voice effects of a keyframed clip are fine; volume and mute are not.
    const opacity = kf("background", [{ atSec: 0, opacity: 0 }]);
    expect(seqOf(opacity, onItem("set_clip_audio", "background", { fadeInSec: 1 }))).toEqual([]);
    expect(seqOf(opacity, onItem("set_clip_audio", "background", { voiceEffect: "robot" }))).toEqual([]);
    expect(seqOf(opacity, onItem("set_clip_audio", "background", { volume: 0.5 }))).toEqual(["seq.keyframed_item"]);
    expect(seqOf(opacity, onItem("set_clip_audio", "background", { muted: true }))).toEqual(["seq.keyframed_item"]);
    // set_mask refuses a keyframed clip: add the mask first, then the keyframes
    expect(seqOf(opacity, onItem("set_mask", "background", { shape: "circle" }))).toEqual(["seq.keyframed_item"]);
    // set_clip_appearance on a keyframed clip: adjust only with overwriteKeyframes (the user chose the whole clip), a filter is free.
    expect(seqOf(opacity, onItem("set_clip_appearance", "background", { adjust: { contrast: 10 } }))).toEqual([
      "seq.keyframed_item",
    ]);
    expect(
      seqOf(
        opacity,
        onItem("set_clip_appearance", "background", { adjust: { contrast: 10 }, overwriteKeyframes: true }),
      ),
    ).toEqual([]);
    expect(seqOf(opacity, onItem("set_clip_appearance", "background", { filter: { id: "f" } }))).toEqual([]);
    // A text refuses opacity, moves and look changes; its words are free.
    const text = kf("grid", [{ atSec: 0, opacity: 0 }]);
    expect(seqOf(text, onItem("update_text", "grid", { opacity: 0.5 }))).toEqual(["seq.keyframed_item"]);
    expect(seqOf(text, onItem("update_text", "grid", { atSec: 1 }))).toEqual(["seq.keyframed_item"]);
    expect(seqOf(text, onItem("update_text", "grid", { fontSize: 40 }))).toEqual(["seq.keyframed_item"]);
    for (const look of ["backgroundColor", "shadowColor", "letterSpacing", "textCase"]) {
      expect(seqOf(text, onItem("update_text", "grid", { [look]: look === "letterSpacing" ? 2 : "#000000" }))).toEqual([
        "seq.keyframed_item",
      ]);
    }
    expect(seqOf(text, onItem("update_text", "grid", { content: "new" }))).toEqual([]);
    // An overlay with keyframes refuses a frame; a move is fine.
    expect(seqOf(text, onItem("update_overlay", "grid", { frame: { x: 0, y: 0, width: 1, height: 1 } }))).toEqual([
      "seq.keyframed_item",
    ]);
    expect(seqOf(text, onItem("update_overlay", "grid", { atSec: 2 }))).toEqual([]);
    // Volume keyframes of an audio item refuse volume, moves and trims.
    expect(seqOf(text, onItem("update_audio", "grid", { volume: 0.5 }))).toEqual(["seq.keyframed_item"]);
    expect(seqOf(text, onItem("update_audio", "grid", { trimEndSec: 2 }))).toEqual(["seq.keyframed_item"]);
    expect(seqOf(text, onItem("update_audio", "grid", { fadeInSec: 1 }))).toEqual([]);
  });

  it("keyframes removed one by one lift the refusal only when none is left", () => {
    const kf = (frames: Record<string, unknown>[]) => onItem("set_keyframes", "background", { keyframes: frames });
    const drop = (times: number[]) => onItem("set_keyframes", "background", { remove: times });
    const seqOf = (...steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    const two = kf([
      { atSec: 0, opacity: 0 },
      { atSec: 1, opacity: 1 },
    ]);
    const mask = onItem("set_clip_appearance", "background", { opacity: 0.5 });
    expect(seqOf(two, drop([0, 1]), mask)).toEqual([]);
    expect(seqOf(two, drop([0]), mask)).toEqual(["seq.keyframed_item"]);
    expect(seqOf(two, drop([0]), drop([1]), mask)).toEqual([]);
    expect(seqOf(two, drop([5]), mask)).toEqual(["seq.keyframed_item"]);
  });

  it("keyframe times follow VN: 0.04 s tolerance, the nearest keyframe, and a position flag per keyframe", () => {
    const kf = (frames: Record<string, unknown>[]) => onItem("set_keyframes", "background", { keyframes: frames });
    const drop = (times: number[]) => onItem("set_keyframes", "background", { remove: times });
    const mask = onItem("set_clip_appearance", "background", { opacity: 0.5 });
    const crop = onItem("set_crop", "background");
    const seqOf = (...steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    // 1.045 is 0.045 from 1.0: a second keyframe in VN, so removing 1.0 leaves one.
    expect(seqOf(kf([{ atSec: 1, opacity: 0 }]), kf([{ atSec: 1.045, opacity: 1 }]), drop([1]), mask)).toEqual([
      "seq.keyframed_item",
    ]);
    // 0.03 from 1.0 is the same keyframe.
    expect(seqOf(kf([{ atSec: 1, opacity: 0 }]), kf([{ atSec: 1.03, opacity: 1 }]), drop([1]), mask)).toEqual([]);
    // A remove takes the nearest keyframe within 0.04: 0.045 is nearer to 0.07 than to 0.
    const two = kf([
      { atSec: 0, opacity: 0 },
      { atSec: 0.07, opacity: 1 },
    ]);
    expect(seqOf(two, drop([0.045]), drop([0]), mask)).toEqual([]);
    expect(seqOf(two, drop([0.045]), mask)).toEqual(["seq.keyframed_item"]);
    // Only a keyframe that moves or resizes the picture keeps set_crop refused.
    const mixed = kf([
      { atSec: 0, x: 0.2 },
      { atSec: 1, opacity: 1 },
    ]);
    expect(seqOf(mixed, crop)).toEqual(["seq.keyframed_item"]);
    expect(seqOf(mixed, drop([0]), crop)).toEqual([]);
    expect(seqOf(mixed, drop([0]), mask)).toEqual(["seq.keyframed_item"]);
    // A time the rules cannot read is never cleared by a remove.
    const unknown = kf([{ atSec: "later", opacity: 0 }]);
    expect(seqOf(unknown, drop([1]), mask)).toEqual(["seq.keyframed_item"]);
  });

  it("a moved clip keeps its keyframes, and its origin follows the track", () => {
    const keyframes = onItem("set_keyframes", "background", { keyframes: [{ atSec: 0, opacity: 0 }] });
    const move = (target: string) =>
      step(
        "move_to_track",
        { projectId: project, itemId: { $ref: "background", index: 0 }, target },
        { saveAs: "moved" },
      );
    const seqOf = (...steps: Step[]) => {
      const s = valid();
      s.steps.splice(3, 0, ...steps);
      return rules(s);
    };
    expect(seqOf(keyframes, move("overlay"), onItem("set_clip_appearance", "moved", { opacity: 0.5 }))).toEqual([
      "seq.keyframed_item",
    ]);
    expect(seqOf(move("overlay"), onItem("freeze_frame", "moved", { atSec: 1 }))).toEqual(["seq.main_track_only"]);
    expect(seqOf(move("overlay"), onItem("update_overlay", "moved", { atSec: 1 }))).toEqual([]);
    expect(seqOf(move("main"), onItem("update_overlay", "moved", { atSec: 1 }))).toEqual(["seq.update_overlay_target"]);
  });

  it("seq.extract_reversed: a reversed clip cannot give its sound", () => {
    const s = valid();
    s.steps.splice(
      3,
      0,
      onItem("reverse_clip", "background", { reversed: true }),
      onItem("set_clip_extract_audio", "background", { extracted: true }),
    );
    expect(rules(s)).toEqual(["seq.extract_reversed"]);
    const forward = valid();
    forward.steps.splice(
      3,
      0,
      onItem("reverse_clip", "background", { reversed: true }),
      onItem("reverse_clip", "background", { reversed: false }),
      onItem("set_clip_extract_audio", "background", { extracted: true }),
    );
    expect(rules(forward)).toEqual([]);
  });

  it("an svg overlay (add_svg): sized by width and height keyframes or scale, never cropped, not a main-track clip", () => {
    const svg = (): Sequence => {
      const s = valid();
      s.steps.splice(
        3,
        0,
        step("add_svg", { projectId: project, svg: "<svg viewBox='0 0 1 1'/>", atSec: 0 }, { saveAs: "frame_svg" }),
      );
      return s;
    };
    const withStep = (s: Sequence, extra: Step) => {
      s.steps.splice(4, 0, extra);
      return rules(s);
    };
    const keyframes = (ref: string, frame: Record<string, number>) =>
      onItem("set_keyframes", ref, { keyframes: [{ atSec: 0, x: 0.5, y: 0.5, ...frame }] });
    expect(withStep(svg(), keyframes("frame_svg", { width: 0.5, height: 0.5 }))).toEqual([]);
    expect(withStep(svg(), keyframes("frame_svg", { scale: 0.5 }))).toEqual([]);
    // width and height are for an svg overlay only: an add_overlay item and a main-track clip take scale
    expect(withStep(svg(), keyframes("grid", { width: 0.5, height: 0.5 }))).toEqual(["seq.keyframe_box"]);
    expect(withStep(svg(), keyframes("background", { width: 0.5 }))).toEqual(["seq.keyframe_box"]);
    expect(withStep(svg(), keyframes("grid", { scale: 0.5 }))).toEqual([]);
    expect(withStep(svg(), onItem("set_crop", "frame_svg", { crop: { x: 0, y: 0, width: 1, height: 1 } }))).toEqual([
      "seq.svg_set_crop",
    ]);
    expect(withStep(svg(), onItem("freeze_frame", "frame_svg", { atSec: 1 }))).toEqual(["seq.main_track_only"]);
    expect(withStep(svg(), onItem("reverse_clip", "frame_svg", { reversed: true }))).toEqual(["seq.main_track_only"]);
    // an item read from the facts has an unknown kind: not judged
    const known = svg();
    known.steps.splice(4, 0, keyframes("facts_item", { width: 0.5 }));
    expect(rules(known, ["facts_item"])).toEqual([]);
  });

  it("seq.main_track_only: freeze_frame and reverse_clip are for main-track clips", () => {
    for (const bad of [
      onItem("freeze_frame", "grid", { atSec: 1 }),
      onItem("reverse_clip", "grid", { reversed: true }),
    ]) {
      const s = valid();
      s.steps.splice(3, 0, bad);
      expect(rules(s)).toEqual(["seq.main_track_only"]);
    }
    const ok = valid();
    ok.steps.splice(3, 0, onItem("freeze_frame", "background", { atSec: 1 }));
    expect(rules(ok)).toEqual([]);
  });
});

describe("captions that already exist", () => {
  const caps = (extra: Record<string, unknown> = {}, saveAs: string | null = null) =>
    step("generate_captions_in_project", { projectId: project, ...extra }, { saveAs });
  const srt = (extra: Record<string, unknown> = {}, saveAs: string | null = null) =>
    step("import_srt", { projectId: project, path: "a.srt", ...extra }, { saveAs });
  const seqOf = (...steps: Step[]) => {
    const s = valid();
    s.steps.splice(3, 0, ...steps);
    return rules(s);
  };

  it("seq.captions_exist: a second set of captions needs replaceExisting", () => {
    expect(seqOf(caps(), caps())).toEqual(["seq.captions_exist"]);
    expect(seqOf(srt(), caps())).toEqual(["seq.captions_exist"]);
    expect(seqOf(caps(), srt())).toEqual(["seq.captions_exist"]);
    expect(seqOf(step("generate_tts", { projectId: project }, { quote: true, upload: true }), caps())).toEqual([
      "seq.captions_exist",
    ]);
    expect(seqOf(caps(), caps({ replaceExisting: true }))).toEqual([]);
    expect(seqOf(srt(), srt({ replaceExisting: true }))).toEqual([]);
    expect(seqOf(caps())).toEqual([]);
  });

  it("replacing captions uses up the captions saved before", () => {
    const edit = step("update_text", { projectId: project, itemId: { $ref: "first", index: 0 }, content: "x" });
    expect(seqOf(srt({}, "first"), caps({ replaceExisting: true }, "second"), edit)).toEqual(["seq.stale_item"]);
    expect(seqOf(srt({}, "first"), edit)).toEqual([]);
  });
});

describe("captions: imported and voiced are counted as VN counts them", () => {
  const tts = () => step("generate_tts", { projectId: project }, { quote: true, upload: true });
  const textVoice = (voiceId: string) =>
    step("set_text_voice", { projectId: project, voiceId }, { quote: voiceId !== "none", upload: voiceId !== "none" });
  const caps = () => step("generate_captions_in_project", { projectId: project });
  const srt = () => step("import_srt", { projectId: project, path: "a.srt" });
  const seqOf = (...steps: Step[]) => {
    const s = valid();
    s.steps.splice(3, 0, ...steps);
    return rules(s);
  };

  it("import_srt does not count voiced captions; generate_captions_in_project does", () => {
    expect(seqOf(tts(), srt())).toEqual([]);
    expect(seqOf(tts(), caps())).toEqual(["seq.captions_exist"]);
  });

  it("a text given a voice counts as voiced for generate_captions_in_project only", () => {
    expect(seqOf(textVoice("v1"), caps())).toEqual(["seq.captions_exist"]);
    expect(seqOf(textVoice("v1"), srt())).toEqual([]);
    expect(seqOf(textVoice("none"), caps())).toEqual([]);
  });
});

describe("seq.ai_transition_shift: an AI transition pushes later clips back", () => {
  const ai = () =>
    step(
      "set_transition",
      { projectId: project, itemId: { $ref: "background", index: 0 }, type: "ai:glow" },
      { quote: true, upload: true },
    );
  const free = () =>
    step("set_transition", { projectId: project, itemId: { $ref: "background", index: 0 }, type: "dissolve" });
  const seqOf = (...steps: Step[]) => {
    const s = valid();
    s.steps.splice(3, 0, ...steps);
    return rules(s);
  };
  const at = (tool: string, extra: Record<string, unknown>) => step(tool, { projectId: project, ...extra });

  it("flags what is placed at a time of the timeline after it", () => {
    expect(seqOf(ai(), at("add_text", { text: "Hi", atSec: 1 }))).toEqual(["seq.ai_transition_shift"]);
    expect(seqOf(ai(), at("add_overlay", { overlays: [{ path: "a.png", atSec: 2 }] }))).toEqual([
      "seq.ai_transition_shift",
    ]);
    expect(seqOf(ai(), at("add_audio", { path: "a.mp3", atSec: 3 }))).toEqual(["seq.ai_transition_shift"]);
    expect(seqOf(ai(), at("split_item", { itemId: { $ref: "grid", index: 0 }, atSec: 1 }))).toEqual([
      "seq.ai_transition_shift",
    ]);
    expect(
      seqOf(ai(), at("set_keyframes", { itemId: { $ref: "grid", index: 0 }, keyframes: [{ atSec: 1, opacity: 0 }] })),
    ).toEqual(["seq.ai_transition_shift"]);
  });

  it("does not flag what has no time, what came before, or a free transition", () => {
    expect(seqOf(at("add_text", { text: "Hi", atSec: 1 }), ai())).toEqual([]);
    expect(
      seqOf(
        ai(),
        at("update_overlay", { itemId: { $ref: "grid", index: 0 }, frame: { x: 0, y: 0, width: 1, height: 1 } }),
      ),
    ).toEqual([]);
    expect(seqOf(ai(), at("set_clip_zoom", { itemId: { $ref: "background", index: 0 }, zoom: "zoom-in" }))).toEqual([]);
    expect(seqOf(free(), at("add_text", { text: "Hi", atSec: 1 }))).toEqual([]);
  });
});

describe("seq.ai_transition_shift: more steps that depend on time or position", () => {
  const ai = () =>
    step(
      "set_transition",
      { projectId: project, itemId: { $ref: "background", index: 0 }, type: "ai:glow" },
      { quote: true, upload: true },
    );
  const seqOf = (...steps: Step[]) => {
    const s = valid();
    s.steps.splice(3, 0, ...steps);
    return rules(s);
  };
  const call = (tool: string, extra: Record<string, unknown>) => step(tool, { projectId: project, ...extra });

  it("flags a cover frame, a voice-over time, an SRT import and a main-track position", () => {
    for (const later of [
      call("set_cover", { atSec: 8 }),
      call("generate_tts", { atSec: 4 }),
      call("import_srt", { path: "a.srt" }),
      call("move_clip", { itemId: { $ref: "background", index: 0 }, toIndex: 1 }),
      call("add_clips", { clips: [{ color: "black", durationSec: 1 }], insertAt: 1 }),
    ]) {
      const flagged = rules(
        Object.assign(valid(), { steps: [...valid().steps.slice(0, 3), ai(), later, ...valid().steps.slice(3)] }),
      );
      expect(flagged.filter((r) => r === "seq.ai_transition_shift")).toEqual(["seq.ai_transition_shift"]);
    }
  });

  it("does not flag what starts at 0, beats of an unlinked music item, or clips added at the end", () => {
    expect(seqOf(ai(), call("add_audio", { path: "a.mp3", atSec: 0 }))).toEqual([]);
    expect(seqOf(ai(), call("add_audio", { path: "a.mp3", atSec: 3 }))).toEqual(["seq.ai_transition_shift"]);
    expect(seqOf(ai(), call("set_beats", { itemId: { $ref: "grid", index: 0 }, beatsSec: [1, 2] }))).toEqual([]);
    expect(seqOf(ai(), call("add_clips", { clips: [{ color: "black", durationSec: 1 }] }))).toEqual([]);
    expect(seqOf(ai(), call("add_overlay", { overlays: [{ path: "a.png", atSec: 0 }] }))).toEqual([]);
  });
});
