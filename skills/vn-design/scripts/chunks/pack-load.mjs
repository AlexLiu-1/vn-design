import {
  paletteFor,
  paletteSpecOf
} from "./palette-map.mjs";
import {
  isHex
} from "./util-colour.mjs";
import {
  MEDIA_INPUT_TYPES,
  includes,
  isObject
} from "./pack-types.mjs";
import {
  isPackJsonPath,
  readJson,
  readText,
  stripBom
} from "./pack-files.mjs";
import {
  UsageError
} from "./cli-main.mjs";

// src/pack/manifest.ts
import path from "node:path";
async function readManifest(packDir) {
  const text = await readText(path.join(packDir, "manifest.json"));
  if (text === void 0) {
    return { manifest: null, problems: [{ rule: "manifest.missing", message: "missing doc: manifest.json" }] };
  }
  let data;
  try {
    data = JSON.parse(stripBom(text));
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return {
      manifest: null,
      problems: [{ rule: "manifest.invalid_json", message: `manifest.json is not valid JSON: ${detail}` }]
    };
  }
  if (!isObject(data)) {
    return {
      manifest: null,
      problems: [{ rule: "manifest.not_object", message: "manifest.json must contain a JSON object" }]
    };
  }
  return { manifest: data, problems: [] };
}
function specVersion(m) {
  return m.spec_version === void 0 ? "(missing)" : String(m.spec_version);
}
function usesCawcut(m) {
  return isObject(m.cawcut) && m.cawcut.enabled === true;
}
function normalizeAssetPath(p) {
  const slashed = p.replace(/\\/g, "/");
  if (slashed.startsWith("/") || /^[A-Za-z]:/.test(slashed)) return null;
  const norm = path.posix.normalize(slashed);
  if (norm === ".." || norm.startsWith("../")) return null;
  return norm;
}

