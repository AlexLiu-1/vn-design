import { readFileSync } from "node:fs";
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { stripBom } from "../pack/files.js";
import type { Inputs, LoadedPack, PackInput } from "../pack/load.js";
import { isListInput, isMediaInput } from "../pack/load.js";
import { isObject, type Json, type Problem } from "../pack/types.js";
import { cloneState, forgetItems, newSequenceState } from "../sequence/invariants.js";
import { type Facts, MODES, type Mode, STAGES, type Stage, type Step } from "../sequence/types.js";
import { expectOf, expectProblems } from "../verify/expect.js";
import {
  blockSpec,
  callArgs,
  evaluateStage,
  isBlockCall,
  isExplainerPack,
  isSlicingPack,
  isVideoStylePack,
  pathsForMode,
  placeholderFacts,
  sequenceProblems,
  simulateFacts,
} from "./engine.js";
import { assetRefError, isFileExpr, isListIndex, LIST_INDEX_ERROR, MAX_DEPTH } from "./refs.js";
import type { BlockCall, BuildRecipe, RecipeEntry } from "./types.js";

const problem = (message: string): Problem => ({ rule: "build.invalid", message });
const isFactPath = (v: unknown) =>
  typeof v === "string" ||
  (isObject(v) && typeof v.path === "string" && (MODES as readonly unknown[]).includes(v.when_mode));
const isFactPaths = (v: unknown) => Array.isArray(v) && v.every(isFactPath);

/** The keys that make an entry of a stage a let, a for_each or an assert and not a block call. */
const CONTROL_KEYS = ["let", "for_each", "assert"] as const;

/** The shape of the entries of a stage: block calls, and lets, for_each loops (with entries of their own) and asserts. */
function entryShapes(entries: unknown[], at: string): string[] {
  return entries.flatMap((e, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(e)) return [`${here}: must be a block call or a let, for_each or assert`];
    const control = CONTROL_KEYS.filter((k) => Object.hasOwn(e, k));
    if (typeof e.block === "string")
      return control.length ? [`${here}: a block call cannot also have ${control.join(", ")}`] : [];
    if (control.length === 0) return [`${here}: must name a block, or be a let, for_each or assert`];
    const out: string[] = [];
    if (e.let !== undefined && !isObject(e.let)) out.push(`${here}.let: must be an object of names and values`);
    if (e.for_each !== undefined) {
      if (!Array.isArray(e.blocks)) out.push(`${here}.blocks: a for_each needs the entries to repeat`);
      else out.push(...entryShapes(e.blocks, `${here}.blocks`));
      for (const k of ["item", "index"]) {
        if (e[k] !== undefined && (typeof e[k] !== "string" || !AS_VAR.test(e[k] as string))) {
          out.push(`${here}.${k}: must be a name like e or hat_index`);
        }
      }
    } else if (e.blocks !== undefined) out.push(`${here}.blocks: only a for_each has blocks`);
    if (e.assert !== undefined && typeof e.message !== "string")
      out.push(`${here}.message: an assert needs what to say`);
    return out;
  });
}

/** Names of loop variables and of values a let works out. */
const AS_VAR = /^[A-Za-z][A-Za-z0-9_]*$/;

/** Check that the build block has the recipe shape; returns the problems (empty when it does). */
function checkShape(raw: unknown): string[] {
  if (!isObject(raw)) return ["build: must be an object with name, params and stages"];
  const out: string[] = [];
  if (typeof raw.name !== "string" || raw.name === "") out.push("build.name: must be text");
  if (!isObject(raw.params)) out.push("build.params: must be an object");
  if (raw.expect !== undefined && !isObject(raw.expect)) out.push("build.expect: must be an object");
  if (raw.defs !== undefined) out.push(...defShapes(raw.defs));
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
    for (const key of ["requires", "record"] as const) {
      if (!isFactPaths(body[key]))
        out.push(`${at}.${key}: must be a list of fact paths, each a path or { path, when_mode }`);
    }
    if (!Array.isArray(body.blocks)) out.push(`${at}.blocks: must be a list of block calls`);
    else out.push(...entryShapes(body.blocks, `${at}.blocks`));
  }
  return out;
}

