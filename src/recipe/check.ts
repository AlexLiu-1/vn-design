import { UsageError } from "../cli/errors.js";
import type { Inputs, LoadedPack, PackInput } from "../pack/load.js";
import { isListInput, isMediaInput } from "../pack/load.js";
import { isObject, type Json, type Problem } from "../pack/types.js";
import { forgetItems, newSequenceState } from "../sequence/invariants.js";
import { STAGES, type Stage, type Step } from "../sequence/types.js";
import { blockSpec, callArgs, evaluateStage, placeholderFacts, sequenceProblems, simulateFacts } from "./engine.js";
import { MAX_DEPTH } from "./refs.js";
import type { BuildRecipe } from "./types.js";

const problem = (message: string): Problem => ({ rule: "build.invalid", message });
const isStrings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Check that the build block has the recipe shape; returns the problems (empty when it does). */
function checkShape(raw: unknown): string[] {
  if (!isObject(raw)) return ["build: must be an object with name, params and stages"];
  const out: string[] = [];
  if (typeof raw.name !== "string" || raw.name === "") out.push("build.name: must be text");
  if (!isObject(raw.params)) out.push("build.params: must be an object");
  if (raw.expect !== undefined && !isObject(raw.expect)) out.push("build.expect: must be an object");
  if (!isObject(raw.stages)) return [...out, "build.stages: must be an object"];
  for (const [stage, body] of Object.entries(raw.stages)) {
    if (!(STAGES as readonly string[]).includes(stage)) {
      out.push(`build.stages: unknown stage ${stage}`);
      continue;
    }
    const at = `build.stages.${stage}`;
    if (!isObject(body)) {
      out.push(`${at}: must be an object with requires, record and blocks`);
      continue;
    }
    if (!isStrings(body.requires)) out.push(`${at}.requires: must be a list of fact paths`);
    if (!isStrings(body.record)) out.push(`${at}.record: must be a list of fact paths`);
    if (!Array.isArray(body.blocks) || !body.blocks.every((b) => isObject(b) && typeof b.block === "string")) {
      out.push(`${at}.blocks: must be a list of block calls`);
    }
  }
  return out;
}

/** Walk a value for references that can be checked without running anything. */
function staticRefs(
  value: unknown,
  known: { params: Json; inputs: Set<string>; vars: Set<string>; presets: Set<string> },
  depth = 0,
): string[] {
  if (depth > MAX_DEPTH) return [`values are nested more than ${MAX_DEPTH} levels deep`];
  if (Array.isArray(value)) return value.flatMap((v) => staticRefs(v, known, depth + 1));
  if (!isObject(value)) return [];
  const has = (k: string) => Object.hasOwn(value, k);
  const name = (k: string) => String(value[k]);
  if (has("$param") && !Object.hasOwn(known.params, name("$param"))) return [`unknown param ${name("$param")}`];
  if (has("$input") && !known.inputs.has(name("$input"))) return [`unknown input ${name("$input")}`];
  if (has("$var") && !known.vars.has(name("$var"))) return [`$var ${name("$var")} is used before it is defined`];
  if (has("$preset") && !known.presets.has(name("$preset"))) {
    return [`preset role ${name("$preset")} is not in reusable/vn-presets.json`];
  }
  return Object.values(value).flatMap((v) => staticRefs(v, known, depth + 1));
}

/** Names results are stored under: lowercase words, never the reserved "project". */
const AS_NAME = /^[a-z][a-z0-9_]*$/;

const isInputRef = (v: unknown) => isObject(v) && Object.keys(v).length === 1 && Object.hasOwn(v, "$input");

function checkBlocks(pack: LoadedPack, recipe: BuildRecipe): string[] {
  const out: string[] = [];
  for (const stage of STAGES) {
    const body = recipe.stages[stage];
    if (!body) continue;
    const vars = new Set<string>();
    const names = new Set<string>();
    body.blocks.forEach((call, i) => {
      const where = `build.stages.${stage}[${i}]`;
      const spec = blockSpec(call.block);
      if (!spec) {
        out.push(`${where}: unknown block ${call.block}`);
        return;
      }
      for (const [k, v] of Object.entries(callArgs(call))) {
        const arg = Object.hasOwn(spec.args, k) ? spec.args[k] : undefined;
        if (!arg) out.push(`${where} ${spec.name}: unknown argument ${k}`);
        else if (arg.fromInput && !isInputRef(v)) {
          out.push(`${where} ${spec.name}.${k}: must be an $input reference (a pack cannot point at files)`);
        }
      }
      const known = {
        params: recipe.params,
        inputs: new Set(pack.inputs.map((x) => x.id)),
        vars,
        presets: new Set(Object.keys(pack.presets)),
      };
      out.push(...new Set(staticRefs(callArgs(call), known).map((m) => `${where}: ${m}`)));
      if (spec.needsAs && !call.as) out.push(`${where} ${spec.name}: needs "as"`);
      if (call.as !== undefined) {
        if (typeof call.as !== "string" || !AS_NAME.test(call.as) || call.as === "project") {
          out.push(`${where}: "as" must be a lowercase name like grid, not ${String(call.as)}`);
          return;
        }
        if (names.has(call.as)) out.push(`${where}: "as" name ${call.as} is used twice`);
        names.add(call.as);
        if (spec.kind === "compute") vars.add(call.as);
      }
    });
  }
  return out;
}

