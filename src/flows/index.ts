import { UsageError } from "../cli/errors.js";
import { type Inputs, isListInput, type LoadedPack } from "../pack/load.js";
import { evaluateStage, sequenceProblems } from "../recipe/engine.js";
import { validateFacts } from "../sequence/facts.js";
import { type Facts, type Mode, SEQUENCE_FORMAT, type Sequence, type Stage } from "../sequence/types.js";

export interface FlowInput {
  pack: LoadedPack;
  inputs: Inputs;
  facts: Facts;
  stage: Stage;
  /** per-clip when not given. */
  mode?: Mode;
}

/** Generate one stage's call sequence from the pack's recipe; the result always passes `checkSequence`. */
export function buildSequence(input: FlowInput): Sequence {
  const recipe = input.pack.build;
  if (!recipe) throw new UsageError(`pack ${input.pack.name} has no build block`);
  const facts = validateFacts(input.facts);
  for (const declared of input.pack.inputs) {
    const v = input.inputs[declared.id];
    if (v === undefined) continue;
    if (isListInput(declared) && !Array.isArray(v)) throw new UsageError(`inputs.${declared.id}: expected a list`);
    if (!isListInput(declared) && Array.isArray(v)) {
      throw new UsageError(`inputs.${declared.id}: expected one value, got a list`);
    }
  }
  const r = evaluateStage({ pack: input.pack, recipe, inputs: input.inputs, facts, mode: input.mode }, input.stage);
  const seq: Sequence = {
    format: SEQUENCE_FORMAT,
    pack: input.pack.name,
    packVersion: input.pack.version,
    flow: recipe.name,
    stage: input.stage,
    steps: r.steps,
    needsFacts: r.needsFacts,
    notes: r.notes,
  };
  const problems = sequenceProblems(input.stage, r.steps, facts);
  if (problems.length) throw new UsageError(problems.join("; "));
  return seq;
}
