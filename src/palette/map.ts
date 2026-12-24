/**
 * tokens/theme-map.json of a pack: how the pack's own colour roles take their values from a palette's standard slots.
 *
 *   { "schema": "vn-design.theme-map/1", "mode": "roles",
 *     "roles": { "ground": "bg", "ground_alt": "surface", "warm_tint": { "mix": ["bg", "accent", 0.28] } },
 *     "fixed": ["skin"], "contrast": [{ "fg": "text", "bg": "ground", "min": 4.5 }] }
 *
 * `mode: "engine"` is for a pack whose own script draws the video: it names how to hand the palette to that script
 * (`{ "engine": { "arg": "custom:{bg}:{accent}" } }`) and has no `roles`.
 */

import { isObject, type Json } from "../pack/types.js";
import { isHex } from "../util/colour.js";
import { contrast, mix, shift } from "./colour.js";
import { type DerivedPalette, SLOT_NAMES, type Slots } from "./derive.js";

export const THEME_MAP_SCHEMA = "vn-design.theme-map/1";

export type RoleEntry =
  | string
  | { slot: string; alpha?: string }
  | { mix: [string, string, number]; alpha?: string }
  | { shift: { slot: string; hue?: number; light?: number; sat?: number }; alpha?: string };

export interface ContrastPair {
  fg: string;
  bg: string;
  min: number;
}

export interface ThemeMap {
  mode: "roles" | "engine";
  roles: Record<string, RoleEntry>;
  fixed: string[];
  contrast: ContrastPair[];
  engine?: { arg: string; note?: string };
}

const isSlot = (s: unknown): boolean => typeof s === "string" && (SLOT_NAMES as readonly string[]).includes(s);
const slotOrHex = (s: unknown): boolean => isSlot(s) || isHex(s);

/** What is wrong with one role entry, or undefined. */
function entryProblem(e: unknown): string | undefined {
  if (typeof e === "string") return isSlot(e) ? undefined : `${e} is not a palette slot (${SLOT_NAMES.join(", ")})`;
  if (!isObject(e)) return "must be a slot name or an object";
  if (e.alpha !== undefined && !(typeof e.alpha === "string" && /^[0-9a-fA-F]{2}$/.test(e.alpha))) {
    return "alpha must be two hex digits";
  }
  if (typeof e.slot === "string") return isSlot(e.slot) ? undefined : `${e.slot} is not a palette slot`;
  if (Array.isArray(e.mix)) {
    const [a, b, t] = e.mix;
    return slotOrHex(a) && slotOrHex(b) && typeof t === "number" && t >= 0 && t <= 1
      ? undefined
      : "mix needs [slot or #RRGGBB, slot or #RRGGBB, amount 0-1]";
  }
  if (isObject(e.shift)) {
    const s = e.shift;
    const nums = ["hue", "light", "sat"].every((k) => s[k] === undefined || typeof s[k] === "number");
    return isSlot(s.slot) && nums ? undefined : "shift needs a slot and numbers for hue (degrees), light and sat";
  }
  return "must have slot, mix or shift";
}

/** A theme map read from JSON, or what is wrong with its shape. */
export function parseThemeMap(raw: unknown): { map?: ThemeMap; problems: string[] } {
  if (!isObject(raw)) return { problems: ["theme-map.json must be an object"] };
  const problems: string[] = [];
  if (raw.schema !== THEME_MAP_SCHEMA) problems.push(`schema must be ${THEME_MAP_SCHEMA}`);
  const mode = raw.mode === "engine" ? "engine" : raw.mode === "roles" ? "roles" : undefined;
  if (!mode) problems.push('mode must be "roles" or "engine"');
  const roles = isObject(raw.roles) ? raw.roles : {};
  if (mode === "roles" && !isObject(raw.roles)) problems.push("roles must be an object of role: entry");
  for (const [role, e] of Object.entries(roles)) {
    const why = entryProblem(e);
    if (why) problems.push(`roles.${role}: ${why}`);
  }
  const fixed = Array.isArray(raw.fixed) ? raw.fixed.filter((x): x is string => typeof x === "string") : [];
  if (raw.fixed !== undefined && fixed.length !== (raw.fixed as unknown[]).length)
    problems.push("fixed must be a list of role names");
  const pairs = Array.isArray(raw.contrast) ? raw.contrast : [];
  const contrastPairs: ContrastPair[] = [];
  pairs.forEach((c, i) => {
    if (isObject(c) && typeof c.fg === "string" && typeof c.bg === "string" && typeof c.min === "number" && c.min > 1) {
      contrastPairs.push({ fg: c.fg, bg: c.bg, min: c.min });
    } else problems.push(`contrast[${i}] needs fg, bg (role names) and min (a ratio above 1)`);
  });
  let engine: ThemeMap["engine"];
  if (mode === "engine") {
    if (isObject(raw.engine) && typeof raw.engine.arg === "string" && raw.engine.arg.includes("{")) {
      engine = { arg: raw.engine.arg, ...(typeof raw.engine.note === "string" ? { note: raw.engine.note } : {}) };
    } else problems.push('engine.arg is required in engine mode, with placeholders like "custom:{bg}:{accent}"');
  }
  if (problems.length || !mode) return { problems };
  return {
    map: {
      mode,
      roles: roles as Record<string, RoleEntry>,
      fixed,
      contrast: contrastPairs,
      ...(engine ? { engine } : {}),
    },
    problems,
  };
}

