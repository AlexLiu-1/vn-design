import path from "node:path";
import { checkRecipe } from "../../recipe/check.js";
import { emptyTopFolders, listFiles } from "../files.js";
import { loadPack } from "../load.js";
import { readManifest, specVersion } from "../manifest.js";
import { findPrograms, programsSummary } from "../programs.js";
import { type CheckResult, isObject, type Json, type Problem, SUPPORTED_SPEC_VERSIONS } from "../types.js";
import { checkAssets, checkDocs, checkGeneration, generationPaths } from "./base.js";
import { checkAssetOrigin, checkDataFiles, checkUnlistedFiles } from "./data.js";
import { checkPublic } from "./public.js";
import { checkStructure } from "./structure.js";

/** Validate a style pack against spec 2 or 2.1; with public, also check it is safe to publish. */
export async function checkPack(packDir: string, opts: { public: boolean }): Promise<CheckResult> {
  const { manifest, problems } = await readManifest(packDir);
  problems.push(...(await checkDocs(packDir)));
  const emptyFolders = await emptyTopFolders(packDir);
  if (manifest === null) {
    return { ok: false, specVersion: "(unknown)", problems, warnings: [], summary: null, emptyFolders };
  }
  const raw = manifest.assets ?? [];
  const list = Array.isArray(raw) ? raw : [];
  const assets: Json[] = list.filter(isObject);
  if (!Array.isArray(raw) || assets.length !== list.length) {
    problems.push({ rule: "assets.not_list", message: "assets must be a list of objects" });
  }
  const version = specVersion(manifest);
  if (!(SUPPORTED_SPEC_VERSIONS as readonly string[]).includes(version)) {
    problems.push({
      rule: "spec.unsupported_version",
      message: `unsupported spec_version: ${version} (supported: ${SUPPORTED_SPEC_VERSIONS.join(", ")})`,
    });
  }
  const warnings: Problem[] = [];
  const gen = generationPaths(assets);
  problems.push(...(await checkAssets(packDir, assets)), ...checkGeneration(manifest, gen));
  problems.push(...(await checkStructure(packDir, manifest, assets)));
  const data = await checkDataFiles(packDir, manifest, version);
  problems.push(...data.problems);
  if (manifest.build !== undefined) problems.push(...checkRecipe(await loadPack(packDir), manifest.build));
  warnings.push(...data.warnings);
  const programs = await findPrograms(packDir);
  if (!opts.public) {
    // A public pack with programs already fails (public.executable); a private one passes, and says so.
    if (programs.length) {
      warnings.push({
        rule: "pack.programs",
        message: `${programsSummary(programs)}. vn-design never runs them; the skill has the agent ask the user before it runs one`,
      });
    }
  }
  if (opts.public) {
    problems.push(
      ...(await checkPublic(packDir, manifest, assets, programs)),
      ...checkAssetOrigin(assets),
      ...(await checkUnlistedFiles(packDir, assets)),
    );
  }
  const reusableFiles = (await listFiles(path.join(packDir, "reusable"))).length;
  return {
    ok: problems.length === 0,
    specVersion: version,
    problems,
    warnings,
    summary: { kind: manifest.kind ?? null, assets: assets.length, forGeneration: gen, reusableFiles },
    emptyFolders,
  };
}
