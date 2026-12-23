import path from "node:path";
import { UsageError } from "../cli/errors.js";
import type { Inputs, Preset } from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";
import { estimateWidth } from "../text/width.js";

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
  /** The recipe's functions (`build.defs`), for $call. */
  defs?: Record<string, RecipeDef>;
  /** How many $call are open (a function that calls itself stops here). */
  calls?: number;
  /** Inside a function: arithmetic keeps every digit (outside one, the noise beyond six decimals is cut, as it always was). */
  exact?: boolean;
  /** Work left for the whole stage: each $map item and each $call takes one, so nested lists cannot run away. */
  budget?: { left: number };
}

/** A function of a recipe: named parameters, values worked out one after the other, and what it gives back. */
export interface RecipeDef {
  params: string[];
  let?: Record<string, unknown>;
  return: unknown;
}

/** The most items a $map works on (as a for_each). */
export const MAX_MAP = 500;

/** The most $map items and $call a stage may work through in all. */
export const MAX_WORK = 500_000;

/** Take one unit of a stage's work, or stop it. */
const spend = (ctx: RefContext, bad: (m: string) => never) => {
  if (ctx.budget && --ctx.budget.left < 0)
    bad(`the expressions do more than ${MAX_WORK} steps (a $map inside a $map, or a function calling itself?)`);
};

/** The most functions that may call one another. */
export const MAX_CALLS = 16;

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

/**
 * An expression that works out a value (a name, an entry of a map, a choice): it may stand for a file argument because
 * what it comes to is checked against the pack's files when the stage is built.
 */
export const isFileExpr = (v: unknown) =>
  isObject(v) && ["$var", "$get", "$at", "$if", "$default", "$call", "$map", "$flat"].some((k) => Object.hasOwn(v, k));

/** A value that counts as yes in a condition: not missing, false, 0 or empty text. */
export const truthy = (v: unknown) => v !== undefined && v !== null && v !== false && v !== 0 && v !== "";

/** The number a degrees function is given, or a usage error. */
const numberOf = (v: unknown, op: string, bad: (m: string) => never): number =>
  typeof v === "number" && Number.isFinite(v) ? v : bad(`${op} needs a number`);

