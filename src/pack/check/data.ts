import path from "node:path";
import { contrastWarnings, mapProblems, parseThemeMap, themeFromMap } from "../../palette/map.js";
import { presets, resolvePalette } from "../../palette/registry.js";
import { exists, listFiles, readJson, readText } from "../files.js";
import { applyTheme, hasRecipe, THEME_ID } from "../load.js";
import { includes, isObject, type Json, nonEmpty, type Problem, type RuleId, VN_PLATFORMS } from "../types.js";

const CONSTRAINT_KEYS = [
  "maxChars",
  "maxCharsEach",
  "minChars",
  "aspect",
  "minPixels",
  "minSec",
  "maxSec",
  "minCount",
  "maxCount",
  "formats",
] as const;
export const TOKEN_GROUPS = ["colors", "fonts", "type_scale", "spacing", "aspect"] as const;
const TOKEN_SOURCES = ["measured", "seen", "inferred", "chosen", "unknown"] as const;
const FEASIBILITY_STATUS = ["supported", "approximate", "impossible", "untested"] as const;
const VERIFICATION_RESULTS = ["pass", "partial", "fail"] as const;
const CHECKLIST_MIN = 8;
const CHECKLIST_MAX = 12;

const NUMERIC_KEYS = ["maxChars", "minChars", "minPixels", "minSec", "maxSec"];
const INTEGER_KEYS = ["minCount", "maxCount"];
const MIN_MAX: [string, string][] = [
  ["minChars", "maxChars"],
  ["minSec", "maxSec"],
  ["minCount", "maxCount"],
];
const NOT_JSON = "missing or not valid JSON";

const p = (rule: RuleId, message: string): Problem => ({ rule, message });

function constraintProblems(c: unknown): string[] {
  if (c === undefined) return [];
  if (!isObject(c)) return ["must be an object"];
  const out: string[] = [];
  for (const key of Object.keys(c)) {
    if (!(CONSTRAINT_KEYS as readonly string[]).includes(key)) out.push(`unknown key ${key}`);
  }
  for (const key of NUMERIC_KEYS) {
    const v = c[key];
    if (v !== undefined && !(typeof v === "number" && v > 0)) out.push(`${key} must be a positive number`);
  }
  for (const key of INTEGER_KEYS) {
    const v = c[key];
    if (v !== undefined && !(Number.isInteger(v) && (v as number) > 0)) out.push(`${key} must be a positive integer`);
  }

  if (c.aspect !== undefined && !(typeof c.aspect === "string" && /^\d+:\d+$/.test(c.aspect))) {
    out.push("aspect must look like 9:16");
  }
  for (const [lo, hi] of MIN_MAX) {
    if (typeof c[lo] === "number" && typeof c[hi] === "number" && (c[lo] as number) > (c[hi] as number)) {
      out.push(`${lo} is greater than ${hi}`);
    }
  }
  const each = c.maxCharsEach;
  if (each !== undefined && !(Array.isArray(each) && each.every((n) => Number.isInteger(n) && (n as number) > 0))) {
    out.push("maxCharsEach must be a list of positive integers, one for each entry");
  }
  const f = c.formats;
  if (f !== undefined && !(Array.isArray(f) && f.length > 0 && f.every((x) => typeof x === "string"))) {
    out.push("formats must be a non-empty list of strings");
  }
  return out;
}

function checkInputConstraints(m: Json): Problem[] {
  if (!Array.isArray(m.inputs)) return [];
  return m.inputs.flatMap((item, i) =>
    isObject(item)
      ? constraintProblems(item.constraints).map((d) => p("inputs.constraints", `inputs[${i}].constraints: ${d}`))
      : [],
  );
}

function checkProFallback(m: Json): Problem[] {
  const list = isObject(m.vn) && Array.isArray(m.vn.pro_required) ? m.vn.pro_required : [];
  return list.flatMap((item, i): Problem[] => {
    const shapeOk =
      isObject(item) &&
      nonEmpty(item.resource) &&
      nonEmpty(item.kind) &&
      (typeof item.free_fallback === "string" || item.free_fallback === null);
    if (!shapeOk) {
      return [p("vn.pro_fallback", `vn.pro_required[${i}] needs resource, kind and free_fallback (string or null)`)];
    }
    if (item.free_fallback === null && !nonEmpty(item.note)) {
      return [p("vn.pro_fallback", `vn.pro_required[${i}] has no free fallback: explain why in note`)];
    }
    return [];
  });
}

