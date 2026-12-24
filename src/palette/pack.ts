/** A palette applied to one pack: its theme-map read, the palette resolved, the theme (role values) or the engine argument. */
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { readJson } from "../pack/files.js";
import type { Json } from "../pack/types.js";
import type { DerivedPalette } from "./derive.js";
import { contrastWarnings, engineArg, mapProblems, parseThemeMap, type ThemeMap, themeFromMap } from "./map.js";
import { resolvePalette } from "./registry.js";

/** `--palette x` travels through the loader as the theme id `palette:x`. */
export const PALETTE_PREFIX = "palette:";

export const THEME_MAP_FILE = "tokens/theme-map.json";

export interface PaletteUse {
  id: string;
  name: string;
  mode: "dark" | "light";
  bg: string;
  accent: string;
  /** Contrast the palette (or the pack's roles with it) falls short of. */
  warnings: string[];
  /** The argument for the pack's own script (a pack in engine mode). */
  engineArg?: string;
  engineNote?: string;
}

/** The pack's theme map, or undefined when it has none. A map with a wrong shape is a usage error naming the first problem. */
export async function readThemeMap(dir: string): Promise<ThemeMap | undefined> {
  const raw = await readJson(path.join(dir, ...THEME_MAP_FILE.split("/")));
  if (raw === undefined) return undefined;
  const { map, problems } = parseThemeMap(raw);
  if (!map) throw new UsageError(`${THEME_MAP_FILE}: ${problems[0] ?? "is not usable"}`);
  return map;
}

export interface PaletteResult {
  /** `{ colors: { role: { value } } }`: empty for a pack in engine mode. */
  theme: Json;
  use: PaletteUse;
}

/** The palette `spec` (preset id, number or custom:<bg>:<accent>) applied to the pack at `dir` with the tokens `own`. */
export async function paletteFor(dir: string, spec: string, own: Json): Promise<PaletteResult> {
  const map = await readThemeMap(dir);
  const name = path.basename(dir);
  if (!map)
    throw new UsageError(`pack ${name} has no ${THEME_MAP_FILE}: it does not support --palette yet (use --theme <id>)`);
  const palette: DerivedPalette = resolvePalette(spec);
  const use: PaletteUse = {
    id: palette.id,
    name: palette.name,
    mode: palette.mode,
    bg: palette.slots.bg,
    accent: palette.slots.accent,
    warnings: [...palette.warnings],
  };
  if (map.mode === "engine") {
    use.engineArg = engineArg(map, palette);
    if (map.engine?.note) use.engineNote = map.engine.note;
    return { theme: { colors: {} }, use };
  }
  const problems = mapProblems(map, own);
  if (problems.length) throw new UsageError(`${THEME_MAP_FILE}: ${problems[0]}`);
  const theme = themeFromMap(map, palette, own);
  use.warnings.push(...contrastWarnings(map, theme, own));
  return { theme, use };
}

/** The spec of a loader theme id, or undefined when the id is a plain theme file. */
export const paletteSpecOf = (theme: string | undefined): string | undefined =>
  theme?.startsWith(PALETTE_PREFIX) ? theme.slice(PALETTE_PREFIX.length) : undefined;

/** The loader theme id for the `--theme` and `--palette` options (they exclude each other), or undefined. */
export function themeArg(values: { theme?: unknown; palette?: unknown }): string | undefined {
  const theme = typeof values.theme === "string" ? values.theme : undefined;
  const palette = typeof values.palette === "string" ? values.palette : undefined;
  if (theme !== undefined && palette !== undefined) throw new UsageError("give --theme or --palette, not both");
  return palette !== undefined ? `${PALETTE_PREFIX}${palette}` : theme;
}
