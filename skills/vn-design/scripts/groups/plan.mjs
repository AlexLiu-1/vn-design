import {
  exampleFacts,
  placeholderCount,
  placeholderInputs
} from "../chunks/recipe-check.mjs";
import "../chunks/verify-expect.mjs";
import {
  packAt,
  readFacts,
  readInputsFile
} from "../chunks/flows.mjs";
import {
  buildSequence
} from "../chunks/sequence-facts.mjs";
import {
  PLACEHOLDER_PAGES,
  blockCallsOf,
  isExplainerPack,
  isSlicingPack,
  isVideoStylePack,
  placeholderFacts,
  simulateFacts
} from "../chunks/recipe-output.mjs";
import "../chunks/svg-files.mjs";
import {
  parseMode
} from "../chunks/sequence-invariants.mjs";
import "../chunks/svg-audit.mjs";
import "../chunks/util-spans.mjs";
import {
  isFileInput,
  isListInput,
  isMediaInput
} from "../chunks/pack-load.mjs";
import {
  themeArg
} from "../chunks/palette-map.mjs";
import "../chunks/svg-root.mjs";
import "../chunks/text-faces.mjs";
import "../chunks/flows-geometry.mjs";
import "../chunks/cli-files.mjs";
import "../chunks/text-chars.mjs";
import {
  isHex
} from "../chunks/util-colour.mjs";
import "../chunks/util-round.mjs";
import {
  parseVnRuntime,
  vnVersionWarning
} from "../chunks/pack-version.mjs";
import {
  isObject
} from "../chunks/pack-types.mjs";
import {
  exists
} from "../chunks/pack-files.mjs";
import {
  platformInfo
} from "../chunks/platform.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/plan/commands.ts
import path2 from "node:path";

