import {
  isObject
} from "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  exists,
  readText,
  stripBom
} from "../chunks/chunk-DYUKX4XQ.mjs";
import {
  platformInfo
} from "../chunks/chunk-7AK6HYRQ.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/evals/commands.ts
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";

// src/evals/transcript.ts
var VN_PREFIX = "mcp__VN__";
var num = (v) => typeof v === "number" && Number.isFinite(v) ? v : 0;
var SYSTEM_TEXT = /^<(command-name|command-message|local-command|system-reminder|task-notification)/;
var zero = () => ({ input: 0, cacheCreation: 0, cacheRead: 0, output: 0 });
function tokensOf(usage) {
  const u = isObject(usage) ? usage : {};
  return {
    input: num(u.input_tokens),
    cacheCreation: num(u.cache_creation_input_tokens),
    cacheRead: num(u.cache_read_input_tokens),
    output: num(u.output_tokens)
  };
}
function add(total, t) {
  total.input += t.input;
  total.cacheCreation += t.cacheCreation;
  total.cacheRead += t.cacheRead;
  total.output += t.output;
}
function textOf(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return void 0;
  const parts = content.filter((b) => isObject(b) && b.type === "text").map((b) => String(b.text ?? ""));
  return parts.length ? parts.join("\n") : void 0;
}
function isTyped(o, content) {
  if (o.isMeta === true || o.isCompactSummary === true || o.isVisibleInTranscriptOnly === true) return false;
  if (o.isSidechain === true) return false;
  const origin = isObject(o.origin) ? o.origin : void 0;
  if (origin && origin.kind !== "human") return false;
  const text = textOf(content)?.trim();
  return text !== void 0 && text !== "" && !SYSTEM_TEXT.test(text);
}
function parseTime(value, flag) {
  if (value === void 0) return void 0;
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw new UsageError(`${flag} is not a time: ${value}`);
  return t;
}
function readTranscript(text, opts = {}) {
  const idleMs = (opts.idleGapMinutes ?? 5) * 6e4;
  const since = parseTime(opts.since, "--since");
  const until = parseTime(opts.until, "--until");
  const usageById = /* @__PURE__ */ new Map();
  const calls = /* @__PURE__ */ new Map();
  const errored = /* @__PURE__ */ new Set();
  const times = [];
  let first = null;
  let last = null;
  let skipped = 0;
  let typed = 0;
  let anonymous = 0;
  const inWindow = (t) => !Number.isNaN(t) && (since === void 0 || t >= since) && (until === void 0 || t <= until);
  const scan = (body, forcedSidechain, tag) => {
    for (const raw of stripBom(body).split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      let o;
      try {
        o = JSON.parse(line);
      } catch {
        skipped++;
        continue;
      }
      if (!isObject(o)) {
        skipped++;
        continue;
      }
      const ts = typeof o.timestamp === "string" ? o.timestamp : null;
      const t = ts === null ? Number.NaN : Date.parse(ts);
      if ((since !== void 0 || until !== void 0) && !inWindow(t)) continue;
      const sidechain = forcedSidechain || o.isSidechain === true;
      if (!sidechain && ts !== null && !Number.isNaN(t)) {
        times.push(t);
        if (first === null || t < first.t) first = { t, ts };
        if (last === null || t > last.t) last = { t, ts };
      }
      const message = isObject(o.message) ? o.message : {};
      const content = message.content;
      if (o.type === "assistant") {
        const key = typeof message.id === "string" ? message.id : typeof o.requestId === "string" ? `request-${o.requestId}` : void 0;
        const id = key === void 0 ? `${tag}anonymous-${anonymous++}` : `${tag}${key}`;
        usageById.set(id, { tokens: tokensOf(message.usage), sidechain });
        for (const b of Array.isArray(content) ? content : []) {
          if (!isObject(b) || b.type !== "tool_use" || typeof b.id !== "string" || typeof b.name !== "string") continue;
          if (b.name.startsWith(VN_PREFIX) && !calls.has(b.id)) {
            calls.set(b.id, { tool: b.name.slice(VN_PREFIX.length), sidechain });
          }
        }
      } else if (o.type === "user") {
        for (const b of Array.isArray(content) ? content : []) {
          if (isObject(b) && b.type === "tool_result" && b.is_error === true && typeof b.tool_use_id === "string") {
            errored.add(b.tool_use_id);
          }
        }
        if (!sidechain && isTyped(o, content)) typed++;
      }
    }
  };
  scan(text, false, "");
  for (const [i, body] of (opts.subagentTexts ?? []).entries()) scan(body, true, `sub${i}:`);
  const tokens = zero();
  const sidechainTokens = zero();
  for (const u of usageById.values()) add(u.sidechain ? sidechainTokens : tokens, u.tokens);
  const byTool = {};
  let vnCalls = 0;
  let sidechainCalls = 0;
  let vnErrors = 0;
  for (const [id, c] of calls) {
    if (c.sidechain) {
      sidechainCalls++;
      continue;
    }
    vnCalls++;
    byTool[c.tool] = (byTool[c.tool] ?? 0) + 1;
    if (errored.has(id)) vnErrors++;
  }
  times.sort((a, b) => a - b);
  let workMs = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    if (gap <= idleMs) workMs += gap;
  }
  return {
    assistantMessages: [...usageById.values()].filter((u) => !u.sidechain).length,
    tokens,
    sidechainTokens,
    vnCalls,
    vnCallsByTool: byTool,
    vnErrors,
    sidechainVnCalls: sidechainCalls,
    userMessages: typed,
    skippedLines: skipped,
    firstAt: first === null ? null : first.ts,
    lastAt: last === null ? null : last.ts,
    minutes: Math.round(workMs / 6e3) / 10
  };
}

