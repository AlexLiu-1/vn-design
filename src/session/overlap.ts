import { UsageError } from "../cli/errors.js";
import { type Facts, isRefArg, type RefArg, type Sequence, type Step } from "../sequence/types.js";

export interface Overlap {
  /** Steps that can run as planned. */
  proceed: string[];
  /** Steps that would overwrite the user's edits: skip them and tell the user. */
  skip: { stepId: string; itemIds: string[] }[];
  /** The user changed the structure that a remaining "bound" step depends on: regenerate the stage instead. */
  replan: boolean;
}

function resolve(ref: RefArg, facts: Facts): string | undefined {
  if (ref.$ref === "project") return facts.projectId;
  return facts.items?.[ref.$ref]?.[ref.index ?? 0];
}

function itemIdsOf(step: Step, facts: Facts): string[] {
  const refs = [...step.targets, ...(isRefArg(step.args.itemId) ? [step.args.itemId] : [])];
  return [...new Set(refs.map((r) => resolve(r, facts)).filter((id): id is string => id !== undefined))];
}

/**
 * Decide how to continue a sequence after the user edited the project. `changedItemIds` are the items changed
 * since the agent's own last revision (get_project_changes with that revision), so every one is the user's.
 */
export function overlapRemaining(opts: {
  sequence: Sequence;
  fromStepId: string;
  facts: Facts;
  changedItemIds: string[];
  /** get_project_changes cut its lists (truncated): not every change is known, so the stage is planned again. */
  incomplete?: boolean;
}): Overlap {
  const start = opts.sequence.steps.findIndex((s) => s.id === opts.fromStepId);
  if (start < 0) throw new UsageError(`no step ${opts.fromStepId} in the sequence`);
  const changed = new Set(opts.changedItemIds);
  const result: Overlap = { proceed: [], skip: [], replan: false };
  for (const step of opts.sequence.steps.slice(start)) {
    const hit = itemIdsOf(step, opts.facts).filter((id) => changed.has(id));
    if (hit.length) {
      result.skip.push({ stepId: step.id, itemIds: hit });
      continue;
    }
    result.proceed.push(step.id);
    if (step.rebase === "bound" && changed.size > 0) result.replan = true;
  }
  if (opts.incomplete) result.replan = true;
  return result;
}
