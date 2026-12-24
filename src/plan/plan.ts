import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { buildSequence } from "../flows/index.js";
import { exists } from "../pack/files.js";
import {
  type Inputs,
  type InputValue,
  isFileInput,
  isListInput,
  isMediaInput,
  type LoadedPack,
  type PackInput,
} from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";
import { type VnRuntime, vnVersionWarning } from "../pack/version.js";
import type { PaletteUse } from "../palette/pack.js";
import { exampleFacts, placeholderCount, placeholderInputs } from "../recipe/check.js";
import {
  blockCallsOf,
  isExplainerPack,
  isSlicingPack,
  isVideoStylePack,
  PLACEHOLDER_PAGES,
  placeholderFacts,
  simulateFacts,
} from "../recipe/engine.js";
import type { Facts, Mode, Stage } from "../sequence/types.js";
import { isHex } from "../util/colour.js";

const MEDIA_CHECKS = ["aspect", "minPixels", "minSec", "maxSec"];
/** Stages of a normal production, in order (replace is only for swapping media later). */
const PRODUCTION_STAGES: Stage[] = ["setup", "rough", "style", "export"];
/** detect_beats plus following its job with get_job, when VN has no beats for the music yet. */
const CONDITIONAL_BEAT_STEPS = 2;
const CAPABILITY_WARNING =
  "VN capability check skipped: no capability list for this VN version is bundled; run doctor and compare with get_workspace.";

export interface StagePlan {
  stage: Stage;
  steps: number;
  tools: Record<string, number>;
  checkpoint: string | null;
}

export interface Plan {
  ok: boolean;
  pack: string;
  flow: string | null;
  /** The colour theme the pack was loaded with (tokens/themes/<id>.json), if any. */
  theme?: string;
  /** The palette (`--palette`) the theme comes from: its mode, contrast warnings, and for a pack with its own script the argument to give it. */
  palette?: PaletteUse;
  stages: StagePlan[];
  totalSteps: { min: number; max: number };
  /** Calls beyond the sequence steps: inspecting the files, reading changes after each stop, checking the export. */
  readCalls: number;
  checkpoints: string[];
  quoteSteps: string[];
  uploadSteps: string[];
  /** per-clip (a project for each clip, the default) or single-project (every clip in one project, cut after one export). */
  mode: Mode;
  /** In single-project mode: how many clips the plan assumed. */
  clips: number | null;
  /**
   * How many projects the production makes: one, or for a slicing pack one per clip (up to the pack's max_clips);
   * limitHint says what to do when VN refuses another project.
   */
  projects: { min: number; max: number; perClip: boolean; limitHint: string | null };
  inputProblems: string[];
  agentChecks: string[];
  warnings: string[];
  /** The pack has no build recipe: its own engine decides the VN calls, so vn-design plans none of them. */
  scriptDriven: boolean;
  /** For a script-driven pack: the credit and upload steps its manifest declares (vn-design plans none). */
  declared: { credits: string[]; uploads: string[] };
  /** Inputs the user does not use in this run (null in inputs.json), only for a script-driven pack. */
  unusedInputs: string[];
  /** What this pack will make the agent do in VN; shown to the user before starting. */
  permissions: { tools: string[]; uploads: boolean; credits: boolean; plugins: string[]; complete: boolean };
}

function constraintsOf(input: PackInput): Json {
  return isObject(input.constraints) ? input.constraints : {};
}

/** Blocks that crop a photo to fit the canvas: only then does a turned photo matter. */
const CROPPING_BLOCKS = new Set(["grid_cells", "overlay_cells", "replace_cells"]);

function cropsPhotos(pack: LoadedPack): boolean {
  const stages = Object.values(pack.build?.stages ?? {});
  return stages.some((s) => blockCallsOf(s.blocks).some((b) => CROPPING_BLOCKS.has(b.block)));
}

/**
 * A file path VN on Windows refuses (it would let a network share ask for the user's login):
 * a network (UNC) or device path, or an alternate data stream after the drive letter. `\\?\C:\...` is fine.
 */
