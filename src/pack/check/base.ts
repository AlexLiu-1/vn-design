import path from "node:path";
import { exists } from "../files.js";
import { normalizeAssetPath, usesCawcut } from "../manifest.js";
import { type Json, type Problem, REQUIRED_DOCS, RIGHTS } from "../types.js";

/** The human-readable documents every pack needs. */
export async function checkDocs(packDir: string): Promise<Problem[]> {
  const problems: Problem[] = [];
  for (const doc of REQUIRED_DOCS) {
    if (doc === "manifest.json") continue;
    if (!(await exists(path.join(packDir, doc))))
      problems.push({ rule: "docs.missing", message: `missing doc: ${doc}` });
  }
  return problems;
}

/** Each asset has a path inside the pack, an existing file and a rights mark that fits its folder. */
export async function checkAssets(packDir: string, assets: Json[]): Promise<Problem[]> {
  const problems: Problem[] = [];
  for (const asset of assets) {
    const raw = asset.path;
    if (typeof raw !== "string" || raw === "") {
      problems.push({ rule: "asset.no_path", message: "asset without a path" });
      continue;
    }
    const rel = normalizeAssetPath(raw);
    if (rel === null) {
      problems.push({ rule: "asset.outside_pack", message: `asset path outside the pack: ${raw}` });
      continue;
    }
    if (!(await exists(path.join(packDir, rel))))
      problems.push({ rule: "asset.missing_file", message: `missing file: ${raw}` });
    if (!(RIGHTS as readonly unknown[]).includes(asset.rights)) {
      problems.push({ rule: "asset.rights_unset", message: `rights not set: ${raw}` });
    }
    if (rel.startsWith("reusable/") && asset.rights === "reference-only") {
      problems.push({
        rule: "asset.reference_only_in_reusable",
        message: `reference-only asset inside reusable/: ${raw}`,
      });
    }
  }
  return problems;
}

/** Paths of the assets marked as CawCut generation references. */
export function generationPaths(assets: Json[]): string[] {
  return assets.filter((a) => a.for_generation && typeof a.path === "string" && a.path).map((a) => a.path as string);
}

/** 1-3 generation references when the CawCut layer is on, none when it is off. */
export function checkGeneration(manifest: Json, gen: string[]): Problem[] {
  if (usesCawcut(manifest)) {
    return gen.length >= 1 && gen.length <= 3
      ? []
      : [{ rule: "generation.count", message: `for_generation should be 1-3 assets, found ${gen.length}` }];
  }
  return gen.length
    ? [
        {
          rule: "generation.disabled",
          message: `the CawCut layer is disabled but ${gen.length} assets are marked for_generation (expected 0)`,
        },
      ]
    : [];
}
