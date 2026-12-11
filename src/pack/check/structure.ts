import path from "node:path";
import { isDir } from "../files.js";
import { isObject, type Json, KIND_DIRS, KNOWN_KINDS, type PackKind, type Problem, VN_LISTS } from "../types.js";

function checkKind(m: Json): Problem[] {
  const kind = m.kind;
  if (!Array.isArray(kind) || kind.length === 0)
    return [{ rule: "kind.invalid", message: "kind must be a non-empty list" }];
  return kind
    .filter((k) => !(KNOWN_KINDS as readonly unknown[]).includes(k))
    .map((k) => ({ rule: "kind.unknown", message: `unknown kind: ${String(k)} (known: ${KNOWN_KINDS.join(", ")})` }));
}

const MIN_VERSION_PLATFORMS = ["windows", "macos"];

/** vn.min_version is one version text, or an object with a version for each platform: { "windows": "...", "macos": "..." }. */
function minVersionProblems(v: unknown): string[] {
  if (typeof v === "string") return v.trim() === "" ? ["vn.min_version must be filled in"] : [];
  if (!isObject(v) || Object.keys(v).length === 0) return ["vn.min_version must be filled in"];
  return Object.entries(v).flatMap(([platform, version]) => {
    if (!MIN_VERSION_PLATFORMS.includes(platform)) {
      return [`vn.min_version has an unknown platform: ${platform} (known: ${MIN_VERSION_PLATFORMS.join(", ")})`];
    }
    return typeof version === "string" && version.trim() !== "" ? [] : [`vn.min_version.${platform} must be filled in`];
  });
}

function checkVn(m: Json): Problem[] {
  const vn = m.vn;
  if (!isObject(vn)) return [{ rule: "vn.missing", message: "vn block missing" }];
  const problems: Problem[] = [];
  for (const message of minVersionProblems(vn.min_version)) problems.push({ rule: "vn.min_version", message });
  if (!("verified_on" in vn))
    problems.push({ rule: "vn.verified_on", message: "vn.verified_on missing (use null while untested)" });
  for (const key of VN_LISTS) {
    if (!Array.isArray(vn[key]))
      problems.push({ rule: "vn.list", message: `vn.${key} must be a list (empty if none)` });
  }
  return problems;
}

function checkInputs(m: Json): Problem[] {
  const inputs = m.inputs;
  if (!Array.isArray(inputs)) {
    return [
      { rule: "inputs.not_list", message: "inputs must be a list (empty if the pack has no replaceable inputs)" },
    ];
  }
  return inputs.flatMap((item, i) =>
    isObject(item) && ["id", "role", "type"].every((k) => item[k])
      ? []
      : [{ rule: "inputs.item" as const, message: `inputs[${i}] needs id, role and type` }],
  );
}

function checkCawcut(m: Json): Problem[] {
  const c = m.cawcut;
  if (!isObject(c) || typeof c.enabled !== "boolean") {
    return [{ rule: "cawcut.enabled", message: "cawcut.enabled must be true or false" }];
  }
  const refs = c.references ?? [];
  return Array.isArray(refs) ? [] : [{ rule: "cawcut.references", message: "cawcut.references must be a list" }];
}

/** Rules on the pack's declared structure: kind, vn block, inputs, CawCut layer, required folders. */
export async function checkStructure(packDir: string, m: Json, assets: Json[]): Promise<Problem[]> {
  const problems = [...checkKind(m), ...checkVn(m), ...checkInputs(m), ...checkCawcut(m)];
  if (!(await isDir(path.join(packDir, "tokens")))) {
    problems.push({ rule: "tokens.folder_missing", message: "missing folder: tokens/ (design tokens)" });
  }
  const kinds = Array.isArray(m.kind) ? (m.kind as unknown[]) : [];
  for (const k of kinds) {
    const dir = KIND_DIRS[k as PackKind];
    if (dir && !(await isDir(path.join(packDir, dir)))) {
      problems.push({ rule: "kind.folder_missing", message: `missing folder: ${dir}/ (needed by kind ${String(k)})` });
    }
  }
  const allowed: readonly unknown[] = [...KNOWN_KINDS, "core"];
  for (const a of assets) {
    if ("module" in a && !allowed.includes(a.module)) {
      problems.push({
        rule: "asset.module_unknown",
        message: `unknown module on asset ${String(a.path)}: ${String(a.module)}`,
      });
    }
  }
  return problems;
}
