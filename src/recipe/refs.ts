import path from "node:path";
import { UsageError } from "../cli/errors.js";
import type { Inputs, Preset } from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";

/** Everything a recipe value may refer to. */
export interface RefContext {
  params: Json;
  inputs: Inputs;
  /** Input ids the pack declares; referring to any other id is an error even when no value was given. */
  inputIds: Set<string>;
  facts: unknown;
  vars: Map<string, unknown>;
  tokens: Json;
  presets: Record<string, Preset>;
  /** The pack's folder and the files $asset may name (pack-relative); none outside a pack. */
  packDir?: string;
  assets?: string[];
}

/** Why an $asset reference is refused, the same at run time and in pack check. */
export const assetRefError = (name: string) =>
  `$asset ${name} is not a reusable asset of the pack (listed in assets, under reusable/)`;
/** An index into a list input: a whole number, 0 or more. */
export const isListIndex = (i: unknown): i is number => typeof i === "number" && Number.isInteger(i) && i >= 0;
export const LIST_INDEX_ERROR = "$input index must be a whole number, 0 or more";

const ARITHMETIC: Record<string, (a: number[]) => number> = {
  $add: (a) => a.reduce((x, y) => x + y, 0),
  $sub: (a) => a.slice(1).reduce((x, y) => x - y, a[0] ?? 0),
  $mul: (a) => a.reduce((x, y) => x * y, 1),
  $div: (a) => a.slice(1).reduce((x, y) => x / y, a[0] ?? 0),
  $min: (a) => Math.min(...a),
  $max: (a) => Math.max(...a),
};

/** Recipe values may nest this deep at most (protects against stack overflows). */
export const MAX_DEPTH = 64;

/** Remove float noise such as 0.1 + 0.2 = 0.30000000000000004. */
const clean = (n: number) => Math.round(n * 1e6) / 1e6;

/** Read a dotted path ("music.beatsSec") from a JSON value; undefined when any part is missing. */
export function getPath(value: unknown, dotted: string): unknown {
  let cur = value;
  for (const key of dotted.split(".")) {
    if (!isObject(cur) || !Object.hasOwn(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/**
 * Replace every reference in a recipe value with what it points to: $param, $input (with an optional index into a
 * list), $asset, $fact, $var, $token, $preset
 * and the arithmetic operators. Anything else starting with "$" is an error, so recipes stay plain data.
 */
export function resolveValue(value: unknown, ctx: RefContext, where: string, depth = 0): unknown {
  if (depth > MAX_DEPTH) throw new UsageError(`${where}: values are nested more than ${MAX_DEPTH} levels deep`);
  if (Array.isArray(value)) return value.map((v) => resolveValue(v, ctx, where, depth + 1));
  if (!isObject(value)) return value;
  const ref = Object.keys(value).find((k) => k.startsWith("$"));
  if (ref === undefined) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveValue(v, ctx, where, depth + 1)]));
  }
  const bad = (message: string): never => {
    throw new UsageError(`${where}: ${message}`);
  };
  const name = value[ref];
  switch (ref) {
    case "$param":
      return Object.hasOwn(ctx.params, String(name)) ? ctx.params[String(name)] : bad(`unknown param ${String(name)}`);
    case "$input": {
      if (!ctx.inputIds.has(String(name))) return bad(`unknown input ${String(name)}`);
      const v = ctx.inputs[String(name)];
      if (!Object.hasOwn(value, "index")) return v;
      const i = value.index;
      if (!isListIndex(i)) return bad(LIST_INDEX_ERROR);
      return Array.isArray(v) ? v[i] : undefined;
    }
    case "$asset":
      return ctx.packDir && ctx.assets?.includes(String(name))
        ? path.join(ctx.packDir, ...String(name).split("/"))
        : bad(assetRefError(String(name)));
    case "$fact":
      return getPath(ctx.facts, String(name));
    case "$var":
      return ctx.vars.has(String(name))
        ? ctx.vars.get(String(name))
        : bad(`$var ${String(name)} is used before it is defined`);
    case "$token": {
      const v = getPath(ctx.tokens, String(name));
      return typeof v === "string" && v !== "" ? v : undefined;
    }
    case "$preset": {
      const preset = Object.hasOwn(ctx.presets, String(name)) ? ctx.presets[String(name)] : undefined;
      if (!preset) bad(`preset role ${String(name)} is not in reusable/vn-presets.json`);
      const field = typeof value.field === "string" ? value.field : "id";
      const v = Object.hasOwn(preset as object, field) ? (preset as unknown as Json)[field] : undefined;
      return v === undefined || v === "" ? null : v;
    }
    default: {
      const op = Object.hasOwn(ARITHMETIC, ref) ? ARITHMETIC[ref] : undefined;
      if (!op) return bad(`unknown reference ${ref}`);
      const args = resolveValue(name, ctx, where, depth + 1);
      if (
        !Array.isArray(args) ||
        args.length === 0 ||
        !args.every((n) => typeof n === "number" && Number.isFinite(n))
      ) {
        return bad(`${ref} needs numbers`);
      }
      return clean(op(args as number[]));
    }
  }
}
