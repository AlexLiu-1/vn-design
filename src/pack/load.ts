import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { type PaletteUse, paletteFor, paletteSpecOf } from "../palette/pack.js";
import type { BuildRecipe } from "../recipe/types.js";
import { isHex } from "../util/colour.js";
import { isPackJsonPath, readJson } from "./files.js";
import { normalizeAssetPath, readManifest } from "./manifest.js";
import { includes, isObject, type Json, MEDIA_INPUT_TYPES } from "./types.js";

export interface PackInput {
  id: string;
  role: string;
  type: string;
  /** 1 = one value; a larger number or a text (e.g. "any number") = a list of values. */
  count?: number | string;
  constraints?: Json;
  /** Inputs are required unless marked optional. */
  optional?: boolean;
}

/** An input value: one path or text, or a list of them for list inputs. */
export type InputValue = string | string[];
export type Inputs = Record<string, InputValue>;

/** Whether an input takes a list of values (its count is above 1 or given as text). */
export function isListInput(input: PackInput): boolean {
  return typeof input.count === "string" || (typeof input.count === "number" && input.count > 1);
}

/** Whether an input's value is a media file path (as opposed to text). */
export function isMediaInput(input: PackInput): boolean {
  return includes(MEDIA_INPUT_TYPES, input.type);
}

/** Whether an input's value is a path to a file that must exist: a media file or a JSON file (which is never inspected or uploaded). */
export function isFileInput(input: PackInput): boolean {
  return isMediaInput(input) || input.type === "json";
}

export interface ChecklistItem {
  id: string;
  text: string;
  /** For a pack with variants: the style this item is for (none: all of them). */
  variant?: string;
}

export interface Preset {
  kind: string;
  id: string | null;
  tool_value?: string | null;
  pro?: boolean;
}

/** One of the styles a pack offers: its own build recipe (a file in the pack), sharing the pack's inputs, tokens and assets. */
export interface PackVariant {
  id: string;
  /** When to use it, in a sentence: what the agent reads to choose one. */
  use: string;
  /** The recipe file, relative to the pack folder (it has the shape of a manifest's build block). */
  build: string;
}

/** A style pack parsed into the shape every other module reads. Run `checkPack` for validation. */
export interface LoadedPack {
  dir: string;
  name: string;
  version: string;
  summary: string;
  kinds: string[];
  inputs: PackInput[];
  vn: Json;
  cawcut: boolean;
  tokens: Json;
  checklist: ChecklistItem[];
  feasibility: Json[];
  unrecovered: Json[];
  /** Style rules from rules.json (optional), summarised in the brief. */
  rules: ChecklistItem[];
  presets: Record<string, Preset>;
  /** Files a recipe may name with $asset: reusable assets under reusable/, pack-relative. */
  assets: string[];
  build: BuildRecipe | null;
  /** The styles the pack offers (manifest variants); empty for a pack with one recipe. */
  variants: PackVariant[];
  /** The variant this pack was loaded for: `build` is its recipe. */
  variant?: string;
  /** The colour theme this pack was loaded with (tokens/themes/<id>.json): `tokens` already carry its colours. */
  theme?: string;
  /** The palette (`--palette`) behind the theme: what it is, what falls short of contrast, the argument for a pack's own script. */
  palette?: PaletteUse;
  /** The manifest has a build block but it has the wrong shape (a pack without any build block is script-driven). */
  buildInvalid?: boolean;
  warnings: string[];
}

const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);
const itemOf = (c: Json): ChecklistItem => ({
  id: String(c.id),
  text: String(c.text),
  ...(typeof c.variant === "string" ? { variant: c.variant } : {}),
});

/** The well-formed entries of manifest.variants; pack check reports the others. */
export function variantsOf(value: unknown): PackVariant[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .flatMap((v) =>
      typeof v.id === "string" && typeof v.use === "string" && typeof v.build === "string"
        ? [{ id: v.id, use: v.use, build: v.build }]
        : [],
    );
}

/** The pack-relative paths a recipe may name with $asset: assets marked reusable that live in reusable/. */
export function reusableAssets(assets: unknown): string[] {
  return list(assets)
    .filter((a) => a.rights === "reusable" && typeof a.path === "string")
    .map((a) => normalizeAssetPath(String(a.path)))
    .filter((p): p is string => p?.startsWith("reusable/") === true);
}

/** A pack's tokens with a colour theme applied (`own` as they are without one); a theme is for a pack with a recipe. */
export async function themedTokens(dir: string, manifest: Json, own: Json, theme?: string): Promise<Json> {
  if (theme === undefined) return own;
  const spec = paletteSpecOf(theme);
  if (spec !== undefined) {
    const r = await paletteFor(dir, spec, own);
    // a pack that draws with its own script takes the palette as an argument: its tokens stay
    return r.use.engineArg !== undefined ? own : withTheme(own, r.theme, theme);
  }
  if (!hasRecipe(manifest)) {
    throw new UsageError(
      `pack ${String(manifest.pack ?? path.basename(dir))} has no build recipe: a colour theme is for a recipe`,
    );
  }
  return withTheme(own, await readTheme(dir, theme), theme);
}

/**
 * Load a pack; missing or unreadable data files become empty values plus a warning. A pack with variants is loaded for
 * one of them (`variant`): its `build` is that variant's recipe; without one, `build` is the manifest's own (none).
 */
