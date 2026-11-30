import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { buildSequence } from "../flows/index.js";
import { exists } from "../pack/files.js";
import {
  type Inputs,
  type InputValue,
  isListInput,
  isMediaInput,
  type LoadedPack,
  type PackInput,
} from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";
import { placeholderCount, placeholderInputs } from "../recipe/check.js";
import { placeholderFacts, simulateFacts } from "../recipe/engine.js";
import type { Stage } from "../sequence/types.js";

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
  stages: StagePlan[];
  totalSteps: { min: number; max: number };
  /** Calls beyond the sequence steps: inspecting the files, reading changes after each stop, checking the export. */
  readCalls: number;
  checkpoints: string[];
  quoteSteps: string[];
  uploadSteps: string[];
  projectsToCreate: number;
  inputProblems: string[];
  agentChecks: string[];
  warnings: string[];
  /** What this pack will make the agent do in VN; shown to the user before starting (design 5.6). */
  permissions: { tools: string[]; uploads: boolean; credits: boolean; plugins: string[]; complete: boolean };
}

function constraintsOf(input: PackInput): Json {
  return isObject(input.constraints) ? input.constraints : {};
}

/** Blocks that crop a photo to fit the canvas: only then does a turned photo matter. */
const CROPPING_BLOCKS = new Set(["grid_cells", "overlay_cells", "replace_cells"]);

function cropsPhotos(pack: LoadedPack): boolean {
  const stages = Object.values(pack.build?.stages ?? {});
  return stages.some((s) => s.blocks.some((b) => CROPPING_BLOCKS.has(b.block)));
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
  const value = values[0] as string;
  if (isMediaInput(input)) {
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
    const media = MEDIA_CHECKS.filter((k) => c[k] !== undefined).map((k) => `${k} ${String(c[k])}`);
    if (input.type === "image" && crops) {
      media.push("rotation 0 (a turned phone photo cannot be cropped: ask for an upright copy)");
    }
    if (media.length) checks.push(`${input.id}: run inspect_media and check ${media.join(", ")}`);
  } else {
    const chars = [...value].length;
    if (typeof c.maxChars === "number" && chars > c.maxChars)
      problems.push(`${input.id}: ${chars} characters, at most ${c.maxChars}`);
    if (typeof c.minChars === "number" && chars < c.minChars)
      problems.push(`${input.id}: ${chars} characters, at least ${c.minChars}`);
  }
  return { problems, checks };
}

/** Everything the user should know before a production starts: steps, stops, costs, uploads and input problems. */
export async function planProduction(opts: { pack: LoadedPack; inputs: Inputs }): Promise<Plan> {
  const { pack, inputs } = opts;
  const inputProblems: string[] = [];
  const agentChecks: string[] = [];
  // The dry run below uses placeholders for inputs that already have a problem, so it is reported once.
  const usable: Inputs = { ...inputs };
  const crops = cropsPhotos(pack);
  for (const input of pack.inputs) {
    const r = await checkInput(input, inputs[input.id], crops);
    inputProblems.push(...r.problems);
    agentChecks.push(...r.checks);
    if (r.problems.length) delete usable[input.id];
  }

  // A list input without files makes the dry run use placeholders, so the step counts are only an estimate.
  const warnings = [CAPABILITY_WARNING];
  for (const input of pack.inputs) {
    if (isListInput(input) && !input.optional && usable[input.id] === undefined && inputs[input.id] === undefined) {
      const noun = isMediaInput(input) ? "files" : "values";
      warnings.push(`${input.id}: no ${noun} given yet, step counts assume ${placeholderCount(input)} ${noun}`);
    }
  }

  const stages: StagePlan[] = [];
  const quoteSteps: string[] = [];
  const uploadSteps: string[] = [];
  // Steps that use a VN Pro feature: a free account is refused (pro_required).
  const proUses = new Set<string>();
  let readsBeats = false;
  if (!pack.build) inputProblems.push(`pack ${pack.name} has no build block`);
  else {
    let facts = placeholderFacts();
    for (const stage of PRODUCTION_STAGES) {
      try {
        const seq = buildSequence({
          pack,
          inputs: { ...placeholderInputs(pack, { optional: false }), ...usable },
          facts,
          stage,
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
  const min = stages.reduce((n, s) => n + s.steps, 0);
  const checkpoints = stages.map((s) => s.checkpoint).filter((c): c is string => c !== null);
  return {
    ok: inputProblems.length === 0,
    pack: pack.name,
    flow: pack.build?.name ?? null,
    stages,
    totalSteps: { min, max: min + (readsBeats ? CONDITIONAL_BEAT_STEPS : 0) },
    readCalls: readCalls(pack, inputs, stages.length, checkpoints.length),
    checkpoints,
    quoteSteps,
    uploadSteps,
    projectsToCreate: 1,
    inputProblems,
    agentChecks,
    warnings,
    permissions: {
      tools: [...new Set(stages.flatMap((s) => Object.keys(s.tools)))].sort(),
      uploads: uploadSteps.length > 0,
      credits: quoteSteps.length > 0,
      plugins: [],
      // false when a stage could not be planned: its tools are missing from the list.
      complete: stages.length === PRODUCTION_STAGES.length,
    },
  };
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

/** Text rendering of a plan for people. */
export function planText(p: Plan): string {
  const lines = [
    `pack ${p.pack} (${p.flow ?? "no flow"}): ${p.totalSteps.min}-${p.totalSteps.max} VN calls, ${p.projectsToCreate} new project`,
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
