import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";
import { inRange, MAX_SECONDS } from "../util/numbers.js";

/** What a rig timeline's `params` may set (each optional): the numbers of the motion rules, with their ranges. */
export const RIG_PARAMS = {
  // the share of an effect after which the reaction expression gives way to the held one, and the share at which the head is at its widest tilt
  react_share: { default: 0.4, min: 0.05, max: 0.95 },
  tilt_at: { default: 0.72, min: 0.1, max: 0.99 },
  // the lean (the other way) at the end of the reaction, and the widest tilt, in degrees
  lean_deg: { default: 3, min: 0, max: 30 },
  tilt_deg: { default: 7, min: 0, max: 30 },
  // how long the headwear takes to pop in, how far below its place it starts (px of the canvas) and how many degrees extra it is turned
  pop_sec: { default: 0.25, min: 0.06, max: 5 },
  pop_dy_px: { default: 45, min: -1000, max: 1000 },
  pop_rot_deg: { default: -10, min: -90, max: 90 },
  // which side the first tilt goes (1 or -1); the sides then alternate
  start_sign: { default: 1, min: -1, max: 1 },
} as const;
export type RigParamName = keyof typeof RIG_PARAMS;

/** The shortest length of an effect or of the greeting. */
const MIN_LENGTH = 0.05;

export interface RigEffect {
  name?: string;
  t0: number;
  D: number;
  react: string;
  hold: string;
  hats: string[];
}
/** A timeline of effects (`facts.timeline`), checked for its shape: what the rig has (expressions, headwear) is the block's to check. */
export interface RigTimeline {
  total: number;
  intro: { D: number; expr: string };
  /** The params the timeline sets, not the defaults. */
  params: Partial<Record<RigParamName, number>>;
  effects: RigEffect[];
}

/** A number from min to max, or a usage error at `at`. */
export const num = (v: unknown, at: string, min: number, max: number): number => {
  if (!inRange(v, min, max)) throw new UsageError(`${at}: must be a number from ${min} to ${max}`);
  return v;
};
export const objectOf = (v: unknown, at: string): Record<string, unknown> => {
  if (!isObject(v)) throw new UsageError(`${at}: must be an object`);
  return v;
};
/** The motion numbers an object sets (the rig's defaults, or a timeline's own): known names, each in its range. */
export function checkParams(value: unknown, at: string): Partial<Record<RigParamName, number>> {
  const given = value === undefined ? {} : objectOf(value, at);
  for (const k of Object.keys(given)) {
    if (!Object.hasOwn(RIG_PARAMS, k))
      throw new UsageError(`${at}.${k}: unknown (${Object.keys(RIG_PARAMS).join(", ")})`);
  }
  return Object.fromEntries(
    Object.entries(given).map(([k, v]) => {
      const p = RIG_PARAMS[k as RigParamName];
      return [k, num(v, `${at}.${k}`, p.min, p.max)];
    }),
  );
}
const code = (v: unknown, at: string): string => {
  if (typeof v !== "string" || v === "") throw new UsageError(`${at}: must be the name of an expression`);
  return v;
};

/** A timeline's shape: its length, the greeting, the motion numbers it sets and the effects in time order, none past the end. */
export function checkTimeline(value: unknown, at: string): RigTimeline {
  const o = objectOf(value, at);
  const total = num(o.total_sec, `${at}.total_sec`, MIN_LENGTH, MAX_SECONDS);
  const intro = objectOf(o.intro, `${at}.intro`);
  const params = checkParams(o.params, `${at}.params`);
  if (!Array.isArray(o.effects) || o.effects.length === 0) {
    throw new UsageError(`${at}.effects: needs at least one effect`);
  }
  let end = 0;
  const effects = o.effects.map((raw, i): RigEffect => {
    const here = `${at}.effects[${i}]`;
    const e = objectOf(raw, here);
    const t0 = num(e.t0, `${here}.t0`, 0, MAX_SECONDS);
    const D = num(e.D, `${here}.D`, MIN_LENGTH, MAX_SECONDS);
    if (t0 < end - 1e-9) throw new UsageError(`${here}.t0: starts before the effect before it ends (${end} s)`);
    end = t0 + D;
    if (end > total + 1e-9) {
      throw new UsageError(`${here}: ends at ${Math.round(end * 1000) / 1000} s, after total_sec (${total} s)`);
    }
    const hats = e.hats === undefined ? [] : e.hats;
    if (!Array.isArray(hats) || !hats.every((h) => typeof h === "string" && h !== "")) {
      throw new UsageError(`${here}.hats: must be a list of headwear names`);
    }
    return {
      ...(typeof e.name === "string" ? { name: e.name } : {}),
      t0,
      D,
      react: code(e.react, `${here}.react`),
      hold: code(e.hold, `${here}.hold`),
      hats: hats as string[],
    };
  });
  return {
    total,
    intro: { D: num(intro.D, `${at}.intro.D`, MIN_LENGTH, MAX_SECONDS), expr: code(intro.expr, `${at}.intro.expr`) },
    params,
    effects,
  };
}