// src/plan/plan.ts
import path from "node:path";
var MEDIA_CHECKS = ["aspect", "minPixels", "minSec", "maxSec"];
var PRODUCTION_STAGES = ["setup", "rough", "style", "export"];
var CONDITIONAL_BEAT_STEPS = 2;
var CAPABILITY_WARNING = "VN capability check skipped: no capability list for this VN version is bundled; run doctor and compare with get_workspace.";
function constraintsOf(input) {
  return isObject(input.constraints) ? input.constraints : {};
}
var CROPPING_BLOCKS = /* @__PURE__ */ new Set(["grid_cells", "overlay_cells", "replace_cells"]);
function cropsPhotos(pack) {
  const stages = Object.values(pack.build?.stages ?? {});
  return stages.some((s) => blockCallsOf(s.blocks).some((b) => CROPPING_BLOCKS.has(b.block)));
}
function pathShapeProblem(p) {
  const slashes = p.replace(/\//g, "\\");
  if (slashes.startsWith("\\\\") && !/^\\\\\?\\[A-Za-z]:\\/.test(slashes)) {
    return "network or device path (VN on Windows refuses it: copy the file to a local drive)";
  }
  const drive = slashes.replace(/^\\\\\?\\/, "");
  if (/^[A-Za-z]:/.test(drive) && drive.slice(2).includes(":")) {
    return "alternate data stream in the file name (VN on Windows refuses it)";
  }
  return null;
}
async function checkInput(input, raw, crops) {
  const problems = [];
  const checks = [];
  const c = constraintsOf(input);
  const optional = input.optional === true;
  if (raw === void 0 || raw === "" || Array.isArray(raw) && raw.length === 0) {
    if (!optional) problems.push(`${input.id}: required`);
    return { problems, checks };
  }
  const list = isListInput(input);
  if (list && !Array.isArray(raw)) return { problems: [`${input.id}: expected a list`], checks };
  if (!list && Array.isArray(raw)) return { problems: [`${input.id}: expected one value, got a list`], checks };
  const values = Array.isArray(raw) ? raw : [raw];
  if (list) {
    if (typeof c.minCount === "number" && values.length < c.minCount) {
      problems.push(`${input.id}: ${values.length} files, at least ${c.minCount}`);
    }
    if (typeof c.maxCount === "number" && values.length > c.maxCount) {
      problems.push(`${input.id}: ${values.length} files, at most ${c.maxCount}`);
    }
  }
  if (isFileInput(input)) {
    for (const v of new Set(values)) {
      const shape = pathShapeProblem(v);
      if (shape) {
        problems.push(`${input.id}: ${shape}: ${v}`);
        continue;
      }
      if (!await exists(v)) problems.push(`${input.id}: file not found: ${v}`);
      const ext = path.extname(v).slice(1).toLowerCase();
      if (Array.isArray(c.formats) && !c.formats.includes(ext)) {
        problems.push(`${input.id}: format ${ext} is not one of ${c.formats.join(", ")}`);
      }
    }
    const media = isMediaInput(input) ? MEDIA_CHECKS.filter((k) => c[k] !== void 0).map((k) => `${k} ${String(c[k])}`) : [];
    if (input.type === "image" && crops) {
      media.push("rotation 0 (a turned phone photo cannot be cropped: ask for an upright copy)");
    }
    if (media.length) checks.push(`${input.id}: run inspect_media and check ${media.join(", ")}`);
  } else {
    const each = Array.isArray(c.maxCharsEach) ? c.maxCharsEach : [];
    values.forEach((v, i) => {
      const at = list ? `${input.id}[${i}]` : input.id;
      if (input.type === "colour" && !isHex(v, true)) problems.push(`${at}: not a colour (#RRGGBB): ${String(v)}`);
      const chars = [...String(v)].length;
      const max = typeof each[i] === "number" ? each[i] : c.maxChars;
      if (typeof max === "number" && chars > max) problems.push(`${at}: ${chars} characters, at most ${max}`);
      if (typeof c.minChars === "number" && chars < c.minChars)
        problems.push(`${at}: ${chars} characters, at least ${c.minChars}`);
    });
  }
  return { problems, checks };
}
async function planProduction(opts) {
  const { pack, inputs } = opts;
  const mode = opts.mode ?? "per-clip";
  const scriptDriven = !pack.build && !pack.buildInvalid;
  const slicing = !scriptDriven && isSlicingPack(pack);
  const explainer = !scriptDriven && isExplainerPack(pack);
  const video = !scriptDriven && isVideoStylePack(pack);
  const declaredMax = pack.build?.params.max_clips;
  const maxClips = Number.isInteger(declaredMax) && declaredMax >= 1 ? declaredMax : void 0;
  const clipCount = opts.clips ?? maxClips ?? 2;
  const unusedInputs = scriptDriven ? (opts.unused ?? []).filter((id) => pack.inputs.some((i) => i.id === id)) : [];
  const inputProblems = [];
  const agentChecks = [];
  const usable = { ...inputs };
  const crops = cropsPhotos(pack);
  for (const input of pack.inputs) {
    if (unusedInputs.includes(input.id)) continue;
    const r = await checkInput(input, inputs[input.id], crops);
    inputProblems.push(...r.problems);
    agentChecks.push(...r.checks);
    if (r.problems.length) delete usable[input.id];
  }
  const warnings = [CAPABILITY_WARNING];
  const versionWarning = opts.vn ? vnVersionWarning(pack.vn.min_version, opts.vn) : null;
  if (versionWarning) warnings.push(versionWarning);
  const longestList = Math.max(0, ...Object.values(usable).map((v) => Array.isArray(v) ? v.length : 0));
  const assumedPages = Math.max(PLACEHOLDER_PAGES, longestList);
  if (explainer) {
    warnings.push(
      `pages: the number of pages is not known yet (it comes from explain pages); the step counts assume ${assumedPages} pages and one picture or card for each`
    );
  }
  for (const id of opts.unused ?? []) {
    if (!pack.inputs.some((i) => i.id === id)) warnings.push(`${id}: not an input of this pack`);
    else if (!scriptDriven) {
      warnings.push(`${id}: null is only for a pack that its own engine builds; it is treated as not given`);
    }
  }
  if (pack.buildInvalid) inputProblems.push(`pack ${pack.name} has an invalid build block (run pack check)`);
  for (const input of pack.inputs) {
    if (isListInput(input) && !input.optional && usable[input.id] === void 0 && inputs[input.id] === void 0) {
      const noun = isFileInput(input) ? "files" : "values";
      warnings.push(`${input.id}: no ${noun} given yet, step counts assume ${placeholderCount(input)} ${noun}`);
    }
  }
  const stages = [];
  const quoteSteps = [];
  const uploadSteps = [];
  const proUses = /* @__PURE__ */ new Set();
  let readsBeats = false;
  const vn = isObject(pack.vn) ? pack.vn : {};
  const declared = { credits: declaredSteps(vn.credit_steps), uploads: declaredSteps(vn.uploads_user_media) };
  if (!scriptDriven) {
    const { projectId: _project, revision: _revision, items: _items, ...given } = opts.facts ?? {};
    let facts = {
      ...placeholderFacts({ slicing, mode, clips: clipCount, explainer, video, pages: assumedPages }),
      ...given
    };
    for (const stage of PRODUCTION_STAGES) {
      try {
        facts = { ...exampleFacts(pack, stage), ...facts };
        const seq = buildSequence({
          pack,
          inputs: { ...placeholderInputs(pack, { optional: false }), ...usable },
          facts,
          stage,
          mode
        });
        facts = simulateFacts(seq.steps, facts);
        const tools = {};
        for (const s of seq.steps) {
          tools[s.tool] = (tools[s.tool] ?? 0) + 1;
          if (s.tool === "analyze_music") readsBeats = true;
          if (s.quote) quoteSteps.push(`${stage}: ${s.tool}`);
          if (s.upload) uploadSteps.push(`${stage}: ${s.tool}`);
          if (s.tool === "set_mask" && s.args.shape === "custom")
            proUses.add(`${stage}: set_mask with the custom shape`);
        }
        stages.push({
          stage,
          steps: seq.steps.length,
          tools,
          checkpoint: seq.steps.find((s) => s.checkpoint)?.checkpoint ?? null
        });
      } catch (e) {
        if (!(e instanceof UsageError)) throw e;
        inputProblems.push(`${stage}: ${e.message}`);
      }
    }
    if (readsBeats && inputs.music) {
      uploadSteps.push("setup: detect_beats uploads the user's music (only if VN has no beats for it)");
    }
  }
  for (const use of proUses) warnings.push(`${use} needs VN Pro (a free account gets pro_required)`);
  if (slicing && maxClips === void 0) {
    warnings.push("max_clips is not a whole number of at least 1 in the pack's build params: planning one project");
  }
  const projects = projectsOf(scriptDriven, slicing, maxClips, mode);
  const min = stages.reduce((n, s) => n + s.steps, 0);
  const checkpoints = stages.map((s) => s.checkpoint).filter((c) => c !== null);
  return {
    ok: inputProblems.length === 0,
    pack: pack.name,
    ...pack.theme !== void 0 ? { theme: pack.theme } : {},
    ...pack.palette !== void 0 ? { palette: pack.palette } : {},
    flow: pack.build?.name ?? null,
    scriptDriven,
    declared: scriptDriven ? declared : { credits: [], uploads: [] },
    unusedInputs,
    stages,
    totalSteps: { min, max: min + (readsBeats ? CONDITIONAL_BEAT_STEPS : 0) },
    readCalls: readCalls(pack, inputs, stages.length, checkpoints.length),
    checkpoints,
    quoteSteps,
    uploadSteps,
    // A script-driven pack plans nothing: the pack's own flow creates its project.
    mode,
    clips: slicing && mode === "single-project" ? clipCount : null,
    projects,
    inputProblems,
    agentChecks,
    warnings,
    permissions: {
      tools: [...new Set(stages.flatMap((s) => Object.keys(s.tools)))].sort(),
      // A script-driven pack plans none, so what it declares counts: an agent that reads only this is not told it is free.
      uploads: scriptDriven ? declared.uploads.length > 0 : uploadSteps.length > 0,
      credits: scriptDriven ? declared.credits.length > 0 : quoteSteps.length > 0,
      plugins: [],
      // false when a stage could not be planned: its tools are missing from the list.
      complete: stages.length === PRODUCTION_STAGES.length
    }
  };
}
var LIMIT_HINT = "VN's free plan may limit the number of projects: on project_limit_reached, free some yourself (never delete one without asking) or build with --mode single-project, which puts every clip in one project, exports once and cuts the file";
function projectsOf(scriptDriven, slicing, maxClips, mode) {
  if (scriptDriven) return { min: 0, max: 0, perClip: false, limitHint: null };
  if (!slicing || mode === "single-project") return { min: 1, max: 1, perClip: false, limitHint: null };
  return { min: 1, max: maxClips ?? 1, perClip: true, limitHint: LIMIT_HINT };
}
function readCalls(pack, inputs, stages, stops) {
  const files = pack.inputs.filter(isMediaInput).reduce((n, i) => {
    const given = [inputs[i.id] ?? []].flat().filter((v) => v !== "").length;
    if (given > 0 || i.optional) return n + given;
    return n + (isListInput(i) ? placeholderCount(i) : 1);
  }, 0);
  return stages === 0 ? 0 : files + stops + 2;
}
function declaredSteps(v) {
  return Array.isArray(v) ? v.map((x) => isObject(x) ? JSON.stringify(x) : String(x)) : [];
}
function paletteLines(p) {
  const u = p.palette;
  if (!u) return [];
  return [
    `palette ${u.id} (${u.name}, ${u.mode} background): background ${u.bg}, accent ${u.accent}`,
    ...u.engineArg !== void 0 ? [`give the pack's own script: ${u.engineArg}${u.engineNote ? ` (${u.engineNote})` : ""}`] : [],
    ...u.warnings.map((w) => `palette warning: ${w}`)
  ];
}
function scriptDrivenText(p) {
  const lines = [
    `pack ${p.pack} (script-driven): vn-design does not plan its VN calls; follow the pack's own flow and engine`,
    ...paletteLines(p),
    p.declared.credits.length ? `credits declared by the pack (vn-design does not plan them; quote before any, skip the ones for an input not used): ${p.declared.credits.join("; ")}` : "credits: none declared by the pack",
    p.declared.uploads.length ? `uploads declared by the pack (approving this plan approves these; credit steps are still priced one by one; skip the ones for an input not used): ${p.declared.uploads.join("; ")}` : "uploads: none declared by the pack"
  ];
  if (p.unusedInputs.length) lines.push(`inputs not used in this run: ${p.unusedInputs.join(", ")}`);
  if (p.agentChecks.length) lines.push("check before starting:", ...p.agentChecks.map((c) => `- ${c}`));
  if (p.inputProblems.length) lines.push("input problems:", ...p.inputProblems.map((c) => `- ${c}`));
  lines.push(...p.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}
function planText(p) {
  if (p.scriptDriven) return scriptDrivenText(p);
  const calls = `${p.totalSteps.min}-${p.totalSteps.max} VN calls`;
  const header = p.projects.perClip ? `${calls} for each project, up to ${p.projects.max} projects, one per clip` : p.clips !== null ? `${calls}, one project that holds every clip (${p.clips} clips), exported once and cut into one file per clip` : `${calls}, ${p.projects.min} new project`;
  const lines = [
    `pack ${p.pack} (${p.flow ?? "no flow"})${p.theme ? `, theme ${p.theme}` : ""}: ${header}`,
    ...paletteLines(p),
    ...p.projects.limitHint ? [`projects: ${p.projects.limitHint}`] : [],
    `about ${p.readCalls} more calls to read and check (inspect_media on each file, get_project_changes after each stop, get_workspace, the export check)`,
    ...p.stages.map((s) => `- ${s.stage}: ${s.steps} steps${s.checkpoint ? `, then stop at ${s.checkpoint}` : ""}`),
    `credits: ${p.quoteSteps.length ? p.quoteSteps.join("; ") : "none"}`,
    p.uploadSteps.length ? `uploads (approving this plan approves these; credit steps are still priced one by one): ${p.uploadSteps.join("; ")}` : "uploads: none",
    `VN tools: ${p.permissions.tools.join(", ") || "none"}${p.permissions.complete ? "" : " (incomplete: fix the input problems and plan again)"}`
  ];
  if (p.agentChecks.length) lines.push("check before starting:", ...p.agentChecks.map((c) => `- ${c}`));
  if (p.inputProblems.length) lines.push("input problems:", ...p.inputProblems.map((c) => `- ${c}`));
  lines.push(...p.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}

// src/plan/commands.ts
var plan = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      inputs: { type: "string" },
      mode: { type: "string" },
      clips: { type: "string" },
      variant: { type: "string" },
      theme: { type: "string" },
      palette: { type: "string" },
      facts: { type: "string" },
      "vn-version": { type: "string" },
      platform: { type: "string" }
    },
    1
  );
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const mode = parseMode(values.mode);
  const clips = numberFlag(values, "clips", { positive: true, integer: true });
  if (clips !== void 0 && mode !== "single-project") throw new UsageError("--clips is for --mode single-project");
  const pack = await packAt(positionals[0], io, { variant: values.variant, theme: themeArg(values) });
  const { inputs, unused } = await readInputsFile(path2.resolve(io.cwd, values.inputs), pack);
  const facts = typeof values.facts === "string" ? await readFacts(path2.resolve(io.cwd, values.facts)) : void 0;
  const vnText = typeof values["vn-version"] === "string" ? values["vn-version"] : void 0;
  const platform = typeof values.platform === "string" ? values.platform : void 0;
  if (platform !== void 0 && vnText === void 0) throw new UsageError("--platform goes with --vn-version");
  const vn = vnText === void 0 ? void 0 : parseVnRuntime(vnText, platform, platformInfo(io).os);
  const p = await planProduction({ pack, inputs, unused, mode, clips, facts, vn });
  return { exit: p.ok ? 0 : 1, result: p, text: planText(p) };
};
registerCommand("plan", plan);
