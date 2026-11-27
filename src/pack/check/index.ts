import path from "node:path";
import { emptyTopFolders, listFiles } from "../files.js";
import { readManifest, specVersion } from "../manifest.js";
import { type CheckResult, isObject, type Json, SPEC_VERSION } from "../types.js";
import { checkAssets, checkDocs, checkGeneration, generationPaths } from "./base.js";
import { checkBuild } from "./build.js";
import { checkAssetOrigin, checkDataFiles, checkUnlistedFiles } from "./data.js";
import { checkPublic } from "./public.js";
import { checkStructure } from "./structure.js";

/** Validate a style pack against spec 2.1; with public, also check it is safe to publish. */
export async function checkPack(packDir: string, opts: { public: boolean }): Promise<CheckResult> {
  const { manifest, problems } = await readManifest(packDir);
  problems.push(...(await checkDocs(packDir)));
  const emptyFolders = await emptyTopFolders(packDir);
  if (manifest === null) {
    return { ok: false, specVersion: "(unknown)", problems, summary: null, emptyFolders };
  }
  const raw = manifest.assets ?? [];
  const list = Array.isArray(raw) ? raw : [];
  const assets: Json[] = list.filter(isObject);
  if (!Array.isArray(raw) || assets.length !== list.length) {
    problems.push({ rule: "assets.not_list", message: "assets must be a list of objects" });
  }
  const version = specVersion(manifest);
  if (version !== SPEC_VERSION) {
    problems.push({
      rule: "spec.unsupported_version",
      message: `unsupported spec_version: ${version} (supported: ${SPEC_VERSION})`,
    });
  }
  const gen = generationPaths(assets);
  problems.push(...(await checkAssets(packDir, assets)), ...checkGeneration(manifest, gen));
  problems.push(...(await checkStructure(packDir, manifest, assets)));
  problems.push(...(await checkDataFiles(packDir, manifest)), ...checkBuild(manifest));
  if (opts.public) {
    problems.push(
      ...(await checkPublic(packDir, manifest, assets)),
      ...checkAssetOrigin(assets),
      ...(await checkUnlistedFiles(packDir, assets)),
    );
  }
  const reusableFiles = (await listFiles(path.join(packDir, "reusable"))).length;
  return {
    ok: problems.length === 0,
    specVersion: version,
    problems,
    summary: { kind: manifest.kind ?? null, assets: assets.length, forGeneration: gen, reusableFiles },
    emptyFolders,
  };
}
