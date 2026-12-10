import type { Io } from "./io.js";

export type Format = "json" | "text";

export interface CommandResult {
  exit: 0 | 1 | 2;
  result: unknown;
  /** Human-readable rendering used by --format text; falls back to JSON. */
  text?: string;
}

/** The lines of a check's findings, the same in every check command: PROBLEMS (or OK), then WARNINGS. */
export function findingLines(
  problems: Array<{ rule: string; message: string }>,
  warnings: Array<{ rule: string; message: string }>,
): string[] {
  const line = (f: { rule: string; message: string }) => `- ${f.message} [${f.rule}]`;
  const lines = problems.length ? ["PROBLEMS:", ...problems.map(line)] : ["OK"];
  if (warnings.length) lines.push("WARNINGS:", ...warnings.map(line));
  return lines;
}

/** Print a command result as JSON, or as its text rendering when one exists and text was asked for. */
export function emit(io: Io, r: CommandResult, format: Format): void {
  if (format === "text" && r.text !== undefined) {
    io.stdout(r.text.endsWith("\n") ? r.text : `${r.text}\n`);
    return;
  }
  io.stdout(`${JSON.stringify(r.result, null, 2)}\n`);
}

/** Print an error as JSON on stderr; the shape is stable for agents that parse it. */
export function emitError(io: Io, code: "usage" | "internal", message: string): void {
  io.stderr(`${JSON.stringify({ error: { code, message } }, null, 2)}\n`);
}
