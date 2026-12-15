import { readFileSync } from "node:fs";
import { COMMAND_MODULES } from "../command-groups.js";
import { UsageError } from "./errors.js";
import type { Io } from "./io.js";
import { type CommandResult, emit, emitError, type Format } from "./output.js";

export type Command = (args: string[], io: Io) => Promise<CommandResult>;

interface Registered {
  cmd: Command;
  /** What the command prints when --format is not given. Commands the skill parses keep json. */
  defaultFormat: Format;
}

const commands = new Map<string, Registered>();

/** Register a command under a one- or two-word path, e.g. "guard" or "pack check". */
export function registerCommand(path: string, cmd: Command, opts: { defaultFormat?: Format } = {}): void {
  commands.set(path, { cmd, defaultFormat: opts.defaultFormat ?? "json" });
}

/** The registered command paths, for the test that keeps the table of command modules complete. */
export function registeredCommands(): string[] {
  return [...commands.keys()];
}

/** The table entry of a command: its first two words when it has an entry of that name, else its first word. */
export function commandModules(words: string[]): (() => Promise<unknown>)[] {
  for (const n of [2, 1]) {
    const key = words.slice(0, n).join(" ");
    if (words.length >= n && Object.hasOwn(COMMAND_MODULES, key)) return COMMAND_MODULES[key] ?? [];
  }
  return [];
}

/** Load the modules that register this command (a no-op once they are loaded, or for a command nobody has). */
async function loadCommands(words: string[]): Promise<void> {
  await Promise.all(commandModules(words).map((load) => load()));
}

/** Set by the single-file bundle (scripts/bundle.mjs), which has no package.json next to it. */
declare const __VN_DESIGN_VERSION__: string | undefined;

function packageVersion(): string {
  if (typeof __VN_DESIGN_VERSION__ === "string") return __VN_DESIGN_VERSION__;
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
  return pkg.version;
}

/** Pull the global --format option out of argv (null when absent); everything else goes to the command untouched. */
function takeFormat(argv: string[]): { format: Format | null; rest: string[] } {
  const rest: string[] = [];
  let format: Format | null = null;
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
function resolve(rest: string[]): (Registered & { args: string[] }) | null {
  for (const words of [2, 1]) {
    const path = rest.slice(0, words).join(" ");
    const found = rest.length >= words ? commands.get(path) : undefined;
    if (found) return { ...found, args: rest.slice(words) };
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
    await loadCommands(rest);
    const found = resolve(rest);
    if (!found) throw new UsageError(`unknown command: ${rest.join(" ")}`);
    const r = await found.cmd(found.args, io);
    emit(io, r, format ?? found.defaultFormat);
    return r.exit;
  } catch (e) {
    if (e instanceof UsageError) emitError(io, "usage", e.message);
    else emitError(io, "internal", e instanceof Error ? e.message : String(e));
    return 2;
  }
}
