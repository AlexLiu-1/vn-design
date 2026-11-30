import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { runDoctor } from "../doctor/doctor.js";
import { packAt } from "../flows/commands.js";
import { readJson } from "../pack/files.js";
import type { LoadedPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import { resolveValue } from "../recipe/refs.js";
import { type ExportExpectation, type ExportSpec, verifyExport } from "./export.js";

/** What the export should be, from the recipe's expect block (values may refer to its params). */
/** A ratio such as 9:16 or 1.85:1. */
const RATIO = /^\d+(\.\d+)?:\d+(\.\d+)?$/;

export function expectations(pack: LoadedPack): ExportExpectation {
  const recipe = pack.build;
  if (!recipe?.expect) throw new UsageError(`pack ${pack.name} has no build.expect`);
  const refs = {
    params: recipe.params,
    inputs: {},
    inputIds: new Set<string>(),
    facts: {},
    vars: new Map<string, unknown>(),
    tokens: pack.tokens,
    presets: pack.presets,
  };
  const e = resolveValue(recipe.expect, refs, "build.expect") as Record<string, unknown>;
  // The duration is always checked; the aspect and the resolution only when the pack states them (else VN chooses).
  if (typeof e.duration_sec !== "number") throw new UsageError("build.expect.duration_sec: must be a number");
  if (e.aspect !== undefined && (typeof e.aspect !== "string" || !(e.aspect === "original" || RATIO.test(e.aspect)))) {
    throw new UsageError("build.expect.aspect: must be original or a ratio like 9:16");
  }
  if (e.resolution !== undefined && typeof e.resolution !== "number") {
    throw new UsageError("build.expect.resolution: must be a number");
  }
  return {
    durationSec: e.duration_sec,
    ...(e.aspect !== undefined ? { aspect: e.aspect } : {}),
    ...(e.resolution !== undefined ? { resolution: e.resolution } : {}),
    checklistIds: pack.checklist.map((c) => c.id),
  };
}

const verify: Command = async (args, io) => {
  const { values } = parseCommandArgs(args, { spec: { type: "string" }, pack: { type: "string" } }, 0);
  if (typeof values.spec !== "string" || typeof values.pack !== "string") {
    throw new UsageError("--spec <file> and --pack <pack> are required");
  }
  const specFile = path.resolve(io.cwd, values.spec);
  const spec = await readJson(specFile);
  const num = (k: string) => isObject(spec) && typeof spec[k] === "number" && Number.isFinite(spec[k]);
  if (!isObject(spec) || !["durationSec", "width", "height", "fps"].every(num) || typeof spec.hasAudio !== "boolean") {
    throw new UsageError("spec needs durationSec, width, height, fps (numbers) and hasAudio (true or false)");
  }
  const pack = await packAt(values.pack, io);
  const expect = expectations(pack);
  const r = verifyExport({ spec: spec as unknown as ExportSpec, expect });
  const text = [
    `export ${r.status}`,
    ...r.checks.map((c) => `- ${c.ok ? "ok" : "FAIL"} ${c.id}: ${c.detail}`),
    `still to check by eye: ${r.remainingChecks.join(", ")}`,
  ].join("\n");
  return { exit: r.status === "pass" ? 0 : 1, result: r, text };
};

const doctor: Command = async (args, io) => {
  const { values } = parseCommandArgs(args, { path: { type: "string", default: "produce" } }, 0);
  if (values.path !== "produce" && values.path !== "make") throw new UsageError("--path must be produce or make");
  const r = await runDoctor({ path: values.path }, io);
  const text = r.checks.map((c) => `${c.status.padEnd(4)} ${c.id}: ${c.detail}`).join("\n");
  return { exit: r.ok ? 0 : 1, result: r, text };
};

registerCommand("verify-export", verify);
registerCommand("doctor", doctor);
