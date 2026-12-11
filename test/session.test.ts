import { describe, expect, it } from "vitest";
import { SEQUENCE_FORMAT, type Sequence, type Step } from "../src/sequence/types.js";
import { classifyResult } from "../src/session/classify.js";
import { overlapRemaining } from "../src/session/overlap.js";

describe("classifyResult", () => {
  it.each([
    ["ok", undefined, "proceed"],
    ["revision_conflict", undefined, "resync_retry"],
    ["timeout", undefined, "read_then_decide"],
    ["unknown", undefined, "read_then_decide"],
    ["credits_confirmation_required", undefined, "ask_user"],
    ["insufficient_credits", undefined, "ask_user"],
    ["sign_in_required", undefined, "ask_user"],
    ["editor_busy", undefined, "ask_user"],
    ["file_not_accessible", undefined, "ask_user"],
    ["project_limit_reached", undefined, "ask_user"],
    ["invalid_edit", "pro_required", "ask_user"],
    ["project_busy", undefined, "wait"],
    ["running", undefined, "poll_job"],
    ["queued", undefined, "poll_job"],
    ["resource_download_failed", undefined, "retry_or_pick"],
    ["transition_too_long", undefined, "retry_or_pick"],
    ["invalid_edit", "keyframed", "retry_or_pick"],
    ["invalid_edit", "no_mask", "retry_or_pick"],
    ["invalid_edit", "no_blur", "retry_or_pick"],
    ["invalid_edit", "tail_custom_only", "ask_user"],
    ["invalid_edit", "protected_filter", "ask_user"],
    ["invalid_edit", "no_audio", "ask_user"],
    ["pro_required", undefined, "ask_user"],
    ["job_not_found", undefined, "read_then_decide"],
    ["model_download_failed", undefined, "ask_user"],
    ["no_speech_detected", undefined, "ask_user"],
    ["invalid_edit", "overlap", "stop"],
    ["invalid_argument", undefined, "stop"],
    ["something_new", undefined, "stop"],
  ])("%s %s -> %s", (code, reason, action) => {
    expect(classifyResult({ tool: "add_overlay", code, reason }).action).toBe(action);
  });

  it("tells how to shorten a transition that does not fit", () => {
    expect(classifyResult({ tool: "set_transition", code: "transition_too_long" }).say).toMatch(/maxDurationSec/);
  });

  it("explains what to do", () => {
    expect(classifyResult({ tool: "add_overlay", code: "revision_conflict" }).say).toBe(
      "The user changed the project: call get_project_changes with your last revision, tell the user what changed, then retry with the new revision.",
    );
    expect(classifyResult({ tool: "create_project", code: "project_limit_reached" }).say).toMatch(
      /never delete projects/,
    );
  });
});

function step(id: string, extra: Partial<Step>): Step {
  return {
    id,
    tool: "set_animation",
    args: {},
    saveAs: null,
    targets: [],
    rebase: "safe",
    checkpoint: null,
    quote: false,
    upload: false,
    revision: false,
    ...extra,
  };
}

const cell = (index: number) => ({ $ref: "grid", index });
const sequence: Sequence = {
  format: SEQUENCE_FORMAT,
  pack: "demo",
  packVersion: "0.1",
  flow: "grid-beat",
  stage: "style",
  steps: [
    step("s01", { args: { itemId: cell(0) }, targets: [cell(0)] }),
    step("s02", { args: { itemId: cell(1) }, targets: [cell(1)] }),
    step("s03", { args: { itemId: cell(2) }, targets: [cell(2)] }),
    step("s04", { tool: "add_text" }),
  ],
  needsFacts: [],
  notes: [],
};
const facts = { projectId: "p", items: { grid: ["c0", "c1", "c2"] } };

describe("overlapRemaining", () => {
  it("no changes proceeds all", () => {
    expect(overlapRemaining({ sequence, fromStepId: "s02", facts, changedItemIds: [] })).toEqual({
      proceed: ["s02", "s03", "s04"],
      skip: [],
      replan: false,
    });
  });

  it("plans the stage again when get_project_changes cut its lists (truncated)", () => {
    expect(overlapRemaining({ sequence, fromStepId: "s02", facts, changedItemIds: [], incomplete: true }).replan).toBe(
      true,
    );
  });

  it("skips steps whose targets the user changed", () => {
    expect(overlapRemaining({ sequence, fromStepId: "s01", facts, changedItemIds: ["c1"] })).toEqual({
      proceed: ["s01", "s03", "s04"],
      skip: [{ stepId: "s02", itemIds: ["c1"] }],
      replan: false,
    });
  });

  it("bound step forces replan", () => {
    const bound = {
      ...sequence,
      steps: sequence.steps.map((s) => (s.id === "s04" ? { ...s, rebase: "bound" as const } : s)),
    };
    expect(overlapRemaining({ sequence: bound, fromStepId: "s01", facts, changedItemIds: ["zz"] }).replan).toBe(true);
    expect(overlapRemaining({ sequence: bound, fromStepId: "s01", facts, changedItemIds: [] }).replan).toBe(false);
  });

  it("unknown step id is an error", () => {
    expect(() => overlapRemaining({ sequence, fromStepId: "s99", facts, changedItemIds: [] })).toThrow("no step s99");
  });
});