/** How many placeholder values a list input gets: its minimum count, or two, within what the input allows. */
export function placeholderCount(input: PackInput): number {
  const c = isObject(input.constraints) ? input.constraints : {};
  const wanted = typeof c.minCount === "number" ? c.minCount : 2;
  const most = typeof input.count === "number" ? input.count : typeof c.maxCount === "number" ? c.maxCount : wanted;
  return Math.max(1, Math.min(wanted, most));
}

/** Inputs with placeholder values for a dry run: every declared input, or only the required ones. */
export function placeholderInputs(pack: LoadedPack, opts: { optional: boolean } = { optional: true }): Inputs {
  const out: Inputs = {};
  for (const input of pack.inputs) {
    if (input.optional && !opts.optional) continue;
    const one = isMediaInput(input) ? "planned.png" : "planned";
    out[input.id] = isListInput(input) ? Array.from({ length: placeholderCount(input) }, () => one) : one;
  }
  return out;
}

/** Dry-run every stage in order with placeholder facts; a usage error becomes a problem. */
/** Whether the pack's vn.pro_required names a resource of this kind. */
function declaresPro(pack: LoadedPack, kind: string): boolean {
  const list = Array.isArray(pack.vn.pro_required) ? pack.vn.pro_required : [];
  return list.some((e) => isObject(e) && e.kind === kind);
}

/** Steps that spend credits or upload media while the pack's vn.credit_steps / vn.uploads_user_media is empty. */
function declarationProblems(pack: LoadedPack, stage: Stage, steps: Step[]): string[] {
  const filled = (key: "credit_steps" | "uploads_user_media") => {
    const list = pack.vn?.[key];
    return Array.isArray(list) && list.length > 0;
  };
  const out: string[] = [];
  const said = new Set<string>();
  const say = (tool: string, what: string, key: string) => {
    const message = `build.stages.${stage}: ${tool} ${what}: declare it in vn.${key}`;
    if (!said.has(message)) out.push(message);
    said.add(message);
  };
  for (const s of steps) {
    if (s.quote && !filled("credit_steps")) say(s.tool, "spends credits", "credit_steps");
    if (s.upload && !filled("uploads_user_media"))
      say(s.tool, "sends the user's media to VN's server", "uploads_user_media");
  }
  return out;
}

function dryRun(pack: LoadedPack, recipe: BuildRecipe): string[] {
  const inputs = placeholderInputs(pack);
  let facts = placeholderFacts();
  // The rules remember what earlier stages did to the items (used-up ids, locks, keyframes).
  const state = newSequenceState();
  const out: string[] = [];
  for (const stage of STAGES as readonly Stage[]) {
    if (!recipe.stages[stage]) continue;
    try {
      const steps = evaluateStage({ pack, recipe, inputs, facts }, stage).steps;
      out.push(...sequenceProblems(stage, steps, facts, state));
      // A Pro-only feature must be declared with its free fallback, so the user knows before the stage runs.
      if (steps.some((s) => s.tool === "set_mask" && s.args.shape === "custom") && !declaresPro(pack, "mask")) {
        out.push(
          `build.stages.${stage}: set_mask with the custom shape needs VN Pro: declare it in vn.pro_required (kind mask) with a free fallback`,
        );
      }
      // What spends credits or sends the user's media to VN must be declared, so the user knows before the stage runs.
      out.push(...declarationProblems(pack, stage, steps));
      facts = simulateFacts(steps, facts);
      // Items the stage records are read again by the agent: their ids and indexes are new.
      const recorded = (recipe.stages[stage]?.record ?? [])
        .filter((p) => p.startsWith("items."))
        .map((p) => p.slice("items.".length));
      forgetItems(state, recorded);
    } catch (e) {
      if (!(e instanceof UsageError)) throw e;
      out.push(e.message.startsWith("build.") ? e.message : `build.stages.${stage}: ${e.message}`);
    }
  }
  return out;
}

/** Problems with a pack's build block: its shape, its blocks and references, then a dry run of every stage. */
export function checkRecipe(pack: LoadedPack, raw: unknown): Problem[] {
  const shape = checkShape(raw);
  if (shape.length) return shape.map(problem);
  const recipe = raw as BuildRecipe;
  const statics = checkBlocks(pack, recipe);
  if (statics.length) return statics.map(problem);
  return dryRun(pack, recipe).map(problem);
}
