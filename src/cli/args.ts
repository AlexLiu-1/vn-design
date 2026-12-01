import { parseArgs } from "node:util";
import { UsageError } from "./errors.js";

export type OptionSpec = NonNullable<NonNullable<Parameters<typeof parseArgs>[0]>["options"]>;

export interface ParsedArgs {
  values: Record<string, string | boolean | string[] | undefined>;
  positionals: string[];
}

/** Strict option parsing for a command; any mistake becomes a UsageError (exit code 2). */
export function parseCommandArgs(args: string[], options: OptionSpec, positionals: number): ParsedArgs {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs({ args, options, allowPositionals: true, strict: true }) as ParsedArgs;
  } catch (e) {
    throw new UsageError(e instanceof Error ? e.message : String(e));
  }
  if (parsed.positionals.length !== positionals) {
    throw new UsageError(`expected ${positionals} argument(s), got ${parsed.positionals.length}`);
  }
  return parsed;
}

export interface NumberRule {
  /** The flag must be given. */
  required?: boolean;
  /** Above 0 (otherwise 0 or more). */
  positive?: boolean;
  /** A whole number. */
  integer?: boolean;
  /** At most this (the range is 0 to max). */
  max?: number;
}

/** What a flag with this rule takes, for the message. */
function describeNumber(rule: NumberRule): string {
  if (rule.max !== undefined) return `a number from 0 to ${rule.max}`;
  if (rule.positive) return rule.integer ? "a positive whole number" : "a positive number";
  return rule.integer ? "a whole number of 0 or more" : "a number of 0 or more";
}

/** The numeric value of --flag, or undefined when it is not given (a usage error when it is required or not a valid number). */
export function numberFlag(values: ParsedArgs["values"], flag: string, rule: NumberRule = {}): number | undefined {
  const v = values[flag];
  if (v === undefined) {
    if (rule.required) throw new UsageError(`give --${flag} <number>`);
    return undefined;
  }
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  const ok =
    Number.isFinite(n) &&
    n >= 0 &&
    !(rule.positive && n === 0) &&
    !(rule.integer && !Number.isInteger(n)) &&
    !(rule.max !== undefined && n > rule.max);
  if (!ok) throw new UsageError(`--${flag} must be ${describeNumber(rule)}: ${String(v)}`);
  return n;
}