function leafProblems(name: string, group: string, leaf: unknown): Problem[] {
  const out: Problem[] = [];
  const t = (d: string) => p("tokens.source", `token ${name}: ${d}`);
  if (!isObject(leaf)) return [t("must be an object")];
  if (!includes(TOKEN_SOURCES, leaf.source)) out.push(t(`source must be one of ${TOKEN_SOURCES.join(", ")}`));
  if (group === "fonts" ? !nonEmpty(leaf.family) : leaf.value === undefined || leaf.value === null) {
    out.push(t(group === "fonts" ? "needs family" : "needs value"));
  }
  if (leaf.source !== "unknown" && includes(TOKEN_SOURCES, leaf.source) && !nonEmpty(leaf.from)) {
    out.push(t("needs from (where it was measured or seen)"));
  }
  return out;
}

function checkTokens(tokens: unknown): Problem[] {
  if (!isObject(tokens)) return [p("tokens.file", `tokens/tokens.json: ${NOT_JSON}`)];
  const out: Problem[] = [];
  for (const [group, body] of Object.entries(tokens)) {
    if (!(TOKEN_GROUPS as readonly string[]).includes(group)) {
      out.push(p("tokens.file", `tokens/tokens.json: unknown token group ${group}`));
    } else if (group === "aspect") {
      out.push(...leafProblems("aspect", group, body));
    } else if (!isObject(body)) {
      out.push(p("tokens.file", `tokens/tokens.json: ${group} must be an object of named tokens`));
    } else {
      for (const [name, leaf] of Object.entries(body)) out.push(...leafProblems(`${group}.${name}`, group, leaf));
    }
  }
  return out;
}

/**
 * tokens/theme-map.json: well formed, every colour role mapped or fixed, and (as warnings) the contrast its own pairs reach with each
 * preset palette.
 */
function checkThemeMap(tokens: unknown, raw: unknown): { problems: Problem[]; warnings: Problem[] } {
  const at = "tokens/theme-map.json";
  const { map, problems } = parseThemeMap(raw);
  const out = { problems: problems.map((m) => p("tokens.palette", `${at}: ${m}`)), warnings: [] as Problem[] };
  if (!map) return out;
  const own: Json = isObject(tokens) ? tokens : {};
  out.problems.push(...mapProblems(map, own).map((m) => p("tokens.palette", `${at}: ${m}`)));
  if (out.problems.length || map.mode === "engine") return out;
  const short: string[] = [];
  for (const preset of presets()) {
    const palette = resolvePalette(preset.id);
    const theme = themeFromMap(map, palette, own);
    if (!applyTheme(own, theme).problems.length) {
      for (const w of contrastWarnings(map, theme, own)) short.push(`${preset.id}: ${w}`);
    }
  }
  if (short.length) {
    const more = short.length > 4 ? ` (and ${short.length - 4} more)` : "";
    out.warnings.push(p("tokens.palette", `${at}: contrast falls short with ${short.slice(0, 4).join("; ")}${more}`));
  }
  return out;
}

/** A theme (tokens/themes/<id>.json): new values for colour roles tokens.json already has, nothing else. */
function checkTheme(tokens: unknown, theme: unknown, file: string): Problem[] {
  const at = `tokens/themes/${file}`;
  if (!THEME_ID.test(file.replace(/\.json$/, ""))) {
    return [p("tokens.theme", `${at}: the name must be lowercase letters, digits and -`)];
  }
  return applyTheme(isObject(tokens) ? tokens : {}, theme).problems.map((m) => p("tokens.theme", `${at}: ${m}`));
}

function checkCard(tokens: unknown, card: string | undefined): Problem[] {
  if (card === undefined || !isObject(tokens)) return [];
  const text = card.toLowerCase();
  const out: Problem[] = [];
  const mention = (group: string, field: "value" | "family") => {
    const body = tokens[group];
    if (!isObject(body)) return;
    for (const [name, leaf] of Object.entries(body)) {
      const v = isObject(leaf) ? leaf[field] : undefined;
      if (typeof v === "string" && v.trim() && !text.includes(v.toLowerCase())) {
        out.push(p("tokens.card_mismatch", `style-card.md does not mention token ${group}.${name} (${v})`));
      }
    }
  };
  mention("colors", "value");
  mention("fonts", "family");
  return out;
}

/**
 * How many items each style of the pack has: the items with no `variant` count for every style. A pack without variants
 * is one style (no name).
 */
