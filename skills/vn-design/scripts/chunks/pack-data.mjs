import {
  THEME_ID,
  applyTheme,
  hasRecipe
} from "./pack-load.mjs";
import {
  contrastWarnings,
  mapProblems,
  parseThemeMap,
  presets,
  resolvePalette,
  themeFromMap
} from "./palette-map.mjs";
import {
  VN_PLATFORMS,
  includes,
  isObject,
  nonEmpty
} from "./pack-types.mjs";
import {
  exists,
  listFiles,
  readJson,
  readText
} from "./pack-files.mjs";

// src/pack/check/data.ts
import path from "node:path";
var CONSTRAINT_KEYS = [
  "maxChars",
  "maxCharsEach",
  "minChars",
  "aspect",
  "minPixels",
  "minSec",
  "maxSec",
  "minCount",
  "maxCount",
  "formats"
];
var TOKEN_GROUPS = ["colors", "fonts", "type_scale", "spacing", "aspect"];
var TOKEN_SOURCES = ["measured", "seen", "inferred", "chosen", "unknown"];
var FEASIBILITY_STATUS = ["supported", "approximate", "impossible", "untested"];
var VERIFICATION_RESULTS = ["pass", "partial", "fail"];
var CHECKLIST_MIN = 8;
var CHECKLIST_MAX = 12;
var NUMERIC_KEYS = ["maxChars", "minChars", "minPixels", "minSec", "maxSec"];
var INTEGER_KEYS = ["minCount", "maxCount"];
var MIN_MAX = [
  ["minChars", "maxChars"],
  ["minSec", "maxSec"],
  ["minCount", "maxCount"]
];
var NOT_JSON = "missing or not valid JSON";
var p = (rule, message) => ({ rule, message });
function constraintProblems(c) {
  if (c === void 0) return [];
  if (!isObject(c)) return ["must be an object"];
  const out = [];
  for (const key of Object.keys(c)) {
    if (!CONSTRAINT_KEYS.includes(key)) out.push(`unknown key ${key}`);
  }
  for (const key of NUMERIC_KEYS) {
    const v = c[key];
    if (v !== void 0 && !(typeof v === "number" && v > 0)) out.push(`${key} must be a positive number`);
  }
  for (const key of INTEGER_KEYS) {
    const v = c[key];
    if (v !== void 0 && !(Number.isInteger(v) && v > 0)) out.push(`${key} must be a positive integer`);
  }
  if (c.aspect !== void 0 && !(typeof c.aspect === "string" && /^\d+:\d+$/.test(c.aspect))) {
    out.push("aspect must look like 9:16");
  }
  for (const [lo, hi] of MIN_MAX) {
    if (typeof c[lo] === "number" && typeof c[hi] === "number" && c[lo] > c[hi]) {
      out.push(`${lo} is greater than ${hi}`);
    }
  }
  const each = c.maxCharsEach;
  if (each !== void 0 && !(Array.isArray(each) && each.every((n) => Number.isInteger(n) && n > 0))) {
    out.push("maxCharsEach must be a list of positive integers, one for each entry");
  }
  const f = c.formats;
  if (f !== void 0 && !(Array.isArray(f) && f.length > 0 && f.every((x) => typeof x === "string"))) {
    out.push("formats must be a non-empty list of strings");
  }
  return out;
}
function checkInputConstraints(m) {
  if (!Array.isArray(m.inputs)) return [];
  return m.inputs.flatMap(
    (item, i) => isObject(item) ? constraintProblems(item.constraints).map((d) => p("inputs.constraints", `inputs[${i}].constraints: ${d}`)) : []
  );
}
function checkProFallback(m) {
  const list = isObject(m.vn) && Array.isArray(m.vn.pro_required) ? m.vn.pro_required : [];
  return list.flatMap((item, i) => {
    const shapeOk = isObject(item) && nonEmpty(item.resource) && nonEmpty(item.kind) && (typeof item.free_fallback === "string" || item.free_fallback === null);
    if (!shapeOk) {
      return [p("vn.pro_fallback", `vn.pro_required[${i}] needs resource, kind and free_fallback (string or null)`)];
    }
    if (item.free_fallback === null && !nonEmpty(item.note)) {
      return [p("vn.pro_fallback", `vn.pro_required[${i}] has no free fallback: explain why in note`)];
    }
    return [];
  });
}
function leafProblems(name, group, leaf) {
  const out = [];
  const t = (d) => p("tokens.source", `token ${name}: ${d}`);
  if (!isObject(leaf)) return [t("must be an object")];
  if (!includes(TOKEN_SOURCES, leaf.source)) out.push(t(`source must be one of ${TOKEN_SOURCES.join(", ")}`));
  if (group === "fonts" ? !nonEmpty(leaf.family) : leaf.value === void 0 || leaf.value === null) {
    out.push(t(group === "fonts" ? "needs family" : "needs value"));
  }
  if (leaf.source !== "unknown" && includes(TOKEN_SOURCES, leaf.source) && !nonEmpty(leaf.from)) {
    out.push(t("needs from (where it was measured or seen)"));
  }
  return out;
}
function checkTokens(tokens) {
  if (!isObject(tokens)) return [p("tokens.file", `tokens/tokens.json: ${NOT_JSON}`)];
  const out = [];
  for (const [group, body] of Object.entries(tokens)) {
    if (!TOKEN_GROUPS.includes(group)) {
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
function checkThemeMap(tokens, raw) {
  const at = "tokens/theme-map.json";
  const { map, problems } = parseThemeMap(raw);
  const out = { problems: problems.map((m) => p("tokens.palette", `${at}: ${m}`)), warnings: [] };
  if (!map) return out;
  const own = isObject(tokens) ? tokens : {};
  out.problems.push(...mapProblems(map, own).map((m) => p("tokens.palette", `${at}: ${m}`)));
  if (out.problems.length || map.mode === "engine") return out;
  const short = [];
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
function checkTheme(tokens, theme, file) {
  const at = `tokens/themes/${file}`;
  if (!THEME_ID.test(file.replace(/\.json$/, ""))) {
    return [p("tokens.theme", `${at}: the name must be lowercase letters, digits and -`)];
  }
  return applyTheme(isObject(tokens) ? tokens : {}, theme).problems.map((m) => p("tokens.theme", `${at}: ${m}`));
}
function checkCard(tokens, card) {
  if (card === void 0 || !isObject(tokens)) return [];
  const text = card.toLowerCase();
  const out = [];
  const mention = (group, field) => {
    const body = tokens[group];
    if (!isObject(body)) return;
    for (const [name, leaf] of Object.entries(body)) {
      const v = isObject(leaf) ? leaf[field] : void 0;
      if (typeof v === "string" && v.trim() && !text.includes(v.toLowerCase())) {
        out.push(p("tokens.card_mismatch", `style-card.md does not mention token ${group}.${name} (${v})`));
      }
    }
  };
  mention("colors", "value");
  mention("fonts", "family");
  return out;
}
function perVariant(items, variants) {
  const own = (v) => items.filter((i) => isObject(i) && i.variant === v).length;
  const general = items.filter((i) => !(isObject(i) && typeof i.variant === "string")).length;
  return variants.length === 0 ? [[null, items.length]] : variants.map((v) => [v, general + own(v)]);
}
var knownVariants = (variants) => variants.length ? `(${variants.join(", ")})` : "(it has no variants)";
function unknownStyles(items, variants) {
  return items.flatMap(
    (item, i) => isObject(item) && typeof item.variant === "string" && !variants.includes(item.variant) ? [`items[${i}].variant: ${item.variant} is not a style of this pack ${knownVariants(variants)}`] : []
  );
}
function checkChecklist(data, variants) {
  const c = (d) => p("checklist.invalid", `checklist.json: ${d}`);
  if (!isObject(data) || !Array.isArray(data.items)) return [c(NOT_JSON)];
  const items = data.items;
  const out = [];
  for (const [v, n] of perVariant(items, variants)) {
    if (n < CHECKLIST_MIN || n > CHECKLIST_MAX) {
      out.push(c(`${v ? `style ${v}: ` : ""}needs ${CHECKLIST_MIN}-${CHECKLIST_MAX} items, found ${n}`));
    }
  }
  out.push(...unknownStyles(items, variants).map((m) => c(m)));
  const seen = /* @__PURE__ */ new Set();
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
function checkFeasibility(data) {
  const f = (d) => p("feasibility.invalid", `feasibility.json: ${d}`);
  if (!isObject(data)) return [f(NOT_JSON)];
  if (!Array.isArray(data.effects)) return [f("effects must be a list")];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  data.effects.forEach((e, i) => {
    if (!isObject(e) || !nonEmpty(e.id) || !nonEmpty(e.name) || !includes(FEASIBILITY_STATUS, e.status)) {
      out.push(f(`effects[${i}] needs id, name and status (${FEASIBILITY_STATUS.join(", ")})`));
      return;
    }
    const id = e.id;
    if (seen.has(id)) out.push(f(`duplicate id ${id}`));
    seen.add(id);
  });
  return out;
}
function checkUnrecovered(data) {
  const u = (d) => p("unrecovered.invalid", `unrecovered.json: ${d}`);
  if (!isObject(data)) return [u(NOT_JSON)];
  if (!Array.isArray(data.items)) return [u("items must be a list")];
  return data.items.flatMap(
    (item, i) => isObject(item) && nonEmpty(item.question) && nonEmpty(item.how_to_confirm) ? [] : [u(`items[${i}] needs question and how_to_confirm`)]
  );
}
function checkExample(m, data, file = "example/inputs.json") {
  const e = (d) => p("example.invalid", `${file}: ${d}`);
  if (!isObject(data)) return [e(NOT_JSON)];
  const ids = new Set(Array.isArray(m.inputs) ? m.inputs.filter(isObject).map((i) => i.id) : []);
  return Object.keys(data).filter((k) => !ids.has(k)).map((k) => e(`unknown input ${k}`));
}
var isRun = (r) => isObject(r) && typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && includes(VN_PLATFORMS, r.platform) && nonEmpty(r.vn_version) && Array.isArray(r.checked) && Array.isArray(r.not_checked) && includes(VERIFICATION_RESULTS, r.result);
function checkVerification(present, data, variants = []) {
  if (!present) {
    return [p("verification.missing", "verification.json: missing: build the recipe once in VN and record the run")];
  }
  const v = (d) => p("verification.invalid", `verification.json: ${d}`);
  if (data === void 0) return [v("not valid JSON")];
  if (!isObject(data) || !Array.isArray(data.runs)) return [v("runs must be a list")];
  const runs = data.runs;
  const need = `needs date (YYYY-MM-DD), platform (${VN_PLATFORMS.join(" or ")}), vn_version, checked, not_checked and result (pass, partial, fail)`;
  return runs.flatMap((run, i) => {
    if (!isRun(run)) return [v(`runs[${i}] ${need}`)];
    const out = [];
    if (run.result === "partial" && run.not_checked.length === 0) {
      out.push(v(`runs[${i}] is partial: list what it did not check in not_checked`));
    }
    if (run.variant === void 0) return out;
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
var COVERAGE_UNITS = ["scene", "page", "clip", "section"];
var COVERAGE_STATUSES = ["aligned", "approximate", "missing"];
var MAX_MISSING_SHARE = 0.5;
function checkCoverage(present, data) {
  const only = (found) => ({ found, gaps: [] });
  if (!present) {
    return only([
      p("coverage.missing", "coverage.json: missing: list each unit of the reference and how the recipe makes it")
    ]);
  }
  const need = `needs unit (${COVERAGE_UNITS.join(", ")}) and items, each with ref, what, status (${COVERAGE_STATUSES.join(", ")}) and how`;
  if (!isObject(data) || !includes(COVERAGE_UNITS, data.unit) || !Array.isArray(data.items)) {
    return only([p("coverage.invalid", `coverage.json: ${need}`)]);
  }
  const bad = data.items.findIndex(
    (it) => !isObject(it) || !nonEmpty(it.ref) || !nonEmpty(it.what) || !nonEmpty(it.how) || !includes(COVERAGE_STATUSES, it.status)
  );
  if (bad >= 0) return only([p("coverage.invalid", `coverage.json: items[${bad}] ${need}`)]);
  const items = data.items;
  if (items.length === 0)
    return { found: [], gaps: [p("coverage.missing", "coverage.json: no items: list the units of the reference")] };
  const missing = items.filter((it) => it.status === "missing").length;
  const skeleton = `coverage.json: ${missing} of ${items.length} ${data.unit}s are missing: the recipe is only a skeleton of the style`;
  return { found: [], gaps: missing / items.length > MAX_MISSING_SHARE ? [p("coverage.gaps", skeleton)] : [] };
}
var MAX_RULES = 30;
var MAX_RULE_CHARS = 200;
function checkRules(data, variants) {
  const r = (d) => p("rules.invalid", `rules.json: ${d}`);
  if (!isObject(data) || !Array.isArray(data.items)) return [r(NOT_JSON)];
  const out = unknownStyles(data.items, variants).map((m) => r(m));
  for (const [v, n] of perVariant(data.items, variants)) {
    if (n > MAX_RULES) out.push(r(`${v ? `style ${v}: ` : ""}at most ${MAX_RULES} items, found ${n}`));
  }
  const seen = /* @__PURE__ */ new Set();
  data.items.forEach((item, i) => {
    const ok = isObject(item) && typeof item.id === "string" && /^R\d+$/.test(item.id) && nonEmpty(item.text) && item.text.length <= MAX_RULE_CHARS;
    if (!ok) {
      out.push(r(`items[${i}] needs an id like R1 and text of at most ${MAX_RULE_CHARS} characters`));
      return;
    }
    if (seen.has(item.id)) out.push(r(`duplicate id ${String(item.id)}`));
    seen.add(item.id);
  });
  return out;
}
async function checkDataFiles(packDir, m) {
  const at = (rel) => path.join(packDir, ...rel.split("/"));
  const problems = [];
  const warnings = [];
  const route = async (rel, found, required = false) => {
    if (!found.length) return;
    const missing = rel !== null && !await exists(at(rel));
    (required || !missing ? problems : warnings).push(...found);
  };
  const tokens = await readJson(at("tokens/tokens.json"));
  await route(null, [...checkInputConstraints(m), ...checkProFallback(m)]);
  await route("tokens/tokens.json", checkTokens(tokens));
  const themes = hasRecipe(m) ? await listFiles(at("tokens/themes")) : [];
  for (const theme of themes.filter((f) => f.rel.endsWith(".json"))) {
    await route(`tokens/themes/${theme.rel}`, checkTheme(tokens, await readJson(theme.abs), theme.rel));
  }
  const themeMap = await readJson(at("tokens/theme-map.json"));
  if (themeMap === void 0 && await exists(at("tokens/theme-map.json"))) {
    problems.push(p("tokens.palette", "tokens/theme-map.json: not valid JSON"));
  } else if (themeMap !== void 0) {
    const r = checkThemeMap(tokens, themeMap);
    problems.push(...r.problems);
    warnings.push(...r.warnings);
  }
  await route(null, checkCard(tokens, await readText(at("style-card.md"))));
  const variants = Array.isArray(m.variants) ? m.variants.filter(isObject).flatMap((v) => typeof v.id === "string" ? [v.id] : []) : [];
  await route("checklist.json", checkChecklist(await readJson(at("checklist.json")), variants), true);
  await route("feasibility.json", checkFeasibility(await readJson(at("feasibility.json"))));
  await route("unrecovered.json", checkUnrecovered(await readJson(at("unrecovered.json"))));
  const exampleFiles = /* @__PURE__ */ new Set();
  for (const v of variants.length ? variants : [null]) {
    const own = v === null ? "example/inputs.json" : `example/${v}/inputs.json`;
    exampleFiles.add(
      v !== null && !await exists(at(own)) && await exists(at("example/inputs.json")) ? "example/inputs.json" : own
    );
  }
  for (const file of exampleFiles) await route(file, checkExample(m, await readJson(at(file)), file));
  if (await exists(at("rules.json"))) {
    await route("rules.json", checkRules(await readJson(at("rules.json")), variants));
  }
  await route(
    "verification.json",
    checkVerification(await exists(at("verification.json")), await readJson(at("verification.json")), variants)
  );
  const hasCoverage = await exists(at("coverage.json"));
  const fromReference = async () => {
    const source = typeof m.source === "string" ? await readJson(at(m.source)) : void 0;
    return isObject(source) && nonEmpty(source.original_file);
  };
  if (hasCoverage || await fromReference()) {
    const coverage = checkCoverage(hasCoverage, await readJson(at("coverage.json")));
    await route("coverage.json", coverage.found);
    warnings.push(...coverage.gaps);
  }
  return { problems, warnings };
}

export {
  TOKEN_GROUPS,
  checkVerification,
  checkDataFiles
};