// src/evals/commands.ts
var OPTIONS = {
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
  force: { type: "boolean" }
};
var RECORD_FLAGS = ["pack", "pack-version", "vn-version", "with-vn-design", "status"];
var list = (v) => typeof v === "string" && v !== "" ? v.split(",").map((s) => s.trim()) : [];
var freshTokens = (t) => t.input + t.cacheCreation + t.output;
function recordOf(stats, values, io) {
  if (stats.assistantMessages === 0) {
    throw new UsageError("no assistant messages in the session file or the time window: nothing to record");
  }
  const missing = RECORD_FLAGS.filter((f) => values[f] === void 0);
  if (missing.length)
    throw new UsageError(
      `--record needs ${RECORD_FLAGS.map((f) => `--${f}`).join(", ")} (missing: ${missing.map((f) => `--${f}`).join(", ")})`
    );
  const withVn = values["with-vn-design"];
  if (withVn !== "true" && withVn !== "false") throw new UsageError("--with-vn-design must be true or false");
  const status = values.status;
  if (status !== "done" && status !== "partial" && status !== "abandoned") {
    throw new UsageError("--status must be done, partial or abandoned");
  }
  return {
    time: stats.lastAt ?? (/* @__PURE__ */ new Date()).toISOString(),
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
    creditsLocal: numberFlag(values, "credits-local") ?? 0,
    creditsCloud: numberFlag(values, "credits-cloud") ?? 0,
    // The first typed message is the task itself.
    interventions: Math.max(0, stats.userMessages - 1),
    cawcut: false,
    status,
    checklist: { passed: list(values.passed), failed: list(values.failed) },
    withVnDesign: withVn === "true"
  };
}
async function subagentTexts(sessionFile) {
  const dir = path.join(path.dirname(sessionFile), path.basename(sessionFile, ".jsonl"), "subagents");
  const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".jsonl")).sort();
  const texts = await Promise.all(names.map((n) => readText(path.join(dir, n))));
  return texts.filter((t) => t !== void 0);
}
var evalReport = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, OPTIONS, 1);
  const file = path.resolve(io.cwd, positionals[0]);
  const text = await readText(file);
  if (text === void 0) throw new UsageError(`session file not found: ${file}`);
  const stats = readTranscript(text, {
    since: values.since,
    until: values.until,
    idleGapMinutes: numberFlag(values, "idle-gap-minutes", { positive: true }),
    subagentTexts: await subagentTexts(file)
  });
  let recordFile;
  if (typeof values.record === "string") {
    recordFile = path.resolve(io.cwd, values.record);
    if (values.force !== true && await exists(recordFile)) {
      throw new UsageError(`${recordFile} already exists: use --force to replace it`);
    }
    await writeFile(recordFile, `${JSON.stringify(recordOf(stats, values, io), null, 2)}
`);
  }
  const t = stats.tokens;
  const lines = [
    `VN calls: ${stats.vnCalls} (${stats.vnErrors} failed) and ${stats.sidechainVnCalls} more in sub-agents`,
    `tokens: ${t.input} new input, ${t.cacheCreation} cached on write, ${t.cacheRead} cache reads, ${t.output} output`,
    `${stats.minutes} minutes, ${stats.userMessages} messages from the person, ${stats.skippedLines} damaged lines skipped`,
    ...recordFile ? [`record written to ${recordFile}`] : []
  ];
  return { exit: 0, result: { stats, ...recordFile ? { record: recordFile } : {} }, text: lines.join("\n") };
};
registerCommand("dev eval-report", evalReport);
