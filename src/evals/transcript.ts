import { UsageError } from "../cli/errors.js";
import { stripBom } from "../pack/files.js";
import { isObject } from "../pack/types.js";

export interface TokenTotals {
  input: number;
  cacheCreation: number;
  cacheRead: number;
  output: number;
}

/** What a Claude Code session file says about one production run. */
export interface TranscriptStats {
  assistantMessages: number;
  /** Tokens of the main conversation. */
  tokens: TokenTotals;
  /** Tokens of sub-agents, counted apart. */
  sidechainTokens: TokenTotals;
  /** VN MCP calls the main conversation made. */
  vnCalls: number;
  vnCallsByTool: Record<string, number>;
  /** Of those, the calls whose result was an error. */
  vnErrors: number;
  /** VN MCP calls made inside sub-agents, counted apart. */
  sidechainVnCalls: number;
  /** Messages the person typed (not tool results, not notes the system added). */
  userMessages: number;
  skippedLines: number;
  firstAt: string | null;
  lastAt: string | null;
  /** Time between messages, leaving out gaps longer than the idle limit. */
  minutes: number;
}

export interface TranscriptOptions {
  /** Only lines at or after this time (any form Date can parse). */
  since?: string;
  /** Only lines at or before this time. */
  until?: string;
  /** Gaps between messages longer than this are not counted as working time. Default 5. */
  idleGapMinutes?: number;
  /** Sub-agent session files: Claude Code writes them next to the main file, not inside it. */
  subagentTexts?: string[];
}

const VN_PREFIX = "mcp__VN__";
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
/** Text the system puts in a user line: command echoes, reminders, task notices. */
const SYSTEM_TEXT = /^<(command-name|command-message|local-command|system-reminder|task-notification)/;

const zero = (): TokenTotals => ({ input: 0, cacheCreation: 0, cacheRead: 0, output: 0 });

function tokensOf(usage: unknown): TokenTotals {
  const u = isObject(usage) ? usage : {};
  return {
    input: num(u.input_tokens),
    cacheCreation: num(u.cache_creation_input_tokens),
    cacheRead: num(u.cache_read_input_tokens),
    output: num(u.output_tokens),
  };
}

function add(total: TokenTotals, t: TokenTotals): void {
  total.input += t.input;
  total.cacheCreation += t.cacheCreation;
  total.cacheRead += t.cacheRead;
  total.output += t.output;
}

/** The text of a user line's content, or undefined when it has none. */
function textOf(content: unknown): string | undefined {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return undefined;
  const parts = content
    .filter((b) => isObject(b) && b.type === "text")
    .map((b) => String((b as { text?: unknown }).text ?? ""));
  return parts.length ? parts.join("\n") : undefined;
}

/** Whether a user line is something the person typed: not a tool result, a note the system added, or a sub-agent prompt. */
function isTyped(o: Record<string, unknown>, content: unknown): boolean {
  if (o.isMeta === true || o.isCompactSummary === true || o.isVisibleInTranscriptOnly === true) return false;
  if (o.isSidechain === true) return false;
  const origin = isObject(o.origin) ? o.origin : undefined;
  if (origin && origin.kind !== "human") return false;
  const text = textOf(content)?.trim();
  return text !== undefined && text !== "" && !SYSTEM_TEXT.test(text);
}

function parseTime(value: string | undefined, flag: string): number | undefined {
  if (value === undefined) return undefined;
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw new UsageError(`${flag} is not a time: ${value}`);
  return t;
}

interface Stamp {
  t: number;
  ts: string;
}

/** Count VN calls, tokens, errors, interventions and working time in the text of a Claude Code session file. */
export function readTranscript(text: string, opts: TranscriptOptions = {}): TranscriptStats {
  const idleMs = (opts.idleGapMinutes ?? 5) * 60_000;
  const since = parseTime(opts.since, "--since");
  const until = parseTime(opts.until, "--until");
  const usageById = new Map<string, { tokens: TokenTotals; sidechain: boolean }>();
  const calls = new Map<string, { tool: string; sidechain: boolean }>();
  const errored = new Set<string>();
  const times: number[] = [];
  let first: Stamp | null = null;
  let last: Stamp | null = null;
  let skipped = 0;
  let typed = 0;
  let anonymous = 0;

  const inWindow = (t: number) =>
    !Number.isNaN(t) && (since === undefined || t >= since) && (until === undefined || t <= until);

  const scan = (body: string, forcedSidechain: boolean, tag: string) => {
    for (const raw of stripBom(body).split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      let o: unknown;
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
      if ((since !== undefined || until !== undefined) && !inWindow(t)) continue;
      const sidechain = forcedSidechain || o.isSidechain === true;
      // Working time and the first and last times follow the main conversation only.
      if (!sidechain && ts !== null && !Number.isNaN(t)) {
        times.push(t);
        if (first === null || t < first.t) first = { t, ts };
        if (last === null || t > last.t) last = { t, ts };
      }
      const message = isObject(o.message) ? o.message : {};
      const content = message.content;
      if (o.type === "assistant") {
        // The same message is written several times as it streams: the last line holds its final usage.
        // A line without a message id is keyed by its request id, so its copies are still counted once.
        const key =
          typeof message.id === "string"
            ? message.id
            : typeof o.requestId === "string"
              ? `request-${o.requestId}`
              : undefined;
        const id = key === undefined ? `${tag}anonymous-${anonymous++}` : `${tag}${key}`;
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
  const byTool: Record<string, number> = {};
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
    const gap = (times[i] as number) - (times[i - 1] as number);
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
    firstAt: first === null ? null : (first as Stamp).ts,
    lastAt: last === null ? null : (last as Stamp).ts,
    minutes: Math.round(workMs / 6000) / 10,
  };
}
