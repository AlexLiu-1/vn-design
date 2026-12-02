import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";
import type { ArgSpec, BlockSpec } from "./types.js";

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);
/** Lists in block arguments hold at most this many items. */
export const MAX_LIST = 1000;

function describe(spec: ArgSpec): string {
  if (spec.enum) return `must be one of ${spec.enum.join(", ")}`;
  const noun = spec.type === "integer" ? "an integer" : "a number";
  if (spec.type === "integer" || spec.type === "number") {
    if (spec.positive) return `must be ${spec.type === "integer" ? "a positive integer" : "a positive number"}`;
    if (spec.min !== undefined && spec.max !== undefined) return `must be ${noun} from ${spec.min} to ${spec.max}`;
    if (spec.min !== undefined) return `must be ${noun} of at least ${spec.min}`;
    return `must be ${noun}`;
  }
  const words: Record<string, string> = {
    string: "must be text",
    boolean: "must be true or false",
    "number[]": "must be a list of numbers",
    "string[]": "must be a list of texts",
    object: "must be an object",
    array: "must be a list",
  };
  return words[spec.type] ?? "is invalid";
}

function fits(spec: ArgSpec, v: unknown): boolean {
  if (spec.enum) return spec.enum.includes(v as string | number);
  switch (spec.type) {
    case "number":
    case "integer": {
      if (!isNum(v) || (spec.type === "integer" && !Number.isInteger(v))) return false;
      const n = v as number;
      if (spec.positive && n <= 0) return false;
      if (spec.min !== undefined && n < spec.min) return false;
      return spec.max === undefined || n <= spec.max;
    }
    case "string":
      return typeof v === "string";
    case "boolean":
      return typeof v === "boolean";
    case "number[]":
      return Array.isArray(v) && v.every(isNum);
    case "string[]":
      return Array.isArray(v) && v.every((x) => typeof x === "string");
    case "object":
      return isObject(v);
    case "array":
      return Array.isArray(v);
    default:
      return true;
  }
}

/** Check resolved block arguments against the block's spec; a mismatch is a usage error naming block and argument. */
export function validateArgs(spec: BlockSpec, args: Record<string, unknown>, where: string): void {
  for (const [name, arg] of Object.entries(spec.args)) {
    const v = args[name];
    const at = `${where} ${spec.name}.${name}`;
    if (v === undefined) {
      if (arg.required || (arg.requiredUnlessOptional && args.optional !== true)) {
        throw new UsageError(`${at}: required`);
      }
      continue;
    }
    if (v === null && arg.nullable) continue;
    if (!fits(arg, v)) throw new UsageError(`${at}: ${describe(arg)}`);
    if (!arg.ownLimit && Array.isArray(v) && v.length > MAX_LIST)
      throw new UsageError(`${at}: must be a list of at most ${MAX_LIST} items`);
  }
}