export async function loadPack(dir: string, variant?: string, theme?: string): Promise<LoadedPack> {
  const { manifest, problems } = await readManifest(dir);
  if (!manifest) throw new Error(problems[0]?.message ?? "manifest.json is not usable");
  const warnings: string[] = [];
  const data = async (rel: string, optional = false): Promise<Json | undefined> => {
    const v = await readJson(path.join(dir, ...rel.split("/")));
    if (isObject(v)) return v;
    if (!optional) warnings.push(`${rel} missing or invalid`);
    return undefined;
  };
  const own = (await data("tokens/tokens.json")) ?? {};
  const tokens = await themedTokens(dir, manifest, own, theme);
  const spec = paletteSpecOf(theme);
  const palette = spec !== undefined ? (await paletteFor(dir, spec, own)).use : undefined;
  const checklist = (await data("checklist.json"))?.items;
  const feasibility = (await data("feasibility.json"))?.effects;
  const unrecovered = (await data("unrecovered.json"))?.items;
  const presetsFile = await data("reusable/vn-presets.json", true);
  // Only the shape is checked here; checkRecipe (pack check) validates the recipe itself.
  const variants = variantsOf(manifest.variants);
  let b: unknown = manifest.build;
  if (variant !== undefined) {
    const chosen = variants.find((v) => v.id === variant);
    if (!chosen) {
      const known = variants.length ? `variants: ${variants.map((v) => v.id).join(", ")}` : "it has no variants";
      throw new UsageError(`pack ${String(manifest.pack ?? path.basename(dir))} has no variant ${variant} (${known})`);
    }
    // a recipe file outside the pack is not read (pack check names the problem)
    b = isPackJsonPath(chosen.build) ? await readJson(path.join(dir, ...chosen.build.split("/"))) : undefined;
  }
  const build = isObject(b) && typeof b.name === "string" && isObject(b.params) && isObject(b.stages) ? b : null;

  return {
    dir,
    name: String(manifest.pack ?? path.basename(dir)),
    version: String(manifest.version ?? "0"),
    summary: typeof manifest.summary === "string" ? manifest.summary : "",
    kinds: Array.isArray(manifest.kind) ? manifest.kind.map(String) : [],
    inputs: list(manifest.inputs) as unknown as PackInput[],
    vn: isObject(manifest.vn) ? manifest.vn : {},
    cawcut: isObject(manifest.cawcut) && manifest.cawcut.enabled === true,
    tokens,
    checklist: list(checklist).map(itemOf),
    feasibility: list(feasibility),
    unrecovered: list(unrecovered),
    rules: list((await data("rules.json", true))?.items).map(itemOf),
    presets: (isObject(presetsFile?.presets) ? presetsFile.presets : {}) as Record<string, Preset>,
    assets: reusableAssets(manifest.assets),
    build: build as unknown as BuildRecipe | null,
    variants,
    ...(variant !== undefined ? { variant } : {}),
    ...(theme !== undefined ? { theme } : {}),
    ...(palette !== undefined ? { palette } : {}),
    buildInvalid: variant !== undefined ? build === null : b !== undefined && build === null,
    warnings,
  };
}

/** A theme's id: the file name of tokens/themes/<id>.json. */
export const THEME_ID = /^[a-z0-9][a-z0-9-]*$/;

/** Whether a manifest has a build recipe (its own, or one per variant): colour themes are for a recipe. */
export const hasRecipe = (m: Json): boolean => m.build !== undefined || Array.isArray(m.variants);

/** tokens/themes/<id>.json of a pack, or a usage error naming the themes it has. */
export async function readTheme(dir: string, id: string): Promise<Json> {
  const spec = paletteSpecOf(id);
  if (spec !== undefined) {
    const own = await readJson(path.join(dir, "tokens", "tokens.json"));
    return (await paletteFor(dir, spec, isObject(own) ? own : {})).theme;
  }
  const theme = THEME_ID.test(id) ? await readJson(path.join(dir, "tokens", "themes", `${id}.json`)) : undefined;
  if (!isObject(theme)) throw new UsageError(`the pack has no theme ${id} (tokens/themes/${id}.json)`);
  return theme;
}

/**
 * A theme read against the pack's tokens: the tokens with the theme's colours in place of their own, and what is wrong
 * with it. A theme names colour roles the tokens already have and gives each a new value
 * (`{ "colors": { "accent": { "value": "#3366FF" } } }`); every other token stays.
 */
export function applyTheme(tokens: Json, theme: unknown): { tokens: Json; problems: string[] } {
  if (!isObject(theme) || !isObject(theme.colors)) return { tokens, problems: ["needs colors: { role: { value } }"] };
  const colors = isObject(tokens.colors) ? tokens.colors : {};
  const merged: Json = { ...colors };
  const problems: string[] = [];
  for (const [role, leaf] of Object.entries(theme.colors)) {
    const value = isObject(leaf) ? leaf.value : undefined;
    if (!Object.hasOwn(colors, role)) problems.push(`tokens.json has no colour role ${role}`);
    else if (!isHex(value, true)) problems.push(`colors.${role}.value must be #RRGGBB or #RRGGBBAA`);
    else merged[role] = { ...(colors[role] as Json), value };
  }
  return { tokens: { ...tokens, colors: merged }, problems };
}

/** The pack's tokens with a theme's colours, or a usage error with the first thing wrong with the theme. */
export function withTheme(tokens: Json, theme: Json, id: string): Json {
  const r = applyTheme(tokens, theme);
  if (r.problems.length) throw new UsageError(`theme ${id}: ${r.problems[0]}`);
  return r.tokens;
}
