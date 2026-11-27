import type { Io } from "./io.js";

export type Format = "json" | "text";

export interface CommandResult {
  exit: 0 | 1 | 2;
  result: unknown;
  /** Human-readable rendering used by --format text; falls back to JSON. */
  text?: string;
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
