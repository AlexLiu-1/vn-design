import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { exists, readText } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";
import { readTranscript, type TranscriptStats } from "./transcript.js";

const OPTIONS = {
  since: { type: "string" },
  until: { type: "string" },
  "idle-gap-minutes": { type: "string" },
  record: { type: "string" },
  pack: { type: "string" },
  "pack-version": { type: "string" },
  "vn-version": { type: "string" },
  "with-vn-design": { type: "string" },
  status: { type: "string" },
  passed: { type: "string" },
  failed: { type: "string" },
  "credits-local": { type: "string" },
  "credits-cloud": { type: "string" },
  kind: { type: "string" },
  force: { type: "boolean" },
} as const;

/** The flags `--record` needs, as written on the command line. */
const RECORD_FLAGS = ["pack", "pack-version", "vn-version", "with-vn-design", "status"] as const;

type Values = Record<string, string | boolean | string[] | undefined>;

const list = (v: unknown) => (typeof v === "string" && v !== "" ? v.split(",").map((s) => s.trim()) : []);

function number(values: Values, flag: string, opts: { positive?: boolean } = {}): number | undefined {
  const v = values[flag];
  if (v === undefined) return undefined;
  const n = Number(v);
  if (typeof v !== "string" || v === "" || !Number.isFinite(n) || n < 0 || (opts.positive && n === 0)) {
    throw new UsageError(`--${flag} must be a ${opts.positive ? "positive" : "non-negative"} number`);
  }
  return n;
}

const freshTokens = (t: TranscriptStats["tokens"]) => t.input + t.cacheCreation + t.output;

/** The metrics record for a run, from what the session file shows and what the maintainer says about it. */
function recordOf(stats: TranscriptStats, values: Values, io: Io): Record<string, unknown> {
  if (stats.assistantMessages === 0) {
    throw new UsageError("no assistant messages in the session file or the time window: nothing to record");
  }
  const missing = RECORD_FLAGS.filter((f) => values[f] === undefined);
  if (missing.length)
    throw new UsageError(
      `--record needs ${RECORD_FLAGS.map((f) => `--${f}`).join(", ")} (missing: ${missing.map((f) => `--${f}`).join(", ")})`,
    );
  const withVn = values["with-vn-design"];
  if (withVn !== "true" && withVn !== "false") throw new UsageError("--with-vn-design must be true or false");
  const status = values.status;
  if (status !== "done" && status !== "partial" && status !== "abandoned") {
    throw new UsageError("--status must be done, partial or abandoned");
  }
  return {
    time: stats.lastAt ?? new Date().toISOString(),
    pack: values.pack,
    packVersion: values["pack-version"],
    kind: typeof values.kind === "string" ? values.kind : "video-style",
    platform: platformInfo(io).os,
    vnVersion: values["vn-version"],
    // Sub-agents work for the run too: their calls and tokens count.
    steps: stats.vnCalls + stats.sidechainVnCalls,
    // Tokens the model read or wrote fresh; cache reads are in the stats, not in this total.
    tokens: freshTokens(stats.tokens) + freshTokens(stats.sidechainTokens),
    minutes: stats.minutes,
    creditsLocal: number(values, "credits-local") ?? 0,
    creditsCloud: number(values, "credits-cloud") ?? 0,
    // The first typed message is the task itself.
    interventions: Math.max(0, stats.userMessages - 1),
    cawcut: false,
    status,
    checklist: { passed: list(values.passed), failed: list(values.failed) },
    withVnDesign: withVn === "true",
  };
}

/** Claude Code keeps each sub-agent's lines in <session>/subagents/*.jsonl, next to the main session file. */
async function subagentTexts(sessionFile: string): Promise<string[]> {
  const dir = path.join(path.dirname(sessionFile), path.basename(sessionFile, ".jsonl"), "subagents");
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".jsonl")).sort();
  const texts = await Promise.all(names.map((n) => readText(path.join(dir, n))));
  return texts.filter((t): t is string => t !== undefined);
}

/** Maintainer command: numbers for one comparison run, read from a Claude Code session file. */
const evalReport: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, OPTIONS, 1);
  const file = path.resolve(io.cwd, positionals[0] as string);
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`session file not found: ${file}`);
  const stats = readTranscript(text, {
    since: values.since as string | undefined,
    until: values.until as string | undefined,
    idleGapMinutes: number(values, "idle-gap-minutes", { positive: true }),
    subagentTexts: await subagentTexts(file),
  });
  let recordFile: string | undefined;
  if (typeof values.record === "string") {
    recordFile = path.resolve(io.cwd, values.record);
    if (values.force !== true && (await exists(recordFile))) {
      throw new UsageError(`${recordFile} already exists: use --force to replace it`);
    }
    await writeFile(recordFile, `${JSON.stringify(recordOf(stats, values, io), null, 2)}\n`);
  }
  const t = stats.tokens;
  const lines = [
    `VN calls: ${stats.vnCalls} (${stats.vnErrors} failed) and ${stats.sidechainVnCalls} more in sub-agents`,
    `tokens: ${t.input} new input, ${t.cacheCreation} cached on write, ${t.cacheRead} cache reads, ${t.output} output`,
    `${stats.minutes} minutes, ${stats.userMessages} messages from the person, ${stats.skippedLines} damaged lines skipped`,
    ...(recordFile ? [`record written to ${recordFile}`] : []),
  ];
  return { exit: 0, result: { stats, ...(recordFile ? { record: recordFile } : {}) }, text: lines.join("\n") };
};

registerCommand("dev eval-report", evalReport);
