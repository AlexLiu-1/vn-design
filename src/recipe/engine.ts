import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { StepList } from "../flows/steps.js";
import type { Inputs, LoadedPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import { checkSequence, type SequenceState } from "../sequence/invariants.js";
import {
  CALLOUT_KINDS,
  type ClipFact,
  type Facts,
  type Mode,
  type PageFact,
  SEQUENCE_FORMAT,
  type Sequence,
  type Stage,
  type Step,
} from "../sequence/types.js";
import { validateArgs } from "./args.js";
import { BLOCKS } from "./blocks/index.js";
import { getPath, isFileExpr, MAX_WORK, type RefContext, resolveValue, truthy } from "./refs.js";
import type { BlockCall, BlockSpec, BuildRecipe, FactPath, RecipeEntry } from "./types.js";

export interface RecipeEnv {
  pack: LoadedPack;
  recipe: BuildRecipe;
  inputs: Inputs;
  facts: Facts;
  /** per-clip when not given. */
  mode?: Mode;
}

export interface StageOutput {
  steps: Step[];
  notes: string[];
  needsFacts: string[];
}

const RESERVED = new Set(["block", "as", "when_mode", "when"]);

/** The most items a for_each may repeat over, and the most entries one stage may run: a recipe cannot run away. */
export const MAX_LOOP = 500;
export const MAX_ENTRIES = 5000;

/** Every block call of a list of entries, the ones inside a for_each too, in order. */
export function blockCallsOf(entries: RecipeEntry[]): BlockCall[] {
  return entries.flatMap((e) => (isBlockCall(e) ? [e] : blockCallsOf(e.blocks ?? [])));
}

/** Whether a stage entry is a block call (it names a block) and not a let, for_each or assert. */
export const isBlockCall = (e: RecipeEntry): e is BlockCall => typeof e.block === "string";

/** Whether the pack is a clip-slicing pack: its recipe works on one long video and its clips. */
export const isSlicingPack = (pack: LoadedPack) => Array.isArray(pack.kinds) && pack.kinds.includes("clip-slicing");

/** Whether the pack is an explainer video (kind courseware): its recipe works on the pages of a script and a narration. */
export const isExplainerPack = (pack: LoadedPack) => Array.isArray(pack.kinds) && pack.kinds.includes("courseware");
/** A video-style pack is made around the user's video (a talking head), whose length and size are `facts.source`. */
export const isVideoStylePack = (pack: LoadedPack) => Array.isArray(pack.kinds) && pack.kinds.includes("video-style");

/** The fact paths of a requires or record list that count in this mode. */
export function pathsForMode(entries: FactPath[], mode: Mode): string[] {
  return entries.flatMap((e) => (typeof e === "string" ? [e] : e.when_mode === mode ? [e.path] : []));
}

/** The block with this name; never a property every object inherits (constructor, toString, ...). */
export function blockSpec(name: string): BlockSpec | undefined {
  return Object.hasOwn(BLOCKS, name) ? BLOCKS[name] : undefined;
}

/** Sequence rules broken by a stage's steps, as messages naming the stage (empty when it follows them). */
export function sequenceProblems(stage: Stage, steps: Step[], facts: Facts, state?: SequenceState): string[] {
  const seq: Sequence = {
    format: SEQUENCE_FORMAT,
    pack: "",
    packVersion: "",
    flow: "",
    stage,
    steps,
    needsFacts: [],
    notes: [],
  };
  const known = [...(facts.projectId ? ["project"] : []), ...Object.keys(facts.items ?? {})];
  return checkSequence(seq, { knownItems: known, state }).map(
    (v) => `build.stages.${stage}: the generated steps break a sequence rule: ${v.stepId} ${v.rule} (${v.message})`,
  );
}

/** Usage errors that name the input when an $input argument is missing or has the wrong shape. */
function checkInputArgs(spec: BlockSpec, call: BlockCall, args: Record<string, unknown>, stage: Stage): void {
  for (const [k, raw] of Object.entries(callArgs(call))) {
    if (!isObject(raw) || !Object.hasOwn(raw, "$input")) continue;
    const id = String(raw.$input);
    const arg = Object.hasOwn(spec.args, k) ? spec.args[k] : undefined;
    const v = args[k];
    if (v === undefined && arg?.required) throw new UsageError(`inputs.${id} is required for stage ${stage}`);
    if (Array.isArray(v) && arg?.type === "string")
      throw new UsageError(`inputs.${id}: expected one value, got a list`);
    if (typeof v === "string" && (arg?.type === "string[]" || arg?.type === "array")) {
      throw new UsageError(`inputs.${id}: expected a list`);
    }
  }
}

function checkRequires(facts: Facts, paths: string[], stage: Stage): void {
  for (const p of paths) {
    if (p === "image") {
      const img = facts.image;
      if (!img?.path || !(img.width > 0) || !(img.height > 0)) {
        throw new UsageError(`facts.image (path, width, height) is required for stage ${stage}`);
      }
      continue;
    }
    const v = getPath(facts, p);
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) {
      throw new UsageError(`facts.${p} is required for stage ${stage}`);
    }
  }
}