function pathShapeProblem(p: string): string | null {
  const slashes = p.replace(/\//g, "\\");
  if (slashes.startsWith("\\\\") && !/^\\\\\?\\[A-Za-z]:\\/.test(slashes)) {
    return "network or device path (VN on Windows refuses it: copy the file to a local drive)";
  }
  // `\\?\C:\...` is a drive path in the long form: look for the stream colon after the prefix.
  const drive = slashes.replace(/^\\\\\?\\/, "");
  if (/^[A-Za-z]:/.test(drive) && drive.slice(2).includes(":")) {
    return "alternate data stream in the file name (VN on Windows refuses it)";
  }
  return null;
}

async function checkInput(
  input: PackInput,
  raw: InputValue | undefined,
  crops: boolean,
): Promise<{ problems: string[]; checks: string[] }> {
  const problems: string[] = [];
  const checks: string[] = [];
  const c = constraintsOf(input);
  const optional = input.optional === true;
  if (raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0)) {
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
        // Not even looked at: touching a network path would send the user's login to that host.
        problems.push(`${input.id}: ${shape}: ${v}`);
        continue;
      }
      if (!(await exists(v))) problems.push(`${input.id}: file not found: ${v}`);
      const ext = path.extname(v).slice(1).toLowerCase();
      if (Array.isArray(c.formats) && !c.formats.includes(ext)) {
        problems.push(`${input.id}: format ${ext} is not one of ${c.formats.join(", ")}`);
      }
    }
    const media = isMediaInput(input)
      ? MEDIA_CHECKS.filter((k) => c[k] !== undefined).map((k) => `${k} ${String(c[k])}`)
      : [];
    if (input.type === "image" && crops) {
      media.push("rotation 0 (a turned phone photo cannot be cropped: ask for an upright copy)");
    }
    if (media.length) checks.push(`${input.id}: run inspect_media and check ${media.join(", ")}`);
  } else {
    // every entry of a list of words is checked, against its own limit (maxCharsEach) or the input's (maxChars)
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

/** Everything the user should know before a production starts: steps, stops, costs, uploads and input problems. */
export async function planProduction(opts: {
  pack: LoadedPack;
  inputs: Inputs;
  unused?: string[];
  /** per-clip when not given. */
  mode?: Mode;
  /** For single-project mode: how many clips; the pack's max_clips when not given. */
  clips?: number | undefined;
  /**
   * Facts the user already has (a `timeline`, `callouts`, `pages`): they replace the dry run's placeholders. The project,
   * its revision and the item ids are left out: a plan is made before there is a project, and simulates them itself.
   */
  facts?: Facts | undefined;
  /** The VN the production runs on (from get_workspace): a version older than the pack's vn.min_version is warned about. */
  vn?: VnRuntime | undefined;
}): Promise<Plan> {
  const { pack, inputs } = opts;
  const mode = opts.mode ?? "per-clip";
  const scriptDriven = !pack.build && !pack.buildInvalid;
  const slicing = !scriptDriven && isSlicingPack(pack);
  const explainer = !scriptDriven && isExplainerPack(pack);
  const video = !scriptDriven && isVideoStylePack(pack);
  const declaredMax = pack.build?.params.max_clips;
  // The most clips a slicing pack makes, when its build params say so (a whole number of at least 1).
  const maxClips = Number.isInteger(declaredMax) && (declaredMax as number) >= 1 ? (declaredMax as number) : undefined;
  // Single-project mode: how many clips the dry run holds (the caller's number, else the pack's most, else two).
  const clipCount = opts.clips ?? maxClips ?? 2;
  // An input the user brings their own material for (null in inputs.json). Only a pack whose own engine builds the
  // video can do without one: a recipe needs every input it declares.
  const unusedInputs = scriptDriven ? (opts.unused ?? []).filter((id) => pack.inputs.some((i) => i.id === id)) : [];
  const inputProblems: string[] = [];
  const agentChecks: string[] = [];
  // The dry run below uses placeholders for inputs that already have a problem, so it is reported once.
  const usable: Inputs = { ...inputs };
  const crops = cropsPhotos(pack);
  for (const input of pack.inputs) {
    if (unusedInputs.includes(input.id)) continue;
    const r = await checkInput(input, inputs[input.id], crops);
    inputProblems.push(...r.problems);
    agentChecks.push(...r.checks);
    if (r.problems.length) delete usable[input.id];
  }

  // A list input without files makes the dry run use placeholders, so the step counts are only an estimate.
  const warnings = [CAPABILITY_WARNING];
  const versionWarning = opts.vn ? vnVersionWarning(pack.vn.min_version, opts.vn) : null;
  if (versionWarning) warnings.push(versionWarning);
  // The pages are not known before explain pages: the dry run assumes the pack's usual three, or as many as the longest
  // list of files given (a picture for each page), so that the files are not counted against too few pages.
  const longestList = Math.max(0, ...Object.values(usable).map((v) => (Array.isArray(v) ? v.length : 0)));
  const assumedPages = Math.max(PLACEHOLDER_PAGES, longestList);
  if (explainer) {
    warnings.push(
      `pages: the number of pages is not known yet (it comes from explain pages); the step counts assume ${assumedPages} pages and one picture or card for each`,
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
    if (isListInput(input) && !input.optional && usable[input.id] === undefined && inputs[input.id] === undefined) {
      const noun = isFileInput(input) ? "files" : "values";
      warnings.push(`${input.id}: no ${noun} given yet, step counts assume ${placeholderCount(input)} ${noun}`);
    }
  }

  const stages: StagePlan[] = [];
  const quoteSteps: string[] = [];
  const uploadSteps: string[] = [];
  // Steps that use a VN Pro feature: a free account is refused (pro_required).
  const proUses = new Set<string>();
  let readsBeats = false;
  const vn = isObject(pack.vn) ? pack.vn : {};
  const declared = { credits: declaredSteps(vn.credit_steps), uploads: declaredSteps(vn.uploads_user_media) };
  if (!scriptDriven) {
    const { projectId: _project, revision: _revision, items: _items, ...given } = opts.facts ?? {};
    let facts: Facts = {
      ...placeholderFacts({ slicing, mode, clips: clipCount, explainer, video, pages: assumedPages }),
      ...given,
    };
    for (const stage of PRODUCTION_STAGES) {
      try {
        // what the user's facts leave out, the example's facts of the stage give
        facts = { ...exampleFacts(pack, stage), ...facts };
        const seq = buildSequence({
          pack,
          inputs: { ...placeholderInputs(pack, { optional: false }), ...usable },
          facts,
          stage,
          mode,
        });
        facts = simulateFacts(seq.steps, facts);
        const tools: Record<string, number> = {};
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
          checkpoint: seq.steps.find((s) => s.checkpoint)?.checkpoint ?? null,
        });
      } catch (e) {
        if (!(e instanceof UsageError)) throw e;
        inputProblems.push(`${stage}: ${e.message}`);
      }
    }
    // The user's own music wins over a library track (the music block), so it is uploaded whenever it is given.
    if (readsBeats && inputs.music) {
      uploadSteps.push("setup: detect_beats uploads the user's music (only if VN has no beats for it)");
    }
  }

  for (const use of proUses) warnings.push(`${use} needs VN Pro (a free account gets pro_required)`);
  if (slicing && maxClips === undefined) {
    warnings.push("max_clips is not a whole number of at least 1 in the pack's build params: planning one project");
  }
  const projects = projectsOf(scriptDriven, slicing, maxClips, mode);
  const min = stages.reduce((n, s) => n + s.steps, 0);
  const checkpoints = stages.map((s) => s.checkpoint).filter((c): c is string => c !== null);
  return {
    ok: inputProblems.length === 0,
    pack: pack.name,
    ...(pack.theme !== undefined ? { theme: pack.theme } : {}),
    ...(pack.palette !== undefined ? { palette: pack.palette } : {}),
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
      complete: stages.length === PRODUCTION_STAGES.length,
    },
  };
}

