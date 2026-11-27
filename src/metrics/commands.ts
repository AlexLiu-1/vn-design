import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readJson } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";
import { addMetric, summarize } from "./metrics.js";

/** Default metrics file: next to the packs root, so it is never inside a pack that might be published. */
function metricsFile(value: unknown, io: Io): string {
  if (typeof value === "string") return path.resolve(io.cwd, value);
  return path.join(path.dirname(platformInfo(io).packsRoot), "vn-design-runs", "metrics.jsonl");
}

const add: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { file: { type: "string" } }, 1);
  const recordFile = path.resolve(io.cwd, positionals[0] as string);
  const record = await readJson(recordFile);
  if (record === undefined) throw new UsageError(`not a JSON file: ${recordFile}`);
  const file = metricsFile(values.file, io);
  await addMetric(file, record);
  return { exit: 0, result: { file }, text: `added to ${file}` };
};

const summary: Command = async (args, io) => {
  const { values } = parseCommandArgs(args, { file: { type: "string" }, since: { type: "string" } }, 0);
  const r = await summarize(metricsFile(values.file, io), values.since as string | undefined);
  return { exit: 0, result: r };
};

registerCommand("metrics add", add);
registerCommand("metrics summary", summary);
