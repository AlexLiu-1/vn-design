import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { exists, listFiles, MAX_SCAN_BYTES, readJson } from "../files.js";
import { isObject, type Json, type Problem } from "../types.js";

const TEXT_SUFFIXES = new Set([".md", ".json", ".txt", ".yaml", ".yml"]);
const SIGNED_URL = /X-Amz-|[?&]Signature=|[?&]Expires=|[?&]token=/i;

async function scanSignedUrls(packDir: string): Promise<string[]> {
  const hits: string[] = [];
  for (const f of await listFiles(packDir)) {
    if (!TEXT_SUFFIXES.has(path.extname(f.rel).toLowerCase()) || path.basename(f.rel) === "local.json") continue;
    if ((await stat(f.abs)).size > MAX_SCAN_BYTES) continue;
    if (SIGNED_URL.test(await readFile(f.abs, "utf8"))) hits.push(f.rel);
  }
  return hits;
}

/** File types that run as programs; a public pack is data only (design 5.6). */
const EXECUTABLE = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".py",
  ".ps1",
  ".psm1",
  ".sh",
  ".bash",
  ".bat",
  ".cmd",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".jar",
  ".vbs",
  ".applescript",
]);

async function executables(packDir: string): Promise<string[]> {
  const hits: string[] = [];
  for (const f of await listFiles(packDir)) {
    const byName = EXECUTABLE.has(path.extname(f.rel).toLowerCase());
    // The executable bit means nothing on Windows, where every file looks executable.
    const byMode = process.platform !== "win32" && ((await stat(f.abs)).mode & 0o111) !== 0;
    if (byName || byMode) hits.push(f.rel);
  }
  return hits;
}

/** Extra checks for a pack that will be shared publicly. */
export async function checkPublic(packDir: string, m: Json, assets: Json[]): Promise<Problem[]> {
  const problems: Problem[] = [];
  const source = await readJson(path.join(packDir, "source", "source.json"));
  if (isObject(source) && typeof source.original_file === "string" && /[\\/]/.test(source.original_file)) {
    problems.push({
      rule: "public.source_path",
      message: "source/source.json: original_file must be a file name, not a path",
    });
  }
  for (const a of assets) {
    if (a.rights === "reference-only") {
      problems.push({
        rule: "public.reference_only",
        message: `reference-only asset in a public pack: ${String(a.path ?? "?")}`,
      });
    }
  }
  for (const key of ["cawcut_workflows", "cawcut_apps"]) {
    if (m[key]) {
      problems.push({
        rule: "public.manifest_private_ids",
        message: `private ids in manifest: ${key} (move to local.json, name published apps instead)`,
      });
    }
  }
  for (const a of assets) {
    if (a.cawcut_asset_id) {
      problems.push({
        rule: "public.asset_private_id",
        message: `private id on asset: cawcut_asset_id in ${String(a.path)}`,
      });
    }
  }
  const refs = isObject(m.cawcut) && Array.isArray(m.cawcut.references) ? m.cawcut.references : [];
  for (const ref of refs) {
    if (isObject(ref) && (ref.workflow_id || ref.asset_id)) {
      const label =
        typeof ref.published_name === "string" && ref.published_name ? ref.published_name : JSON.stringify(ref);
      problems.push({ rule: "public.cawcut_ref_private_id", message: `private id in cawcut.references: ${label}` });
    }
  }
  if (await exists(path.join(packDir, "local.json"))) {
    problems.push({
      rule: "public.local_json",
      message: "local.json present: it holds private ids, remove it before publishing",
    });
  }
  for (const rel of await executables(packDir)) {
    problems.push({ rule: "public.executable", message: `executable file in a public pack: ${rel}` });
  }
  for (const rel of await scanSignedUrls(packDir)) {
    problems.push({ rule: "public.signed_url", message: `possible signed URL in ${rel}` });
  }
  return problems;
}
