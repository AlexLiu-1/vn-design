import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { runDoctor } from "../doctor/doctor.js";
import { packAt } from "../flows/commands.js";
import { readJson } from "../pack/files.js";
import type { LoadedPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import { expectOf } from "./expect.js";
import { type ExportExpectation, type ExportSpec, verifyExport } from "./export.js";

/** What the export should be, from the recipe's expect block (values may refer to its params). */
export function expectations(pack: LoadedPack): ExportExpectation {
  const e = pack.build ? expectOf(pack, pack.build) : undefined;
  if (!e) throw new UsageError(`pack ${pack.name} has no build.expect`);
  return e;
}

/**
 * The spec the agent wrote from inspect_media: the duration and hasAudio, and for a video the whole picture (width, height
 * and fps); a sound-only file has none of it.
 */
export function checkSpec(spec: unknown): ExportSpec {
  const num = (k: string) => isObject(spec) && typeof spec[k] === "number" && Number.isFinite(spec[k]);
  const picture = ["width", "height", "fps"].map((k) => isObject(spec) && spec[k] !== undefined);
  const wholePicture = picture.every(Boolean) ? ["width", "height", "fps"].every(num) : !picture.some(Boolean);
  if (!isObject(spec) || !num("durationSec") || typeof spec.hasAudio !== "boolean" || !wholePicture) {
    throw new UsageError(
      "spec needs durationSec (a number) and hasAudio (true or false); width, height and fps (numbers) all together for a video, none for a sound-only file",
    );
  }
  return spec as unknown as ExportSpec;
}

const verify: Command = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { spec: { type: "string" }, pack: { type: "string" }, variant: { type: "string" } },
    0,
  );
  if (typeof values.spec !== "string" || typeof values.pack !== "string") {
    throw new UsageError("--spec <file> and --pack <pack> are required");
  }
  const specFile = path.resolve(io.cwd, values.spec);
  const spec = checkSpec(await readJson(specFile));
  const pack = await packAt(values.pack, io, { variant: values.variant });
  const expect = expectations(pack);
  const r = verifyExport({ spec, expect });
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
registerCommand("doctor", doctor, { defaultFormat: "text" });
