/** The preset palettes of the skill (palettes/palettes.json), and the custom palette a user can name instead. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError } from "../cli/errors.js";
import { isHex } from "../util/colour.js";
import { type DerivedPalette, derive, type PaletteInput, SLOT_NAMES } from "./derive.js";

const ID = /^[a-z0-9][a-z0-9-]*$/;

export interface Preset extends PaletteInput {
  no: string;
}

let cache: Preset[] | undefined;

/** Where palettes.json is: VN_DESIGN_PALETTES, or a palettes/ folder of the skill next to or above this code. */
export function registryPath(): string {
  const env = process.env.VN_DESIGN_PALETTES;
  if (env) return env;
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    for (const rel of ["palettes/palettes.json", "skills/vn-design/palettes/palettes.json"]) {
      const file = path.join(dir, ...rel.split("/"));
      try {
        readFileSync(file);
        return file;
      } catch {
        // keep looking
      }
    }
    dir = path.dirname(dir);
  }
  throw new UsageError("palettes.json was not found: reinstall the skill or set VN_DESIGN_PALETTES to the file");
}

/** The presets, read once; a bad file is a usage error that names the entry. */
export function presets(): Preset[] {
  if (cache) return cache;
  const file = registryPath();
  const raw = JSON.parse(readFileSync(file, "utf8")) as { palettes?: unknown };
  if (!Array.isArray(raw.palettes)) throw new UsageError(`${file}: palettes must be a list`);
  const seen = new Set<string>();
  cache = raw.palettes.map((e, i): Preset => {
    const x = e as Record<string, unknown>;
    const at = `${file}: palettes[${i}]`;
    if (typeof x.id !== "string" || !ID.test(x.id))
      throw new UsageError(`${at} needs an id of lowercase letters, digits and -`);
    if (seen.has(x.id)) throw new UsageError(`${at}: duplicate id ${x.id}`);
    seen.add(x.id);
    if (!isHex(x.bg) || !isHex(x.accent)) throw new UsageError(`${at} (${x.id}): bg and accent must be #RRGGBB`);
    const overrides: Record<string, string> = {};
    if (x.overrides !== undefined) {
      for (const [slot, v] of Object.entries((x.overrides ?? {}) as Record<string, unknown>)) {
        if (!(SLOT_NAMES as readonly string[]).includes(slot) || !isHex(v)) {
          throw new UsageError(`${at} (${x.id}): overrides.${slot} is not a slot with a #RRGGBB value`);
        }
        overrides[slot] = v as string;
      }
    }
    return {
      no: String(x.no ?? String(i + 1).padStart(2, "0")),
      id: x.id,
      name: String(x.name ?? x.id),
      bg: (x.bg as string).toUpperCase(),
      accent: (x.accent as string).toUpperCase(),
      ...(Object.keys(overrides).length ? { overrides } : {}),
    };
  });
  return cache;
}

/**
 * A palette from what the user named: a preset id, its display number (`no`), or `custom:<bg>:<accent>` with six hex digits
 * each (`custom:101211:D1FA65`).
 */
export function resolvePalette(spec: string): DerivedPalette {
  const custom = /^custom:#?([0-9a-fA-F]{6}):#?([0-9a-fA-F]{6})$/.exec(spec);
  if (custom) {
    const bg = `#${custom[1]}`.toUpperCase();
    const accent = `#${custom[2]}`.toUpperCase();
    return derive({
      id: `custom-${custom[1]}-${custom[2]}`.toLowerCase(),
      name: `Custom ${bg} / ${accent}`,
      bg,
      accent,
    });
  }
  const all = presets();
  const found = all.find((p) => p.id === spec) ?? all.find((p) => p.no === spec || Number(p.no) === Number(spec));
  if (!found || !/^[a-z0-9-]+$/i.test(spec)) {
    throw new UsageError(
      `no palette ${spec}: give a preset id (${all.map((p) => p.id).join(", ")}), its number, or custom:<bg>:<accent> (six hex digits each)`,
    );
  }
  return derive(found);
}