/** The files a pack may name: its own reusable assets and the files the user gave. */
function allowedFiles(env: RecipeEnv): Set<string> {
  const files = new Set<string>();
  for (const a of env.pack.assets ?? []) files.add(path.join(env.pack.dir, ...a.split("/")));
  for (const v of Object.values(env.inputs))
    for (const f of Array.isArray(v) ? v : [v]) if (typeof f === "string") files.add(f);
  return files;
}

/**
 * A pack names files only as $input or $asset. An argument that takes files may be written as an expression ($var,
 * $get, ...) so that a recipe can pick one by name, but what it comes to must still be one of those files.
 */
function checkFiles(
  spec: BlockSpec,
  call: BlockCall,
  args: Record<string, unknown>,
  allowed: Set<string>,
  where: string,
): void {
  const refuse = (k: string, f: unknown) => {
    if (typeof f === "string" && !allowed.has(f)) {
      throw new UsageError(`${where} ${spec.name}.${k}: ${f} is neither an $input nor an $asset of the pack`);
    }
  };
  for (const [k, arg] of Object.entries(spec.args)) {
    if (arg.itemFiles && Array.isArray(args[k])) {
      for (const item of args[k] as unknown[]) {
        if (isObject(item)) for (const field of arg.itemFiles) refuse(`${k}.${field}`, item[field]);
      }
    }
    // a plain $input or $asset is the pack's own by what it is; an expression is looked at for what it comes to
    if (!arg.fromInput || !isFileExpr(call[k]) || args[k] === undefined || args[k] === null) continue;
    for (const f of Array.isArray(args[k]) ? args[k] : [args[k]]) refuse(k, f);
  }
}

/** The arguments of a block call (everything except "block" and "as"). */
export function callArgs(call: BlockCall): Record<string, unknown> {
  return Object.fromEntries(Object.entries(call).filter(([k]) => !RESERVED.has(k)));
}

/** Run one stage of a recipe: resolve references, validate arguments, run the blocks, collect steps and notes. */
export function evaluateStage(env: RecipeEnv, stage: Stage): StageOutput {
  const stageRecipe = env.recipe.stages[stage];
  if (!stageRecipe) throw new UsageError(`pack ${env.pack.name} has no stage ${stage} in its build block`);
  const mode = env.mode ?? "per-clip";
  checkRequires(env.facts, pathsForMode(stageRecipe.requires, mode), stage);
  const vars = new Map<string, unknown>();
  const refs: RefContext = {
    params: env.recipe.params,
    inputs: env.inputs,
    inputIds: new Set(env.pack.inputs.map((i) => i.id)),
    facts: env.facts,
    vars,
    tokens: env.pack.tokens,
    presets: env.pack.presets,
    packDir: env.pack.dir,
    assets: env.pack.assets,
    ...(env.recipe.defs ? { defs: env.recipe.defs } : {}),
    budget: { left: MAX_WORK },
  };
  const steps = new StepList();
  const notes: string[] = [];
  const allowed = allowedFiles(env);
  let ran = 0;
  const runBlock = (spec: BlockSpec, call: BlockCall, where: string) => {
    if (spec.needsAs && !call.as) throw new UsageError(`${where} ${spec.name}: needs "as"`);
    const args = resolveValue(callArgs(call), refs, where) as Record<string, unknown>;
    checkInputArgs(spec, call, args, stage);
    checkFiles(spec, call, args, allowed, where);
    validateArgs(spec, args, where);
    const result = spec.run(args, {
      pack: env.pack,
      inputs: env.inputs,
      facts: env.facts,
      stage,
      mode,
      steps,
      notes,
      where,
      as: call.as,
    });
    if (spec.kind === "compute" && call.as) vars.set(call.as, result);
  };
  const runEntries = (entries: RecipeEntry[], at: string) => {
    entries.forEach((entry, i) => {
      const where = `${at}[${i}]`;
      if (++ran > MAX_ENTRIES) throw new UsageError(`${where}: the stage runs more than ${MAX_ENTRIES} entries`);
      if (isBlockCall(entry)) {
        // a block is looked up before its mode is: a misspelt block fails in both modes
        const spec = blockSpec(entry.block);
        if (!spec) throw new UsageError(`${where}: unknown block ${entry.block}`);
        if (entry.when_mode !== undefined && entry.when_mode !== mode) return;
        if (entry.when !== undefined && !truthy(resolveValue(entry.when, refs, `${where}.when`))) return;
        runBlock(spec, entry, where);
        return;
      }
      if (entry.when !== undefined && !truthy(resolveValue(entry.when, refs, `${where}.when`))) return;
      if (entry.let !== undefined) {
        for (const [name, expr] of Object.entries(entry.let))
          vars.set(name, resolveValue(expr, refs, `${where}.let.${name}`));
      }
      if (entry.assert !== undefined && !truthy(resolveValue(entry.assert, refs, `${where}.assert`))) {
        throw new UsageError(`${where}: ${entry.message ?? "assert failed"}`);
      }
      if (entry.for_each !== undefined) {
        const list = resolveValue(entry.for_each, refs, `${where}.for_each`);
        if (!Array.isArray(list)) throw new UsageError(`${where}.for_each: must be a list`);
        if (list.length > MAX_LOOP) throw new UsageError(`${where}.for_each: more than ${MAX_LOOP} items`);
        const names = [entry.item ?? "item", entry.index ?? "index"] as const;
        const before = names.map((n) => (vars.has(n) ? [vars.get(n)] : []));
        list.forEach((value, n) => {
          vars.set(names[0], value);
          vars.set(names[1], n);
          // the place of an entry in the loop names the turn, so an error says which item it came from
          runEntries(entry.blocks ?? [], `${where}(${names[0]} ${n}).blocks`);
        });
        names.forEach((n, k) => {
          const old = before[k] as unknown[];
          if (old.length > 0) vars.set(n, old[0]);
          else vars.delete(n);
        });
      }
    });
  };
  runEntries(stageRecipe.blocks, `build.stages.${stage}`);
  // A block that runs once for each item (a title for each page) says the same thing each time: once is enough.
  return {
    steps: steps.steps,
    notes: [...new Set(notes)],
    needsFacts: [...pathsForMode(stageRecipe.record, mode), "revision"],
  };
}

