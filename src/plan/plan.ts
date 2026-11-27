import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { buildSequence } from "../flows/index.js";
import { exists } from "../pack/files.js";
import { isMediaInput, type LoadedPack, type PackInput } from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";
import type { Facts, Stage } from "../sequence/types.js";

const MEDIA_CHECKS = ["aspect", "minPixels", "minSec", "maxSec"];
/** Stages of a normal production, in order (replace is only for swapping media later). */
const PRODUCTION_STAGES: Stage[] = ["setup", "rough", "style", "export"];
/** detect_beats plus a second analyze_music when VN has no beats for the music yet. */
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
  checkpoints: string[];
  quoteSteps: string[];
  uploadSteps: string[];
  projectsToCreate: number;
  inputProblems: string[];
  agentChecks: string[];
  warnings: string[];
}

function constraintsOf(input: PackInput): Json {
  return isObject(input.constraints) ? input.constraints : {};
}

async function checkInput(
  input: PackInput,
  value: string | undefined,
): Promise<{ problems: string[]; checks: string[] }> {
  const problems: string[] = [];
  const checks: string[] = [];
  const c = constraintsOf(input);
  const optional = input.optional === true;
  if (!value) {
    if (!optional) problems.push(`${input.id}: required`);
    return { problems, checks };
  }
  if (isMediaInput(input)) {
    if (!(await exists(value))) problems.push(`${input.id}: file not found: ${value}`);
    const ext = path.extname(value).slice(1).toLowerCase();
    if (Array.isArray(c.formats) && !c.formats.includes(ext)) {
      problems.push(`${input.id}: format ${ext} is not one of ${c.formats.join(", ")}`);
    }
    const media = MEDIA_CHECKS.filter((k) => c[k] !== undefined).map((k) => `${k} ${String(c[k])}`);
    if (input.type === "image") {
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

/** Facts that let every stage be generated before anything exists in VN, to count steps. */
function placeholderFacts(pack: LoadedPack, inputs: Record<string, string>): Facts {
  const p = pack.build?.params ?? {};
  const cells = Number(p.rows ?? 0) * Number(p.cols ?? 0);
  return {
    projectId: "planned",
    image: { path: inputs.main_image ?? "planned.png", width: 1080, height: 1920 },
    music: { beatSource: "interval" },
    items: {
      background: ["planned"],
      music: ["planned"],
      grid: Array.from({ length: cells }, (_, i) => `planned-${i}`),
    },
  };
}

/** Everything the user should know before a production starts: steps, stops, costs, uploads and input problems. */
export async function planProduction(opts: { pack: LoadedPack; inputs: Record<string, string> }): Promise<Plan> {
  const { pack, inputs } = opts;
  const inputProblems: string[] = [];
  const agentChecks: string[] = [];
  for (const input of pack.inputs) {
    const r = await checkInput(input, inputs[input.id]);
    inputProblems.push(...r.problems);
    agentChecks.push(...r.checks);
  }

  const stages: StagePlan[] = [];
  const quoteSteps: string[] = [];
  const uploadSteps: string[] = [];
  if (!pack.build) inputProblems.push(`pack ${pack.name} has no build block`);
  else {
    const facts = placeholderFacts(pack, inputs);
    for (const stage of PRODUCTION_STAGES) {
      try {
        const seq = buildSequence({
          pack,
          inputs: { title: "planned", main_image: "planned.png", ...inputs },
          facts,
          stage,
        });
        const tools: Record<string, number> = {};
        for (const s of seq.steps) {
          tools[s.tool] = (tools[s.tool] ?? 0) + 1;
          if (s.quote) quoteSteps.push(`${stage}: ${s.tool}`);
          if (s.upload) uploadSteps.push(`${stage}: ${s.tool}`);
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
    const libraryMusic = typeof pack.presets.music?.id === "string" && pack.presets.music.id !== "";
    if (!libraryMusic && inputs.music) {
      uploadSteps.push("setup: detect_beats uploads the user's music (only if VN has no beats for it; ask first)");
    }
  }

  const min = stages.reduce((n, s) => n + s.steps, 0);
  return {
    ok: inputProblems.length === 0,
    pack: pack.name,
    flow: pack.build?.flow ?? null,
    stages,
    totalSteps: { min, max: min + CONDITIONAL_BEAT_STEPS },
    checkpoints: stages.map((s) => s.checkpoint).filter((c): c is string => c !== null),
    quoteSteps,
    uploadSteps,
    projectsToCreate: 1,
    inputProblems,
    agentChecks,
    warnings: [CAPABILITY_WARNING],
  };
}

/** Text rendering of a plan for people. */
export function planText(p: Plan): string {
  const lines = [
    `pack ${p.pack} (${p.flow ?? "no flow"}): ${p.totalSteps.min}-${p.totalSteps.max} VN calls, ${p.projectsToCreate} new project`,
    ...p.stages.map((s) => `- ${s.stage}: ${s.steps} steps${s.checkpoint ? `, then stop at ${s.checkpoint}` : ""}`),
    `credits: ${p.quoteSteps.length ? p.quoteSteps.join("; ") : "none"}`,
    `uploads: ${p.uploadSteps.length ? p.uploadSteps.join("; ") : "none"}`,
  ];
  if (p.agentChecks.length) lines.push("check before starting:", ...p.agentChecks.map((c) => `- ${c}`));
  if (p.inputProblems.length) lines.push("input problems:", ...p.inputProblems.map((c) => `- ${c}`));
  lines.push(...p.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}