// src/pack/load.ts
import path2 from "node:path";
function isListInput(input) {
  return typeof input.count === "string" || typeof input.count === "number" && input.count > 1;
}
function isMediaInput(input) {
  return includes(MEDIA_INPUT_TYPES, input.type);
}
function isFileInput(input) {
  return isMediaInput(input) || input.type === "json";
}
var list = (v) => Array.isArray(v) ? v.filter(isObject) : [];
var itemOf = (c) => ({
  id: String(c.id),
  text: String(c.text),
  ...typeof c.variant === "string" ? { variant: c.variant } : {}
});
function variantsOf(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(isObject).flatMap(
    (v) => typeof v.id === "string" && typeof v.use === "string" && typeof v.build === "string" ? [{ id: v.id, use: v.use, build: v.build }] : []
  );
}
function reusableAssets(assets) {
  return list(assets).filter((a) => a.rights === "reusable" && typeof a.path === "string").map((a) => normalizeAssetPath(String(a.path))).filter((p) => p?.startsWith("reusable/") === true);
}
async function themedTokens(dir, manifest, own, theme) {
  if (theme === void 0) return own;
  const spec = paletteSpecOf(theme);
  if (spec !== void 0) {
    const r = await paletteFor(dir, spec, own);
    return r.use.engineArg !== void 0 ? own : withTheme(own, r.theme, theme);
  }
  if (!hasRecipe(manifest)) {
    throw new UsageError(
      `pack ${String(manifest.pack ?? path2.basename(dir))} has no build recipe: a colour theme is for a recipe`
    );
  }
  return withTheme(own, await readTheme(dir, theme), theme);
}
async function loadPack(dir, variant, theme) {
  const { manifest, problems } = await readManifest(dir);
  if (!manifest) throw new Error(problems[0]?.message ?? "manifest.json is not usable");
  const warnings = [];
  const data = async (rel, optional = false) => {
    const v = await readJson(path2.join(dir, ...rel.split("/")));
    if (isObject(v)) return v;
    if (!optional) warnings.push(`${rel} missing or invalid`);
    return void 0;
  };
  const own = await data("tokens/tokens.json") ?? {};
  const tokens = await themedTokens(dir, manifest, own, theme);
  const spec = paletteSpecOf(theme);
  const palette = spec !== void 0 ? (await paletteFor(dir, spec, own)).use : void 0;
  const checklist = (await data("checklist.json"))?.items;
  const feasibility = (await data("feasibility.json"))?.effects;
  const unrecovered = (await data("unrecovered.json"))?.items;
  const presetsFile = await data("reusable/vn-presets.json", true);
  const variants = variantsOf(manifest.variants);
  let b = manifest.build;
  if (variant !== void 0) {
    const chosen = variants.find((v) => v.id === variant);
    if (!chosen) {
      const known = variants.length ? `variants: ${variants.map((v) => v.id).join(", ")}` : "it has no variants";
      throw new UsageError(`pack ${String(manifest.pack ?? path2.basename(dir))} has no variant ${variant} (${known})`);
    }
    b = isPackJsonPath(chosen.build) ? await readJson(path2.join(dir, ...chosen.build.split("/"))) : void 0;
  }
  const build = isObject(b) && typeof b.name === "string" && isObject(b.params) && isObject(b.stages) ? b : null;
  return {
    dir,
    name: String(manifest.pack ?? path2.basename(dir)),
    version: String(manifest.version ?? "0"),
    summary: typeof manifest.summary === "string" ? manifest.summary : "",
    kinds: Array.isArray(manifest.kind) ? manifest.kind.map(String) : [],
    inputs: list(manifest.inputs),
    vn: isObject(manifest.vn) ? manifest.vn : {},
    cawcut: isObject(manifest.cawcut) && manifest.cawcut.enabled === true,
    tokens,
    checklist: list(checklist).map(itemOf),
    feasibility: list(feasibility),
    unrecovered: list(unrecovered),
    rules: list((await data("rules.json", true))?.items).map(itemOf),
    presets: isObject(presetsFile?.presets) ? presetsFile.presets : {},
    assets: reusableAssets(manifest.assets),
    build,
    variants,
    ...variant !== void 0 ? { variant } : {},
    ...theme !== void 0 ? { theme } : {},
    ...palette !== void 0 ? { palette } : {},
    buildInvalid: variant !== void 0 ? build === null : b !== void 0 && build === null,
    warnings
  };
}
var THEME_ID = /^[a-z0-9][a-z0-9-]*$/;
var hasRecipe = (m) => m.build !== void 0 || Array.isArray(m.variants);
async function readTheme(dir, id) {
  const spec = paletteSpecOf(id);
  if (spec !== void 0) {
    const own = await readJson(path2.join(dir, "tokens", "tokens.json"));
    return (await paletteFor(dir, spec, isObject(own) ? own : {})).theme;
  }
  const theme = THEME_ID.test(id) ? await readJson(path2.join(dir, "tokens", "themes", `${id}.json`)) : void 0;
  if (!isObject(theme)) throw new UsageError(`the pack has no theme ${id} (tokens/themes/${id}.json)`);
  return theme;
}
function applyTheme(tokens, theme) {
  if (!isObject(theme) || !isObject(theme.colors)) return { tokens, problems: ["needs colors: { role: { value } }"] };
  const colors = isObject(tokens.colors) ? tokens.colors : {};
  const merged = { ...colors };
  const problems = [];
  for (const [role, leaf] of Object.entries(theme.colors)) {
    const value = isObject(leaf) ? leaf.value : void 0;
    if (!Object.hasOwn(colors, role)) problems.push(`tokens.json has no colour role ${role}`);
    else if (!isHex(value, true)) problems.push(`colors.${role}.value must be #RRGGBB or #RRGGBBAA`);
    else merged[role] = { ...colors[role], value };
  }
  return { tokens: { ...tokens, colors: merged }, problems };
}
function withTheme(tokens, theme, id) {
  const r = applyTheme(tokens, theme);
  if (r.problems.length) throw new UsageError(`theme ${id}: ${r.problems[0]}`);
  return r.tokens;
}

export {
  readManifest,
  specVersion,
  usesCawcut,
  normalizeAssetPath,
  isListInput,
  isMediaInput,
  isFileInput,
  themedTokens,
  loadPack,
  THEME_ID,
  hasRecipe,
  applyTheme
};