/** Clips of 30 s, a minute apart, for a dry run. */
const placeholderClips = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `c${i + 1}`,
    startSec: 10 + i * 60,
    endSec: 40 + i * 60,
    title: "planned",
  }));

/** How many pages a dry run assumes. */
export const PLACEHOLDER_PAGES = 3;

/** Pages of 5 s one after another, for a dry run: the real number comes from `explain pages`. */
const placeholderPages = (count = PLACEHOLDER_PAGES): PageFact[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    title: "planned",
    // long enough to wrap to a few lines, so that a block that splits a text by lines can be dry-run
    text: "planned text for a dry run",
    startSec: i * 5,
    endSec: i * 5 + 5,
    durationSec: 5,
  }));

/** One callout of every kind, 3 s each and 4 s apart, for a dry run: the real ones are the agent's (facts.callouts). */
const placeholderCallouts = (): NonNullable<Facts["callouts"]> =>
  Object.fromEntries(
    CALLOUT_KINDS.map((kind, i) => [
      kind,
      [{ id: `${kind}1`, title: "planned", text: "planned", startSec: 1 + i * 4, endSec: 4 + i * 4, durationSec: 3 }],
    ]),
  );

/**
 * Facts that let a recipe be dry-run before anything exists in VN. A slicing pack also gets the long video and what its
 * mode needs: one clip (per-clip) or `clips` clips (single-project).
 */
export function placeholderFacts(
  opts: {
    slicing?: boolean;
    mode?: Mode;
    clips?: number;
    explainer?: boolean;
    video?: boolean;
    /** How many pages a dry run assumes (default PLACEHOLDER_PAGES). */
    pages?: number;
  } = {},
): Facts {
  const facts: Facts = {
    projectId: "planned",
    image: { path: "planned.png", width: 1080, height: 1920 },
    music: { beatSource: "interval" },
    items: {},
    callouts: placeholderCallouts(),
  };
  // The video a video-style project is made around (a slicing pack gets its own, below).
  if (opts.video) facts.source = { path: "planned.mp4", width: 1920, height: 1080, durationSec: 30 };
  if (opts.explainer) {
    const count = Math.max(1, opts.pages ?? PLACEHOLDER_PAGES);
    facts.pages = placeholderPages(count);
    facts.narration = { durationSec: count * 5 };
  }
  if (!opts.slicing) return facts;
  const list = placeholderClips(opts.mode === "single-project" ? Math.max(1, opts.clips ?? 2) : 1);
  facts.source = { path: "planned.mp4", width: 1920, height: 1080, durationSec: 60 * list.length + 600 };
  if (opts.mode === "single-project") facts.clips = list;
  else facts.clip = list[0] as ClipFact;
  return facts;
}

/** What the agent would record after running these steps, with placeholder ids. */
export function simulateFacts(steps: Step[], facts: Facts): Facts {
  const out: Facts = { ...facts, items: { ...(facts.items ?? {}) } };
  const items = out.items as Record<string, string[]>;
  for (const s of steps) {
    if (!s.saveAs) continue;
    if (s.tool === "create_project") {
      out.projectId = "planned";
      continue;
    }
    const list =
      s.tool === "add_overlay"
        ? s.args.overlays
        : s.tool === "add_clips"
          ? s.args.clips
          : s.tool === "add_sticker"
            ? s.args.stickers
            : s.tool === "duplicate_items"
              ? s.args.itemIds
              : undefined;
    // A split replaces its item with two new ones.
    const count = s.tool === "split_item" ? 2 : Array.isArray(list) ? list.length : 1;
    const existing = items[s.saveAs] ?? [];
    items[s.saveAs] = [
      ...existing,
      ...Array.from({ length: count }, (_, n) => `planned-${s.saveAs}-${existing.length + n}`),
    ];
  }
  return out;
}
