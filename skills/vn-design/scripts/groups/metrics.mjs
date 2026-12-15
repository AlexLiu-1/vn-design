import {
  round2
} from "../chunks/chunk-NEIM264E.mjs";
import {
  isObject
} from "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  readJson
} from "../chunks/chunk-DYUKX4XQ.mjs";
import {
  platformInfo
} from "../chunks/chunk-7AK6HYRQ.mjs";
import {
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/metrics/commands.ts
import path2 from "node:path";

// src/metrics/metrics.ts
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
var NUMBERS = ["steps", "minutes", "creditsLocal", "creditsCloud", "interventions"];
var STRINGS = ["time", "pack", "packVersion", "kind", "platform", "vnVersion"];
function validate(r) {
  if (!isObject(r)) throw new UsageError("a metric record must be a JSON object");
  for (const k of STRINGS)
    if (typeof r[k] !== "string" || r[k] === "") throw new UsageError(`${k} must be a non-empty string`);
  for (const k of NUMBERS) {
    if (typeof r[k] !== "number" || r[k] < 0) throw new UsageError(`${k} must be a non-negative number`);
  }
  if (r.tokens !== null && !(typeof r.tokens === "number" && r.tokens >= 0))
    throw new UsageError("tokens must be a number or null");
  if (typeof r.cawcut !== "boolean" || typeof r.withVnDesign !== "boolean") {
    throw new UsageError("cawcut and withVnDesign must be true or false");
  }
  if (!["done", "partial", "abandoned"].includes(String(r.status)))
    throw new UsageError("status must be done, partial or abandoned");
  const c = r.checklist;
  if (!isObject(c) || !Array.isArray(c.passed) || !Array.isArray(c.failed)) {
    throw new UsageError("checklist must have passed and failed lists");
  }
  return r;
}
async function addMetric(file, record) {
  const r = validate(record);
  await mkdir(path.dirname(file), { recursive: true });
  await appendFile(file, `${JSON.stringify(r)}
`);
}
function group(runs) {
  if (!runs.length) return null;
  const sum = (f) => runs.reduce((n, r) => n + f(r), 0);
  const tokenRuns = runs.filter((r) => r.tokens !== null);
  return {
    runs: runs.length,
    avgSteps: round2(sum((r) => r.steps) / runs.length),
    creditsLocal: sum((r) => r.creditsLocal),
    creditsCloud: sum((r) => r.creditsCloud),
    avgInterventions: round2(sum((r) => r.interventions) / runs.length),
    firstTimeUsable: round2(
      runs.filter((r) => r.status === "done" && r.checklist.failed.length === 0).length / runs.length
    ),
    avgTokens: tokenRuns.length ? round2(tokenRuns.reduce((n, r) => n + r.tokens, 0) / tokenRuns.length) : null,
    tokenRuns: tokenRuns.length,
    avgMinutes: round2(sum((r) => r.minutes) / runs.length)
  };
}
function compareGroups(withGroup, withoutGroup) {
  if (!withGroup || !withoutGroup) return null;
  const stepsDelta = round2(withGroup.avgSteps - withoutGroup.avgSteps);
  const firstTimeUsableDelta = round2(withGroup.firstTimeUsable - withoutGroup.firstTimeUsable);
  return {
    stepsDelta,
    firstTimeUsableDelta,
    interventionsDelta: round2(withGroup.avgInterventions - withoutGroup.avgInterventions),
    minutesDelta: round2(withGroup.avgMinutes - withoutGroup.avgMinutes),
    tokensDelta: withGroup.avgTokens !== null && withoutGroup.avgTokens !== null ? round2(withGroup.avgTokens - withoutGroup.avgTokens) : null,
    better: stepsDelta < 0 && firstTimeUsableDelta >= 0
  };
}
async function summarize(file, since) {
  const text = await readFile(file, "utf8").catch(() => "");
  const runs = [];
  let badLines = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      runs.push(validate(JSON.parse(line)));
    } catch {
      badLines++;
    }
  }
  const from = since === void 0 ? void 0 : Date.parse(since);
  if (from !== void 0 && Number.isNaN(from)) throw new UsageError(`--since is not a time: ${since}`);
  const kept = from === void 0 ? runs : runs.filter((r) => Date.parse(r.time) >= from);
  const withVnDesign = group(kept.filter((r) => r.withVnDesign));
  const withoutVnDesign = group(kept.filter((r) => !r.withVnDesign));
  return {
    groups: { withVnDesign, withoutVnDesign },
    comparison: compareGroups(withVnDesign, withoutVnDesign),
    badLines
  };
}

// src/metrics/commands.ts
function metricsFile(value, io) {
  if (typeof value === "string") return path2.resolve(io.cwd, value);
  return path2.join(path2.dirname(platformInfo(io).packsRoot), "vn-design-runs", "metrics.jsonl");
}
var add = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { file: { type: "string" } }, 1);
  const recordFile = path2.resolve(io.cwd, positionals[0]);
  const record = await readJson(recordFile);
  if (record === void 0) throw new UsageError(`not a JSON file: ${recordFile}`);
  const file = metricsFile(values.file, io);
  await addMetric(file, record);
  return { exit: 0, result: { file }, text: `added to ${file}` };
};
var fmt = (n, unit = "") => n === null ? "n/a" : `${n}${unit}`;
function groupLine(name, g) {
  if (!g) return `${name}: no runs`;
  const tokens = g.avgTokens === null ? "n/a" : `${g.avgTokens} (over ${g.tokenRuns} runs)`;
  return `${name}: ${g.runs} runs, steps ${g.avgSteps}, tokens ${tokens}, minutes ${g.avgMinutes}, interventions ${g.avgInterventions}, first-time usable ${g.firstTimeUsable}, credits ${g.creditsLocal} local / ${g.creditsCloud} cloud`;
}
var summary = async (args, io) => {
  const { values } = parseCommandArgs(args, { file: { type: "string" }, since: { type: "string" } }, 0);
  const r = await summarize(metricsFile(values.file, io), values.since);
  const c = r.comparison;
  const verdict = c ? `verdict: ${c.better ? "vn-design is better" : "vn-design is not better yet"} (steps ${c.stepsDelta}, first-time usable ${c.firstTimeUsableDelta}, minutes ${c.minutesDelta}, tokens ${fmt(c.tokensDelta)})` : "verdict: no comparison yet (a group has no runs)";
  const text = [
    groupLine("without vn-design", r.groups.withoutVnDesign),
    groupLine("with vn-design", r.groups.withVnDesign),
    verdict,
    ...r.badLines ? [`skipped ${r.badLines} damaged lines`] : []
  ].join("\n");
  return { exit: 0, result: r, text };
};
registerCommand("metrics add", add);
registerCommand("metrics summary", summary);
