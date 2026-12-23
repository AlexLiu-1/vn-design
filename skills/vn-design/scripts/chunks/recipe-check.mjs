import {
  expectOf,
  expectProblems
} from "./verify-expect.mjs";
import {
  LIST_INDEX_ERROR,
  MAX_DEPTH,
  assetRefError,
  blockSpec,
  callArgs,
  evaluateStage,
  isBlockCall,
  isExplainerPack,
  isFileExpr,
  isListIndex,
  isSlicingPack,
  isVideoStylePack,
  pathsForMode,
  placeholderFacts,
  sequenceProblems,
  simulateFacts
} from "./recipe-output.mjs";
import {
  MODES,
  STAGES,
  cloneState,
  forgetItems,
  newSequenceState
} from "./sequence-invariants.mjs";
import {
  isListInput,
  isMediaInput
} from "./pack-load.mjs";
import {
  isObject
} from "./pack-types.mjs";
import {
  stripBom
} from "./pack-files.mjs";
import {
  UsageError
} from "./cli-main.mjs";

// src/recipe/check.ts
import { readFileSync } from "node:fs";
import path from "node:path";
var problem = (message) => ({ rule: "build.invalid", message });
var isFactPath = (v) => typeof v === "string" || isObject(v) && typeof v.path === "string" && MODES.includes(v.when_mode);
var isFactPaths = (v) => Array.isArray(v) && v.every(isFactPath);
var CONTROL_KEYS = ["let", "for_each", "assert"];
function entryShapes(entries, at) {
  return entries.flatMap((e, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(e)) return [`${here}: must be a block call or a let, for_each or assert`];
    const control = CONTROL_KEYS.filter((k) => Object.hasOwn(e, k));
    if (typeof e.block === "string")
      return control.length ? [`${here}: a block call cannot also have ${control.join(", ")}`] : [];
    if (control.length === 0) return [`${here}: must name a block, or be a let, for_each or assert`];
    const out = [];
    if (e.let !== void 0 && !isObject(e.let)) out.push(`${here}.let: must be an object of names and values`);
    if (e.for_each !== void 0) {
      if (!Array.isArray(e.blocks)) out.push(`${here}.blocks: a for_each needs the entries to repeat`);
      else out.push(...entryShapes(e.blocks, `${here}.blocks`));
      for (const k of ["item", "index"]) {
        if (e[k] !== void 0 && (typeof e[k] !== "string" || !AS_VAR.test(e[k]))) {
          out.push(`${here}.${k}: must be a name like e or hat_index`);
        }
      }
    } else if (e.blocks !== void 0) out.push(`${here}.blocks: only a for_each has blocks`);
    if (e.assert !== void 0 && typeof e.message !== "string")
      out.push(`${here}.message: an assert needs what to say`);
    return out;
  });
}
var AS_VAR = /^[A-Za-z][A-Za-z0-9_]*$/;
function checkShape(raw) {
  if (!isObject(raw)) return ["build: must be an object with name, params and stages"];
  const out = [];
  if (typeof raw.name !== "string" || raw.name === "") out.push("build.name: must be text");
  if (!isObject(raw.params)) out.push("build.params: must be an object");
  if (raw.expect !== void 0 && !isObject(raw.expect)) out.push("build.expect: must be an object");
  if (raw.defs !== void 0) out.push(...defShapes(raw.defs));
  if (!isObject(raw.stages)) return [...out, "build.stages: must be an object"];
  for (const [stage, body] of Object.entries(raw.stages)) {
    if (!STAGES.includes(stage)) {
      out.push(`build.stages: unknown stage ${stage}`);
      continue;
    }
    const at = `build.stages.${stage}`;
    if (!isObject(body)) {
      out.push(`${at}: must be an object with requires, record and blocks`);
      continue;
    }
    for (const key of ["requires", "record"]) {
      if (!isFactPaths(body[key]))
        out.push(`${at}.${key}: must be a list of fact paths, each a path or { path, when_mode }`);
    }
    if (!Array.isArray(body.blocks)) out.push(`${at}.blocks: must be a list of block calls`);
    else out.push(...entryShapes(body.blocks, `${at}.blocks`));
  }
  return out;
}
function defShapes(defs) {
  if (!isObject(defs)) return ["build.defs: must be an object of functions"];
  return Object.entries(defs).flatMap(([name, d]) => {
    const at = `build.defs.${name}`;
    if (!isObject(d)) return [`${at}: must be { "params": [...], "let": {...}, "return": ... }`];
    const out = [];
    if (!Array.isArray(d.params) || !d.params.every((p) => typeof p === "string" && AS_VAR.test(p))) {
      out.push(`${at}.params: must be a list of names`);
    }
    if (d.let !== void 0 && !isObject(d.let)) out.push(`${at}.let: must be an object of names and values`);
    if (!Object.hasOwn(d, "return")) out.push(`${at}.return: missing`);
    return out;
  });
}
function staticRefs(value, known, depth = 0) {
  if (depth > MAX_DEPTH) return [`values are nested more than ${MAX_DEPTH} levels deep`];
  if (Array.isArray(value)) return value.flatMap((v) => staticRefs(v, known, depth + 1));
  if (!isObject(value)) return [];
  const has = (k) => Object.hasOwn(value, k);
  const name = (k) => String(value[k]);
  if (has("$param") && !Object.hasOwn(known.params, name("$param"))) return [`unknown param ${name("$param")}`];
  if (has("$input") && !known.inputs.has(name("$input"))) return [`unknown input ${name("$input")}`];
  if (has("$input") && has("index") && !isObject(value.index) && !isListIndex(value.index)) return [LIST_INDEX_ERROR];
  if (has("$asset") && !known.assets.has(name("$asset"))) return [assetRefError(name("$asset"))];
  if (has("$var") && !known.vars.has(name("$var").split(".")[0])) {
    return [`$var ${name("$var").split(".")[0]} is used before it is defined`];
  }
  if (has("$map") && Array.isArray(value.$map) && value.$map.length === 3) {
    const [list, names, body] = value.$map;
    const bound = (Array.isArray(names) ? names : [names]).filter((n) => typeof n === "string");
    const inner = { ...known, vars: /* @__PURE__ */ new Set([...known.vars, ...bound]) };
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
var AS_NAME = /^[a-z][a-z0-9_]*$/;
var isFileRef = (v) => isObject(v) && (Object.hasOwn(v, "$input") && Object.keys(v).every((k) => k === "$input" || k === "index") || Object.hasOwn(v, "$asset") && Object.keys(v).length === 1);
function isFileChoice(v) {
  if (!isObject(v) || Object.keys(v).length !== 1) return false;
  const branches = Array.isArray(v.$default) ? v.$default : Array.isArray(v.$if) ? v.$if.slice(1) : void 0;
  return branches !== void 0 && branches.length === 2 && branches.every((b) => isFileRef(b) || isFileChoice(b));
}
function itemInputProblems(at, fields, list, choice = false) {
  const note = "(a pack names files only as $input or $asset)";
  if (!Array.isArray(list)) return [`${at}: must be a list written out in the recipe ${note}`];
  return list.flatMap((item, n) => {
    if (!isObject(item) || Object.keys(item).some((key) => key.startsWith("$"))) {
      return [`${at}[${n}]: must be an object written out in the recipe ${note}`];
    }
    return fields.filter((f) => Object.hasOwn(item, f) && !isFileRef(item[f]) && !(choice && isFileChoice(item[f]))).map((f) => `${at}[${n}].${f}: must be an $input or $asset reference ${note}`);
  });
}
var HEX_COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
function hexKey(hex) {
  const h = hex.slice(1).toUpperCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6)}`;
}
function collectSvgUses(value, stage, assets, lists, depth = 0) {
  if (depth > MAX_DEPTH) return;
  if (Array.isArray(value)) {
    for (const v of value) collectSvgUses(v, stage, assets, lists, depth + 1);
  } else if (isObject(value)) {
    if (typeof value.$asset === "string" && value.$asset.toLowerCase().endsWith(".svg")) assets.add(value.$asset);
    if (Array.isArray(value.svg_colors)) lists.push({ stage, list: value.svg_colors });
    for (const v of Object.values(value)) collectSvgUses(v, stage, assets, lists, depth + 1);
  }
}
function svgColourProblems(pack, recipe) {
  const assets = /* @__PURE__ */ new Set();
  const lists = [];
  for (const stage of STAGES) collectSvgUses(recipe.stages[stage], stage, assets, lists);
  if (assets.size === 0 || lists.length === 0) return [];
  const colours = /* @__PURE__ */ new Set();
  let read = 0;
  for (const asset of assets) {
    try {
      const svg = readFileSync(path.join(pack.dir, ...asset.split("/")), "utf8");
      read++;
      for (const m of svg.matchAll(HEX_COLOUR)) colours.add(hexKey(m[0]));
    } catch {
    }
  }
  if (read === 0 || colours.size === 0) return [];
  const named = [...assets].sort().join(", ");
  return lists.flatMap(
    ({ stage, list }) => list.flatMap((entry) => {
      const original = isObject(entry) && typeof entry.original === "string" ? entry.original : void 0;
      if (original === void 0 || !/^#[0-9a-fA-F]{3,8}$/.test(original)) return [];
      return colours.has(hexKey(original)) ? [] : [`${stage} svg_colors: the original ${original} is not a colour of any svg this recipe names (${named})`];
    })
  );
}
function checkBlocks(pack, recipe) {
  const out = [];
  const shared = {
    params: recipe.params,
    inputs: new Set(pack.inputs.map((x) => x.id)),
    presets: new Set(Object.keys(pack.presets)),
    assets: new Set(pack.assets),
    defs: new Set(Object.keys(recipe.defs ?? {}))
  };
  for (const stage of STAGES) {
    const body = recipe.stages[stage];
    if (!body) continue;
    const vars = /* @__PURE__ */ new Set();
    const known = { ...shared, vars };
    const names = new Map(MODES.map((m) => [m, /* @__PURE__ */ new Set()]));
    const visitCall = (call, where) => {
      const spec = blockSpec(call.block);
      if (!spec) {
        out.push(`${where}: unknown block ${call.block}`);
        return;
      }
      if (call.when_mode !== void 0 && !MODES.includes(call.when_mode)) {
        out.push(`${where}: when_mode must be "per-clip" or "single-project", not ${String(call.when_mode)}`);
      }
      for (const [k, v] of Object.entries(callArgs(call))) {
        const arg = Object.hasOwn(spec.args, k) ? spec.args[k] : void 0;
        if (!arg) out.push(`${where} ${spec.name}: unknown argument ${k}`);
        else if (arg.fromInput && !isFileRef(v) && !isFileExpr(v)) {
          out.push(
            `${where} ${spec.name}.${k}: must be an $input or $asset reference (a pack names files only as $input or $asset)`
          );
        } else if (arg.itemInputs) {
          out.push(...itemInputProblems(`${where} ${spec.name}.${k}`, arg.itemInputs, v));
        } else if (arg.itemFiles && !isFileExpr(v)) {
          out.push(...itemInputProblems(`${where} ${spec.name}.${k}`, arg.itemFiles, v, true));
        }
      }
      out.push(...new Set(staticRefs(callArgs(call), known).map((m) => `${where}: ${m}`)));
      if (spec.needsAs && !call.as) out.push(`${where} ${spec.name}: needs "as"`);
      if (call.as !== void 0) {
        if (typeof call.as !== "string" || !AS_NAME.test(call.as) || call.as === "project") {
          out.push(`${where}: "as" must be a lowercase name like grid, not ${String(call.as)}`);
          return;
        }
        const taken = (call.when_mode ? [call.when_mode] : [...MODES]).map((m) => names.get(m));
        if (taken.some((used) => used.has(call.as))) out.push(`${where}: "as" name ${call.as} is used twice`);
        for (const used of taken) used.add(call.as);
        if (spec.kind === "compute") vars.add(call.as);
      }
    };
    const visit = (entries, at) => {
      entries.forEach((entry, i) => {
        const where = `${at}[${i}]`;
        if (isBlockCall(entry)) {
          if (entry.when !== void 0) out.push(...staticRefs(entry.when, known).map((m) => `${where}.when: ${m}`));
          visitCall(entry, where);
          return;
        }
        const refsOf = (k, v) => out.push(...new Set(staticRefs(v, known).map((m) => `${where}.${k}: ${m}`)));
        if (entry.when !== void 0) refsOf("when", entry.when);
        for (const [name, value] of Object.entries(entry.let ?? {})) {
          refsOf(`let.${name}`, value);
          vars.add(name);
        }
        for (const [k, v] of Object.entries(entry)) if (!["blocks", "let", "when"].includes(k)) refsOf(k, v);
        if (entry.for_each !== void 0) {
          const names2 = [entry.item ?? "item", entry.index ?? "index"];
          const fresh = names2.filter((n) => !vars.has(n));
          for (const n of names2) vars.add(n);
          visit(entry.blocks ?? [], `${where}.blocks`);
          for (const n of fresh) vars.delete(n);
        }
      });
    };
    visit(body.blocks, `build.stages.${stage}`);
  }
  return out;
}
function placeholderCount(input) {
  const c = isObject(input.constraints) ? input.constraints : {};
  const wanted = typeof c.minCount === "number" ? c.minCount : 2;
  const most = typeof input.count === "number" ? input.count : typeof c.maxCount === "number" ? c.maxCount : wanted;
  return Math.max(1, Math.min(wanted, most));
}
var PLACEHOLDERS = { json: "planned.json", colour: "#000000" };
function placeholderInputs(pack, opts = { optional: true }) {
  const out = {};
  for (const input of pack.inputs) {
    if (input.optional && !opts.optional) continue;
    const one = isMediaInput(input) ? "planned.png" : PLACEHOLDERS[input.type] ?? "planned";
    out[input.id] = isListInput(input) ? Array.from({ length: placeholderCount(input) }, () => one) : one;
  }
  return out;
}
function declaresPro(pack, kind) {
  const list = Array.isArray(pack.vn.pro_required) ? pack.vn.pro_required : [];
  return list.some((e) => isObject(e) && e.kind === kind);
}
var KINDS = {
  set_transition: { label: "AI transition", credit: /transition/i, upload: /transition|frames/i },
  set_cutout_image: {
    label: "AI cutout",
    credit: /cut[- ]?out|background/i,
    upload: /cut[- ]?out|photo|picture|image/i
  },
  generate_captions_in_project: {
    label: "cloud captions",
    credit: /caption|subtitle|transcri|recogni|speech/i,
    upload: /caption|subtitle|transcri|recogni|audio|speech|sound/i
  }
};
var VOICE = {
  label: "voice",
  credit: /voice|tts|narrat|speech|spoken/i,
  upload: /voice|tts|narrat|script|speech|spoken/i
};
var kindOf = (tool) => KINDS[tool] ?? (["generate_tts", "change_voice", "set_text_voice"].includes(tool) ? VOICE : void 0);
var entriesOf = (list) => Array.isArray(list) ? list.map((e) => typeof e === "string" ? e : JSON.stringify(e)) : [];
function declarationProblems(pack, stage, steps) {
  const out = [];
  const said = /* @__PURE__ */ new Set();
  const say = (tool, what, key, list, pattern, label) => {
    const entries = entriesOf(list);
    if (entries.some((e) => e.includes(tool) || pattern === void 0 || pattern.test(e))) return;
    const hint = pattern === void 0 ? "" : ` (name the kind, for example "${label}")`;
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
        kind?.label ?? ""
      );
    }
  }
  return out;
}
var fillNull = (v) => v === null ? "planned" : Array.isArray(v) ? v.map(fillNull) : isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillNull(x)])) : v;
function placeholderPacks(pack) {
  const presets = pack.presets;
  const empty = Object.keys(presets).filter((k) => JSON.stringify(presets[k]) !== JSON.stringify(fillNull(presets[k])));
  if (empty.length === 0) return [];
  const only = (key) => ({ ...pack, presets: { ...presets, [key]: fillNull(presets[key]) } });
  return [{ ...pack, presets: fillNull(presets) }, ...empty.map(only)];
}
function exampleFacts(pack, stage) {
  if (typeof pack.dir !== "string") return {};
  const dirs = [pack.variant, void 0].map((v) => path.join(pack.dir, "example", ...v === void 0 ? [] : [v]));
  for (const dir of dirs) {
    let text;
    try {
      text = readFileSync(path.join(dir, `facts.${stage}.json`), "utf8");
    } catch {
      continue;
    }
    const { projectId: _p, revision: _r, items: _i, ...rest } = JSON.parse(stripBom(text));
    return rest;
  }
  return {};
}
function dryRun(pack, recipe, mode, base) {
  const { inputs, filledPacks } = base;
  let facts = placeholderFacts({
    slicing: isSlicingPack(pack),
    explainer: isExplainerPack(pack),
    video: isVideoStylePack(pack),
    mode
  });
  const state = newSequenceState();
  const out = [];
  const all = [];
  for (const stage of STAGES) {
    if (!recipe.stages[stage]) continue;
    try {
      facts = { ...base.examples[stage], ...facts };
      const steps = evaluateStage({ pack, recipe, inputs, facts, mode }, stage).steps;
      try {
        const bare = evaluateStage({ pack, recipe, inputs: base.defaultInputs, facts, mode }, stage);
        for (const n of bare.notes) {
          const m = `build.stages.${stage}: default words: ${n}`;
          const placeholder = [...Object.values(PLACEHOLDERS), "planned", "planned.png"].some(
            (t) => n.includes(`"${t}"`)
          );
          if (/runs past the/.test(n) && !placeholder && !out.includes(m)) out.push(m);
        }
      } catch {
      }
      const before = cloneState(state);
      out.push(...sequenceProblems(stage, steps, facts, state));
      if (steps.some((s) => s.tool === "set_mask" && s.args.shape === "custom") && !declaresPro(pack, "mask")) {
        out.push(
          `build.stages.${stage}: set_mask with the custom shape needs VN Pro: declare it in vn.pro_required (kind mask) with a free fallback`
        );
      }
      const declarable = [...steps];
      for (const filled of filledPacks) {
        try {
          const extra = evaluateStage({ pack: filled, recipe, inputs, facts, mode }, stage).steps;
          declarable.push(...extra);
          for (const m of sequenceProblems(stage, extra, facts, cloneState(before))) if (!out.includes(m)) out.push(m);
        } catch {
        }
      }
      out.push(...declarationProblems(pack, stage, declarable));
      all.push(...steps);
      facts = simulateFacts(steps, facts);
      const recorded = pathsForMode(recipe.stages[stage]?.record ?? [], mode).filter((p) => p.startsWith("items.")).map((p) => p.slice("items.".length));
      forgetItems(state, recorded);
    } catch (e) {
      if (!(e instanceof UsageError)) throw e;
      out.push(e.message.startsWith("build.") ? e.message : `build.stages.${stage}: ${e.message}`);
    }
  }
  if (recipe.expect !== void 0) {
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
function checkRecipe(pack, raw) {
  const shape = checkShape(raw);
  if (shape.length) return shape.map(problem);
  const recipe = raw;
  const statics = [...checkBlocks(pack, recipe), ...svgColourProblems(pack, recipe)];
  if (statics.length) return statics.map(problem);
  const examples = Object.fromEntries(STAGES.map((st) => [st, exampleFacts(pack, st)]));
  const base = {
    inputs: placeholderInputs(pack),
    defaultInputs: placeholderInputs(pack, { optional: false }),
    filledPacks: placeholderPacks(pack),
    examples
  };
  return [...new Set(MODES.flatMap((m) => dryRun(pack, recipe, m, base)))].map(problem);
}

export {
  placeholderCount,
  placeholderInputs,
  exampleFacts,
  checkRecipe
};
