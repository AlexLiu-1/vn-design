import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { runDoctor } from "../doctor/doctor.js";
import { packAt } from "../flows/commands.js";
import { readJson } from "../pack/files.js";
import { isObject } from "../pack/types.js";
import { type ExportSpec, verifyExport } from "./export.js";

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
  const p = pack.build?.params;
  if (!p) throw new UsageError(`pack ${pack.name} has no build block to take expectations from`);
  const r = verifyExport({
    spec: spec as unknown as ExportSpec,
    expect: {
      durationSec: Number(p.duration_sec),
      aspect: String(p.aspect),
      resolution: Number(p.export_resolution),
      checklistIds: pack.checklist.map((c) => c.id),
    },
  });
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