function perVariant(items: unknown[], variants: string[]): Array<[string | null, number]> {
  const own = (v: string) => items.filter((i) => isObject(i) && i.variant === v).length;
  const general = items.filter((i) => !(isObject(i) && typeof i.variant === "string")).length;
  return variants.length === 0 ? [[null, items.length]] : variants.map((v) => [v, general + own(v)]);
}

/** The variants a pack has, for a message that says a name is not one of them. */
const knownVariants = (variants: string[]) => (variants.length ? `(${variants.join(", ")})` : "(it has no variants)");

/** Items that name a style the pack does not have: they would never show. */
function unknownStyles(items: unknown[], variants: string[]): string[] {
  return items.flatMap((item, i) =>
    isObject(item) && typeof item.variant === "string" && !variants.includes(item.variant)
      ? [`items[${i}].variant: ${item.variant} is not a style of this pack ${knownVariants(variants)}`]
      : [],
  );
}

function checkChecklist(data: unknown, variants: string[]): Problem[] {
  const c = (d: string) => p("checklist.invalid", `checklist.json: ${d}`);
  if (!isObject(data) || !Array.isArray(data.items)) return [c(NOT_JSON)];
  const items = data.items;
  const out: Problem[] = [];
  for (const [v, n] of perVariant(items, variants)) {
    if (n < CHECKLIST_MIN || n > CHECKLIST_MAX) {
      out.push(c(`${v ? `style ${v}: ` : ""}needs ${CHECKLIST_MIN}-${CHECKLIST_MAX} items, found ${n}`));
    }
  }
  out.push(...unknownStyles(items, variants).map((m) => c(m)));
  const seen = new Set<string>();
  items.forEach((item, i) => {
    if (!isObject(item) || typeof item.id !== "string" || !/^C\d+$/.test(item.id) || !nonEmpty(item.text)) {
      out.push(c(`items[${i}] needs an id like C1 and text`));
      return;
    }
    if (seen.has(item.id)) out.push(c(`duplicate id ${item.id}`));
    seen.add(item.id);
  });
  return [...new Map(out.map((x) => [x.message, x])).values()];
}

function checkFeasibility(data: unknown): Problem[] {
  const f = (d: string) => p("feasibility.invalid", `feasibility.json: ${d}`);
  if (!isObject(data)) return [f(NOT_JSON)];
  if (!Array.isArray(data.effects)) return [f("effects must be a list")];
  const out: Problem[] = [];
  const seen = new Set<string>();
  data.effects.forEach((e, i) => {
    if (!isObject(e) || !nonEmpty(e.id) || !nonEmpty(e.name) || !includes(FEASIBILITY_STATUS, e.status)) {
      out.push(f(`effects[${i}] needs id, name and status (${FEASIBILITY_STATUS.join(", ")})`));
      return;
    }
    const id = e.id as string;
    if (seen.has(id)) out.push(f(`duplicate id ${id}`));
    seen.add(id);
  });
  return out;
}

function checkUnrecovered(data: unknown): Problem[] {
  const u = (d: string) => p("unrecovered.invalid", `unrecovered.json: ${d}`);
  if (!isObject(data)) return [u(NOT_JSON)];
  if (!Array.isArray(data.items)) return [u("items must be a list")];
  return data.items.flatMap((item, i) =>
    isObject(item) && nonEmpty(item.question) && nonEmpty(item.how_to_confirm)
      ? []
      : [u(`items[${i}] needs question and how_to_confirm`)],
  );
}

function checkExample(m: Json, data: unknown, file = "example/inputs.json"): Problem[] {
  const e = (d: string) => p("example.invalid", `${file}: ${d}`);
  if (!isObject(data)) return [e(NOT_JSON)];
  const ids = new Set(Array.isArray(m.inputs) ? m.inputs.filter(isObject).map((i) => i.id) : []);
  return Object.keys(data)
    .filter((k) => !ids.has(k))
    .map((k) => e(`unknown input ${k}`));
}

/** A verification run with its shape: a date, a platform, the VN version, what was and was not checked, and the result. */
const isRun = (r: unknown): r is Json & { not_checked: unknown[] } =>
  isObject(r) &&
  typeof r.date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
  includes(VN_PLATFORMS, r.platform) &&
  nonEmpty(r.vn_version) &&
  Array.isArray(r.checked) &&
  Array.isArray(r.not_checked) &&
  includes(VERIFICATION_RESULTS, r.result);