const LIMIT_HINT =
  "VN's free plan may limit the number of projects: on project_limit_reached, free some yourself (never delete one without asking) or build with --mode single-project, which puts every clip in one project, exports once and cuts the file";

function projectsOf(
  scriptDriven: boolean,
  slicing: boolean,
  maxClips: number | undefined,
  mode: Mode,
): Plan["projects"] {
  // A script-driven pack plans nothing: the pack's own flow creates its projects.
  if (scriptDriven) return { min: 0, max: 0, perClip: false, limitHint: null };
  // One project for all clips: nothing left to limit.
  if (!slicing || mode === "single-project") return { min: 1, max: 1, perClip: false, limitHint: null };
  return { min: 1, max: maxClips ?? 1, perClip: true, limitHint: LIMIT_HINT };
}

/** Calls the agent makes besides the sequence steps: get_workspace, inspect_media per file, get_project_changes per stop, the export check. */
function readCalls(pack: LoadedPack, inputs: Inputs, stages: number, stops: number): number {
  // A required file not given yet will still be inspected: count the placeholders the dry run uses for it.
  const files = pack.inputs.filter(isMediaInput).reduce((n, i) => {
    const given = [inputs[i.id] ?? []].flat().filter((v) => v !== "").length;
    if (given > 0 || i.optional) return n + given;
    return n + (isListInput(i) ? placeholderCount(i) : 1);
  }, 0);
  return stages === 0 ? 0 : files + stops + 2;
}

