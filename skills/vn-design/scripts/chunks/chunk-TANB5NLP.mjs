import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/cli/args.ts
import { parseArgs } from "node:util";
function parseCommandArgs(args, options, positionals) {
  let parsed;
  try {
    parsed = parseArgs({ args, options, allowPositionals: true, strict: true });
  } catch (e) {
    throw new UsageError(e instanceof Error ? e.message : String(e));
  }
  if (parsed.positionals.length !== positionals) {
    throw new UsageError(`expected ${positionals} argument(s), got ${parsed.positionals.length}`);
  }
  return parsed;
}
function describeNumber(rule) {
  if (rule.max !== void 0) return `a number from 0 to ${rule.max}`;
  if (rule.positive) return rule.integer ? "a positive whole number" : "a positive number";
  return rule.integer ? "a whole number of 0 or more" : "a number of 0 or more";
}
function numberFlag(values, flag, rule = {}) {
  const v = values[flag];
  if (v === void 0) {
    if (rule.required) throw new UsageError(`give --${flag} <number>`);
    return void 0;
  }
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  const ok = Number.isFinite(n) && n >= 0 && !(rule.positive && n === 0) && !(rule.integer && !Number.isInteger(n)) && !(rule.max !== void 0 && n > rule.max);
  if (!ok) throw new UsageError(`--${flag} must be ${describeNumber(rule)}: ${String(v)}`);
  return n;
}

export {
  parseCommandArgs,
  numberFlag
};
