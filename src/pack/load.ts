import path from "node:path";
import type { BuildRecipe } from "../recipe/types.js";
import { readJson } from "./files.js";
import { readManifest } from "./manifest.js";
import { findPrograms } from "./programs.js";
import { isObject, type Json } from "./types.js";

export interface PackInput {
  id: string;
  role: string;
  type: string;
  /** 1 = one value; a larger number or a text (older packs, e.g. "12 or more") = a list of values. */
  count?: number | string;
  constraints?: Json;
  /** Inputs are required unless marked optional. */
  optional?: boolean;
}

/** Input types whose values are file paths. */
const MEDIA_INPUT_TYPES = new Set(["image", "video", "audio", "subtitles"]);

/** An input value: one path or text, or a list of them for list inputs. */
export type InputValue = string | string[];
export type Inputs = Record<string, InputValue>;

/** Whether an input takes a list of values (its count is above 1 or given as text). */
export function isListInput(input: PackInput): boolean {
  return typeof input.count === "string" || (typeof input.count === "number" && input.count > 1);
}

/** Whether an input's value is a media file path (as opposed to text). */
export function isMediaInput(input: PackInput): boolean {
  return MEDIA_INPUT_TYPES.has(input.type);
}

export interface ChecklistItem {
  id: string;
  text: string;
}

export interface Preset {
  kind: string;
  id: string | null;
  tool_value?: string | null;
  pro?: boolean;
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
  build: BuildRecipe | null;
  /** Files of the pack that run as programs (relative paths). vn-design never runs them. */
  programs: string[];
  warnings: string[];
}

const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);

/** Load a pack; missing or unreadable data files become empty values plus a warning. */
export async function loadPack(dir: string): Promise<LoadedPack> {
  const { manifest, problems } = await readManifest(dir);
  if (!manifest) throw new Error(problems[0]?.message ?? "manifest.json is not usable");
  const warnings: string[] = [];
  const data = async (rel: string, optional = false): Promise<Json | undefined> => {
    const v = await readJson(path.join(dir, ...rel.split("/")));
    if (isObject(v)) return v;
    if (!optional) warnings.push(`${rel} missing or invalid`);
    return undefined;
  };
  const tokens = (await data("tokens/tokens.json")) ?? {};
  const checklist = (await data("checklist.json"))?.items;
  const feasibility = (await data("feasibility.json"))?.effects;
  const unrecovered = (await data("unrecovered.json"))?.items;
  const presetsFile = await data("reusable/vn-presets.json", true);
  // Only the shape is checked here; checkRecipe (pack check) validates the recipe itself.
  const b = manifest.build;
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
    checklist: list(checklist).map((c) => ({ id: String(c.id), text: String(c.text) })),
    feasibility: list(feasibility),
    unrecovered: list(unrecovered),
    rules: list((await data("rules.json", true))?.items).map((r) => ({ id: String(r.id), text: String(r.text) })),
    presets: (isObject(presetsFile?.presets) ? presetsFile.presets : {}) as Record<string, Preset>,
    build: build as unknown as BuildRecipe | null,
    programs: await findPrograms(dir),
    warnings,
  };
}