/** The steps a manifest declares (credit_steps, uploads_user_media), as text. */
function declaredSteps(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => (isObject(x) ? JSON.stringify(x) : String(x))) : [];
}

/** Text rendering of a plan for a pack whose own engine builds the video. */
/** The lines about the palette of a plan, if it has one. */
function paletteLines(p: Plan): string[] {
  const u = p.palette;
  if (!u) return [];
  return [
    `palette ${u.id} (${u.name}, ${u.mode} background): background ${u.bg}, accent ${u.accent}`,
    ...(u.engineArg !== undefined
      ? [`give the pack's own script: ${u.engineArg}${u.engineNote ? ` (${u.engineNote})` : ""}`]
      : []),
    ...u.warnings.map((w) => `palette warning: ${w}`),
  ];
}

function scriptDrivenText(p: Plan): string {
  const lines = [
    `pack ${p.pack} (script-driven): vn-design does not plan its VN calls; follow the pack's own flow and engine`,
    ...paletteLines(p),
    p.declared.credits.length
      ? `credits declared by the pack (vn-design does not plan them; quote before any, skip the ones for an input not used): ${p.declared.credits.join("; ")}`
      : "credits: none declared by the pack",
    p.declared.uploads.length
      ? `uploads declared by the pack (approving this plan approves these; credit steps are still priced one by one; skip the ones for an input not used): ${p.declared.uploads.join("; ")}`
      : "uploads: none declared by the pack",
  ];
  if (p.unusedInputs.length) lines.push(`inputs not used in this run: ${p.unusedInputs.join(", ")}`);
  if (p.agentChecks.length) lines.push("check before starting:", ...p.agentChecks.map((c) => `- ${c}`));
  if (p.inputProblems.length) lines.push("input problems:", ...p.inputProblems.map((c) => `- ${c}`));
  lines.push(...p.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}

/** Text rendering of a plan for people. */
export function planText(p: Plan): string {
  if (p.scriptDriven) return scriptDrivenText(p);
  const calls = `${p.totalSteps.min}-${p.totalSteps.max} VN calls`;
  const header = p.projects.perClip
    ? `${calls} for each project, up to ${p.projects.max} projects, one per clip`
    : p.clips !== null
      ? `${calls}, one project that holds every clip (${p.clips} clips), exported once and cut into one file per clip`
      : `${calls}, ${p.projects.min} new project`;
  const lines = [
    `pack ${p.pack} (${p.flow ?? "no flow"})${p.theme ? `, theme ${p.theme}` : ""}: ${header}`,
    ...paletteLines(p),
    ...(p.projects.limitHint ? [`projects: ${p.projects.limitHint}`] : []),
    `about ${p.readCalls} more calls to read and check (inspect_media on each file, get_project_changes after each stop, get_workspace, the export check)`,
    ...p.stages.map((s) => `- ${s.stage}: ${s.steps} steps${s.checkpoint ? `, then stop at ${s.checkpoint}` : ""}`),
    `credits: ${p.quoteSteps.length ? p.quoteSteps.join("; ") : "none"}`,
    p.uploadSteps.length
      ? `uploads (approving this plan approves these; credit steps are still priced one by one): ${p.uploadSteps.join("; ")}`
      : "uploads: none",
    `VN tools: ${p.permissions.tools.join(", ") || "none"}${p.permissions.complete ? "" : " (incomplete: fix the input problems and plan again)"}`,
  ];
  if (p.agentChecks.length) lines.push("check before starting:", ...p.agentChecks.map((c) => `- ${c}`));
  if (p.inputProblems.length) lines.push("input problems:", ...p.inputProblems.map((c) => `- ${c}`));
  lines.push(...p.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}
