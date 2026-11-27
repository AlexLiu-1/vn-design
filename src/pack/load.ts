import path from "node:path";
import { readJson } from "./files.js";
import { readManifest } from "./manifest.js";
import { isObject, type Json } from "./types.js";

export interface PackInput {
  id: string;
  role: string;
  type: string;
  count?: number;
  constraints?: Json;
  /** Inputs are required unless marked optional. */
  optional?: boolean;
}

/** Input types whose values are file paths. */
const MEDIA_INPUT_TYPES = new Set(["image", "video", "audio"]);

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
  tool_value?: string;
  pro?: boolean;
}

export interface BuildBlock {
  flow: string;
  params: Json;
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
  presets: Record<string, Preset>;
  build: BuildBlock | null;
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
  const build = isObject(manifest.build) && typeof manifest.build.flow === "string" ? manifest.build : null;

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
    presets: (isObject(presetsFile?.presets) ? presetsFile.presets : {}) as Record<string, Preset>,
    build: build ? { flow: build.flow as string, params: isObject(build.params) ? build.params : {} } : null,
    warnings,
  };
}
