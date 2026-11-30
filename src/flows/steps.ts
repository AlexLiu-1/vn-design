import { REVISION_TOOLS, spendsCredits, uploadsMedia } from "../sequence/invariants.js";
import type { RefArg, Step } from "../sequence/types.js";

export const PROJECT: RefArg = { $ref: "project" };

/** Builds a stage's steps with sequential ids (s01, s02, ...) and flags derived from the tool. */
export class StepList {
  readonly steps: Step[] = [];

  add(tool: string, args: Record<string, unknown>, extra: Partial<Omit<Step, "id" | "tool" | "args">> = {}): Step {
    const step: Step = {
      id: `s${String(this.steps.length + 1).padStart(2, "0")}`,
      tool,
      args,
      saveAs: null,
      targets: [],
      rebase: "safe",
      checkpoint: null,
      quote: spendsCredits(tool, args),
      upload: uploadsMedia(tool, args),
      revision: REVISION_TOOLS.has(tool),
      ...extra,
    };
    this.steps.push(step);
    return step;
  }
}