/** The shape of build.defs: each a function with parameters, optional lets and a result. */
function defShapes(defs: unknown): string[] {
  if (!isObject(defs)) return ["build.defs: must be an object of functions"];
  return Object.entries(defs).flatMap(([name, d]) => {
    const at = `build.defs.${name}`;
    if (!isObject(d)) return [`${at}: must be { "params": [...], "let": {...}, "return": ... }`];
    const out: string[] = [];
    if (!Array.isArray(d.params) || !d.params.every((p) => typeof p === "string" && AS_VAR.test(p))) {
      out.push(`${at}.params: must be a list of names`);
    }
    if (d.let !== undefined && !isObject(d.let)) out.push(`${at}.let: must be an object of names and values`);
    if (!Object.hasOwn(d, "return")) out.push(`${at}.return: missing`);
    return out;
  });
}

/** Walk a value for references that can be checked without running anything. */
function staticRefs(
  value: unknown,
  known: {
    params: Json;
    inputs: Set<string>;
    vars: Set<string>;
    presets: Set<string>;
    assets: Set<string>;
    defs: Set<string>;
  },
  depth = 0,
): string[] {
  if (depth > MAX_DEPTH) return [`values are nested more than ${MAX_DEPTH} levels deep`];
  if (Array.isArray(value)) return value.flatMap((v) => staticRefs(v, known, depth + 1));
  if (!isObject(value)) return [];
  const has = (k: string) => Object.hasOwn(value, k);
  const name = (k: string) => String(value[k]);
  if (has("$param") && !Object.hasOwn(known.params, name("$param"))) return [`unknown param ${name("$param")}`];
  if (has("$input") && !known.inputs.has(name("$input"))) return [`unknown input ${name("$input")}`];
  // the index is a whole number, or an expression that comes to one when the stage is built (a loop's place)
  if (has("$input") && has("index") && !isObject(value.index) && !isListIndex(value.index)) return [LIST_INDEX_ERROR];
  if (has("$asset") && !known.assets.has(name("$asset"))) return [assetRefError(name("$asset"))];
  if (has("$var") && !known.vars.has(name("$var").split(".")[0] as string)) {
    return [`$var ${name("$var").split(".")[0]} is used before it is defined`];
  }
  // a $map names its item (and place) for its body only
  if (has("$map") && Array.isArray(value.$map) && value.$map.length === 3) {
    const [list, names, body] = value.$map;
    const bound = (Array.isArray(names) ? names : [names]).filter((n): n is string => typeof n === "string");
    const inner = { ...known, vars: new Set([...known.vars, ...bound]) };
    return [...staticRefs(list, known, depth + 1), ...staticRefs(body, inner, depth + 1)];
  }
  if (has("$call")) {
    const fname = Array.isArray(value.$call) ? String(value.$call[0]) : name("$call");
    if (!known.defs.has(fname)) return [`$call ${fname}: no such function in build.defs`];
  }
  if (has("$preset") && !known.presets.has(name("$preset"))) {
    return [`preset role ${name("$preset")} is not in reusable/vn-presets.json`];
  }
  return Object.values(value).flatMap((v) => staticRefs(v, known, depth + 1));
}

/** Names results are stored under: lowercase words, never the reserved "project". */
const AS_NAME = /^[a-z][a-z0-9_]*$/;

/** A file a block may take: the user's ($input, maybe one entry of a list) or one of the pack's own reusable files ($asset). */
const isFileRef = (v: unknown) =>
  isObject(v) &&
  ((Object.hasOwn(v, "$input") && Object.keys(v).every((k) => k === "$input" || k === "index")) ||
    (Object.hasOwn(v, "$asset") && Object.keys(v).length === 1));

/**
 * A file by choice: `$default` or `$if` whose branches are files themselves (the user's, the pack's own, or another choice), as in
 * the user's logo or the pack's own mark. A literal path in a branch is not a file a pack may name.
 */
function isFileChoice(v: unknown): boolean {
  if (!isObject(v) || Object.keys(v).length !== 1) return false;
  const branches = Array.isArray(v.$default) ? v.$default : Array.isArray(v.$if) ? v.$if.slice(1) : undefined;
  return (
    branches !== undefined && branches.length === 2 && branches.every((b: unknown) => isFileRef(b) || isFileChoice(b))
  );
}

/**
 * A list whose entries may carry file paths: it and its entries must be written out, and each path an $input reference
 * (or, with `choice`, a choice between files).
 */
