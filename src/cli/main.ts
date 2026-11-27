import { readFileSync } from "node:fs";
import { UsageError } from "./errors.js";
import type { Io } from "./io.js";
import { type CommandResult, emit, emitError, type Format } from "./output.js";

export type { CommandResult } from "./output.js";

export type Command = (args: string[], io: Io) => Promise<CommandResult>;

const commands = new Map<string, Command>();

/** Register a command under a one- or two-word path, e.g. "guard" or "pack check". */
export function registerCommand(path: string, cmd: Command): void {
  commands.set(path, cmd);
}

/** Set by the single-file bundle (scripts/bundle.mjs), which has no package.json next to it. */
declare const __VN_DESIGN_VERSION__: string | undefined;

function packageVersion(): string {
  if (typeof __VN_DESIGN_VERSION__ === "string") return __VN_DESIGN_VERSION__;
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
  return pkg.version;
}

/** Pull the global --format option out of argv; everything else goes to the command untouched. */
function takeFormat(argv: string[]): { format: Format; rest: string[] } {
  const rest: string[] = [];
  let format: Format = "json";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    let value: string | undefined;
    if (arg === "--format") value = argv[++i];
    else if (arg.startsWith("--format=")) value = arg.slice("--format=".length);
    else {
      rest.push(arg);
      continue;
    }
    if (value !== "json" && value !== "text")
      throw new UsageError(`--format must be json or text, got: ${value ?? ""}`);
    format = value;
  }
  return { format, rest };
}

/** Longest registered path wins: "pack check x" resolves to "pack check" before "pack". */
function resolve(rest: string[]): { cmd: Command; args: string[] } | null {
  for (const words of [2, 1]) {
    const path = rest.slice(0, words).join(" ");
    const cmd = rest.length >= words ? commands.get(path) : undefined;
    if (cmd) return { cmd, args: rest.slice(words) };
  }
  return null;
}

/** Run one CLI invocation and return its exit code: 0 ok, 1 check failed, 2 usage or internal error. */
export async function main(argv: string[], io: Io): Promise<number> {
  try {
    if (argv.includes("--version")) {
      emit(io, { exit: 0, result: { version: packageVersion() } }, "json");
      return 0;
    }
    const { format, rest } = takeFormat(argv);
    const found = resolve(rest);
    if (!found) throw new UsageError(`unknown command: ${rest.join(" ")}`);
    const r = await found.cmd(found.args, io);
    emit(io, r, format);
    return r.exit;
  } catch (e) {
    if (e instanceof UsageError) emitError(io, "usage", e.message);
    else emitError(io, "internal", e instanceof Error ? e.message : String(e));
    return 2;
  }
}