/** What is wrong with a map against the pack's colour roles: names it does not have, roles left unmapped. */
export function mapProblems(map: ThemeMap, tokens: Json): string[] {
  if (map.mode === "engine") return [];
  const colors = isObject(tokens.colors) ? tokens.colors : {};
  const has = (r: string) => Object.hasOwn(colors, r);
  const problems: string[] = [];
  for (const role of Object.keys(map.roles))
    if (!has(role)) problems.push(`roles.${role}: tokens.json has no colour role ${role}`);
  for (const role of map.fixed) {
    if (!has(role)) problems.push(`fixed: tokens.json has no colour role ${role}`);
    else if (Object.hasOwn(map.roles, role)) problems.push(`fixed: ${role} is also mapped in roles`);
  }
  const left = Object.keys(colors).filter((r) => !Object.hasOwn(map.roles, r) && !map.fixed.includes(r));
  if (left.length) problems.push(`colour roles with no mapping and not fixed: ${left.join(", ")}`);
  for (const [i, c] of map.contrast.entries()) {
    for (const r of [c.fg, c.bg]) if (!has(r)) problems.push(`contrast[${i}]: tokens.json has no colour role ${r}`);
  }
  return problems;
}

function slotValue(e: RoleEntry, slots: Slots): string {
  const pick = (s: string): string => (isHex(s) ? s.toUpperCase() : slots[s as keyof Slots]);
  if (typeof e === "string") return slots[e as keyof Slots];
  if ("slot" in e) return slots[e.slot as keyof Slots];
  if ("mix" in e) return mix(pick(e.mix[0]), pick(e.mix[1]), e.mix[2]);
  return shift(slots[e.shift.slot as keyof Slots], e.shift.hue ?? 0, e.shift.light ?? 0, e.shift.sat ?? 1);
}

/**
 * The theme a palette gives a pack: `{ colors: { role: { value } } }` for every mapped role. A role whose own value has an
 * alpha byte keeps it, and an entry's `alpha` sets one.
 */
export function themeFromMap(map: ThemeMap, palette: DerivedPalette, tokens: Json): Json {
  const own = isObject(tokens.colors) ? tokens.colors : {};
  const colors: Record<string, { value: string }> = {};
  for (const [role, e] of Object.entries(map.roles)) {
    const base = slotValue(e, palette.slots);
    const was = isObject(own[role]) ? (own[role] as Json).value : undefined;
    const alpha =
      typeof e === "object" && e.alpha ? e.alpha : typeof was === "string" && was.length === 9 ? was.slice(7) : "";
    colors[role] = { value: `${base}${alpha}`.toUpperCase() };
  }
  return { colors };
}

/** The contrast pairs of the map that the given theme falls short of. */
export function contrastWarnings(map: ThemeMap, theme: Json, tokens: Json): string[] {
  const own = isObject(tokens.colors) ? tokens.colors : {};
  const colors = isObject(theme.colors) ? theme.colors : {};
  const hex = (r: string): string | undefined => {
    const v = isObject(colors[r]) ? (colors[r] as Json).value : isObject(own[r]) ? (own[r] as Json).value : undefined;
    return typeof v === "string" ? v.slice(0, 7) : undefined;
  };
  const out: string[] = [];
  for (const c of map.contrast) {
    const [f, b] = [hex(c.fg), hex(c.bg)];
    if (f && b) {
      const ratio = contrast(f, b);
      if (ratio < c.min) out.push(`${c.fg} ${f} on ${c.bg} ${b}: contrast ${ratio.toFixed(1)}, below ${c.min}`);
    }
  }
  return out;
}

/** The argument for a pack's own script, with the palette's values in the placeholders. */
export function engineArg(map: ThemeMap, palette: DerivedPalette): string {
  const arg = map.engine?.arg ?? "";
  return arg
    .replaceAll("{bg}", palette.slots.bg.slice(1))
    .replaceAll("{accent}", palette.slots.accent.slice(1))
    .replaceAll("{id}", palette.id)
    .replaceAll("{secondary}", palette.slots.secondary.slice(1));
}
