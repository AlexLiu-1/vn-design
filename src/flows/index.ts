import { UsageError } from "../cli/errors.js";
import { validateFacts } from "../sequence/facts.js";
import { checkSequence } from "../sequence/invariants.js";
import { SEQUENCE_FORMAT, type Sequence } from "../sequence/types.js";
import { type FlowInput, gridBeat, type StageResult } from "./grid-beat.js";

export type { FlowInput } from "./grid-beat.js";

const FLOWS: Record<string, (input: FlowInput) => StageResult> = { "grid-beat": gridBeat };

/** Generate one stage's call sequence for a pack; the result always passes `checkSequence`. */
export function buildSequence(input: FlowInput): Sequence {
  const build = input.pack.build;
  if (!build) throw new UsageError(`pack ${input.pack.name} has no build block`);
  const flow = FLOWS[build.flow];
  if (!flow) throw new UsageError(`unknown flow ${build.flow}`);
  const r = flow({ ...input, facts: validateFacts(input.facts) });
  const seq: Sequence = {
    format: SEQUENCE_FORMAT,
    pack: input.pack.name,
    packVersion: input.pack.version,
    flow: build.flow,
    stage: input.stage,
    steps: r.steps.steps,
    needsFacts: r.needsFacts,
    notes: r.notes,
  };
  const known = [...(input.facts.projectId ? ["project"] : []), ...Object.keys(input.facts.items ?? {})];
  const violations = checkSequence(seq, { knownItems: known });
  if (violations.length) {
    throw new Error(
      `generated sequence breaks its own rules: ${violations.map((v) => `${v.stepId} ${v.rule}`).join(", ")}`,
    );
  }
  return seq;
}
