import { writeFile } from "node:fs/promises";
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { readManifest, usesCawcut } from "./manifest.js";
import { isObject, type Json } from "./types.js";

/** Insert or replace manifest assets by path; returns the new asset count. */
export async function mergeAssets(packDir: string, entries: unknown[]): Promise<number> {
  const { manifest, problems } = await readManifest(packDir);
  if (!manifest) throw new UsageError(problems[0]?.message ?? "manifest.json is not usable");
  for (const e of entries) {
    if (!isObject(e) || typeof e.path !== "string" || e.path === "") throw new UsageError("every entry needs a path");
  }
  const cawcutOn = usesCawcut(manifest);
  const byPath = new Map<string, Json>();
  for (const a of Array.isArray(manifest.assets) ? manifest.assets.filter(isObject) : []) byPath.set(String(a.path), a);
  for (const entry of entries as Json[]) {
    const base: Json = { rights: "reference-only", for_generation: false, use: ["visual reference"] };
    if (cawcutOn) base.cawcut_asset_id = null;
    const old = byPath.get(entry.path as string) ?? {};
    const merged: Json = { ...base, ...old, ...entry };
    if (old.cawcut_asset_id && !entry.cawcut_asset_id) merged.cawcut_asset_id = old.cawcut_asset_id;
    byPath.set(entry.path as string, merged);
  }
  manifest.assets = [...byPath.values()];
  await writeFile(path.join(packDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return byPath.size;
}
