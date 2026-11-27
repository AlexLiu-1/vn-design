import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";

/** One production run, appended as a JSON line. */
export interface MetricRecord {
  time: string;
  pack: string;
  packVersion: string;
  kind: string;
  platform: string;
  vnVersion: string;
  /** VN MCP calls the agent made. */
  steps: number;
  tokens: number | null;
  minutes: number;
  /** Credits spent on this computer and in the cloud, as VN reported them. */
  creditsLocal: number;
  creditsCloud: number;
  /** Stops at checkpoints plus times the user stepped in. */
  interventions: number;
  cawcut: boolean;
  status: "done" | "partial" | "abandoned";
  checklist: { passed: string[]; failed: string[] };
  /** false for the comparison runs made without vn-design. */
  withVnDesign: boolean;
}

export interface GroupSummary {
  runs: number;
  avgSteps: number;
  creditsLocal: number;
  creditsCloud: number;
  avgInterventions: number;
  /** Share of runs that finished with no failed acceptance item. */
  firstTimeUsable: number;
  /** Average over the runs that have a token count; null when none has. */
  avgTokens: number | null;
  /** How many runs the token average is over. */
  tokenRuns: number;
  avgMinutes: number;
}

/** Group B (with vn-design) minus group A (without): negative steps, minutes and tokens are better. */
export interface Comparison {
  stepsDelta: number;
  firstTimeUsableDelta: number;
  interventionsDelta: number;
  minutesDelta: number;
  tokensDelta: number | null;
  /** Fewer steps on average and a first-time-usable share at least as high (design 11.3). */
  better: boolean;
}

const NUMBERS = ["steps", "minutes", "creditsLocal", "creditsCloud", "interventions"] as const;
const STRINGS = ["time", "pack", "packVersion", "kind", "platform", "vnVersion"] as const;

function validate(r: unknown): MetricRecord {
  if (!isObject(r)) throw new UsageError("a metric record must be a JSON object");
  for (const k of STRINGS)
    if (typeof r[k] !== "string" || r[k] === "") throw new UsageError(`${k} must be a non-empty string`);
  for (const k of NUMBERS) {
    if (typeof r[k] !== "number" || (r[k] as number) < 0) throw new UsageError(`${k} must be a non-negative number`);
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
  return r as unknown as MetricRecord;
}

/** Validate a record and append it to the metrics file. */
export async function addMetric(file: string, record: unknown): Promise<void> {
  const r = validate(record);
  await mkdir(path.dirname(file), { recursive: true });
  await appendFile(file, `${JSON.stringify(r)}\n`);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function group(runs: MetricRecord[]): GroupSummary | null {
  if (!runs.length) return null;
  const sum = (f: (r: MetricRecord) => number) => runs.reduce((n, r) => n + f(r), 0);
  const tokenRuns = runs.filter((r) => r.tokens !== null);
  return {
    runs: runs.length,
    avgSteps: round2(sum((r) => r.steps) / runs.length),
    creditsLocal: sum((r) => r.creditsLocal),
    creditsCloud: sum((r) => r.creditsCloud),
    avgInterventions: round2(sum((r) => r.interventions) / runs.length),
    firstTimeUsable: round2(
      runs.filter((r) => r.status === "done" && r.checklist.failed.length === 0).length / runs.length,
    ),
    avgTokens: tokenRuns.length
      ? round2(tokenRuns.reduce((n, r) => n + (r.tokens as number), 0) / tokenRuns.length)
      : null,
    tokenRuns: tokenRuns.length,
    avgMinutes: round2(sum((r) => r.minutes) / runs.length),
  };
}

/** B against A, or null while either group has no runs. */
export function compareGroups(withGroup: GroupSummary | null, withoutGroup: GroupSummary | null): Comparison | null {
  if (!withGroup || !withoutGroup) return null;
  const stepsDelta = round2(withGroup.avgSteps - withoutGroup.avgSteps);
  const firstTimeUsableDelta = round2(withGroup.firstTimeUsable - withoutGroup.firstTimeUsable);
  return {
    stepsDelta,
    firstTimeUsableDelta,
    interventionsDelta: round2(withGroup.avgInterventions - withoutGroup.avgInterventions),
    minutesDelta: round2(withGroup.avgMinutes - withoutGroup.avgMinutes),
    tokensDelta:
      withGroup.avgTokens !== null && withoutGroup.avgTokens !== null
        ? round2(withGroup.avgTokens - withoutGroup.avgTokens)
        : null,
    better: stepsDelta < 0 && firstTimeUsableDelta >= 0,
  };
}

/** Totals for runs with and without vn-design, optionally since a date; corrupt lines are counted and skipped. */
export async function summarize(
  file: string,
  since?: string,
): Promise<{
  groups: { withVnDesign: GroupSummary | null; withoutVnDesign: GroupSummary | null };
  comparison: Comparison | null;
  badLines: number;
}> {
  const text = await readFile(file, "utf8").catch(() => "");
  const runs: MetricRecord[] = [];
  let badLines = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      runs.push(validate(JSON.parse(line)));
    } catch {
      badLines++;
    }
  }
  const from = since === undefined ? undefined : Date.parse(since);
  if (from !== undefined && Number.isNaN(from)) throw new UsageError(`--since is not a time: ${since}`);
  const kept = from === undefined ? runs : runs.filter((r) => Date.parse(r.time) >= from);
  const withVnDesign = group(kept.filter((r) => r.withVnDesign));
  const withoutVnDesign = group(kept.filter((r) => !r.withVnDesign));
  return {
    groups: { withVnDesign, withoutVnDesign },
    comparison: compareGroups(withVnDesign, withoutVnDesign),
    badLines,
  };
}
