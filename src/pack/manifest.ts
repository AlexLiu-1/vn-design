import path from "node:path";
import { readText, stripBom } from "./files.js";
import { isObject, type Json, type Problem } from "./types.js";

/** Load manifest.json, tolerating a UTF-8 byte order mark. The manifest is null when it cannot be used. */
export async function readManifest(packDir: string): Promise<{ manifest: Json | null; problems: Problem[] }> {
  const text = await readText(path.join(packDir, "manifest.json"));
  if (text === undefined) {
    return { manifest: null, problems: [{ rule: "manifest.missing", message: "missing doc: manifest.json" }] };
  }
  let data: unknown;
  try {
    data = JSON.parse(stripBom(text));
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return {
      manifest: null,
      problems: [{ rule: "manifest.invalid_json", message: `manifest.json is not valid JSON: ${detail}` }],
    };
  }
  if (!isObject(data)) {
    return {
      manifest: null,
      problems: [{ rule: "manifest.not_object", message: "manifest.json must contain a JSON object" }],
    };
  }
  return { manifest: data, problems: [] };
}

/** The declared spec version, or "(missing)". */
export function specVersion(m: Json): string {
  return m.spec_version === undefined ? "(missing)" : String(m.spec_version);
}

/** Whether the pack turns on the optional CawCut layer. */
export function usesCawcut(m: Json): boolean {
  return isObject(m.cawcut) && m.cawcut.enabled === true;
}

/**
 * Turn an asset path from the manifest into a pack-relative POSIX path.
 * Backslashes are accepted; absolute paths and paths that climb out of the pack return null.
 */
export function normalizeAssetPath(p: string): string | null {
  const slashed = p.replace(/\\/g, "/");
  if (slashed.startsWith("/") || /^[A-Za-z]:/.test(slashed)) return null;
  const norm = path.posix.normalize(slashed);
  if (norm === ".." || norm.startsWith("../")) return null;
  return norm;
}