/** Read a dotted path ("music.beatsSec") from a JSON value; undefined when any part is missing. */
export function getPath(value: unknown, dotted: string): unknown {
  let cur = value;
  for (const key of dotted.split(".")) {
    if (!isObject(cur) || !Object.hasOwn(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

const NO_OP = Symbol("not an operator");
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const NUMBER_OPS = ["$sin", "$cos", "$abs"];
const LIST_OPS = [
  "$round",
  "$mod",
  "$at",
  "$len",
  "$get",
  "$eq",
  "$lt",
  "$gt",
  "$merge",
  "$flat",
  "$chars",
  "$text_width",
];

/** The operators on numbers, lists and objects that are not plain arithmetic ($sin, $round, $at, $get, ...). */
function resolveOp(
  ref: string,
  name: unknown,
  ctx: RefContext,
  where: string,
  depth: number,
  bad: (message: string) => never,
): unknown {
  if (!NUMBER_OPS.includes(ref) && !LIST_OPS.includes(ref)) return NO_OP;
  const resolved = resolveValue(name, ctx, where, depth + 1);
  // the items of a list of lists, one level down: [[a, b], [c]] (as written, or as a $map gives it) is [a, b, c]
  if (ref === "$flat") {
    return Array.isArray(resolved) && resolved.every(Array.isArray)
      ? resolved.flat()
      : bad("$flat needs a list of lists");
  }
  // The arguments are a list as written ({ "$at": [list, 1] }); one written alone is one argument, a list included
  // ({ "$len": { "$var": "effects" } }), so a list that a reference gives is never taken for the arguments.
  const args = Array.isArray(name) ? (resolved as unknown[]) : [resolved];
  const n = (i: number) => numberOf(args[i], ref, bad);
  const result = opValue(ref, args, n, bad);
  // a calculation that comes to no number (a remainder by 0) is an error here, not a value for a block to stumble on
  if (typeof result === "number" && !Number.isFinite(result)) return bad(`${ref} does not come to a number`);
  return result;
}

function opValue(ref: string, args: unknown[], n: (i: number) => number, bad: (message: string) => never): unknown {
  switch (ref) {
    // angles are in degrees
    case "$sin":
      return Math.sin((n(0) * Math.PI) / 180);
    case "$cos":
      return Math.cos((n(0) * Math.PI) / 180);
    case "$abs":
      return Math.abs(n(0));
    case "$round": {
      const digits = args[1] === undefined ? 0 : n(1);
      return Math.round(n(0) * 10 ** digits) / 10 ** digits;
    }
    case "$mod":
      return n(0) - n(1) * Math.floor(n(0) / n(1));
    case "$eq":
      return JSON.stringify(args[0]) === JSON.stringify(args[1]);
    case "$lt":
      return n(0) < n(1);
    case "$gt":
      return n(0) > n(1);
    case "$len":
      return Array.isArray(args[0]) || typeof args[0] === "string"
        ? args[0].length
        : isObject(args[0])
          ? Object.keys(args[0]).length
          : bad("$len needs a list, text or object");
    case "$at": {
      const [list, i] = args;
      if (!Array.isArray(list) || !Number.isInteger(i)) return bad("$at needs [list, whole number]");
      if ((i as number) < 0 || (i as number) >= list.length) {
        return bad(`$at: no item ${String(i)} in a list of ${list.length}`);
      }
      return list[i as number];
    }
    case "$get": {
      const [obj, key] = args;
      if (!isObject(obj) || (typeof key !== "string" && typeof key !== "number"))
        return bad("$get needs [object, key]");
      if (!Object.hasOwn(obj, String(key)))
        return bad(`$get: no ${String(key)} (there is ${Object.keys(obj).join(", ")})`);
      return obj[String(key)];
    }
    case "$merge":
      return args.every(isObject) ? Object.assign({}, ...args) : bad("$merge needs objects");
    // the characters of a text, a whole one each (an accent, an emoji with a joiner, a flag): a letter for each text of a word
    case "$chars":
      return typeof args[0] === "string"
        ? Array.from(GRAPHEMES.segment(args[0]), (part) => part.segment)
        : bad("$chars needs text");
    // the width of a one-line text as a fraction of the picture's width, by the same estimate title_text uses to hold an edge
    case "$text_width": {
      const [text, look] = args;
      if (typeof text !== "string" || !isObject(look) || typeof look.size !== "number" || !(look.size > 0)) {
        return bad("$text_width needs [text, { size, font, em, letter_spacing, monospaced, text_case }]");
      }
      return estimateWidth(text, {
        size: look.size,
        em: typeof look.em === "number" ? look.em : undefined,
        font: typeof look.font === "string" ? look.font : undefined,
        letterSpacing: typeof look.letter_spacing === "number" ? look.letter_spacing : undefined,
        monospaced: look.monospaced === true,
        textCase: typeof look.text_case === "string" ? look.text_case : undefined,
      });
    }
    default:
      return NO_OP;
  }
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
      const i = resolveValue(value.index, ctx, where, depth + 1);
      if (!isListIndex(i)) return bad(LIST_INDEX_ERROR);
      return Array.isArray(v) ? v[i] : undefined;
    }
    case "$asset":
      return ctx.packDir && ctx.assets?.includes(String(name))
        ? path.join(ctx.packDir, ...String(name).split("/"))
        : bad(assetRefError(String(name)));
    case "$fact":
      return getPath(ctx.facts, String(name));
    case "$var": {
      // a name, or a name and a path into its value ("e.t0")
      const [head = "", ...rest] = String(name).split(".");
      if (!ctx.vars.has(head)) return bad(`$var ${head} is used before it is defined`);
      const v = ctx.vars.get(head);
      return rest.length === 0 ? v : getPath(v, rest.join("."));
    }
    // worked out only when needed: the branch not taken is not looked at
    case "$if": {
      const [cond, yes, no] = Array.isArray(name) ? name : [];
      if (!Array.isArray(name) || name.length !== 3) return bad("$if needs [condition, then, else]");
      return resolveValue(truthy(resolveValue(cond, ctx, where, depth + 1)) ? yes : no, ctx, where, depth + 1);
    }
    case "$default": {
      if (!Array.isArray(name) || name.length !== 2) return bad("$default needs [value, other]");
      const first = resolveValue(name[0], ctx, where, depth + 1);
      return first === undefined || first === null ? resolveValue(name[1], ctx, where, depth + 1) : first;
    }
    // { "$map": [list, "e", body] } or [list, ["e", "i"], body]: body worked out once for each item, the item (and its
    // place) under those names; the list it gives is as long as the one it was given
    case "$map": {
      if (!Array.isArray(name) || name.length !== 3) return bad('$map needs [list, "name", body]');
      const [listExpr, names, body] = name;
      const [itemName, indexName] = Array.isArray(names) ? names : [names];
      if (typeof itemName !== "string" || (indexName !== undefined && typeof indexName !== "string")) {
        return bad('$map: the names must be text, "e" or ["e", "i"]');
      }
      const list = resolveValue(listExpr, ctx, where, depth + 1);
      if (!Array.isArray(list)) return bad("$map needs a list");
      if (list.length > MAX_MAP) return bad(`$map: more than ${MAX_MAP} items`);
      return list.map((item, i) => {
        spend(ctx, bad);
        const vars = new Map(ctx.vars);
        vars.set(itemName, item);
        if (indexName !== undefined) vars.set(indexName, i);
        return resolveValue(body, { ...ctx, vars }, where, depth + 1);
      });
    }
    case "$call": {
      const [fname, given = {}] = Array.isArray(name) ? name : [name];
      const def = ctx.defs && Object.hasOwn(ctx.defs, String(fname)) ? ctx.defs[String(fname)] : undefined;
      if (!def) return bad(`$call ${String(fname)}: no such function in build.defs`);
      if ((ctx.calls ?? 0) >= MAX_CALLS) return bad(`$call ${String(fname)}: functions call each other too deep`);
      spend(ctx, bad);
      const argv = resolveValue(given, ctx, where, depth + 1);
      if (!isObject(argv)) return bad(`$call ${String(fname)}: the arguments must be an object`);
      const scope = new Map<string, unknown>();
      for (const param of def.params) {
        if (!Object.hasOwn(argv, param)) return bad(`$call ${String(fname)}: needs the argument ${param}`);
        scope.set(param, argv[param]);
      }
      const inner: RefContext = { ...ctx, vars: scope, calls: (ctx.calls ?? 0) + 1, exact: true };
      for (const [k, expr] of Object.entries(def.let ?? {})) scope.set(k, resolveValue(expr, inner, where, depth + 1));
      return resolveValue(def.return, inner, where, depth + 1);
    }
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
      const value2 = resolveOp(ref, name, ctx, where, depth, bad);
      if (value2 !== NO_OP) return value2;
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
      const result = op(args as number[]);
      if (!Number.isFinite(result)) return bad(`${ref} does not come to a number`);
      return ctx.exact ? result : clean(result);
    }
  }
}