function itemInputProblems(at: string, fields: readonly string[], list: unknown, choice = false): string[] {
  const note = "(a pack names files only as $input or $asset)";
  if (!Array.isArray(list)) return [`${at}: must be a list written out in the recipe ${note}`];
  return list.flatMap((item, n) => {
    if (!isObject(item) || Object.keys(item).some((key) => key.startsWith("$"))) {
      return [`${at}[${n}]: must be an object written out in the recipe ${note}`];
    }
    return fields
      .filter((f) => Object.hasOwn(item, f) && !isFileRef(item[f]) && !(choice && isFileChoice(item[f])))
      .map((f) => `${at}[${n}].${f}: must be an $input or $asset reference ${note}`);
  });
}

/** The hex colours of an svg (a short form widened, an alpha dropped), upper case: how svg_colors names a colour. */
const HEX_COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
function hexKey(hex: string): string {
  const h = hex.slice(1).toUpperCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)}`;
}

/** Every `$asset` path a value names, and every `svg_colors` list in it with the stage it is in. */
function collectSvgUses(
  value: unknown,
  stage: string,
  assets: Set<string>,
  lists: { stage: string; list: unknown[] }[],
  depth = 0,
) {
  if (depth > MAX_DEPTH) return; // a value nested too deep is reported by its own check
  if (Array.isArray(value)) {
    for (const v of value) collectSvgUses(v, stage, assets, lists, depth + 1);
  } else if (isObject(value)) {
    if (typeof value.$asset === "string" && value.$asset.toLowerCase().endsWith(".svg")) assets.add(value.$asset);
    if (Array.isArray(value.svg_colors)) lists.push({ stage, list: value.svg_colors });
    for (const v of Object.values(value)) collectSvgUses(v, stage, assets, lists, depth + 1);
  }
}

/**
 * svg_colors recolours a colour the svg has: an original that is in none of the svg files the recipe names would be refused by VN
 * when the stage runs (invalid_argument), so it is found here. Only when the recipe names svg files of its own and they can be read.
 */
function svgColourProblems(pack: LoadedPack, recipe: BuildRecipe): string[] {
  const assets = new Set<string>();
  const lists: { stage: string; list: unknown[] }[] = [];
  for (const stage of STAGES) collectSvgUses(recipe.stages[stage], stage, assets, lists);
  if (assets.size === 0 || lists.length === 0) return [];
  const colours = new Set<string>();
  let read = 0;
  for (const asset of assets) {
    try {
      const svg = readFileSync(path.join(pack.dir, ...asset.split("/")), "utf8");
      read++;
      for (const m of svg.matchAll(HEX_COLOUR)) colours.add(hexKey(m[0]));
    } catch {
      // a missing file is another check's problem
    }
  }
  // an svg that names its colours another way (rgb(), a name) gives none to compare with: nothing to say about it
  if (read === 0 || colours.size === 0) return [];
  const named = [...assets].sort().join(", ");
  return lists.flatMap(({ stage, list }) =>
    list.flatMap((entry) => {
      const original = isObject(entry) && typeof entry.original === "string" ? entry.original : undefined;
      if (original === undefined || !/^#[0-9a-fA-F]{3,8}$/.test(original)) return [];
      return colours.has(hexKey(original))
        ? []
        : [`${stage} svg_colors: the original ${original} is not a colour of any svg this recipe names (${named})`];
    }),
  );
}

function checkBlocks(pack: LoadedPack, recipe: BuildRecipe): string[] {
  const out: string[] = [];
  const shared = {
    params: recipe.params,
    inputs: new Set(pack.inputs.map((x) => x.id)),
    presets: new Set(Object.keys(pack.presets)),
    assets: new Set(pack.assets),
    defs: new Set(Object.keys(recipe.defs ?? {})),
  };
  for (const stage of STAGES) {
    const body = recipe.stages[stage];
    if (!body) continue;
    const vars = new Set<string>();
    const known = { ...shared, vars };
    // The "as" names in use, for each mode: two blocks of different modes may share a name, they never both run.
    const names = new Map<Mode, Set<string>>(MODES.map((m) => [m, new Set<string>()]));
    const visitCall = (call: BlockCall, where: string) => {
      const spec = blockSpec(call.block);
      if (!spec) {
        out.push(`${where}: unknown block ${call.block}`);
        return;
      }
      if (call.when_mode !== undefined && !(MODES as readonly unknown[]).includes(call.when_mode)) {
        out.push(`${where}: when_mode must be "per-clip" or "single-project", not ${String(call.when_mode)}`);
      }
      for (const [k, v] of Object.entries(callArgs(call))) {
        const arg = Object.hasOwn(spec.args, k) ? spec.args[k] : undefined;
        if (!arg) out.push(`${where} ${spec.name}: unknown argument ${k}`);
        else if (arg.fromInput && !isFileRef(v) && !isFileExpr(v)) {
          out.push(
            `${where} ${spec.name}.${k}: must be an $input or $asset reference (a pack names files only as $input or $asset)`,
          );
        } else if (arg.itemInputs) {
          out.push(...itemInputProblems(`${where} ${spec.name}.${k}`, arg.itemInputs, v));
        } else if (arg.itemFiles && !isFileExpr(v)) {
          // a list written out: each file is an $input or $asset; one built by an expression is checked when it is built
          out.push(...itemInputProblems(`${where} ${spec.name}.${k}`, arg.itemFiles, v, true));
        }
      }
      out.push(...new Set(staticRefs(callArgs(call), known).map((m) => `${where}: ${m}`)));
      if (spec.needsAs && !call.as) out.push(`${where} ${spec.name}: needs "as"`);
      if (call.as !== undefined) {
        if (typeof call.as !== "string" || !AS_NAME.test(call.as) || call.as === "project") {
          out.push(`${where}: "as" must be a lowercase name like grid, not ${String(call.as)}`);
          return;
        }
        const taken = (call.when_mode ? [call.when_mode] : [...MODES]).map((m) => names.get(m) as Set<string>);
        if (taken.some((used) => used.has(call.as as string))) out.push(`${where}: "as" name ${call.as} is used twice`);
        for (const used of taken) used.add(call.as);
        if (spec.kind === "compute") vars.add(call.as);
      }
    };
    const visit = (entries: RecipeEntry[], at: string) => {
      entries.forEach((entry, i) => {
        const where = `${at}[${i}]`;
        if (isBlockCall(entry)) {
          if (entry.when !== undefined) out.push(...staticRefs(entry.when, known).map((m) => `${where}.when: ${m}`));
          visitCall(entry, where);
          return;
        }
        // in the order the entry runs: its when, its let (each value may use the ones before it), then the rest
        const refsOf = (k: string, v: unknown) =>
          out.push(...new Set(staticRefs(v, known).map((m) => `${where}.${k}: ${m}`)));
        if (entry.when !== undefined) refsOf("when", entry.when);
        for (const [name, value] of Object.entries(entry.let ?? {})) {
          refsOf(`let.${name}`, value);
          vars.add(name);
        }
        for (const [k, v] of Object.entries(entry)) if (!["blocks", "let", "when"].includes(k)) refsOf(k, v);
        if (entry.for_each !== undefined) {
          // the loop names are known inside the loop only, as the engine gives them back afterwards
          const names = [entry.item ?? "item", entry.index ?? "index"];
          const fresh = names.filter((n) => !vars.has(n));
          for (const n of names) vars.add(n);
          visit(entry.blocks ?? [], `${where}.blocks`);
          for (const n of fresh) vars.delete(n);
        }
      });
    };
    visit(body.blocks, `build.stages.${stage}`);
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

/** The stand-in value of a non-media input in a dry run, for the types whose value has a form. */
const PLACEHOLDERS: Record<string, string> = { json: "planned.json", colour: "#000000" };

/** Inputs with placeholder values for a dry run: every declared input, or only the required ones. */
export function placeholderInputs(pack: LoadedPack, opts: { optional: boolean } = { optional: true }): Inputs {
  const out: Inputs = {};
  for (const input of pack.inputs) {
    if (input.optional && !opts.optional) continue;
    const one = isMediaInput(input) ? "planned.png" : (PLACEHOLDERS[input.type] ?? "planned");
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

/** What a step that spends credits or uploads media is, so the pack's declaration can be checked for it by kind. */
const KINDS: Record<string, { label: string; credit: RegExp; upload: RegExp }> = {
  set_transition: { label: "AI transition", credit: /transition/i, upload: /transition|frames/i },
  set_cutout_image: {
    label: "AI cutout",
    credit: /cut[- ]?out|background/i,
    upload: /cut[- ]?out|photo|picture|image/i,
  },
  generate_captions_in_project: {
    label: "cloud captions",
    credit: /caption|subtitle|transcri|recogni|speech/i,
    upload: /caption|subtitle|transcri|recogni|audio|speech|sound/i,
  },
};
const VOICE = {
  label: "voice",
  credit: /voice|tts|narrat|speech|spoken/i,
  upload: /voice|tts|narrat|script|speech|spoken/i,
};
const kindOf = (tool: string) =>
  KINDS[tool] ?? (["generate_tts", "change_voice", "set_text_voice"].includes(tool) ? VOICE : undefined);

/** The entries of a vn list as text (an entry may be text or an object). */
const entriesOf = (list: unknown): string[] =>
  Array.isArray(list) ? list.map((e) => (typeof e === "string" ? e : JSON.stringify(e))) : [];

/**
 * Steps that spend credits or upload media must be named in the pack's vn.credit_steps / vn.uploads_user_media: a list
 * that does not mention the kind of step (an AI transition, a voice, ...) does not declare it.
 */
function declarationProblems(pack: LoadedPack, stage: Stage, steps: Step[]): string[] {
  const out: string[] = [];
  const said = new Set<string>();
  const say = (tool: string, what: string, key: string, list: unknown, pattern: RegExp | undefined, label: string) => {
    // Each entry is read on its own: one that names the kind declares it; with no kind known any entry does.
    const entries = entriesOf(list);
    if (entries.some((e) => e.includes(tool) || pattern === undefined || pattern.test(e))) return;
    const hint = pattern === undefined ? "" : ` (name the kind, for example "${label}")`;
    const message = `build.stages.${stage}: ${tool} ${what}: declare it in vn.${key}${hint}`;
    if (!said.has(message)) out.push(message);
    said.add(message);
  };
  for (const s of steps) {
    const kind = kindOf(s.tool);
    if (s.quote) say(s.tool, "spends credits", "credit_steps", pack.vn?.credit_steps, kind?.credit, kind?.label ?? "");
    if (s.upload) {
      say(
        s.tool,
        "sends the user's media to VN's server",
        "uploads_user_media",
        pack.vn?.uploads_user_media,
        kind?.upload,
        kind?.label ?? "",
      );
    }
  }
  return out;
}

const fillNull = (v: unknown): unknown =>
  v === null
    ? "planned"
    : Array.isArray(v)
      ? v.map(fillNull)
      : isObject(v)
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillNull(x)]))
        : v;

/**
 * The packs to look at for what an empty (null) preset will do once it is chosen: all of them filled with a placeholder,
 * and each one alone (a placeholder can fail another block's checks, which would hide the step the first one makes).
 */
function placeholderPacks(pack: LoadedPack): LoadedPack[] {
  const presets = pack.presets as Record<string, unknown>;
  const empty = Object.keys(presets).filter((k) => JSON.stringify(presets[k]) !== JSON.stringify(fillNull(presets[k])));
  if (empty.length === 0) return [];
  const only = (key: string) => ({ ...pack, presets: { ...presets, [key]: fillNull(presets[key]) } }) as LoadedPack;
  return [{ ...pack, presets: fillNull(presets) } as LoadedPack, ...empty.map(only)];
}

/**
 * The facts the pack's example gives a stage (example/<variant>/facts.<stage>.json, else example/facts.<stage>.json),
 * without the ids a dry run makes up itself: what the agent writes for each video (a timeline from vn-design captions
 * words, say) has no placeholder, so a dry run borrows the example's.
 */
export function exampleFacts(pack: LoadedPack, stage: Stage): Partial<Facts> {
  if (typeof pack.dir !== "string") return {};
  const dirs = [pack.variant, undefined].map((v) => path.join(pack.dir, "example", ...(v === undefined ? [] : [v])));
  for (const dir of dirs) {
    let text: string;
    try {
      text = readFileSync(path.join(dir, `facts.${stage}.json`), "utf8");
    } catch {
      continue;
    }
    // a broken file is not hidden behind the shared one
    const { projectId: _p, revision: _r, items: _i, ...rest } = JSON.parse(stripBom(text)) as Facts;
    return rest;
  }
  return {};
}

/** What a dry run needs that does not depend on the mode, made once for all the modes. */
interface DryRunBase {
  inputs: Inputs;
  /** The inputs the user must give and none of the optional ones: what a stage shows by default. */
  defaultInputs: Inputs;
  filledPacks: LoadedPack[];
  /** The example's facts of each stage (see exampleFacts). */
  examples: Partial<Record<Stage, Partial<Facts>>>;
}

function dryRun(pack: LoadedPack, recipe: BuildRecipe, mode: Mode, base: DryRunBase): string[] {
  const { inputs, filledPacks } = base;
  let facts = placeholderFacts({
    slicing: isSlicingPack(pack),
    explainer: isExplainerPack(pack),
    video: isVideoStylePack(pack),
    mode,
  });
  // The rules remember what earlier stages did to the items (used-up ids, locks, keyframes).
  const state = newSequenceState();
  const out: string[] = [];
  const all: Step[] = [];
  for (const stage of STAGES as readonly Stage[]) {
    if (!recipe.stages[stage]) continue;
    try {
      facts = { ...base.examples[stage], ...facts };
      const steps = evaluateStage({ pack, recipe, inputs, facts, mode }, stage).steps;
      // The words a stage shows when the user gives none of the optional inputs must fit the picture.
      try {
        const bare = evaluateStage({ pack, recipe, inputs: base.defaultInputs, facts, mode }, stage);
        for (const n of bare.notes) {
          const m = `build.stages.${stage}: default words: ${n}`;
          // a required input stands for the user's own words here (a placeholder): only the pack's own words are its to fit
          const placeholder = [...Object.values(PLACEHOLDERS), "planned", "planned.png"].some((t) =>
            n.includes(`"${t}"`),
          );
          if (/runs past the/.test(n) && !placeholder && !out.includes(m)) out.push(m);
        }
      } catch {
        // another check's problem
      }
      const before = cloneState(state);
      out.push(...sequenceProblems(stage, steps, facts, state));
      // A Pro-only feature must be declared with its free fallback, so the user knows before the stage runs.
      if (steps.some((s) => s.tool === "set_mask" && s.args.shape === "custom") && !declaresPro(pack, "mask")) {
        out.push(
          `build.stages.${stage}: set_mask with the custom shape needs VN Pro: declare it in vn.pro_required (kind mask) with a free fallback`,
        );
      }
      // What spends credits or sends the user's media to VN must be declared, so the user knows before the stage runs.
      // A preset still empty skips its step, so look at the steps it will make once chosen.
      const declarable = [...steps];
      for (const filled of filledPacks) {
        try {
          const extra = evaluateStage({ pack: filled, recipe, inputs, facts, mode }, stage).steps;
          declarable.push(...extra);
          // The sequence rules apply to those steps too, once the preset is chosen.
          for (const m of sequenceProblems(stage, extra, facts, cloneState(before))) if (!out.includes(m)) out.push(m);
        } catch {
          // A placeholder may fail another block's checks: that is no problem of the recipe.
        }
      }
      out.push(...declarationProblems(pack, stage, declarable));
      all.push(...steps);
      facts = simulateFacts(steps, facts);
      // Items the stage records are read again by the agent: their ids and indexes are new.
      const recorded = pathsForMode(recipe.stages[stage]?.record ?? [], mode)
        .filter((p) => p.startsWith("items."))
        .map((p) => p.slice("items.".length));
      forgetItems(state, recorded);
    } catch (e) {
      if (!(e instanceof UsageError)) throw e;
      out.push(e.message.startsWith("build.") ? e.message : `build.stages.${stage}: ${e.message}`);
    }
  }
  // The expectation of verify-export must fit the recipe it is meant for.
  if (recipe.expect !== undefined) {
    try {
      const expectation = expectOf(pack, recipe);
      if (expectation) out.push(...expectProblems(expectation, all));
    } catch (e) {
      if (!(e instanceof UsageError)) throw e;
      out.push(e.message);
    }
  }
  return out;
}

/** Problems with a pack's build block: its shape, its blocks and references, then a dry run of every stage. */
export function checkRecipe(pack: LoadedPack, raw: unknown): Problem[] {
  const shape = checkShape(raw);
  if (shape.length) return shape.map(problem);
  const recipe = raw as BuildRecipe;
  const statics = [...checkBlocks(pack, recipe), ...svgColourProblems(pack, recipe)];
  if (statics.length) return statics.map(problem);
  // Dry-run in both modes, so a block that only runs in one is checked too; a recipe without modes gives the same
  // problems twice, which the set keeps once.
  const examples = Object.fromEntries(STAGES.map((st) => [st, exampleFacts(pack, st)]));
  const base: DryRunBase = {
    inputs: placeholderInputs(pack),
    defaultInputs: placeholderInputs(pack, { optional: false }),
    filledPacks: placeholderPacks(pack),
    examples,
  };
  return [...new Set(MODES.flatMap((m) => dryRun(pack, recipe, m, base)))].map(problem);
}