/**
 * verification.json: every run needs its shape; a `partial` run says what it did not check; a run may name the variant it
 * verified (`variant`), which must be one the pack has, once each.
 */
export function checkVerification(present: boolean, data: unknown, variants: string[] = []): Problem[] {
  if (!present) {
    return [p("verification.missing", "verification.json: missing: build the recipe once in VN and record the run")];
  }
  const v = (d: string) => p("verification.invalid", `verification.json: ${d}`);
  if (data === undefined) return [v("not valid JSON")];
  if (!isObject(data) || !Array.isArray(data.runs)) return [v("runs must be a list")];
  const runs: unknown[] = data.runs;
  const need = `needs date (YYYY-MM-DD), platform (${VN_PLATFORMS.join(" or ")}), vn_version, checked, not_checked and result (pass, partial, fail)`;
  return runs.flatMap((run, i) => {
    if (!isRun(run)) return [v(`runs[${i}] ${need}`)];
    const out: Problem[] = [];
    if (run.result === "partial" && run.not_checked.length === 0) {
      out.push(v(`runs[${i}] is partial: list what it did not check in not_checked`));
    }
    if (run.variant === undefined) return out;
    const at = `runs[${i}].variant`;
    const first = runs.findIndex((r) => isObject(r) && r.variant === run.variant);
    if (!nonEmpty(run.variant)) out.push(v(`${at}: must be the id of a variant`));
    else if (!variants.includes(run.variant)) {
      out.push(v(`${at}: ${run.variant} is not a variant of this pack ${knownVariants(variants)}`));
    } else if (first < i) {
      out.push(v(`${at}: ${run.variant} already has a run (runs[${first}]); keep one run for each variant`));
    }
    return out;
  });
}

const COVERAGE_UNITS = ["scene", "page", "clip", "section"] as const;
const COVERAGE_STATUSES = ["aligned", "approximate", "missing"] as const;
/** A recipe that leaves more than this share of the reference's units missing is only a skeleton of the style. */
const MAX_MISSING_SHARE = 0.5;

/**
 * coverage.json: what the recipe makes of each scene, page, clip or section of the reference. `found` are the findings
 * on the file itself; `gaps` (always warnings) say when a valid file lists nothing or leaves most of the reference missing.
 */
function checkCoverage(present: boolean, data: unknown): { found: Problem[]; gaps: Problem[] } {
  const only = (found: Problem[]) => ({ found, gaps: [] });
  if (!present) {
    return only([
      p("coverage.missing", "coverage.json: missing: list each unit of the reference and how the recipe makes it"),
    ]);
  }
  const need = `needs unit (${COVERAGE_UNITS.join(", ")}) and items, each with ref, what, status (${COVERAGE_STATUSES.join(", ")}) and how`;
  if (!isObject(data) || !includes(COVERAGE_UNITS, data.unit) || !Array.isArray(data.items)) {
    return only([p("coverage.invalid", `coverage.json: ${need}`)]);
  }
  const bad = data.items.findIndex(
    (it) =>
      !isObject(it) ||
      !nonEmpty(it.ref) ||
      !nonEmpty(it.what) ||
      !nonEmpty(it.how) ||
      !includes(COVERAGE_STATUSES, it.status),
  );
  if (bad >= 0) return only([p("coverage.invalid", `coverage.json: items[${bad}] ${need}`)]);
  const items = data.items as Json[];
  if (items.length === 0)
    return { found: [], gaps: [p("coverage.missing", "coverage.json: no items: list the units of the reference")] };
  const missing = items.filter((it) => it.status === "missing").length;
  const skeleton = `coverage.json: ${missing} of ${items.length} ${data.unit}s are missing: the recipe is only a skeleton of the style`;
  return { found: [], gaps: missing / items.length > MAX_MISSING_SHARE ? [p("coverage.gaps", skeleton)] : [] };
}

/** Rules on the data files spec 2.1 adds next to the manifest. */
const MAX_RULES = 30;
const MAX_RULE_CHARS = 200;

