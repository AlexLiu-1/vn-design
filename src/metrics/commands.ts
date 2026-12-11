import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readJson } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";
import { addMetric, type GroupSummary, summarize } from "./metrics.js";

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

const fmt = (n: number | null, unit = "") => (n === null ? "n/a" : `${n}${unit}`);

function groupLine(name: string, g: GroupSummary | null): string {
  if (!g) return `${name}: no runs`;
  const tokens = g.avgTokens === null ? "n/a" : `${g.avgTokens} (over ${g.tokenRuns} runs)`;
  return `${name}: ${g.runs} runs, steps ${g.avgSteps}, tokens ${tokens}, minutes ${g.avgMinutes}, interventions ${g.avgInterventions}, first-time usable ${g.firstTimeUsable}, credits ${g.creditsLocal} local / ${g.creditsCloud} cloud`;
}

const summary: Command = async (args, io) => {
  const { values } = parseCommandArgs(args, { file: { type: "string" }, since: { type: "string" } }, 0);
  const r = await summarize(metricsFile(values.file, io), values.since as string | undefined);
  const c = r.comparison;
  const verdict = c
    ? `verdict: ${c.better ? "vn-design is better" : "vn-design is not better yet"} (steps ${c.stepsDelta}, first-time usable ${c.firstTimeUsableDelta}, minutes ${c.minutesDelta}, tokens ${fmt(c.tokensDelta)})`
    : "verdict: no comparison yet (a group has no runs)";
  const text = [
    groupLine("without vn-design", r.groups.withoutVnDesign),
    groupLine("with vn-design", r.groups.withVnDesign),
    verdict,
    ...(r.badLines ? [`skipped ${r.badLines} damaged lines`] : []),
  ].join("\n");
  return { exit: 0, result: r, text };
};

registerCommand("metrics add", add);
registerCommand("metrics summary", summary);
