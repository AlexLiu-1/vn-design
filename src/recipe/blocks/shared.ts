import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { BlockContext } from "../types.js";

/** Shortest item VN accepts (durationSec in add_clips, add_overlay, add_text). */
export const MIN_DURATION = 0.05;

/** A reference to the index-th item saved under `ref` by an earlier step. */
export const item = (ref: string, index: number) => ({ $ref: ref, index });

/** The facts must hold exactly `count` ids under `ref` (what the agent saved when it added them). */
export function requireItems(ctx: BlockContext, ref: string, count: number): void {
  if ((ctx.facts.items?.[ref]?.length ?? 0) !== count) {
    throw new UsageError(`facts.items.${ref} with ${count} ids is required for stage ${ctx.stage}`);
  }
}

/** The facts must hold at least index+1 ids under `ref`. */
export function requireIndex(ctx: BlockContext, ref: string, index: number): void {
  if ((ctx.facts.items?.[ref]?.length ?? 0) <= index) {
    const n = index + 1;
    throw new UsageError(`facts.items.${ref} needs at least ${n} ${n === 1 ? "id" : "ids"} for stage ${ctx.stage}`);
  }
}

/** The indexes 0 .. n-1. */
export const range = (n: number) => Array.from({ length: n }, (_, k) => k);

/** One VN call per listed item saved under `ref`; each step names its item as target so later stages can rebase it. */
export function eachItem(
  ctx: BlockContext,
  tool: string,
  ref: string,
  indexes: number[],
  fields: Record<string, unknown>,
): void {
  for (const k of indexes) {
    ctx.steps.add(tool, { projectId: PROJECT, itemId: item(ref, k), ...fields }, { targets: [item(ref, k)] });
  }
}

/** Whether v is a finite number from min to max. */
export const inRange = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

const FRAME_FIELDS = new Set(["x", "y", "width", "height"]);

/** A frame {x, y, width, height} as VN takes it; anything else (including other keys) is a usage error at `where`. */
export function checkFrame(f: unknown, where: string): void {
  if (isObject(f)) {
    for (const k of Object.keys(f)) {
      if (!FRAME_FIELDS.has(k)) throw new UsageError(`${where}.frame.${k}: unknown field`);
    }
  }
  const ok =
    isObject(f) &&
    inRange(f.x, -1000, 1000) &&
    inRange(f.y, -1000, 1000) &&
    inRange(f.width, 1e-6, 10) &&
    inRange(f.height, 1e-6, 10);
  if (!ok) throw new UsageError(`${where}.frame: needs x, y, width and height`);
}

type Args = Record<string, unknown>;

/** The arguments that were given (not undefined, not null), under the names VN uses: { fade_in: "fadeInSec" }. */
export function given(a: Args, names: Record<string, string>): Args {
  const out: Args = {};
  for (const [arg, field] of Object.entries(names)) {
    const v = a[arg];
    if (v !== undefined && v !== null) out[field] = v;
  }
  return out;
}

/** { [name]: fields } when there is any field, nothing otherwise (VN takes a group such as border only when set). */
export function group(name: string, fields: Args): Args {
  return Object.keys(fields).length > 0 ? { [name]: fields } : {};
}

/** At least one of the listed arguments must be given. */
export function needAtLeastOne(ctx: BlockContext, block: string, a: Args, keys: string[]): void {
  if (!keys.some((k) => a[k] !== undefined)) {
    throw new UsageError(`${ctx.where} ${block}: give at least one of ${keys.join(", ")}`);
  }
}

/** Exactly one of two arguments must be given. */
export function exactlyOne(ctx: BlockContext, block: string, a: Args, first: string, second: string): void {
  const n = [a[first], a[second]].filter((v) => v !== undefined).length;
  if (n === 0) throw new UsageError(`${ctx.where} ${block}: give ${first} or ${second}`);
  if (n === 2) throw new UsageError(`${ctx.where} ${block}: give ${first} or ${second}, not both`);
}

/** The rules every trim shares: a length or in/out points but not both, and an out point after the in point. */
export function checkTrim(ctx: BlockContext, block: string, a: Args): void {
  const { duration, trim_start: from, trim_end: to } = a as Record<string, number | undefined>;
  if (duration !== undefined && (from !== undefined || to !== undefined)) {
    throw new UsageError(`${ctx.where} ${block}: use duration or trim_start/trim_end, not both`);
  }
  if (to !== undefined && to <= (from ?? 0)) {
    throw new UsageError(`${ctx.where} ${block}.trim_end: must be after trim_start`);
  }
}

/** The same call on every clip saved under a.ref (a.count of them). */
export function everyClip(ctx: BlockContext, tool: string, a: Args, fields: Args): void {
  requireItems(ctx, a.ref as string, a.count as number);
  eachItem(ctx, tool, a.ref as string, range(a.count as number), fields);
}