function checkRules(data: unknown, variants: string[]): Problem[] {
  const r = (d: string) => p("rules.invalid", `rules.json: ${d}`);
  if (!isObject(data) || !Array.isArray(data.items)) return [r(NOT_JSON)];
  const out: Problem[] = unknownStyles(data.items, variants).map((m) => r(m));
  for (const [v, n] of perVariant(data.items, variants)) {
    if (n > MAX_RULES) out.push(r(`${v ? `style ${v}: ` : ""}at most ${MAX_RULES} items, found ${n}`));
  }
  const seen = new Set<string>();
  data.items.forEach((item, i) => {
    const ok =
      isObject(item) &&
      typeof item.id === "string" &&
      /^R\d+$/.test(item.id) &&
      nonEmpty(item.text) &&
      (item.text as string).length <= MAX_RULE_CHARS;
    if (!ok) {
      out.push(r(`items[${i}] needs an id like R1 and text of at most ${MAX_RULE_CHARS} characters`));
      return;
    }
    if (seen.has(item.id as string)) out.push(r(`duplicate id ${String(item.id)}`));
    seen.add(item.id as string);
  });
  return out;
}

/**
 * Rules on the data files next to the manifest: checklist.json is required; the other files are optional (missing:
 * warning) but must be valid when present.
 */
export async function checkDataFiles(packDir: string, m: Json): Promise<{ problems: Problem[]; warnings: Problem[] }> {
  const at = (rel: string) => path.join(packDir, ...rel.split("/"));
  const problems: Problem[] = [];
  const warnings: Problem[] = [];
  const route = async (rel: string | null, found: Problem[], required = false) => {
    if (!found.length) return;
    const missing = rel !== null && !(await exists(at(rel)));
    (required || !missing ? problems : warnings).push(...found);
  };
  const tokens = await readJson(at("tokens/tokens.json"));
  await route(null, [...checkInputConstraints(m), ...checkProFallback(m)]);
  await route("tokens/tokens.json", checkTokens(tokens));
  // colour themes are for a build recipe (`--theme`); a pack without one may keep its own engine's files there
  const themes = hasRecipe(m) ? await listFiles(at("tokens/themes")) : [];
  for (const theme of themes.filter((f) => f.rel.endsWith(".json"))) {
    await route(`tokens/themes/${theme.rel}`, checkTheme(tokens, await readJson(theme.abs), theme.rel));
  }
  const themeMap = await readJson(at("tokens/theme-map.json"));
  if (themeMap === undefined && (await exists(at("tokens/theme-map.json")))) {
    problems.push(p("tokens.palette", "tokens/theme-map.json: not valid JSON"));
  } else if (themeMap !== undefined) {
    const r = checkThemeMap(tokens, themeMap);
    problems.push(...r.problems);
    warnings.push(...r.warnings);
  }
  await route(null, checkCard(tokens, await readText(at("style-card.md"))));
  const variants = Array.isArray(m.variants)
    ? m.variants.filter(isObject).flatMap((v) => (typeof v.id === "string" ? [v.id] : []))
    : [];
  await route("checklist.json", checkChecklist(await readJson(at("checklist.json")), variants), true);
  await route("feasibility.json", checkFeasibility(await readJson(at("feasibility.json"))));
  await route("unrecovered.json", checkUnrecovered(await readJson(at("unrecovered.json"))));
  // A pack with variants has the example inputs of each style in example/<style>/; a style without its own file uses the
  // shared example/inputs.json, which is then the file checked (once).
  const exampleFiles = new Set<string>();
  for (const v of variants.length ? variants : [null]) {
    const own = v === null ? "example/inputs.json" : `example/${v}/inputs.json`;
    exampleFiles.add(
      v !== null && !(await exists(at(own))) && (await exists(at("example/inputs.json"))) ? "example/inputs.json" : own,
    );
  }
  for (const file of exampleFiles) await route(file, checkExample(m, await readJson(at(file)), file));
  if (await exists(at("rules.json"))) {
    await route("rules.json", checkRules(await readJson(at("rules.json")), variants));
  }
  await route(
    "verification.json",
    checkVerification(await exists(at("verification.json")), await readJson(at("verification.json")), variants),
  );
  // coverage.json measures a recipe against a reference video: a pack designed without one may leave it out
  const hasCoverage = await exists(at("coverage.json"));
  const fromReference = async () => {
    const source = typeof m.source === "string" ? await readJson(at(m.source)) : undefined;
    return isObject(source) && nonEmpty(source.original_file);
  };
  if (hasCoverage || (await fromReference())) {
    const coverage = checkCoverage(hasCoverage, await readJson(at("coverage.json")));
    await route("coverage.json", coverage.found);
    warnings.push(...coverage.gaps);
  }
  return { problems, warnings };
}
