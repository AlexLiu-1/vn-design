import {
  isSvg
} from "./svg-files.mjs";
import {
  CALLOUT_KINDS,
  KEYFRAME_SAME_TIME,
  MAX_OVERLAYS_PER_CALL,
  PREVIEW_MAX_SIZE,
  PROJECT,
  SEQUENCE_FORMAT,
  StepList,
  checkSequence
} from "./sequence-invariants.mjs";
import {
  MAX_INLINE_SVG_BYTES
} from "./svg-audit.mjs";
import {
  spanOf,
  startsOf
} from "./util-spans.mjs";
import {
  svgRoot
} from "./svg-root.mjs";
import {
  estimateWidth
} from "./text-faces.mjs";
import {
  gridCells,
  revealOrder
} from "./flows-geometry.mjs";
import {
  charSet,
  isCjk,
  isFullWidth
} from "./text-chars.mjs";
import {
  isHex
} from "./util-colour.mjs";
import {
  round3,
  round5
} from "./util-round.mjs";
import {
  isObject
} from "./pack-types.mjs";
import {
  UsageError
} from "./cli-main.mjs";

// src/recipe/refs.ts
import path from "node:path";
var MAX_MAP = 500;
var MAX_WORK = 5e5;
var spend = (ctx, bad) => {
  if (ctx.budget && --ctx.budget.left < 0)
    bad(`the expressions do more than ${MAX_WORK} steps (a $map inside a $map, or a function calling itself?)`);
};
var MAX_CALLS = 16;
var assetRefError = (name) => `$asset ${name} is not a reusable asset of the pack (listed in assets, under reusable/)`;
var isListIndex = (i) => typeof i === "number" && Number.isInteger(i) && i >= 0;
var LIST_INDEX_ERROR = "$input index must be a whole number, 0 or more";
var ARITHMETIC = {
  $add: (a) => a.reduce((x, y) => x + y, 0),
  $sub: (a) => a.slice(1).reduce((x, y) => x - y, a[0] ?? 0),
  $mul: (a) => a.reduce((x, y) => x * y, 1),
  $div: (a) => a.slice(1).reduce((x, y) => x / y, a[0] ?? 0),
  $min: (a) => Math.min(...a),
  $max: (a) => Math.max(...a)
};
var MAX_DEPTH = 64;
var clean = (n) => Math.round(n * 1e6) / 1e6;
var isFileExpr = (v) => isObject(v) && ["$var", "$get", "$at", "$if", "$default", "$call", "$map", "$flat"].some((k) => Object.hasOwn(v, k));
var truthy = (v) => v !== void 0 && v !== null && v !== false && v !== 0 && v !== "";
var numberOf = (v, op, bad) => typeof v === "number" && Number.isFinite(v) ? v : bad(`${op} needs a number`);
function getPath(value, dotted) {
  let cur = value;
  for (const key of dotted.split(".")) {
    if (!isObject(cur) || !Object.hasOwn(cur, key)) return void 0;
    cur = cur[key];
  }
  return cur;
}
var NO_OP = /* @__PURE__ */ Symbol("not an operator");
var GRAPHEMES = new Intl.Segmenter(void 0, { granularity: "grapheme" });
var NUMBER_OPS = ["$sin", "$cos", "$abs"];
var LIST_OPS = [
  "$round",
  "$mod",
  "$at",
  "$len",
  "$get",
  "$eq",
  "$lt",
  "$gt",
  "$merge",
  "$flat",
  "$chars",
  "$text_width"
];
function resolveOp(ref, name, ctx, where, depth, bad) {
  if (!NUMBER_OPS.includes(ref) && !LIST_OPS.includes(ref)) return NO_OP;
  const resolved = resolveValue(name, ctx, where, depth + 1);
  if (ref === "$flat") {
    return Array.isArray(resolved) && resolved.every(Array.isArray) ? resolved.flat() : bad("$flat needs a list of lists");
  }
  const args = Array.isArray(name) ? resolved : [resolved];
  const n = (i) => numberOf(args[i], ref, bad);
  const result = opValue(ref, args, n, bad);
  if (typeof result === "number" && !Number.isFinite(result)) return bad(`${ref} does not come to a number`);
  return result;
}
function opValue(ref, args, n, bad) {
  switch (ref) {
    // angles are in degrees
    case "$sin":
      return Math.sin(n(0) * Math.PI / 180);
    case "$cos":
      return Math.cos(n(0) * Math.PI / 180);
    case "$abs":
      return Math.abs(n(0));
    case "$round": {
      const digits = args[1] === void 0 ? 0 : n(1);
      return Math.round(n(0) * 10 ** digits) / 10 ** digits;
    }
    case "$mod":
      return n(0) - n(1) * Math.floor(n(0) / n(1));
    case "$eq":
      return JSON.stringify(args[0]) === JSON.stringify(args[1]);
    case "$lt":
      return n(0) < n(1);
    case "$gt":
      return n(0) > n(1);
    case "$len":
      return Array.isArray(args[0]) || typeof args[0] === "string" ? args[0].length : isObject(args[0]) ? Object.keys(args[0]).length : bad("$len needs a list, text or object");
    case "$at": {
      const [list, i] = args;
      if (!Array.isArray(list) || !Number.isInteger(i)) return bad("$at needs [list, whole number]");
      if (i < 0 || i >= list.length) {
        return bad(`$at: no item ${String(i)} in a list of ${list.length}`);
      }
      return list[i];
    }
    case "$get": {
      const [obj, key] = args;
      if (!isObject(obj) || typeof key !== "string" && typeof key !== "number")
        return bad("$get needs [object, key]");
      if (!Object.hasOwn(obj, String(key)))
        return bad(`$get: no ${String(key)} (there is ${Object.keys(obj).join(", ")})`);
      return obj[String(key)];
    }
    case "$merge":
      return args.every(isObject) ? Object.assign({}, ...args) : bad("$merge needs objects");
    // the characters of a text, a whole one each (an accent, an emoji with a joiner, a flag): a letter for each text of a word
    case "$chars":
      return typeof args[0] === "string" ? Array.from(GRAPHEMES.segment(args[0]), (part) => part.segment) : bad("$chars needs text");
    // the width of a one-line text as a fraction of the picture's width, by the same estimate title_text uses to hold an edge
    case "$text_width": {
      const [text, look] = args;
      if (typeof text !== "string" || !isObject(look) || typeof look.size !== "number" || !(look.size > 0)) {
        return bad("$text_width needs [text, { size, font, em, letter_spacing, monospaced, text_case }]");
      }
      return estimateWidth(text, {
        size: look.size,
        em: typeof look.em === "number" ? look.em : void 0,
        font: typeof look.font === "string" ? look.font : void 0,
        letterSpacing: typeof look.letter_spacing === "number" ? look.letter_spacing : void 0,
        monospaced: look.monospaced === true,
        textCase: typeof look.text_case === "string" ? look.text_case : void 0
      });
    }
    default:
      return NO_OP;
  }
}
function resolveValue(value, ctx, where, depth = 0) {
  if (depth > MAX_DEPTH) throw new UsageError(`${where}: values are nested more than ${MAX_DEPTH} levels deep`);
  if (Array.isArray(value)) return value.map((v) => resolveValue(v, ctx, where, depth + 1));
  if (!isObject(value)) return value;
  const ref = Object.keys(value).find((k) => k.startsWith("$"));
  if (ref === void 0) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveValue(v, ctx, where, depth + 1)]));
  }
  const bad = (message) => {
    throw new UsageError(`${where}: ${message}`);
  };
  const name = value[ref];
  switch (ref) {
    case "$param":
      return Object.hasOwn(ctx.params, String(name)) ? ctx.params[String(name)] : bad(`unknown param ${String(name)}`);
    case "$input": {
      if (!ctx.inputIds.has(String(name))) return bad(`unknown input ${String(name)}`);
      const v = ctx.inputs[String(name)];
      if (!Object.hasOwn(value, "index")) return v;
      const i = resolveValue(value.index, ctx, where, depth + 1);
      if (!isListIndex(i)) return bad(LIST_INDEX_ERROR);
      return Array.isArray(v) ? v[i] : void 0;
    }
    case "$asset":
      return ctx.packDir && ctx.assets?.includes(String(name)) ? path.join(ctx.packDir, ...String(name).split("/")) : bad(assetRefError(String(name)));
    case "$fact":
      return getPath(ctx.facts, String(name));
    case "$var": {
      const [head = "", ...rest] = String(name).split(".");
      if (!ctx.vars.has(head)) return bad(`$var ${head} is used before it is defined`);
      const v = ctx.vars.get(head);
      return rest.length === 0 ? v : getPath(v, rest.join("."));
    }
    // worked out only when needed: the branch not taken is not looked at
    case "$if": {
      const [cond, yes, no] = Array.isArray(name) ? name : [];
      if (!Array.isArray(name) || name.length !== 3) return bad("$if needs [condition, then, else]");
      return resolveValue(truthy(resolveValue(cond, ctx, where, depth + 1)) ? yes : no, ctx, where, depth + 1);
    }
    case "$default": {
      if (!Array.isArray(name) || name.length !== 2) return bad("$default needs [value, other]");
      const first = resolveValue(name[0], ctx, where, depth + 1);
      return first === void 0 || first === null ? resolveValue(name[1], ctx, where, depth + 1) : first;
    }
    // { "$map": [list, "e", body] } or [list, ["e", "i"], body]: body worked out once for each item, the item (and its
    // place) under those names; the list it gives is as long as the one it was given
    case "$map": {
      if (!Array.isArray(name) || name.length !== 3) return bad('$map needs [list, "name", body]');
      const [listExpr, names, body] = name;
      const [itemName, indexName] = Array.isArray(names) ? names : [names];
      if (typeof itemName !== "string" || indexName !== void 0 && typeof indexName !== "string") {
        return bad('$map: the names must be text, "e" or ["e", "i"]');
      }
      const list = resolveValue(listExpr, ctx, where, depth + 1);
      if (!Array.isArray(list)) return bad("$map needs a list");
      if (list.length > MAX_MAP) return bad(`$map: more than ${MAX_MAP} items`);
      return list.map((item2, i) => {
        spend(ctx, bad);
        const vars = new Map(ctx.vars);
        vars.set(itemName, item2);
        if (indexName !== void 0) vars.set(indexName, i);
        return resolveValue(body, { ...ctx, vars }, where, depth + 1);
      });
    }
    case "$call": {
      const [fname, given2 = {}] = Array.isArray(name) ? name : [name];
      const def = ctx.defs && Object.hasOwn(ctx.defs, String(fname)) ? ctx.defs[String(fname)] : void 0;
      if (!def) return bad(`$call ${String(fname)}: no such function in build.defs`);
      if ((ctx.calls ?? 0) >= MAX_CALLS) return bad(`$call ${String(fname)}: functions call each other too deep`);
      spend(ctx, bad);
      const argv = resolveValue(given2, ctx, where, depth + 1);
      if (!isObject(argv)) return bad(`$call ${String(fname)}: the arguments must be an object`);
      const scope = /* @__PURE__ */ new Map();
      for (const param of def.params) {
        if (!Object.hasOwn(argv, param)) return bad(`$call ${String(fname)}: needs the argument ${param}`);
        scope.set(param, argv[param]);
      }
      const inner = { ...ctx, vars: scope, calls: (ctx.calls ?? 0) + 1, exact: true };
      for (const [k, expr] of Object.entries(def.let ?? {})) scope.set(k, resolveValue(expr, inner, where, depth + 1));
      return resolveValue(def.return, inner, where, depth + 1);
    }
    case "$token": {
      const v = getPath(ctx.tokens, String(name));
      return typeof v === "string" && v !== "" ? v : void 0;
    }
    case "$preset": {
      const preset = Object.hasOwn(ctx.presets, String(name)) ? ctx.presets[String(name)] : void 0;
      if (!preset) bad(`preset role ${String(name)} is not in reusable/vn-presets.json`);
      const field = typeof value.field === "string" ? value.field : "id";
      const v = Object.hasOwn(preset, field) ? preset[field] : void 0;
      return v === void 0 || v === "" ? null : v;
    }
    default: {
      const value2 = resolveOp(ref, name, ctx, where, depth, bad);
      if (value2 !== NO_OP) return value2;
      const op = Object.hasOwn(ARITHMETIC, ref) ? ARITHMETIC[ref] : void 0;
      if (!op) return bad(`unknown reference ${ref}`);
      const args = resolveValue(name, ctx, where, depth + 1);
      if (!Array.isArray(args) || args.length === 0 || !args.every((n) => typeof n === "number" && Number.isFinite(n))) {
        return bad(`${ref} needs numbers`);
      }
      const result = op(args);
      if (!Number.isFinite(result)) return bad(`${ref} does not come to a number`);
      return ctx.exact ? result : clean(result);
    }
  }
}

// src/util/numbers.ts
var inRange = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
var MAX_SECONDS = 36e4;

// src/recipe/blocks/shared.ts
var MIN_DURATION = 0.05;
var MAX_TEXT_CHARS = 2e3;
function checkTextLength(content, where) {
  if (typeof content === "string" && content.length > MAX_TEXT_CHARS) {
    throw new UsageError(`${where}: ${content.length} characters, at most ${MAX_TEXT_CHARS} (VN on Windows)`);
  }
}
var MAX_CLIPS_PER_CALL = 30;
function addOverlays(ctx, overlays) {
  for (let i = 0; i < overlays.length; i += MAX_OVERLAYS_PER_CALL) {
    ctx.steps.add(
      "add_overlay",
      { projectId: PROJECT, overlays: overlays.slice(i, i + MAX_OVERLAYS_PER_CALL) },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
}
function pathList(value, at) {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list) || !list.every((p) => typeof p === "string")) {
    throw new UsageError(`${at}: must be a path or a list of paths`);
  }
  return list;
}
var item = (ref, index) => ({ $ref: ref, index });
function requireItems(ctx, ref, count) {
  const refs = typeof ref === "string" ? [ref] : ref;
  if (refs.reduce((n, r) => n + (ctx.facts.items?.[r]?.length ?? 0), 0) !== count) {
    const what = refs.length === 1 ? `facts.items.${refs[0]}` : `facts.items of ${refs.join(", ")}`;
    throw new UsageError(`${what} with ${count} ids is required for stage ${ctx.stage}`);
  }
}
function requireIndex(ctx, ref, index) {
  if ((ctx.facts.items?.[ref]?.length ?? 0) <= index) {
    const n = index + 1;
    throw new UsageError(`facts.items.${ref} needs at least ${n} ${n === 1 ? "id" : "ids"} for stage ${ctx.stage}`);
  }
}
var MIN_CROP = 0.05;
var range = (n) => Array.from({ length: n }, (_, k) => k);
function eachItem(ctx, tool, ref, indexes, fields, extra = {}) {
  for (const k of indexes) {
    ctx.steps.add(tool, { projectId: PROJECT, itemId: item(ref, k), ...fields }, { targets: [item(ref, k)], ...extra });
  }
}
var FRAME_FIELDS = /* @__PURE__ */ new Set(["x", "y", "width", "height"]);
function checkFrame(f, where) {
  if (isObject(f)) {
    for (const k of Object.keys(f)) {
      if (!FRAME_FIELDS.has(k)) throw new UsageError(`${where}.frame.${k}: unknown field`);
    }
  }
  const ok = isObject(f) && inRange(f.x, -1e3, 1e3) && inRange(f.y, -1e3, 1e3) && inRange(f.width, 1e-6, 10) && inRange(f.height, 1e-6, 10);
  if (!ok) throw new UsageError(`${where}.frame: needs x, y, width and height`);
}
function given(a, names) {
  const out = {};
  for (const [arg, field] of Object.entries(names)) {
    const v = a[arg];
    if (v !== void 0 && v !== null) out[field] = v;
  }
  return out;
}
function nonEmpty(a, key) {
  const v = a[key];
  return typeof v === "string" && v !== "" ? v : void 0;
}
function group(name, fields) {
  return Object.keys(fields).length > 0 ? { [name]: fields } : {};
}
function needAtLeastOne(ctx, block, a, keys) {
  if (!keys.some((k) => a[k] !== void 0)) {
    throw new UsageError(`${ctx.where} ${block}: give at least one of ${keys.join(", ")}`);
  }
}
function exactlyOne(ctx, block, a, ...names) {
  const n = names.filter((k) => a[k] !== void 0).length;
  const list = names.length === 2 ? names.join(" or ") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
  if (n === 0) throw new UsageError(`${ctx.where} ${block}: give ${list}`);
  if (n > 1) {
    throw new UsageError(
      names.length === 2 ? `${ctx.where} ${block}: give ${list}, not both` : `${ctx.where} ${block}: give only one of ${names.join(", ")}`
    );
  }
}
function checkTrim(ctx, block, a) {
  const { duration, trim_start: from, trim_end: to } = a;
  if (duration !== void 0 && (from !== void 0 || to !== void 0)) {
    throw new UsageError(`${ctx.where} ${block}: use duration or trim_start/trim_end, not both`);
  }
  if (to !== void 0 && to <= (from ?? 0)) {
    throw new UsageError(`${ctx.where} ${block}.trim_end: must be after trim_start`);
  }
}
function everyClip(ctx, tool, a, fields) {
  requireItems(ctx, a.ref, a.count);
  eachItem(ctx, tool, a.ref, range(a.count), fields);
}
var TEXT_LOOK_ARGS = {
  font: { type: "string", nullable: true },
  color: { type: "string", nullable: true },
  x: { type: "number", min: 0, max: 1 },
  y: { type: "number", min: 0, max: 1 },
  font_size: { type: "number", min: 1, max: 400 },
  alignment: { type: "string", enum: ["left", "center", "right"] },
  stroke_color: { type: "string" },
  stroke_width: { type: "number", min: 0, max: 20 },
  letter_spacing: { type: "integer", min: -10, max: 100 },
  line_spacing: { type: "integer", min: -50, max: 200 },
  text_case: { type: "string", enum: ["original", "upper", "lower", "title"] },
  shadow_color: { type: "string" },
  shadow_blur: { type: "integer", min: 0, max: 100 },
  background_color: { type: "string" }
};
var TEXT_EFFECT_ARGS = {
  glow: { type: "any" },
  curve: { type: "any" }
};
var GLOW_FIELDS = ["type", "strength", "range", "color", "x", "y"];
function numberIn(v, min, max, at) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    throw new UsageError(`${at}: must be a number from ${min} to ${max}`);
  }
  return v;
}
function textEffects(a, where, block, opts = {}) {
  const out = {};
  if (a.glow !== void 0 && a.glow !== null) {
    const at = `${where} ${block}.glow`;
    if (a.glow === "none") out.glow = "none";
    else if (!isObject(a.glow)) throw new UsageError(`${at}: must be an object or none`);
    else {
      for (const k of Object.keys(a.glow)) {
        if (!GLOW_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
      }
      const g = a.glow;
      if (g.type !== void 0 && g.type !== "soft" && g.type !== "radial") {
        throw new UsageError(`${at}.type: must be soft or radial`);
      }
      if (g.type === void 0 && !opts.existingText) throw new UsageError(`${at}: a new glow needs a type`);
      for (const k of ["strength", "range"]) if (g[k] !== void 0) numberIn(g[k], 0, 100, `${at}.${k}`);
      for (const k of ["x", "y"]) {
        if (g[k] === void 0) continue;
        if (g.type === "soft") throw new UsageError(`${at}.${k}: only with the radial type`);
        numberIn(g[k], -50, 50, `${at}.${k}`);
      }
      if (g.color !== void 0 && !(typeof g.color === "string" && /^#[0-9a-fA-F]{6}$/.test(g.color))) {
        throw new UsageError(`${at}.color: must be #RRGGBB`);
      }
      out.glow = g;
    }
  }
  if (a.curve !== void 0 && a.curve !== null) {
    const at = `${where} ${block}.curve`;
    if (a.curve === "none") out.curve = "none";
    else if (!isObject(a.curve)) throw new UsageError(`${at}: must be an object or none`);
    else {
      for (const k of Object.keys(a.curve)) if (k !== "degrees") throw new UsageError(`${at}.${k}: unknown field`);
      if (a.curve.degrees !== void 0) numberIn(a.curve.degrees, -360, 360, `${at}.degrees`);
      out.curve = a.curve;
    }
  }
  return out;
}
function textLook(a, where, block, opts = {}) {
  if (a.color) colorOf(a.color, `${where} ${block}.color`, { alpha: true });
  if (a.stroke_color) colorOf(a.stroke_color, `${where} ${block}.stroke_color`, { alpha: true, none: true });
  for (const k of ["shadow_color", "background_color"]) {
    if (a[k]) colorOf(a[k], `${where} ${block}.${k}`, { alpha: true, none: true });
  }
  if (a.shadow_blur !== void 0 && (!a.shadow_color || a.shadow_color === "none") && !opts.existingText) {
    throw new UsageError(`${where} ${block}.shadow_blur: needs shadow_color`);
  }
  if (a.stroke_width !== void 0 && (!a.stroke_color || a.stroke_color === "none") && !opts.existingText) {
    throw new UsageError(`${where} ${block}.stroke_width: needs stroke_color`);
  }
  return {
    ...a.font ? { font: a.font } : {},
    ...a.color ? { color: a.color } : {},
    ...a.x !== void 0 ? { x: a.x } : {},
    ...a.y !== void 0 ? { y: a.y } : {},
    ...a.font_size !== void 0 ? { fontSize: a.font_size } : {},
    ...a.alignment ? { alignment: a.alignment } : {},
    ...a.stroke_color ? { strokeColor: a.stroke_color } : {},
    ...a.stroke_width !== void 0 ? { strokeWidth: a.stroke_width } : {},
    ...given(a, {
      letter_spacing: "letterSpacing",
      line_spacing: "lineSpacing",
      text_case: "textCase",
      shadow_blur: "shadowBlur"
    }),
    ...a.shadow_color ? { shadowColor: a.shadow_color } : {},
    ...a.background_color ? { backgroundColor: a.background_color } : {}
  };
}
function itemRefs(ctx, block, value, max) {
  const at = `${ctx.where} ${block}.items`;
  if (!Array.isArray(value) || value.length === 0) throw new UsageError(`${at}: needs at least one item`);
  if (value.length > max) throw new UsageError(`${at}: at most ${max} items`);
  const seen = /* @__PURE__ */ new Set();
  return value.map((raw, i) => {
    if (!isObject(raw) || typeof raw.ref !== "string" || raw.ref === "") {
      throw new UsageError(`${at}[${i}]: must be { "ref": name, "index": number }`);
    }
    for (const k of Object.keys(raw)) {
      if (k !== "ref" && k !== "index") throw new UsageError(`${at}[${i}].${k}: unknown field`);
    }
    const index = raw.index === void 0 ? 0 : raw.index;
    if (!isListIndex(index)) {
      throw new UsageError(`${at}[${i}].index: must be a whole number of at least 0`);
    }
    requireIndex(ctx, raw.ref, index);
    const key = `${raw.ref}#${index}`;
    if (seen.has(key)) throw new UsageError(`${at}[${i}]: ${raw.ref}[${index}] is listed twice`);
    seen.add(key);
    return item(raw.ref, index);
  });
}
var ADJUST_FIELDS = {
  brightness: { field: "brightness", min: -100, max: 100 },
  contrast: { field: "contrast", min: -100, max: 100 },
  saturation: { field: "saturation", min: -100, max: 100 },
  exposure: { field: "exposure", min: -100, max: 100 },
  temperature: { field: "temperature", min: -100, max: 100 },
  vignette: { field: "vignette", min: -100, max: 100 },
  hue: { field: "hue", min: -100, max: 100 },
  vibrance: { field: "vibrance", min: -100, max: 100 },
  highlight: { field: "highlight", min: 0, max: 100 },
  shadow: { field: "shadow", min: 0, max: 100 },
  sharpness: { field: "sharpness", min: 0, max: 100 },
  noise_reduction: { field: "noiseReduction", min: 0, max: 100 }
};
var HSL_HUES = ["red", "orange", "yellow", "green", "cyan", "blue", "violet", "crimson"];
var HSL_VALUES = ["hue", "saturation", "lightness"];
function hslOf(value, at) {
  if (!isObject(value) || Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one hue`);
  const out = {};
  for (const [hue, raw] of Object.entries(value)) {
    if (!HSL_HUES.includes(hue)) throw new UsageError(`${at}.${hue}: unknown hue (${HSL_HUES.join(", ")})`);
    if (!isObject(raw)) throw new UsageError(`${at}.${hue}: must be an object`);
    for (const k of Object.keys(raw)) {
      if (!HSL_VALUES.includes(k)) throw new UsageError(`${at}.${hue}.${k}: unknown field`);
    }
    if (Object.keys(raw).length === 0) {
      throw new UsageError(`${at}.${hue}: give at least one of ${HSL_VALUES.join(", ")}`);
    }
    const values = {};
    for (const k of HSL_VALUES) {
      if (raw[k] === void 0) continue;
      if (!inRange(raw[k], -100, 100)) throw new UsageError(`${at}.${hue}.${k}: must be a number from -100 to 100`);
      values[k] = raw[k];
    }
    out[hue] = values;
  }
  return out;
}
function adjustOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === "hsl") {
      out.hsl = hslOf(v, `${at}.hsl`);
      continue;
    }
    const spec = ADJUST_FIELDS[k];
    if (!spec) throw new UsageError(`${at}.${k}: unknown field`);
    if (!inRange(v, spec.min, spec.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${spec.min} to ${spec.max}`);
    }
    out[spec.field] = v;
  }
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one slider`);
  return out;
}
var MAX_MASK_POINTS = 64;
function outline(value, at) {
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_MASK_POINTS) {
    throw new UsageError(`${at}: needs 3 to ${MAX_MASK_POINTS} points`);
  }
  return value.map((raw, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(raw)) throw new UsageError(`${here}: must be { "x": number, "y": number }`);
    for (const k of Object.keys(raw)) if (k !== "x" && k !== "y") throw new UsageError(`${here}.${k}: unknown field`);
    for (const k of ["x", "y"]) {
      if (!inRange(raw[k], -0.5, 1.5)) throw new UsageError(`${here}.${k}: must be a number from -0.5 to 1.5`);
    }
    return { x: raw.x, y: raw.y };
  });
}
var CROP_FIELDS = ["x", "y", "width", "height"];
function cropOf(value, at, min) {
  if (!isObject(value)) throw new UsageError(`${at}: must be { x, y, width, height }`);
  for (const k of Object.keys(value)) {
    if (!CROP_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (CROP_FIELDS.some((k) => value[k] === void 0)) throw new UsageError(`${at}: needs x, y, width and height`);
  for (const k of CROP_FIELDS) {
    const size = k === "width" || k === "height";
    if (!inRange(value[k], size ? min : 0, 1)) {
      const range2 = size && min < 0.01 ? "above 0 and at most 1" : `from ${size ? min : 0} to 1`;
      throw new UsageError(`${at}.${k}: must be a number ${range2}`);
    }
  }
  const c = value;
  if (c.x + c.width > 1 + 1e-9 || c.y + c.height > 1 + 1e-9) throw new UsageError(`${at}: must lie inside the picture`);
  return { x: c.x, y: c.y, width: c.width, height: c.height };
}
function oneItem(ctx, a) {
  const ref = a.ref;
  const index = a.index ?? 0;
  requireIndex(ctx, ref, index);
  return { ref, index, target: item(ref, index) };
}
function oneOf(v, list, at) {
  if (typeof v !== "string" || !list.includes(v)) throw new UsageError(`${at}: must be one of ${list.join(", ")}`);
}
function colorOf(v, at, opts = {}) {
  const ok = isHex(v, opts.alpha) || opts.none === true && v === "none" || typeof v === "string" && (opts.names?.includes(v) ?? false);
  if (ok) return;
  const parts = [
    ...opts.names ? [`a VN colour name (${opts.names.join(", ")})`] : [],
    "#RRGGBB",
    ...opts.alpha ? ["#RRGGBBAA"] : [],
    ...opts.none ? ["none"] : []
  ];
  const last = parts.pop();
  throw new UsageError(`${at}: must be ${parts.length > 0 ? `${parts.join(", ")} or ${last}` : last}`);
}
var STROKE_STYLES = [
  "none",
  "outline",
  "solid",
  "offset",
  "glow",
  "solid-glow",
  "outline-glow",
  "shadow",
  "dotted",
  "paper"
];
var STROKE_RANGES = {
  outline: { size: [0, 100] },
  solid: { size: [0, 100], distance: [0, 100] },
  "solid-glow": { size: [0, 100], distance: [0, 100] },
  "outline-glow": { size: [0, 100] },
  glow: { size: [0, 60] },
  offset: { size: [-50, 50], distance: [-50, 50] },
  // dotted: size is the dashes, distance how far out they run; paper: size is the torn rim, distance how much of the
  // background shows inside it, texture the grain of the paper.
  dotted: { size: [0, 100], distance: [0, 100] },
  paper: { size: [0, 100], distance: [0, 100], texture: [0, 100] }
};
var STROKE_FIELDS = ["color", "distance", "opacity", "size", "style", "texture"];
var OWN_COLOUR = ["paper"];
function strokeOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object with a style`);
  for (const k of Object.keys(value)) {
    if (!STROKE_FIELDS.includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  oneOf(value.style, STROKE_STYLES, `${at}.style`);
  for (const k of ["color", "opacity"]) {
    if (value[k] !== void 0 && OWN_COLOUR.includes(value.style)) {
      throw new UsageError(`${at}.${k}: not used with the style ${String(value.style)}`);
    }
  }
  if (value.color !== void 0) colorOf(value.color, `${at}.color`);
  if (value.opacity !== void 0 && !inRange(value.opacity, 0, 100)) {
    throw new UsageError(`${at}.opacity: must be a number from 0 to 100`);
  }
  const ranges = STROKE_RANGES[value.style] ?? {};
  for (const k of ["size", "distance", "texture"]) {
    if (value[k] === void 0) continue;
    const range2 = ranges[k];
    if (!range2) throw new UsageError(`${at}.${k}: not used with the style ${value.style}`);
    if (!inRange(value[k], range2[0], range2[1])) {
      throw new UsageError(`${at}.${k}: must be a number from ${range2[0]} to ${range2[1]}`);
    }
  }
  return value;
}
var CREDIT_RULES = "Ask the user first: call without maxCredits to get the price (credits_confirmation_required: requiredCredit and remainCredit), tell them the numbers, and call again with maxCredits at least requiredCredit only after they agree. It runs as a job: follow it with get_job and never repeat the call (it would charge again).";

// src/recipe/engine.ts
import path2 from "node:path";

// src/recipe/args.ts
var isNum = (v) => typeof v === "number" && Number.isFinite(v);
var MAX_LIST = 1e3;
function describe(spec) {
  if (spec.enum) return `must be one of ${spec.enum.join(", ")}`;
  const noun = spec.type === "integer" ? "an integer" : "a number";
  if (spec.type === "integer" || spec.type === "number") {
    if (spec.positive) return `must be ${spec.type === "integer" ? "a positive integer" : "a positive number"}`;
    if (spec.min !== void 0 && spec.max !== void 0) return `must be ${noun} from ${spec.min} to ${spec.max}`;
    if (spec.min !== void 0) return `must be ${noun} of at least ${spec.min}`;
    return `must be ${noun}`;
  }
  const words = {
    string: "must be text",
    boolean: "must be true or false",
    "number[]": "must be a list of numbers",
    "string[]": "must be a list of texts",
    object: "must be an object",
    array: "must be a list"
  };
  return words[spec.type] ?? "is invalid";
}
function fits(spec, v) {
  if (spec.enum) return spec.enum.includes(v);
  switch (spec.type) {
    case "number":
    case "integer": {
      if (!isNum(v) || spec.type === "integer" && !Number.isInteger(v)) return false;
      const n = v;
      if (spec.positive && n <= 0) return false;
      if (spec.min !== void 0 && n < spec.min) return false;
      return spec.max === void 0 || n <= spec.max;
    }
    case "string":
      return typeof v === "string";
    case "boolean":
      return typeof v === "boolean";
    case "number[]":
      return Array.isArray(v) && v.every(isNum);
    case "string[]":
      return Array.isArray(v) && v.every((x) => typeof x === "string");
    case "object":
      return isObject(v);
    case "array":
      return Array.isArray(v);
    default:
      return true;
  }
}
function validateArgs(spec, args, where) {
  for (const [name, arg] of Object.entries(spec.args)) {
    const v = args[name];
    const at = `${where} ${spec.name}.${name}`;
    if (v === void 0) {
      if (arg.required || arg.requiredUnlessOptional && args.optional !== true) {
        throw new UsageError(`${at}: required`);
      }
      continue;
    }
    if (v === null && arg.nullable) continue;
    if (!fits(arg, v)) throw new UsageError(`${at}: ${describe(arg)}`);
    if (!arg.ownLimit && Array.isArray(v) && v.length > MAX_LIST)
      throw new UsageError(`${at}: must be a list of at most ${MAX_LIST} items`);
  }
}

// src/recipe/blocks/audio.ts
var MAX_BEATS = 5e3;
var MIN_BEAT_GAP = 0.05;
var MAX_DENOISED = 30;
var DENOISE_LEVELS = ["off", "low", "moderate", "high", "veryHigh"];
var beatsBlock = {
  name: "beats",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    beats: { type: "number[]", required: true, ownLimit: true },
    mode: { type: "string", enum: ["replace", "add", "remove"] }
  },
  run(a, ctx) {
    const beats = a.beats;
    if (beats.length > MAX_BEATS) throw new UsageError(`${ctx.where} beats.beats: at most ${MAX_BEATS} beats`);
    const clean2 = a.mode === void 0 || a.mode === "replace";
    for (const [i, t] of beats.entries()) {
      const at = `${ctx.where} beats.beats[${i}]`;
      if (t < 0) throw new UsageError(`${at}: must be 0 or more`);
      const before = beats[i - 1];
      if (before === void 0 || !clean2) continue;
      if (t <= before) throw new UsageError(`${at}: must be later than the beat before`);
      if (t - before < MIN_BEAT_GAP - 1e-9) {
        throw new UsageError(`${at}: must be at least ${MIN_BEAT_GAP} s after the beat before`);
      }
    }
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "beats: the times are timeline seconds inside the used part of the music (at least 0.05 s from its ends); set_beats is not an undo step and takes no expectedRevision."
    );
    ctx.steps.add(
      "set_beats",
      {
        projectId: PROJECT,
        itemId: target,
        beatsSec: beats,
        ...a.mode !== void 0 ? { mode: a.mode } : {}
      },
      { targets: [target], rebase: "bound" }
    );
  }
};
var denoiseBlock = {
  name: "denoise",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    level: { type: "string", required: true, enum: DENOISE_LEVELS }
  },
  run(a, ctx) {
    const refs = itemRefs(ctx, "denoise", a.items, MAX_DENOISED);
    ctx.notes.push(
      "denoise runs in the background: follow the call's job with get_job before the next stage; never repeat the call."
    );
    ctx.steps.add("set_audio_denoise", { projectId: PROJECT, itemIds: refs, level: a.level }, { targets: refs });
  }
};
var AUDIO_BLOCKS = [beatsBlock, denoiseBlock];

// src/recipe/vn.ts
var VN_ASPECT_RATIOS = [
  "9:16",
  "1:1",
  "16:9",
  "4:5",
  "2:3",
  "3:4",
  "4:3",
  "3:2",
  "21:9",
  "42:9",
  "1.85:1",
  "2.35:1",
  "2:1",
  "1:2",
  "18:39"
];
var VN_CANVAS_RATIOS = ["original", ...VN_ASPECT_RATIOS];
var VN_COLORS = [
  "clear",
  "white",
  "black",
  "green",
  "red",
  "navy",
  "sky-blue",
  "purple",
  "yellow",
  "sage-green"
];
var VN_CAPTION_STYLES = [
  "default",
  "shadow",
  "classic",
  "black_fill",
  "yellow_fill",
  "purple_fill",
  "active_word",
  "active_word_zoom",
  "word_by_word",
  "popping_words",
  "popping_lines",
  "expanding_lines",
  "typewriter",
  "typewriter_classic",
  "yellow_bg_reveal",
  "hollow_outline",
  "word_slide_up",
  "word_scale_down",
  "shuffle_letters",
  "active_line_yellow",
  "active_line_green",
  "typewriter_cursor",
  "active_word_pink",
  "active_word_cyan",
  "widen_letter_spacing",
  "word_bg_black",
  "word_bg_pink",
  "word_bg_blue_gradient",
  "word_bg_pink_gradient",
  "word_bg_purple_lines",
  "word_bg_yellow",
  "word_bg_purple_pill",
  "word_fade_glow",
  "typewriter_bg"
];
var VN_ZOOMS = ["none", "zoom-out", "zoom-in", "move-right", "move-left", "move-down", "move-up"];
var VN_SPEED_CURVES = ["montage", "hero-time", "bullet-time", "jump-cut", "fast-in", "fast-out"];
var VN_BACKGROUND_TYPES = ["color", "gradient", "blur", "image"];
var VN_MASK_SHAPES = [
  "none",
  "linear",
  "mirror",
  "circle",
  "rectangle",
  "heart",
  "star",
  "triangle",
  "triangle2",
  "pentagon",
  "octagon",
  "octagram",
  "hexagram",
  "flower",
  "cloud",
  "drop",
  "bookmark",
  "vase",
  "arch",
  "flower2",
  "star12",
  "burst",
  "star4",
  "cookie",
  "hourglass",
  "custom"
];
var VN_MOSAIC_STYLES = ["square", "triangle", "hexagon", "blur", "glass"];
var VN_MOSAIC_SHAPES = ["square", "circle", "ellipse", "triangle"];
var VN_MAGNIFIER_SHAPES = ["round", "square", "rounded-square", "style-1", "style-2"];
var VN_BORDERLESS_MAGNIFIERS = ["style-1", "style-2"];
var VN_MOSAIC_STRENGTH = { min: 0, max: 100 };
var VN_MAGNIFIER_ZOOM = { min: 1, max: 5 };
var VN_MAGNIFIER_BORDER_WIDTH = { min: 0, max: 200 };
var VN_TEXT_STYLES = [
  "title-subtitle",
  "video-title",
  "underline",
  "cutout",
  "frame",
  "film",
  "bubble-left",
  "bubble-right",
  "time-horizontal",
  "time-vertical",
  "date-vertical",
  "date-horizontal",
  "location-horizontal",
  "location-vertical"
];
var TEXT_STYLES_WITHOUT_CONTENT = [
  "title-subtitle",
  "time-horizontal",
  "time-vertical",
  "date-vertical",
  "date-horizontal"
];
var textStyleTakesNoContent = (id) => TEXT_STYLES_WITHOUT_CONTENT.includes(id);
var VN_BLEND_MODES = [
  "none",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity"
];

// src/recipe/blocks/clips.ts
var MAX_LOCKED = 100;
var STABILIZATION = ["off", "min-crop", "recommended", "max-stable"];
var FRAME_RATES = ["original", 30, 50, 60];
var freezeFrameBlock = {
  name: "freeze_frame",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", required: true, min: 0 }
  },
  run(a, ctx) {
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "freeze_frame splits the clip and puts a 1.5 s picture in: the clip's id is gone and later clips move; read get_items again for the new ids. It is not repeatable (every call adds another picture): never repeat the call. Photos are refused: it is for video clips."
    );
    ctx.steps.add(
      "freeze_frame",
      { projectId: PROJECT, itemId: target, atSec: a.at },
      { targets: [target], rebase: "bound" }
    );
  }
};
var reverseClipBlock = {
  name: "reverse_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    reversed: { type: "boolean", required: true }
  },
  run(a, ctx) {
    ctx.notes.push(
      "reverse_clip mutes a reversed clip and VN bakes a reversed copy in the background: the revision may change once more when that finishes, so read the project's revision again before the next edit."
    );
    everyClip(ctx, "reverse_clip", a, { reversed: a.reversed });
  }
};
var moveToTrackBlock = {
  name: "move_to_track",
  kind: "output",
  needsAs: true,
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    target: { type: "string", required: true, enum: ["overlay", "main"] }
  },
  run(a, ctx) {
    const ref = a.ref;
    if (ctx.as === ref) {
      throw new UsageError(`${ctx.where} move_to_track.as: must differ from ref (the original id may be gone)`);
    }
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "move_to_track: the clip may get a new id (read newItemId and store it under the step's saveAs, not changedItemIds); moving to the overlay lanes drops its transition, and the clips after it on the main track close up unless the track keeps gaps. Keyframes that move or resize the picture travel with the clip but are relative to the track's base size: look at the result with preview_frames and adjust them with keyframes if the picture moved."
    );
    ctx.steps.add(
      "move_to_track",
      { projectId: PROJECT, itemId: target, target: a.target },
      { saveAs: ctx.as ?? null, targets: [target], rebase: "bound" }
    );
  }
};
var lockItemsBlock = {
  name: "lock_items",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    locked: { type: "boolean", required: true }
  },
  run(a, ctx) {
    const refs = itemRefs(ctx, "lock_items", a.items, MAX_LOCKED);
    ctx.notes.push(
      a.locked === true ? "lock_items: audio items cannot be locked." : "lock_items unlocks: only what the user asked to unlock."
    );
    ctx.steps.add("set_locked", { projectId: PROJECT, itemIds: refs, locked: a.locked }, { targets: refs });
  }
};
var clipCropBlock = {
  name: "clip_crop",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    crop: { type: "object" }
  },
  run(a, ctx) {
    const crop = a.crop === void 0 ? void 0 : cropOf(a.crop, `${ctx.where} clip_crop.crop`, MIN_CROP);
    ctx.notes.push(
      "clip_crop is for main-track clips (crop an overlay with overlay_edit: frame and crop); a clip with x, y or scale keyframes refuses a crop, so crop it first."
    );
    everyClip(ctx, "set_crop", a, crop ? { crop } : {});
  }
};
var aspectRatioBlock = {
  name: "aspect_ratio",
  kind: "output",
  args: { aspect: { type: "string", required: true, enum: VN_CANVAS_RATIOS } },
  run(a, ctx) {
    ctx.notes.push(
      "aspect_ratio clears the crops of the main-track clips: crop them again afterwards (clip_crop) and change the shape before cropping."
    );
    ctx.steps.add("set_aspect_ratio", { projectId: PROJECT, aspectRatio: a.aspect }, { rebase: "bound" });
  }
};
var extractAudioBlock = {
  name: "extract_audio",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    extracted: { type: "boolean", required: true }
  },
  run(a, ctx) {
    ctx.notes.push(
      "extract_audio is refused for photos, clips without sound, muted clips (turn the sound on with set_clip_audio first), speed-changed clips, reversed clips and clips already separated."
    );
    everyClip(ctx, "set_clip_extract_audio", a, { extracted: a.extracted });
  }
};
var videoQualityBlock = {
  name: "video_quality",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    frame_rate: { type: "string", enum: FRAME_RATES },
    stabilization: { type: "string", enum: STABILIZATION }
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "video_quality", a, ["frame_rate", "stabilization"]);
    ctx.notes.push(
      "video_quality runs in the background: follow each call's job with get_job before the next stage; never repeat the call."
    );
    everyClip(ctx, "set_video_quality", a, given(a, { frame_rate: "frameRate", stabilization: "stabilization" }));
  }
};
var cutoutVideoBlock = {
  name: "cutout_video",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    enabled: { type: "boolean", required: true },
    expand: { type: "number", min: -20, max: 20 },
    feather: { type: "number", min: 0, max: 100 },
    stroke: { type: "object" }
  },
  run(a, ctx) {
    if (a.enabled === false) {
      for (const k of ["expand", "feather", "stroke"]) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} cutout_video.${k}: not used when enabled is false`);
      }
    }
    const stroke = a.stroke === void 0 ? void 0 : strokeOf(a.stroke, `${ctx.where} cutout_video.stroke`);
    ctx.notes.push(
      "cutout_video makes the masks in the background: follow each call's job with get_job; it is free and local."
    );
    everyClip(ctx, "set_cutout_video", a, {
      enabled: a.enabled,
      ...given(a, { expand: "expand", feather: "feather" }),
      ...stroke ? { stroke } : {}
    });
  }
};
var CLIP_BLOCKS = [
  freezeFrameBlock,
  reverseClipBlock,
  moveToTrackBlock,
  lockItemsBlock,
  clipCropBlock,
  aspectRatioBlock,
  extractAudioBlock,
  videoQualityBlock,
  cutoutVideoBlock
];

// src/flows/beats.ts
function pickBeats(opts) {
  const times = [];
  for (const b of [...opts.beatsSec ?? []].sort((a, z) => a - z)) {
    if (b < opts.startSec || b > opts.endSec) continue;
    const prev = times[times.length - 1];
    if (prev !== void 0 && b - prev < opts.minGapSec - 1e-9) continue;
    times.push(round3(b));
    if (times.length === opts.count) return { times, source: "beats" };
  }
  return {
    times: Array.from({ length: opts.count }, (_, i) => round3(opts.startSec + i * opts.fallbackIntervalSec)),
    source: "interval"
  };
}

// src/recipe/blocks/compute.ts
var gridSize = { type: "integer", required: true, min: 1, max: 6 };
var gridCellsBlock = {
  name: "grid_cells",
  kind: "compute",
  needsAs: true,
  args: {
    rows: gridSize,
    cols: gridSize,
    aspect: { type: "string", required: true, enum: VN_ASPECT_RATIOS },
    image: { type: "object", required: true }
  },
  run(a, ctx) {
    const image = a.image;
    if (!(isObject(image) && Number(image.width) > 0 && Number(image.height) > 0)) {
      throw new UsageError(`${ctx.where} grid_cells.image: needs width and height`);
    }
    return gridCells({
      rows: a.rows,
      cols: a.cols,
      aspect: a.aspect,
      image: { width: Number(image.width), height: Number(image.height) }
    });
  }
};
var revealOrderBlock = {
  name: "reveal_order",
  kind: "compute",
  needsAs: true,
  args: {
    rows: gridSize,
    cols: gridSize,
    order: { type: "string", required: true, enum: ["row-major", "column-major", "spiral"] }
  },
  run: (a) => revealOrder(a.rows, a.cols, a.order)
};
var beatTimesBlock = {
  name: "beat_times",
  kind: "compute",
  needsAs: true,
  args: {
    beats: { type: "number[]", nullable: true },
    beat_source: { type: "string", nullable: true },
    count: { type: "integer", required: true, min: 1, max: 1e3 },
    start: { type: "number", required: true, min: 0 },
    end: { type: "number", required: true },
    min_gap: { type: "number", required: true, min: 0.1 },
    fallback_interval: { type: "number", required: true, positive: true }
  },
  run(a, ctx) {
    const forced = a.beat_source === "interval";
    if (!forced && !Array.isArray(a.beats)) {
      throw new UsageError(`facts.music.beatsSec (or music.beatSource interval) is required for stage ${ctx.stage}`);
    }
    const count = a.count;
    const interval = a.fallback_interval;
    const pick = pickBeats({
      beatsSec: forced ? void 0 : a.beats,
      count,
      startSec: a.start,
      endSec: a.end,
      minGapSec: a.min_gap,
      fallbackIntervalSec: interval
    });
    if (pick.source === "interval" && pick.times[pick.times.length - 1] > a.end) {
      throw new UsageError(
        `${ctx.where} beat_times: the last item would start after the end: start + (count - 1) x fallback_interval must be at most end`
      );
    }
    ctx.notes.push(
      pick.source === "beats" ? "Placed on the music's beats." : forced ? `No beats used: placed every ${interval} s.` : `Not enough usable beats: placed every ${interval} s.`
    );
    return pick.times;
  }
};
var pickTimesBlock = {
  name: "pick_times",
  kind: "compute",
  needsAs: true,
  args: {
    times: { type: "number[]", required: true },
    at: { type: "string[]", required: true },
    offset: { type: "number" }
  },
  run(a, ctx) {
    const times = a.times;
    if (times.length === 0) throw new UsageError(`${ctx.where} pick_times.times: must not be empty`);
    const index = {
      first: 0,
      middle: Math.floor((times.length - 1) / 2),
      last: times.length - 1
    };
    return a.at.map((which) => {
      const i = index[which];
      if (i === void 0) throw new UsageError(`${ctx.where} pick_times.at: must be first, middle or last`);
      return round3(times[i] + (a.offset ?? 0));
    });
  }
};
var cropWindowBlock = {
  name: "crop_window",
  kind: "compute",
  needsAs: true,
  args: {
    src_width: { type: "number", required: true, positive: true },
    src_height: { type: "number", required: true, positive: true },
    cx: { type: "number", required: true, min: 0, max: 1 },
    height_frac: { type: "number", required: true, min: 0.05, max: 1 },
    y: { type: "number", required: true, min: 0, max: 1 }
  },
  run(a, ctx) {
    const heightFrac = a.height_frac;
    const width = 9 / 16 * heightFrac * a.src_height / a.src_width;
    if (width > 1) {
      throw new UsageError(`${ctx.where} crop_window: the picture is too narrow for a 9:16 window at that height`);
    }
    const down = (n) => Math.floor(n * 1e6) / 1e6;
    const w6 = down(width);
    const x = Math.min(down(Math.max(a.cx - width / 2, 0)), down(1 - w6));
    return cropOf({ x, y: a.y, width: w6, height: heightFrac }, `${ctx.where} crop_window`, MIN_CROP);
  }
};
var offsetsBlock = {
  name: "offsets",
  kind: "compute",
  needsAs: true,
  // Give the lengths (durations) or the clips of facts.clips, each { startSec, endSec }.
  args: { durations: { type: "number[]" }, clips: { type: "array" } },
  run(a, ctx) {
    if (a.durations === void 0 === (a.clips === void 0)) {
      throw new UsageError(`${ctx.where} offsets: give exactly one of durations and clips`);
    }
    const lengths = a.durations ?? a.clips.map((clip, i) => {
      const span = spanOf(clip, `${ctx.where} offsets.clips[${i}]`);
      return span.endSec - span.startSec;
    });
    if (lengths.length === 0 || lengths.some((d) => !(d > 0))) {
      throw new UsageError(`${ctx.where} offsets: needs a list of lengths above 0`);
    }
    return startsOf(lengths);
  }
};
var lengthOfBlock = {
  name: "length_of",
  kind: "compute",
  needsAs: true,
  args: {
    list: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    // true: a list the facts may not have counts as 0 (a block sized by it then does nothing).
    optional: { type: "boolean" }
  },
  run: (a) => a.list === void 0 ? 0 : a.list.length
};
var spanOfBlock = {
  name: "span_of",
  kind: "compute",
  needsAs: true,
  args: { list: { type: "array", required: true, ownLimit: true } },
  run(a, ctx) {
    const list = a.list;
    const at = `${ctx.where} span_of.list`;
    if (list.length === 0) throw new UsageError(`${at}: needs at least one item`);
    return Math.max(...list.map((item2, i) => spanOf(item2, `${at}[${i}]`).endSec));
  }
};
var COMPUTE_BLOCKS = [
  gridCellsBlock,
  revealOrderBlock,
  beatTimesBlock,
  pickTimesBlock,
  cropWindowBlock,
  offsetsBlock,
  lengthOfBlock,
  spanOfBlock
];

// src/recipe/blocks/credits.ts
var MAX_CAPTION_ITEMS = 100;
var CUTOUT_METHODS = ["quick", "ai"];
var CAPTION_ENGINES = ["whisper_turbo", "whisper_medium", "whisper_base", "whisper_tiny", "cloud"];
var LANGUAGE = /^[a-z]{2,3}(-[a-z]{2,4})?$/i;
var cutoutImageBlock = {
  name: "cutout_image",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    enabled: { type: "boolean", required: true },
    method: { type: "string", enum: CUTOUT_METHODS },
    invert: { type: "boolean" },
    stroke: { type: "object" }
  },
  run(a, ctx) {
    const at = `${ctx.where} cutout_image`;
    if (a.enabled === false) {
      for (const k of ["method", "invert", "stroke"]) {
        if (a[k] !== void 0) throw new UsageError(`${at}.${k}: not used when enabled is false`);
      }
    }
    const stroke = a.stroke === void 0 ? void 0 : strokeOf(a.stroke, `${at}.stroke`);
    if (a.method === "ai") {
      ctx.notes.push(
        `cutout_image method ai spends credits and sends the photo to VN's server (a photo already cut out by AI is not charged again). ${CREDIT_RULES}`
      );
    } else {
      ctx.notes.push("cutout_image runs on this computer and is free (method ai is the one that spends credits).");
    }
    if (a.invert === true) {
      ctx.notes.push(
        "cutout_image invert flips the result once and is not stored: look at the picture with preview_frames."
      );
    }
    everyClip(ctx, "set_cutout_image", a, {
      enabled: a.enabled,
      ...given(a, { method: "method", invert: "invert" }),
      ...stroke ? { stroke } : {}
    });
  }
};
var autoCaptionsBlock = {
  name: "auto_captions",
  kind: "output",
  args: {
    engine: { type: "string", enum: CAPTION_ENGINES },
    language: { type: "string" },
    replace_existing: { type: "boolean" },
    caption_style: { type: "string", nullable: true, enum: VN_CAPTION_STYLES },
    items: { type: "array" },
    translate_language: { type: "string" },
    keep_original: { type: "boolean" },
    ...TEXT_LOOK_ARGS
  },
  run(a, ctx) {
    const at = `${ctx.where} auto_captions`;
    const cloud = a.engine === "cloud";
    if (a.language !== void 0 && a.language !== "auto" && !LANGUAGE.test(a.language)) {
      throw new UsageError(`${at}.language: must be auto or a language code like en or zh`);
    }
    for (const k of ["translate_language", "keep_original"]) {
      if (a[k] !== void 0 && !cloud) throw new UsageError(`${at}.${k}: only with engine cloud`);
    }
    if (a.translate_language !== void 0 && !LANGUAGE.test(a.translate_language)) {
      throw new UsageError(`${at}.translate_language: must be a language code like en or zh`);
    }
    if (a.keep_original !== void 0 && a.translate_language === void 0) {
      throw new UsageError(`${at}.keep_original: needs translate_language`);
    }
    const itemIds = a.items === void 0 ? void 0 : itemRefs(ctx, "auto_captions", a.items, MAX_CAPTION_ITEMS);
    const look = textLook(a, ctx.where, "auto_captions", { existingText: Boolean(a.caption_style) });
    ctx.notes.push(
      "auto_captions runs as a job: follow it with get_job and never repeat the call. The first use of a whisper model downloads it (whisper_turbo about 1.5 GB), which can take minutes. A project that already has captions refuses it (captions_exist) unless replace_existing is true."
    );
    if (cloud) {
      ctx.notes.push(
        `auto_captions engine cloud spends credits and uploads the audio to VN's server (a whisper engine is free; cloud is more accurate and the only one that translates). ${CREDIT_RULES}`
      );
    }
    ctx.steps.add(
      "generate_captions_in_project",
      {
        projectId: PROJECT,
        ...given(a, {
          engine: "engine",
          language: "language",
          replace_existing: "replaceExisting",
          caption_style: "captionStyle",
          translate_language: "translateLanguage",
          keep_original: "keepOriginal"
        }),
        ...itemIds ? { itemIds } : {},
        ...look
      },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
var CREDIT_BLOCKS = [cutoutImageBlock, autoCaptionsBlock];

// src/recipe/blocks/edits.ts
var FREE_TRANSITION = /^[a-z0-9]+(-[a-z0-9]+)*$/;
var AI_STYLE = /^ai:[a-z0-9]+(-[a-z0-9]+)*$/;
function checkStyleArgs(a, at, type) {
  if (type.startsWith("ai:")) {
    if (type === "ai:custom" && a.prompt === void 0) throw new UsageError(`${at}.prompt: needed with ai:custom`);
    if (type !== "ai:custom" && a.prompt !== void 0) throw new UsageError(`${at}.prompt: only for ai:custom`);
    if (a.prompt !== void 0) {
      const length = String(a.prompt).trim().length;
      if (length < 3 || length > 2500) throw new UsageError(`${at}.prompt: must be 3 to 2500 characters`);
    }
    if (a.end_image !== void 0 && a.end_picture !== void 0) {
      throw new UsageError(`${at}.end_picture: give end_image or end_picture, not both`);
    }
  } else {
    for (const k of ["prompt", "end_image", "end_picture"]) {
      if (a[k] !== void 0) throw new UsageError(`${at}.${k}: only for AI styles`);
    }
  }
}
function checkOnly(only, at, type, count) {
  if (only.length === 0) throw new UsageError(`${at}.only: needs at least one clip`);
  const last = type.startsWith("ai:") ? count - 1 : count - 2;
  for (const [i, k] of only.entries()) {
    if (!Number.isInteger(k) || k < 0 || k > last) {
      throw new UsageError(`${at}.only: each must be a clip from 0 to ${last}`);
    }
    if (only.indexOf(k) !== i) throw new UsageError(`${at}.only: ${k} is listed twice`);
  }
}
var transitionsBlock = {
  name: "transitions",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    type: { type: "string", required: true },
    duration: { type: "number", min: 0.2, max: 5 },
    // Clips (0 is the first) whose leaving transition is set; all but the last when left out. AI styles need it.
    only: { type: "number[]" },
    // AI styles only: ai:custom takes a prompt; the end of the transition is the next clip, nothing, or a picture.
    prompt: { type: "string" },
    end_image: { type: "string", enum: ["next", "none"] },
    end_picture: { type: "string", fromInput: true },
    // One clip has nothing to change into: do nothing and say so, instead of refusing (for a pack whose clips may be one).
    allow_single: { type: "boolean" }
  },
  run(a, ctx) {
    const at = `${ctx.where} transitions`;
    const type = a.type;
    const ai = type.startsWith("ai:");
    const count = a.count;
    if (ai) {
      if (!AI_STYLE.test(type)) throw new UsageError(`${at}.type: an AI style looks like ai:custom`);
      if (a.duration !== void 0) throw new UsageError(`${at}.duration: not for AI styles`);
      if (a.only === void 0) {
        throw new UsageError(`${at}.only: AI transitions cost credits for each clip: name the clips`);
      }
    } else if (!FREE_TRANSITION.test(type)) {
      throw new UsageError(`${at}.type: must be a transition name like dissolve`);
    }
    if (count < 2 && a.allow_single === true) {
      ctx.notes.push("transitions: there is one clip, which has nothing to change into, so no transition is set.");
      return;
    }
    if (count < 2) throw new UsageError(`${at}.count: needs at least 2 clips`);
    requireItems(ctx, a.ref, count);
    checkStyleArgs(a, at, type);
    const only = a.only;
    if (only) checkOnly(only, at, type, count);
    if (ai && only?.includes(count - 1)) {
      ctx.notes.push(
        "transitions: the last clip of ref is the last clip of the main track only if no clip follows it: then ai:custom ends the video (no end image) and the other AI styles are refused; with a clip after it VN makes the transition into that clip."
      );
    }
    if (ai) {
      ctx.notes.push(
        `transitions ${type} spends credits and sends frames of the clips to VN's server, for each clip named. It adds a generated clip to the main track and pushes the later clips back, so the project gets longer: read the project and rebuild the later stages that use timeline times. ${CREDIT_RULES}`
      );
    }
    const fields = ai ? {
      type,
      ...given(a, { prompt: "prompt", end_image: "endImage", end_picture: "endImage" })
    } : { type, ...a.duration === void 0 ? {} : { durationSec: a.duration } };
    eachItem(ctx, "set_transition", a.ref, only ?? range(count - 1), fields, {
      rebase: ai ? "bound" : "safe"
    });
  }
};
var LIST_ITEM_FIELDS = /* @__PURE__ */ new Set(["at", "type", "duration"]);
var transitionListBlock = {
  name: "transition_list",
  kind: "output",
  args: {
    // one saved block, or several in playing order (a main track of colour clips and media added block by block)
    ref: { type: "any", required: true },
    count: { type: "integer", required: true, min: 2 },
    items: { type: "array", required: true, ownLimit: true }
  },
  run(a, ctx) {
    const at = `${ctx.where} transition_list`;
    const raw = a.items;
    const count = a.count;
    if (raw.length === 0) throw new UsageError(`${at}.items: needs at least one entry`);
    if (raw.length > count - 1)
      throw new UsageError(`${at}.items: at most ${count - 1} entries, one for each boundary`);
    const clips = clipsOf(ctx, at, a.ref, count);
    const seen = /* @__PURE__ */ new Set();
    for (const [n, entry] of raw.entries()) {
      const where = `${at}.items[${n}]`;
      if (!isObject(entry)) throw new UsageError(`${where}: must be an object with at and type`);
      for (const k of Object.keys(entry)) {
        if (!LIST_ITEM_FIELDS.has(k)) throw new UsageError(`${where}.${k}: unknown field`);
      }
      const clip = entry.at;
      if (!Number.isInteger(clip) || clip < 0 || clip > count - 2) {
        throw new UsageError(`${where}.at: must be a clip from 0 to ${count - 2}`);
      }
      if (seen.has(clip)) throw new UsageError(`${where}.at: ${clip} is listed twice`);
      seen.add(clip);
      const type = entry.type;
      if (typeof type !== "string" || type.startsWith("ai:")) {
        throw new UsageError(
          `${where}.type: must be a free transition name like dissolve (AI styles go through transitions)`
        );
      }
      if (!FREE_TRANSITION.test(type)) throw new UsageError(`${where}.type: must be a transition name like dissolve`);
      if (entry.duration !== void 0 && !inRange(entry.duration, 0.2, 5)) {
        throw new UsageError(`${where}.duration: must be a number from 0.2 to 5`);
      }
      const [ref, index] = clips[clip];
      eachItem(
        ctx,
        "set_transition",
        ref,
        [index],
        { type, ...given(entry, { duration: "durationSec" }) },
        { rebase: "safe" }
      );
    }
  }
};
function clipsOf(ctx, at, ref, count) {
  const refs = typeof ref === "string" ? [ref] : ref;
  if (!Array.isArray(refs) || refs.length === 0 || !refs.every((r) => typeof r === "string" && r !== "")) {
    throw new UsageError(`${at}.ref: must be a saved name, or a list of saved names in playing order`);
  }
  requireItems(ctx, refs, count);
  return refs.flatMap((r) => range(ctx.facts.items?.[r]?.length ?? 0).map((i) => [r, i]));
}
var clipZoomBlock = {
  name: "clip_zoom",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    zoom: { type: "string", required: true, enum: VN_ZOOMS }
  },
  run(a, ctx) {
    everyClip(ctx, "set_clip_zoom", a, { zoom: a.zoom });
  }
};
function curvePoints(raw, at) {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 20) throw new UsageError(`${at}: needs 2 to 20 points`);
  const points = raw.map((p, n) => {
    if (!isObject(p)) throw new UsageError(`${at}[${n}]: must be an object with x and speed`);
    for (const k of Object.keys(p)) {
      if (k !== "x" && k !== "speed") throw new UsageError(`${at}[${n}].${k}: unknown field`);
    }
    if (!inRange(p.x, 0, 1)) throw new UsageError(`${at}[${n}].x: must be a number from 0 to 1`);
    if (!inRange(p.speed, 0.1, 10)) throw new UsageError(`${at}[${n}].speed: must be a number from 0.1 to 10`);
    return { x: p.x, speed: p.speed };
  });
  if (points[0]?.x !== 0 || points[points.length - 1]?.x !== 1) {
    throw new UsageError(`${at}: must start at x 0 and end at x 1`);
  }
  if (points.some((p, n) => n > 0 && p.x <= (points[n - 1]?.x ?? 0))) throw new UsageError(`${at}: x must rise`);
  return points;
}
function onSpeedScale(speed) {
  const tenths = Math.round(speed * 10);
  if (Math.abs(speed * 10 - tenths) > 1e-9) return false;
  if (speed <= 5) return tenths >= 1;
  if (speed <= 10) return Number.isInteger(speed) && speed >= 6;
  return speed >= 20 && speed <= 100 && speed % 10 === 0;
}
var clipSpeedBlock = {
  name: "clip_speed",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    speed: { type: "number", min: 0.1, max: 100 },
    curve: { type: "string", enum: VN_SPEED_CURVES },
    curve_points: { type: "array", ownLimit: true }
  },
  run(a, ctx) {
    exactlyOne(ctx, "clip_speed", a, "speed", "curve", "curve_points");
    ctx.notes.push(
      "clip_speed changes clip lengths and later clips move: run it before blocks that use timeline times."
    );
    if (typeof a.speed === "number" && !onSpeedScale(a.speed)) {
      ctx.notes.push(
        `${ctx.where} clip_speed.speed ${a.speed} is not on VN's speed scale (0.1 to 5 in steps of 0.1, then 6 to 10, then 20 to 100 in steps of 10): VN on Windows may refuse or round it, so check the result.`
      );
    }
    const custom = a.curve_points === void 0 ? {} : { curvePoints: curvePoints(a.curve_points, `${ctx.where} clip_speed.curve_points`) };
    everyClip(ctx, "set_clip_speed", a, { ...given(a, { speed: "speed", curve: "curve" }), ...custom });
  }
};
function checkFxParams(a, ctx) {
  if (a.fx_id === "none") throw new UsageError(`${ctx.where} clip_fx.params: not with fx_id none`);
  for (const [k, v] of Object.entries(a.params)) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new UsageError(`${ctx.where} clip_fx.params.${k}: must be a number`);
    }
  }
  ctx.notes.push(
    "clip_fx params are for body effects only (a basic effect refuses them); the keys and ranges come from get_resource (kind fx) for the effect id."
  );
}
var clipFxBlock = {
  name: "clip_fx",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    fx_id: { type: "string", required: true, nullable: true },
    start: { type: "number", min: 0 },
    duration: { type: "number", positive: true },
    params: { type: "object" }
  },
  run(a, ctx) {
    if (!a.fx_id) {
      ctx.notes.push("No effect preset: effects skipped.");
      return;
    }
    if (a.params !== void 0) checkFxParams(a, ctx);
    everyClip(ctx, "set_clip_fx", a, {
      fxId: a.fx_id,
      ...given(a, { start: "startSec", duration: "durationSec", params: "params" })
    });
  }
};
function customGradient(a, at) {
  const colors = a.gradient_colors;
  if (colors.length < 2 || colors.length > 16) throw new UsageError(`${at}.gradient_colors: needs 2 to 16 colours`);
  for (const [n, c] of colors.entries()) colorOf(c, `${at}.gradient_colors[${n}]`);
  const stops = a.gradient_stops;
  if (stops !== void 0) {
    if (stops.length !== colors.length) throw new UsageError(`${at}.gradient_stops: needs one stop per colour`);
    if (stops.some((v, n) => v < 0 || v > 1 || n > 0 && v < (stops[n - 1] ?? 0))) {
      throw new UsageError(`${at}.gradient_stops: must be from 0 to 1 and not go back`);
    }
  }
  return { colors, ...given(a, { gradient_angle: "angle" }), ...stops !== void 0 ? { stops } : {} };
}
function backgroundFill(a, type, at) {
  if (type === "color") {
    if (a.color === void 0) throw new UsageError(`${at}.color: needed for type color`);
    colorOf(a.color, `${at}.color`, { alpha: true });
    return { color: a.color };
  }
  if (type === "gradient") {
    const custom = a.gradient_colors !== void 0;
    if (a.gradient_preset === void 0 && !custom)
      throw new UsageError(`${at}: give gradient_preset or gradient_colors`);
    if (a.gradient_preset !== void 0 && custom) {
      throw new UsageError(`${at}: give gradient_preset or gradient_colors, not both`);
    }
    if (custom) return { gradient: customGradient(a, at) };
    for (const k of ["gradient_angle", "gradient_stops"]) {
      if (a[k] !== void 0) throw new UsageError(`${at}.${k}: needs gradient_colors`);
    }
    return { gradientPreset: a.gradient_preset };
  }
  if (type === "image") {
    if (a.image_path === void 0) throw new UsageError(`${at}.image_path: needed for type image`);
    return { imagePath: a.image_path, ...given(a, { blur: "blur" }) };
  }
  return given(a, { blur: "blur" });
}
var backgroundBlock = {
  name: "background",
  kind: "output",
  args: {
    type: { type: "string", required: true, enum: VN_BACKGROUND_TYPES },
    color: { type: "string" },
    gradient_preset: { type: "integer", min: 1, max: 28 },
    gradient_colors: { type: "string[]" },
    gradient_angle: { type: "number" },
    gradient_stops: { type: "number[]" },
    image_path: { type: "string", fromInput: true },
    blur: { type: "number", min: 0, max: 100 }
  },
  run(a, ctx) {
    const type = a.type;
    const used = {
      color: ["color"],
      gradient: ["gradient_preset", "gradient_colors", "gradient_angle", "gradient_stops"],
      blur: ["blur"],
      image: ["image_path", "blur"]
    };
    for (const arg of Object.values(used).flat()) {
      if (a[arg] !== void 0 && !used[type]?.includes(arg)) {
        throw new UsageError(`${ctx.where} background.${arg}: not used by type ${type}`);
      }
    }
    ctx.steps.add("set_background", {
      projectId: PROJECT,
      type,
      ...backgroundFill(a, type, `${ctx.where} background`)
    });
  }
};
var AUDIO_EDIT_FIELDS = ["volume", "fade_in", "fade_out", "start", "trim_start", "trim_end", "duration"];
var audioEditBlock = {
  name: "audio_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 },
    start: { type: "number", min: 0 },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    duration: { type: "number", min: 0.05 }
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "audio_edit", a, AUDIO_EDIT_FIELDS);
    checkTrim(ctx, "audio_edit", a);
    const { ref, index } = oneItem(ctx, a);
    const fields = given(a, {
      volume: "volume",
      fade_in: "fadeInSec",
      fade_out: "fadeOutSec",
      start: "atSec",
      trim_start: "trimStartSec",
      trim_end: "trimEndSec",
      duration: "durationSec"
    });
    eachItem(ctx, "update_audio", ref, [index], fields);
  }
};
var clipAudioBlock = {
  name: "clip_audio",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    volume: { type: "number", min: 0, max: 1 },
    muted: { type: "boolean" },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 },
    // One of VN's local voice effects (an id from search_resources kind audio_effect); "none" brings the original back.
    voice_effect: { type: "string" }
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "clip_audio", a, ["volume", "muted", "fade_in", "fade_out", "voice_effect"]);
    everyClip(
      ctx,
      "set_clip_audio",
      a,
      given(a, {
        volume: "volume",
        muted: "muted",
        fade_in: "fadeInSec",
        fade_out: "fadeOutSec",
        voice_effect: "voiceEffect"
      })
    );
  }
};
var MAX_STICKERS_PER_CALL = 30;
var STICKER_FIELDS = /* @__PURE__ */ new Set(["id", "at", "duration", "frame", "opacity", "rotation", "media_path"]);
function stickerEntry(raw, at) {
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) {
    if (!STICKER_FIELDS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (raw.id === null) return null;
  if (typeof raw.id !== "string" || raw.id === "") throw new UsageError(`${at}.id: must be text`);
  if (!inRange(raw.at, 0, MAX_SECONDS)) throw new UsageError(`${at}.at: must be a number of at least 0`);
  if (raw.duration !== void 0 && !inRange(raw.duration, 0.05, MAX_SECONDS)) {
    throw new UsageError(`${at}.duration: must be a number of at least 0.05`);
  }
  if (raw.opacity !== void 0 && !inRange(raw.opacity, 0, 1)) {
    throw new UsageError(`${at}.opacity: must be a number from 0 to 1`);
  }
  if (raw.rotation !== void 0 && !inRange(raw.rotation, -3600, 3600)) {
    throw new UsageError(`${at}.rotation: must be a number from -3600 to 3600`);
  }
  const f = raw.frame;
  if (f !== void 0) checkFrame(f, at);
  if ("media_path" in raw && (typeof raw.media_path !== "string" || raw.media_path === "")) {
    throw new UsageError(
      `${at}.media_path: ${Array.isArray(raw.media_path) ? "the input is a list: one file only" : "the input has no file"}`
    );
  }
  return {
    id: raw.id,
    ...raw.media_path !== void 0 ? { mediaPath: raw.media_path } : {},
    atSec: raw.at,
    ...raw.duration !== void 0 ? { durationSec: raw.duration } : {},
    ...f !== void 0 ? { frame: f } : {},
    ...raw.opacity !== void 0 ? { opacity: raw.opacity } : {},
    ...raw.rotation !== void 0 ? { rotation: raw.rotation } : {}
  };
}
var stickersBlock = {
  name: "stickers",
  kind: "output",
  needsAs: true,
  args: { stickers: { type: "array", required: true, itemInputs: ["media_path"] } },
  run(a, ctx) {
    const list = a.stickers;
    if (list.some((s) => isObject(s) && "media_path" in s)) {
      ctx.notes.push("sticker media_path is for shape frames and device frames only: a sticker or a shape refuses it.");
    }
    const entries = list.map((raw, i) => stickerEntry(raw, `${ctx.where} stickers[${i}]`));
    const chosen = entries.filter((e) => e !== null);
    const skipped = entries.length - chosen.length;
    if (skipped > 0) {
      ctx.notes.push(`${skipped} sticker${skipped === 1 ? "" : "s"} without a preset id skipped.`);
    }
    for (let i = 0; i < chosen.length; i += MAX_STICKERS_PER_CALL) {
      ctx.steps.add(
        "add_sticker",
        { projectId: PROJECT, stickers: chosen.slice(i, i + MAX_STICKERS_PER_CALL) },
        { saveAs: ctx.as ?? null, rebase: "bound" }
      );
    }
  }
};
var trimClipBlock = {
  name: "trim_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    duration: { type: "number", min: 0.05 }
  },
  run(a, ctx) {
    needAtLeastOne(ctx, "trim_clip", a, ["trim_start", "trim_end", "duration"]);
    checkTrim(ctx, "trim_clip", a);
    const { ref, index } = oneItem(ctx, a);
    eachItem(
      ctx,
      "trim_clip",
      ref,
      [index],
      given(a, { trim_start: "trimStartSec", trim_end: "trimEndSec", duration: "durationSec" })
    );
  }
};
var soundEffectBlock = {
  name: "sound_effect",
  kind: "output",
  needsAs: true,
  args: {
    sound_effect_id: { type: "string", nullable: true },
    own_path: { type: "string", fromInput: true },
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.05 },
    volume: { type: "number", min: 0, max: 1 },
    fade_in: { type: "number", min: 0 },
    fade_out: { type: "number", min: 0 }
  },
  run(a, ctx) {
    const own = a.own_path;
    const builtIn = a.sound_effect_id;
    if (own === void 0 && builtIn === void 0) {
      throw new UsageError(`${ctx.where} sound_effect: give sound_effect_id or own_path`);
    }
    if (own !== void 0 && builtIn) {
      throw new UsageError(`${ctx.where} sound_effect: give sound_effect_id or own_path, not both`);
    }
    if (own === void 0 && !builtIn) {
      ctx.notes.push("No sound effect preset: the sound effect is skipped.");
      return;
    }
    ctx.steps.add(
      "add_audio",
      {
        projectId: PROJECT,
        kind: "sound-effect",
        ...own !== void 0 ? { path: own } : { soundEffectId: builtIn },
        atSec: a.at,
        ...given(a, { duration: "durationSec", volume: "volume", fade_in: "fadeInSec", fade_out: "fadeOutSec" })
      },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
var EDIT_BLOCKS = [
  soundEffectBlock,
  trimClipBlock,
  audioEditBlock,
  clipAudioBlock,
  stickersBlock,
  transitionsBlock,
  transitionListBlock,
  clipZoomBlock,
  clipSpeedBlock,
  clipFxBlock,
  backgroundBlock
];

// src/recipe/blocks/svg.ts
var DEFAULT_CANVAS = { width: 1920, height: 1080 };
var DEFAULT_SHADOW = { dy: 20, blur: 40, opacity: 0.3, color: "#000000" };
var MODES = ["shadow", "corners"];
var num = (v) => String(Math.round(v * 100) / 100);
var shadowMargin = (shadow) => Math.ceil(shadow.dy + shadow.blur);
function boxFrame(frame, canvas, margin = 0) {
  return {
    x: round5(frame.x - margin / canvas.width),
    y: round5(frame.y - margin / canvas.height),
    width: round5(frame.width + 2 * margin / canvas.width),
    height: round5(frame.height + 2 * margin / canvas.height)
  };
}
var pixels = (f, c) => ({
  width: f.width * c.width,
  height: f.height * c.height
});
function shadowSvg(frame, canvas, radius, shadow) {
  const margin = shadowMargin(shadow);
  const px = pixels(frame, canvas);
  const w = px.width + 2 * margin;
  const h = px.height + 2 * margin;
  const svg = svgRoot(
    num(w),
    num(h),
    "undrawable",
    `<defs><filter id="shadow_filter" filterUnits="userSpaceOnUse" x="0" y="0" width="${num(w)}" height="${num(h)}"><feDropShadow dx="0" dy="${num(shadow.dy)}" stdDeviation="${num(shadow.blur / 2)}" flood-color="${shadow.color}" flood-opacity="${shadow.opacity}"/></filter></defs><rect id="shadow" x="${margin}" y="${margin}" width="${num(px.width)}" height="${num(px.height)}" rx="${num(radius)}" ry="${num(radius)}" fill="#FFFFFF" filter="url(#shadow_filter)"/>`
  );
  return { svg, frame: boxFrame(frame, canvas, margin) };
}
function cornersSvg(frame, canvas, radius, color) {
  const px = pixels(frame, canvas);
  const w = num(px.width);
  const h = num(px.height);
  const r = num(radius);
  const outer = `M0 0H${w}V${h}H0Z`;
  const inner = `M${r} 0H${num(px.width - radius)}A${r} ${r} 0 0 1 ${w} ${r}V${num(px.height - radius)}A${r} ${r} 0 0 1 ${num(px.width - radius)} ${h}H${r}A${r} ${r} 0 0 1 0 ${num(px.height - radius)}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  const svg = svgRoot(
    w,
    h,
    "undrawable",
    `<path id="corners" fill="${color}" fill-rule="evenodd" d="${outer} ${inner}"/>`
  );
  return { svg, frame };
}
function canvasOf(value, at) {
  if (value === void 0) return DEFAULT_CANVAS;
  if (!isObject(value)) throw new UsageError(`${at}: must be { "width", "height" } in pixels`);
  for (const k of Object.keys(value)) {
    if (k !== "width" && k !== "height") throw new UsageError(`${at}.${k}: unknown field`);
  }
  for (const k of ["width", "height"]) {
    if (!inRange(value[k], 16, 16384)) throw new UsageError(`${at}.${k}: must be a number from 16 to 16384`);
  }
  return { width: value.width, height: value.height };
}
function shadowOf(value, at) {
  if (value === void 0) return DEFAULT_SHADOW;
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!(k in DEFAULT_SHADOW)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out = { ...DEFAULT_SHADOW, ...value };
  if (!inRange(out.dy, 0, 200)) throw new UsageError(`${at}.dy: must be a number from 0 to 200`);
  if (!inRange(out.blur, 0, 200)) throw new UsageError(`${at}.blur: must be a number from 0 to 200`);
  if (!inRange(out.opacity, 0, 1)) throw new UsageError(`${at}.opacity: must be a number from 0 to 1`);
  colorOf(out.color, `${at}.color`);
  return out;
}
var roundedFrameBlock = {
  name: "rounded_frame",
  kind: "output",
  needsAs: true,
  args: {
    mode: { type: "string", required: true, enum: [...MODES] },
    // The rectangle of the picture, as fractions of the canvas (the frame given to its overlay).
    frame: { type: "object", required: true },
    at: { type: "number", min: 0, max: MAX_SECONDS, required: true },
    duration: { type: "number", min: MIN_DURATION, max: MAX_SECONDS, required: true },
    // The canvas in pixels (default 1920 x 1080), what the radius and the shadow are measured in.
    canvas: { type: "object" },
    radius: { type: "number", min: 0, max: 500 },
    // corners: the colour of the page behind the picture.
    color: { type: "string" },
    // shadow: { dy, blur, opacity, color }, as CSS box-shadow 0 dy blur rgba.
    shadow: { type: "object" }
  },
  run(a, ctx) {
    const at = `${ctx.where} rounded_frame`;
    const mode = a.mode;
    oneOf(mode, [...MODES], `${at}.mode`);
    checkFrame(a.frame, at);
    const frame = a.frame;
    const canvas = canvasOf(a.canvas, `${at}.canvas`);
    const radius = a.radius ?? 8;
    const px = pixels(frame, canvas);
    if (radius * 2 > Math.min(px.width, px.height)) {
      throw new UsageError(
        `${at}.radius: ${radius} px is more than half of the frame (${num(px.width)} x ${num(px.height)} px)`
      );
    }
    let built;
    if (mode === "shadow") {
      if (a.color !== void 0) throw new UsageError(`${at}.color: only for corners`);
      built = shadowSvg(frame, canvas, radius, shadowOf(a.shadow, `${at}.shadow`));
    } else {
      if (a.shadow !== void 0) throw new UsageError(`${at}.shadow: only for shadow`);
      if (a.color === void 0) throw new UsageError(`${at}.color: needed for corners (the colour of the page)`);
      colorOf(a.color, `${at}.color`);
      built = cornersSvg(frame, canvas, radius, a.color);
    }
    if (Buffer.byteLength(built.svg) > MAX_INLINE_SVG_BYTES)
      throw new UsageError(`${at}: the svg is over ${MAX_INLINE_SVG_BYTES / 1024} KB`);
    ctx.steps.add(
      "add_svg",
      { projectId: PROJECT, svg: built.svg, atSec: round3(a.at), durationSec: a.duration },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
    const target = item(ctx.as, 0);
    ctx.steps.add(
      "update_overlay",
      { projectId: PROJECT, itemId: target, frame: built.frame },
      { targets: [target], rebase: "safe" }
    );
    ctx.notes.push(
      `rounded_frame ${mode}: an svg overlay, drawn ${mode === "shadow" ? "below" : "above"} the picture when it is added ${mode === "shadow" ? "before" : "after"} it; give it the keyframes of the picture with follow_callouts and a box of its own size.`
    );
  }
};
var SVG_BLOCKS = [roundedFrameBlock];

// src/recipe/blocks/keyframes.ts
var MAX_FRAMES = 50;
var MAX_LIST_FRAMES = 500;
var MIN_GAP = 0.05;
var MAX_CURVE_POINTS = 5;
var MIN_CURVE_GAP = 0.01;
var VALUES = {
  opacity: { field: "opacity", min: 0, max: 1 },
  rotation: { field: "rotation", min: -3600, max: 3600 },
  scale: { field: "scale", min: 0.05, max: 20 },
  // The box of a plain svg overlay (add_svg), as fractions of the canvas, in place of scale.
  width: { field: "width", min: 1e-3, max: 10 },
  height: { field: "height", min: 1e-3, max: 10 },
  x: { field: "x", min: -2, max: 3 },
  y: { field: "y", min: -2, max: 3 },
  volume: { field: "volume", min: 0, max: 1 },
  filter_intensity: { field: "filterIntensity", min: 0, max: 1 },
  // Texts only.
  stroke_width: { field: "strokeWidth", min: 0, max: 20 },
  shadow_blur: { field: "shadowBlur", min: 0, max: 100, whole: true },
  letter_spacing: { field: "letterSpacing", min: -10, max: 100, whole: true },
  line_spacing: { field: "lineSpacing", min: -50, max: 200, whole: true }
};
var TEXT_VALUES = ["stroke_width", "shadow_blur", "letter_spacing", "line_spacing"];
var COLORS = {
  color: "color",
  stroke_color: "strokeColor",
  background_color: "backgroundColor",
  shadow_color: "shadowColor"
};
var OBJECTS = ["adjust", "blur", "border", "mask"];
var FRAME_KEYS = /* @__PURE__ */ new Set(["at", "easing", "curve", ...Object.keys(VALUES), ...Object.keys(COLORS), ...OBJECTS]);
var EASINGS = [
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "cubic",
  "cubic-in",
  "cubic-out",
  "quart",
  "quart-in",
  "quart-out",
  "circ",
  "circ-in",
  "circ-out",
  "back",
  "back-in",
  "back-out",
  "stutter-1",
  "stutter-2",
  "stutter-3",
  "damp-1",
  "damp-2",
  "damp-3",
  "damp-4",
  "damp-5",
  "damp-6",
  "custom"
];
function numbersOf(value, at, ranges) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) if (!ranges[k]) throw new UsageError(`${at}.${k}: unknown field`);
  const out = {};
  for (const [k, range2] of Object.entries(ranges)) {
    if (value[k] === void 0) continue;
    if (!inRange(value[k], range2.min, range2.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${range2.min} to ${range2.max}`);
    }
    out[range2.field] = value[k];
  }
  return out;
}
var BLUR = {
  strength: { field: "strength", min: 0, max: 100 },
  x: { field: "x", min: 0, max: 1 },
  y: { field: "y", min: 0, max: 1 }
};
var MASK = {
  x: { field: "x", min: -0.5, max: 1.5 },
  y: { field: "y", min: -0.5, max: 1.5 },
  size: { field: "size", min: 0, max: 2 },
  width: { field: "width", min: 0, max: 2 },
  height: { field: "height", min: 0, max: 2 },
  corner_radius: { field: "cornerRadius", min: 0, max: 100 },
  rotation: { field: "rotation", min: -3600, max: 3600 },
  feather: { field: "feather", min: 0, max: 100 }
};
var MASK_PLACE = ["x", "y", "size", "width", "height", "corner_radius"];
function borderOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (k !== "width" && k !== "color") throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out = {};
  if (value.width !== void 0) {
    if (!inRange(value.width, 0, 50)) throw new UsageError(`${at}.width: must be a number from 0 to 50`);
    out.width = value.width;
  }
  if (value.color !== void 0) {
    colorOf(value.color, `${at}.color`, { alpha: true });
    out.color = value.color;
  }
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one of width, color`);
  return out;
}
function maskOf(value, at) {
  if (isObject(value) && value.points !== void 0) {
    for (const k of MASK_PLACE) {
      if (value[k] !== void 0) throw new UsageError(`${at}.${k}: not used with points`);
    }
    const { points, ...rest } = value;
    return {
      points: outline(points, `${at}.points`),
      ...numbersOf(rest, at, { rotation: MASK.rotation, feather: MASK.feather })
    };
  }
  const out = numbersOf(value, at, MASK);
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one value`);
  return out;
}
function blurOf(value, at) {
  const out = numbersOf(value, at, BLUR);
  if (Object.keys(out).length === 0) throw new UsageError(`${at}: give at least one of strength, x, y`);
  return out;
}
function curveOf(value, at) {
  if (!isObject(value) || !Array.isArray(value.points)) {
    throw new UsageError(`${at}: must be { "points": [{ x, y }] }`);
  }
  for (const k of Object.keys(value)) if (k !== "points") throw new UsageError(`${at}.${k}: unknown field`);
  if (value.points.length > MAX_CURVE_POINTS) throw new UsageError(`${at}.points: at most ${MAX_CURVE_POINTS} points`);
  const points = value.points.map((p, i) => {
    const here = `${at}.points[${i}]`;
    if (!isObject(p) || typeof p.x !== "number" || typeof p.y !== "number") {
      throw new UsageError(`${here}: must be { x, y }`);
    }
    for (const k of Object.keys(p)) if (k !== "x" && k !== "y") throw new UsageError(`${here}.${k}: unknown field`);
    if (!inRange(p.x, MIN_CURVE_GAP, 1 - MIN_CURVE_GAP)) {
      throw new UsageError(`${here}.x: must be from ${MIN_CURVE_GAP} to ${1 - MIN_CURVE_GAP}`);
    }
    if (!inRange(p.y, -0.25, 1.25)) throw new UsageError(`${here}.y: must be a number from -0.25 to 1.25`);
    return { x: p.x, y: p.y };
  });
  for (const [i, p] of points.entries()) {
    const before = points[i - 1];
    if (!before) continue;
    if (p.x <= before.x) throw new UsageError(`${at}.points[${i}].x: must be later than the point before`);
    if (p.x - before.x < MIN_CURVE_GAP - 1e-9) {
      throw new UsageError(`${at}.points[${i}].x: must be at least ${MIN_CURVE_GAP} after the point before`);
    }
  }
  return { points };
}
function valuesOf(raw, at, fields, uses) {
  for (const [k, range2] of Object.entries(VALUES)) {
    if (raw[k] === void 0) continue;
    if (!inRange(raw[k], range2.min, range2.max) || range2.whole && !Number.isInteger(raw[k])) {
      throw new UsageError(
        `${at}.${k}: must be a ${range2.whole ? "whole number" : "number"} from ${range2.min} to ${range2.max}`
      );
    }
    fields[range2.field] = raw[k];
    if (TEXT_VALUES.includes(k)) uses.add("text");
    if (k === "filter_intensity") uses.add("filter");
  }
}
function colorsOf(raw, at, fields, uses) {
  for (const [k, field] of Object.entries(COLORS)) {
    if (raw[k] === void 0) continue;
    colorOf(raw[k], `${at}.${k}`, { alpha: true });
    fields[field] = raw[k];
    uses.add("text");
    if (k !== "color") uses.add("textColor");
  }
}
function easingOf(raw, at, fields) {
  if (raw.easing !== void 0) {
    oneOf(raw.easing, EASINGS, `${at}.easing`);
    fields.easing = raw.easing;
  }
  if (raw.easing === "custom" && raw.curve === void 0) {
    throw new UsageError(`${at}.curve: easing custom needs a curve`);
  }
  if (raw.curve !== void 0) {
    if (raw.easing !== "custom") throw new UsageError(`${at}.curve: only with easing custom`);
    fields.curve = curveOf(raw.curve, `${at}.curve`);
  }
}
function frameOf(raw, i, where) {
  const at = `${where} keyframes.frames[${i}]`;
  if (!isObject(raw)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(raw)) if (!FRAME_KEYS.has(k)) throw new UsageError(`${at}.${k}: unknown field`);
  if (!inRange(raw.at, 0, MAX_SECONDS)) throw new UsageError(`${at}.at: must be a number from 0 to ${MAX_SECONDS}`);
  const fields = {};
  const uses = /* @__PURE__ */ new Set();
  valuesOf(raw, at, fields, uses);
  colorsOf(raw, at, fields, uses);
  if (raw.adjust !== void 0) fields.adjust = adjustOf(raw.adjust, `${at}.adjust`);
  if (raw.blur !== void 0) {
    fields.blur = blurOf(raw.blur, `${at}.blur`);
    uses.add("blur");
  }
  if (raw.border !== void 0) fields.border = borderOf(raw.border, `${at}.border`);
  if (raw.mask !== void 0) {
    fields.mask = maskOf(raw.mask, `${at}.mask`);
    uses.add("mask");
  }
  if (Object.keys(fields).length === 0) throw new UsageError(`${at}: give at least one value`);
  easingOf(raw, at, fields);
  return { atSec: raw.at, fields, uses };
}
var keyframesBlock = {
  name: "keyframes",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    frames: { type: "array" },
    remove: { type: "number[]" },
    replace: { type: "boolean" }
  },
  run(a, ctx) {
    if (a.frames === void 0 && a.remove === void 0) {
      throw new UsageError(`${ctx.where} keyframes: give frames or remove`);
    }
    if (a.replace === true && a.remove !== void 0) {
      throw new UsageError(`${ctx.where} keyframes: replace cannot go with remove`);
    }
    const list = a.frames ?? [];
    if (list.length > MAX_LIST_FRAMES) {
      throw new UsageError(`${ctx.where} keyframes.frames: at most ${MAX_LIST_FRAMES} frames`);
    }
    if (Array.isArray(a.remove) && a.remove.length > MAX_FRAMES) {
      throw new UsageError(`${ctx.where} keyframes.remove: at most ${MAX_FRAMES} times`);
    }
    if (Array.isArray(a.remove) && !a.remove.every((t) => inRange(t, 0, MAX_SECONDS))) {
      throw new UsageError(`${ctx.where} keyframes.remove: every time must be a number from 0 to ${MAX_SECONDS}`);
    }
    const frames = list.map((raw, i) => frameOf(raw, i, ctx.where));
    if (Array.isArray(a.remove) && frames.some((f) => a.remove.some((r) => Math.abs(r - f.atSec) <= KEYFRAME_SAME_TIME))) {
      throw new UsageError(`${ctx.where} keyframes.remove: a time cannot be both removed and written in one call`);
    }
    for (const [i, f] of frames.entries()) {
      const before = frames[i - 1];
      if (!before) continue;
      const at = `${ctx.where} keyframes.frames[${i}].at`;
      if (f.atSec <= before.atSec) throw new UsageError(`${at}: must be later than the frame before`);
      if (f.atSec - before.atSec <= MIN_GAP) {
        throw new UsageError(`${at}: must be more than ${MIN_GAP} s after the frame before`);
      }
    }
    const has = (test) => frames.some(test);
    const uses = (what) => has((f) => f.uses.has(what));
    if (uses("text") && has((f) => ["adjust", "blur", "border", "filterIntensity"].some((k) => k in f.fields))) {
      throw new UsageError(
        `${ctx.where} keyframes: the text look cannot go with adjust, blur, border or filter_intensity`
      );
    }
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "keyframes: a clip with keyframes refuses most of set_clip_appearance (opacity, rotation, border, blur; adjust only with overwriteKeyframes once the user chose the whole clip), the volume and mute of set_clip_audio and set_mask, and with x, y or scale keyframes also set_crop; run those first."
    );
    if (uses("blur")) {
      ctx.notes.push(
        "keyframes: blur keyframes need a clip that already has a blur (add it with set_clip_appearance first)."
      );
    }
    if (uses("mask")) {
      ctx.notes.push(
        "keyframes: mask keyframes need an item that already has a mask (add it with set_mask before any keyframes, a text too: set_mask refuses an item that has keyframes); x, y and scale keyframes go with a mask, but VN can refuse mask keyframes on an item whose earlier keyframes already move it, so write them in one block; only a plain outline of straight points can be keyframed (not one from an svg or with curves), and every keyframe needs as many points as the mask has."
      );
    }
    if (uses("filter")) {
      ctx.notes.push(
        "keyframes: filter_intensity needs a clip that already has a filter (add it with set_clip_appearance first)."
      );
    }
    if (uses("text")) {
      ctx.notes.push("keyframes: the text look fields are for texts only (not for a text template's texts).");
    }
    if (uses("textColor")) {
      ctx.notes.push(
        "keyframes: a stroke, shadow or background colour turns it on for the whole text: give it in every keyframe."
      );
    }
    const all = frames.map((f) => ({ atSec: f.atSec, ...f.fields }));
    for (let i = 0; i === 0 || i < all.length; i += MAX_FRAMES) {
      ctx.steps.add(
        "set_keyframes",
        {
          projectId: PROJECT,
          itemId: target,
          ...a.frames !== void 0 ? { keyframes: all.slice(i, i + MAX_FRAMES) } : {},
          ...i === 0 && a.remove !== void 0 ? { remove: a.remove } : {},
          ...i === 0 && a.replace !== void 0 ? { replace: a.replace } : {}
        },
        { targets: [target], rebase: "bound" }
      );
    }
  }
};
function placeOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be { "x", "y", "scale" }`);
  for (const k of Object.keys(value)) {
    if (k !== "x" && k !== "y" && k !== "scale") throw new UsageError(`${at}.${k}: unknown field`);
  }
  const out = {};
  for (const k of ["x", "y", "scale"]) {
    const range2 = VALUES[k];
    if (!inRange(value[k], range2.min, range2.max)) {
      throw new UsageError(`${at}.${k}: must be a number from ${range2.min} to ${range2.max}`);
    }
    out[k] = value[k];
  }
  return out;
}
var followCalloutsBlock = {
  name: "follow_callouts",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    // Where the picture starts (and stays until the first callout), as { x, y, scale }.
    start: { type: "object", required: true },
    // For each kind of callout, the places the picture goes to, one for each callout of the kind in turn (a list that
    // is shorter than the callouts is used over again); a kind that is not here does not move the picture.
    states: { type: "object", required: true },
    // For a plain svg overlay (add_svg) that follows a picture: the frame of that picture (as its overlay has it). The
    // overlay's box is then keyframed with width and height in place of scale, as large as the frame at scale 1.
    box_frame: { type: "object" },
    // With box_frame, for the drop shadow of rounded_frame: its { dy, blur, ... }; the box is the frame and the margin
    // rounded_frame gives the shadow, so the two stay in step.
    box_shadow: { type: "object" },
    // The canvas in pixels (default 1920 x 1080), for box_shadow's margin.
    canvas: { type: "object" },
    // How long a move takes, and its easing (a preset of keyframes).
    move_sec: { type: "number", min: MIN_GAP + 0.01 },
    easing: { type: "string" },
    // Where the picture goes when the last callout is over.
    end: { type: "object" }
  },
  run(a, ctx) {
    const at = `${ctx.where} follow_callouts`;
    const start = placeOf(a.start, `${at}.start`);
    const end = a.end === void 0 ? void 0 : placeOf(a.end, `${at}.end`);
    const states = /* @__PURE__ */ new Map();
    for (const [kind, list] of Object.entries(a.states)) {
      if (!CALLOUT_KINDS.includes(kind)) {
        throw new UsageError(`${at}.states.${kind}: not a kind of callout (${CALLOUT_KINDS.join(", ")})`);
      }
      if (!Array.isArray(list) || list.length === 0) {
        throw new UsageError(`${at}.states.${kind}: needs at least one place`);
      }
      states.set(
        kind,
        list.map((p, i) => placeOf(p, `${at}.states.${kind}[${i}]`))
      );
    }
    if (a.box_frame === void 0) {
      for (const k of ["box_shadow", "canvas"]) {
        if (a[k] !== void 0) throw new UsageError(`${at}.${k}: needs box_frame`);
      }
    }
    let box;
    if (a.box_frame !== void 0) {
      checkFrame(a.box_frame, `${at}.box_frame`);
      const margin = a.box_shadow === void 0 ? 0 : shadowMargin(shadowOf(a.box_shadow, `${at}.box_shadow`));
      box = boxFrame(a.box_frame, canvasOf(a.canvas, `${at}.canvas`), margin);
    }
    const placeFields = (p) => box ? { x: p.x, y: p.y, width: round5(box.width * p.scale), height: round5(box.height * p.scale) } : { x: p.x, y: p.y, scale: p.scale };
    const move = a.move_sec ?? 0.25;
    const easing = a.easing === void 0 ? {} : { easing: a.easing };
    const turns = /* @__PURE__ */ new Map();
    const callouts = [...states.keys()].flatMap(
      (kind) => (ctx.facts.callouts?.[kind] ?? []).map((c) => ({ kind, c }))
    ).sort((x, y) => x.c.startSec - y.c.startSec);
    const gap = MIN_GAP + 0.01;
    const frames = [{ at: 0, ...placeFields(start) }];
    let now = start;
    let last = 0;
    const goTo = (from, place) => {
      const hold = Math.max(from, last + gap);
      const arrive = round3(hold + move);
      frames.push({ at: round3(hold), ...placeFields(now) }, { at: arrive, ...placeFields(place), ...easing });
      now = place;
      last = arrive;
    };
    for (const { kind, c } of callouts) {
      const places = states.get(kind);
      const turn = turns.get(kind) ?? 0;
      turns.set(kind, turn + 1);
      goTo(c.startSec, places[turn % places.length]);
    }
    if (end && callouts.length > 0) goTo(Math.max(...callouts.map(({ c }) => c.endSec)), end);
    if (frames.length > MAX_FRAMES) {
      throw new UsageError(
        `${at}: ${callouts.length} callouts make ${frames.length} keyframes, at most ${MAX_FRAMES} in one set_keyframes call: use fewer callouts of the kinds in states`
      );
    }
    keyframesBlock.run({ ref: a.ref, index: a.index, frames }, ctx);
  }
};
var KEYFRAME_BLOCKS = [keyframesBlock, followCalloutsBlock];

// src/recipe/blocks/looks.ts
var SLIDER = { type: "number", min: -100, max: 100 };
var PERCENT = { type: "number", min: 0, max: 100 };
var ADJUST_SLIDERS = Object.fromEntries(
  Object.entries(ADJUST_FIELDS).map(([k, v]) => [k, v.field])
);
var BLUR_TYPES = ["none", "gaussian", "horizontal", "vertical", "radial"];
var LOOK_FIELDS = [
  "opacity",
  "rotation",
  "flip_horizontal",
  "flip_vertical",
  "border_color",
  "border_width",
  "filter_id",
  "blur_type",
  "blend_mode",
  "chroma_color",
  "color",
  "hsl",
  ...Object.keys(ADJUST_SLIDERS)
];
function checkLook(a, at) {
  if (a.filter_intensity !== void 0 && a.filter_id === void 0) {
    throw new UsageError(`${at}.filter_intensity: needs filter_id`);
  }
  for (const k of ["blur_strength", "blur_x", "blur_y"]) {
    if (a[k] !== void 0 && a.blur_type === void 0) throw new UsageError(`${at}.${k}: needs blur_type`);
    if (a[k] !== void 0 && a.blur_type === "none") throw new UsageError(`${at}.${k}: not used with blur_type none`);
  }
  for (const k of ["blur_x", "blur_y"]) {
    if (a[k] !== void 0 && a.blur_type !== "radial") throw new UsageError(`${at}.${k}: only for blur_type radial`);
  }
  for (const k of ["chroma_intensity", "chroma_spill"]) {
    if (a[k] !== void 0 && a.chroma_color === void 0) throw new UsageError(`${at}.${k}: needs chroma_color`);
  }
  if (a.chroma_color !== void 0) colorOf(a.chroma_color, `${at}.chroma_color`, { none: true });
  if (a.color !== void 0) {
    colorOf(a.color, `${at}.color`, { names: VN_COLORS.filter((c) => c !== "clear") });
  }
  if (a.border_color !== void 0) colorOf(a.border_color, `${at}.border_color`, { alpha: true });
  if (a.apply_to_all === true) {
    if (a.color !== void 0) throw new UsageError(`${at}.color: not with apply_to_all`);
    if (a.border_color === void 0 && a.border_width === void 0 && a.blend_mode === void 0 && a.filter_id === void 0) {
      throw new UsageError(`${at}.apply_to_all: goes with border_color, border_width, blend_mode or filter_id`);
    }
  }
  if (!LOOK_FIELDS.some((k) => a[k] !== void 0 && a[k] !== null)) {
    throw new UsageError(`${at}: give at least one change`);
  }
}
function lookFields(a, at) {
  const hsl = a.hsl === void 0 ? void 0 : hslOf(a.hsl, `${at}.hsl`);
  const filter = a.filter_id ? { id: a.filter_id, ...given(a, { filter_intensity: "intensity" }) } : {};
  const chroma = given(a, { chroma_color: "color", chroma_intensity: "intensity", chroma_spill: "spill" });
  return {
    ...given(a, {
      opacity: "opacity",
      rotation: "rotation",
      flip_horizontal: "flipHorizontal",
      flip_vertical: "flipVertical",
      blend_mode: "blendMode",
      color: "color"
    }),
    ...a.apply_to_all === true ? { applyToAll: true } : {},
    ...group("border", given(a, { border_color: "color", border_width: "width" })),
    ...group("filter", filter),
    ...group("adjust", {
      ...given(a, ADJUST_SLIDERS),
      ...hsl ? { hsl } : {}
    }),
    ...group("blur", given(a, { blur_type: "type", blur_strength: "strength", blur_x: "x", blur_y: "y" })),
    ...group("chromaKey", chroma)
  };
}
var clipLookBlock = {
  name: "clip_look",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    opacity: { type: "number", min: 0, max: 1 },
    rotation: { type: "number", min: -3600, max: 3600 },
    flip_horizontal: { type: "boolean" },
    flip_vertical: { type: "boolean" },
    border_color: { type: "string" },
    border_width: { type: "number", min: 0, max: 50 },
    filter_id: { type: "string", nullable: true },
    filter_intensity: { type: "number", min: 0, max: 1 },
    brightness: SLIDER,
    contrast: SLIDER,
    saturation: SLIDER,
    exposure: SLIDER,
    temperature: SLIDER,
    vignette: SLIDER,
    hue: SLIDER,
    vibrance: SLIDER,
    highlight: PERCENT,
    shadow: PERCENT,
    sharpness: PERCENT,
    noise_reduction: PERCENT,
    hsl: { type: "object" },
    blur_type: { type: "string", enum: BLUR_TYPES },
    blur_strength: PERCENT,
    blur_x: { type: "number", min: 0, max: 1 },
    blur_y: { type: "number", min: 0, max: 1 },
    // Overlays only.
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    chroma_color: { type: "string" },
    chroma_intensity: PERCENT,
    chroma_spill: PERCENT,
    // Gives this call's border and blend mode to every other clip of the same kind.
    apply_to_all: { type: "boolean" },
    // A colour block only: its new colour.
    color: { type: "string" }
  },
  run(a, ctx) {
    const at = `${ctx.where} clip_look`;
    checkLook(a, at);
    const fields = lookFields(a, at);
    requireItems(ctx, a.ref, a.count);
    for (const k of range(a.count)) {
      if (k === 0 || a.apply_to_all !== true) {
        eachItem(ctx, "set_clip_appearance", a.ref, [k], fields);
        continue;
      }
      const { applyToAll: _all, border: _border, blendMode: _blend, ...rest } = fields;
      if (Object.keys(rest).length > 0) eachItem(ctx, "set_clip_appearance", a.ref, [k], rest);
    }
  }
};
var MASK_SHAPE_FIELDS = ["x", "y", "size", "width", "height", "corner_radius", "feather", "invert", "rotation"];
var MAX_SVG = 1e5;
var CUSTOM_UNUSED = ["x", "y", "size", "width", "height", "corner_radius"];
var clipMaskBlock = {
  name: "clip_mask",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    shape: { type: "string", required: true, enum: VN_MASK_SHAPES },
    x: { type: "number", min: -0.5, max: 1.5 },
    y: { type: "number", min: -0.5, max: 1.5 },
    size: { type: "number", min: 0, max: 2 },
    width: { type: "number", min: 0, max: 2 },
    height: { type: "number", min: 0, max: 2 },
    corner_radius: { type: "number", min: 0, max: 100 },
    feather: { type: "number", min: 0, max: 100 },
    invert: { type: "boolean" },
    rotation: { type: "number", min: -3600, max: 3600 },
    // shape custom only: the outline as 3 to 64 corners, or as a straight-edged svg.
    points: { type: "array" },
    svg: { type: "string" }
  },
  run(a, ctx) {
    if (a.shape !== "custom") {
      for (const k of ["points", "svg"]) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} clip_mask.${k}: only for shape custom`);
      }
    }
    let custom = {};
    if (a.shape === "custom") {
      if (a.points === void 0 && a.svg === void 0) {
        throw new UsageError(`${ctx.where} clip_mask: shape custom needs points or svg`);
      }
      if (a.points !== void 0 && a.svg !== void 0) {
        throw new UsageError(`${ctx.where} clip_mask: give points or svg, not both`);
      }
      for (const k of CUSTOM_UNUSED) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} clip_mask.${k}: not used with shape custom`);
      }
      if (a.svg !== void 0 && (typeof a.svg !== "string" || a.svg === "" || a.svg.length > MAX_SVG)) {
        throw new UsageError(`${ctx.where} clip_mask.svg: must be text of 1 to ${MAX_SVG} characters`);
      }
      custom = a.points !== void 0 ? { points: outline(a.points, `${ctx.where} clip_mask.points`) } : { svg: a.svg };
      ctx.notes.push(
        "clip_mask custom needs VN Pro: a free account gets pro_required. Declare it in vn.pro_required with a free fallback."
      );
    }
    if (a.shape === "none") {
      for (const k of MASK_SHAPE_FIELDS) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} clip_mask.${k}: not used with shape none`);
      }
    }
    const rectangle = a.shape === "rectangle";
    for (const k of ["width", "height", "corner_radius"]) {
      if (a[k] !== void 0 && !rectangle)
        throw new UsageError(`${ctx.where} clip_mask.${k}: only for shape rectangle`);
    }
    if (a.size !== void 0 && rectangle) throw new UsageError(`${ctx.where} clip_mask.size: not for shape rectangle`);
    everyClip(ctx, "set_mask", a, {
      shape: a.shape,
      ...custom,
      ...given(a, {
        x: "x",
        y: "y",
        size: "size",
        width: "width",
        height: "height",
        corner_radius: "cornerRadius",
        feather: "feather",
        invert: "invert",
        rotation: "rotation"
      })
    });
  }
};
var coverBlock = {
  name: "cover",
  kind: "output",
  args: {
    at: { type: "number", min: 0 },
    path: { type: "string", fromInput: true }
  },
  run(a, ctx) {
    exactlyOne(ctx, "cover", a, "at", "path");
    ctx.steps.add("set_cover", { projectId: PROJECT, ...a.at !== void 0 ? { atSec: a.at } : { path: a.path } });
  }
};
var LOOK_BLOCKS = [clipLookBlock, clipMaskBlock, coverBlock];

// src/text/wrap.ts
function charWidth(ch) {
  const c = ch.codePointAt(0);
  const wide = isCjk(ch) || isFullWidth(ch) || c >= 4352 && c <= 4447 || c >= 127744 && c <= 129791 || c >= 131072 && c <= 262141;
  return wide ? 1 : 0.55;
}
var NO_LINE_START = charSet(...",.;:!?)]}", 12289, 12290, 65292, 65281, 65311, 65307, 65306, 65289, 12301);
function wrapTitle(text, width) {
  if (width === void 0) return text;
  if (!(width >= 2)) throw new UsageError("title_text.wrap: must be at least 2");
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    let used = 0;
    for (const ch of para) {
      const w = charWidth(ch);
      if (used + w > width + 1e-9 && line !== "" && !NO_LINE_START.has(ch)) {
        const space = line.lastIndexOf(" ");
        if (space > 0 && ch !== " ") {
          lines.push(line.slice(0, space).trimEnd());
          line = line.slice(space + 1);
          used = [...line].reduce((n, c) => n + charWidth(c), 0);
        } else {
          lines.push(line.trimEnd());
          line = "";
          used = 0;
        }
      }
      if (line === "" && ch === " ") continue;
      line += ch;
      used += w;
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}

// src/recipe/blocks/edge.ts
var EDGE_ARGS = {
  left: { type: "number", min: 0, max: 1 },
  right: { type: "number", min: 0, max: 1 },
  // How much of the picture's width one em takes for one unit of font_size: about 0.0029 for the italic serif face of
  // the film sample pack in a run on Windows; it is the same for any picture ratio. With monospaced: the width of one
  // letter for one unit of font_size (required).
  em: { type: "number", positive: true },
  // A face whose letters are all as wide (a typewriter face): the width is the number of letters.
  monospaced: { type: "boolean" }
};
var EDGE_KEYS = Object.keys(EDGE_ARGS);
function edgeOf(a, at) {
  const { left, right } = a;
  if (left !== void 0 && right !== void 0) throw new UsageError(`${at}.right: give left or right, not both`);
  const edge = left !== void 0 ? "left" : right !== void 0 ? "right" : void 0;
  if (edge === void 0) return void 0;
  if (a.x !== void 0) throw new UsageError(`${at}.${edge}: not with x`);
  if (typeof a.font_size !== "number") {
    throw new UsageError(`${at}.font_size: needed with ${edge}, to estimate the width of the text`);
  }
  if (a.monospaced === true && a.em === void 0) {
    throw new UsageError(`${at}.em: needed with monospaced: the width of one letter for one unit of font_size`);
  }
  return edge;
}
function placeByEdge(a, edge, content) {
  const width = estimateWidth(content, {
    size: a.font_size,
    em: a.em,
    font: typeof a.font === "string" ? a.font : void 0,
    letterSpacing: a.letter_spacing,
    monospaced: a.monospaced === true,
    textCase: a.text_case
  });
  const at = a[edge];
  const x = edge === "left" ? at + width / 2 : at - width / 2;
  const far = edge === "left" ? at + width : at - width;
  const past = far > 1 ? "right" : far < 0 ? "left" : void 0;
  return { x: round3(Math.min(1, Math.max(0, x))), alignment: edge, ...past ? { past } : {} };
}

// src/recipe/blocks/output.ts
var MAX_TITLE = 200;
var createProjectBlock = {
  name: "create_project",
  kind: "output",
  args: {
    title: { type: "string" },
    aspect: { type: "string", enum: VN_CANVAS_RATIOS }
  },
  run(a, ctx) {
    const title = a.title || ctx.pack.name;
    if ([...title].length > MAX_TITLE) {
      throw new UsageError(`${ctx.where} create_project.title: must be 1 to ${MAX_TITLE} characters`);
    }
    if (title.trim() === "") {
      throw new UsageError(`${ctx.where} create_project.title: must not be empty or only spaces`);
    }
    ctx.steps.add(
      "create_project",
      { title, ...a.aspect !== void 0 ? { aspectRatio: a.aspect } : {} },
      { saveAs: "project", rebase: "bound" }
    );
  }
};
var colorClipBlock = {
  name: "color_clip",
  kind: "output",
  needsAs: true,
  args: {
    color: { type: "string", required: true },
    duration: { type: "number", required: true, min: MIN_DURATION }
  },
  run(a, ctx) {
    const color = a.color;
    colorOf(color, `${ctx.where} color_clip.color`, { names: VN_COLORS });
    ctx.steps.add(
      "add_clips",
      { projectId: PROJECT, clips: [{ color: a.color, durationSec: a.duration }] },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
function segmentClips(a, paths, look, at) {
  if (paths.length !== 1) throw new UsageError(`${at}: needs exactly one file in paths`);
  if (a.duration !== void 0 || a.trim_start !== void 0 || a.trim_end !== void 0) {
    throw new UsageError(`${at}: not with duration, trim_start or trim_end`);
  }
  const parts = a.segments;
  if (parts.length === 0) throw new UsageError(`${at}: needs at least one part`);
  return parts.map((p, i) => {
    const span = spanOf(p, `${at}[${i}]`);
    return { path: paths[0], trimStartSec: span.startSec, trimEndSec: span.endSec, ...look };
  });
}
var mediaClipsBlock = {
  name: "media_clips",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "any", required: true, fromInput: true },
    duration: { type: "number", min: MIN_DURATION },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    scale: { type: "string", enum: ["fill", "fit"] },
    insert_at: { type: "integer", min: 0 },
    // Show only a part of each picture (x, y, width, height as fractions, origin top left).
    crop: { type: "object" },
    // Several parts of ONE file, each {startSec, endSec}, in one call (a slicing pack in single-project mode).
    segments: { type: "array" }
  },
  run(a, ctx) {
    const paths = pathList(a.paths, `${ctx.where} media_clips.paths`);
    if (paths.length === 0) throw new UsageError(`${ctx.where} media_clips.paths: needs at least one file`);
    checkTrim(ctx, "media_clips", a);
    if (paths.length > 1) {
      for (const k of ["trim_start", "trim_end"]) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} media_clips.${k}: only for one file`);
      }
    }
    const how = given(a, { duration: "durationSec", trim_start: "trimStartSec", trim_end: "trimEndSec" });
    const look = a.crop === void 0 ? {} : { crop: cropOf(a.crop, `${ctx.where} media_clips.crop`, MIN_CROP) };
    const clips = a.segments === void 0 ? paths.map((path3) => ({ path: path3, ...how, ...look })) : segmentClips(a, paths, look, `${ctx.where} media_clips.segments`);
    if (a.insert_at !== void 0) {
      ctx.notes.push(
        "media_clips insert_at puts the clips before the one at that position: later clips move back, so use it before blocks that use timeline times. A list of more than 30 files goes in several calls, each placed after the last on the assumption that every file imports."
      );
    }
    for (let i = 0; i < clips.length; i += MAX_CLIPS_PER_CALL) {
      ctx.steps.add(
        "add_clips",
        {
          projectId: PROJECT,
          clips: clips.slice(i, i + MAX_CLIPS_PER_CALL),
          ...a.scale ? { scaleMode: a.scale } : {},
          // The next call goes after the clips this one put in.
          ...a.insert_at !== void 0 ? { insertAt: a.insert_at + i } : {}
        },
        { saveAs: ctx.as ?? null, rebase: "bound" }
      );
    }
  }
};
var musicBlock = {
  name: "music",
  kind: "output",
  needsAs: true,
  args: {
    library_id: { type: "string", nullable: true },
    own_path: { type: "string", fromInput: true },
    duration: { type: "number", required: true, min: MIN_DURATION },
    at: { type: "number", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    // false: a plain background track, no beat analysis and no upload question.
    analyze: { type: "boolean" },
    // true: music is a choice of the user: nothing is added without a file or a preset.
    optional: { type: "boolean" }
  },
  run(a, ctx) {
    const own = a.own_path;
    const library = a.library_id;
    if (!own && !library) {
      if (a.optional !== true) {
        throw new UsageError(`stage ${ctx.stage} needs a music preset id in vn-presets.json or inputs.music`);
      }
      ctx.notes.push("music: no file and no preset, so the video has no music.");
      return;
    }
    const source = own ? { path: own } : { musicId: library };
    const as = ctx.as;
    ctx.steps.add(
      "add_audio",
      {
        projectId: PROJECT,
        atSec: a.at ?? 0,
        durationSec: a.duration,
        kind: "music",
        ...source,
        ...given(a, { volume: "volume" })
      },
      { saveAs: as, rebase: "bound" }
    );
    if (a.analyze === false) return;
    ctx.steps.add("analyze_music", { projectId: PROJECT, itemId: item(as, 0) });
    ctx.notes.push(
      own ? "If analyze_music returns no beats: detect_beats uploads the user's music to VN's server. If the plan you showed lists this upload, the user's go-ahead on it covers it: run it, follow the job with get_job and record its beatsSec (no second analyze_music). If the plan did not list it, ask first. If the user said no to the upload, record music.beatSource as interval." : "If analyze_music returns no beats, run detect_beats (free; VN identifies library music by id and uploads nothing), follow the job with get_job and record its beatsSec (no second analyze_music)."
    );
  }
};
var overlayCellsBlock = {
  name: "overlay_cells",
  kind: "output",
  needsAs: true,
  args: {
    path: { type: "string", required: true, fromInput: true },
    cells: { type: "array", required: true },
    order: { type: "number[]", required: true },
    times: { type: "number[]", required: true },
    end: { type: "number", required: true, positive: true },
    fit: { type: "string", enum: ["fill", "fit"] }
  },
  run(a, ctx) {
    const cells = a.cells;
    const order = a.order;
    const times = a.times;
    if (times.length < order.length) {
      throw new UsageError(`${ctx.where} overlay_cells.times: needs ${order.length} times, got ${times.length}`);
    }
    const overlays = order.map((cellIndex, k) => {
      const c = cells[cellIndex];
      if (!c) throw new UsageError(`${ctx.where} overlay_cells.order: no cell ${cellIndex}`);
      const atSec = times[k];
      if (round3(a.end - atSec) < MIN_DURATION) {
        throw new UsageError(
          `${ctx.where} overlay_cells.end: every item must last at least ${MIN_DURATION} s (an item starts at ${atSec} s)`
        );
      }
      return {
        path: a.path,
        atSec,
        durationSec: round3(a.end - atSec),
        fit: a.fit ?? "fill",
        frame: c.frame,
        crop: c.crop
      };
    });
    addOverlays(ctx, overlays);
  }
};
function checkFitsItems(a, count, ctx) {
  if (a.pages === void 0) return;
  const at = `${ctx.where} animate_items`;
  const pages = a.pages;
  const per = a.per_page ?? 1;
  if (pages.length * per !== count) {
    throw new UsageError(`${at}.pages: ${pages.length} pages with ${per} item(s) each, but count is ${count}`);
  }
  for (const [name, length] of [
    ["duration", a.duration],
    ["out_duration", a.out_duration]
  ]) {
    if (typeof length !== "number") continue;
    const short = pages.find((p) => length > p.durationSec / 2 + 1e-9);
    if (short) {
      throw new UsageError(
        `${at}.${name}: ${length} s is more than half of ${short.id} (${short.durationSec} s): VN allows an entrance or an exit of half the item at most`
      );
    }
  }
  if (typeof a.text_duration === "number") {
    const length = a.text_duration;
    const short = pages.find((p) => length > p.durationSec + 1e-9);
    if (short) {
      throw new UsageError(
        `${at}.text_duration: ${length} s is longer than ${short.id} (${short.durationSec} s): VN allows a text animation up to the length of its text`
      );
    }
  }
}
function checkTextAnimation(a, ctx) {
  const text = a.text_animation;
  if (text === "none" && a.text_duration !== void 0) {
    throw new UsageError(`${ctx.where} animate_items.text_duration: not with text_animation none`);
  }
  if (!text || text === "none") return;
  if ([a.animation, a.out_animation, a.loop_animation].some((o) => o && o !== "none")) {
    throw new UsageError(
      `${ctx.where} animate_items.text_animation: not with animation, out_animation or loop_animation`
    );
  }
  ctx.notes.push(
    "animate_items text_animation is for texts only; only some animations take a length (typewriter-cursor, shake, zoom, line-by-line, ...): the others follow the text's length and refuse text_duration."
  );
}
var animateItemsBlock = {
  name: "animate_items",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    // 0: nothing to animate (a kind of callout the video does not have), so the block does nothing.
    count: { type: "integer", required: true, min: 0 },
    // The entrance; null skips it until the preset is chosen.
    // VN: an entrance or an exit lasts 0.1 s up to half of the item (the upper bound is checked by VN when the call runs).
    animation: { type: "string", nullable: true },
    duration: { type: "number", min: 0.1 },
    out_animation: { type: "string", nullable: true },
    out_duration: { type: "number", min: 0.1 },
    loop_animation: { type: "string", nullable: true },
    loop_duration: { type: "number", positive: true },
    // A text's own reveal (typewriter-cursor, word-by-word, ...): texts only, instead of an entrance, an exit or a loop.
    text_animation: { type: "string", nullable: true },
    // VN: a tunable text animation takes 0.1 s up to the length of the text.
    text_duration: { type: "number", min: 0.1 },
    // The pages (or callouts) the items belong to, one page for each `per_page` items in a row (default 1), in order: an
    // entrance or an exit longer than half of its page is refused here, as VN would refuse it when the call runs.
    pages: { type: "array", ownLimit: true },
    per_page: { type: "integer", min: 1 }
  },
  run(a, ctx) {
    const ref = a.ref;
    const count = a.count;
    if (count === 0) return;
    requireItems(ctx, ref, count);
    checkFitsItems(a, count, ctx);
    for (const [animation, length] of [
      ["animation", "duration"],
      ["out_animation", "out_duration"],
      ["loop_animation", "loop_duration"],
      ["text_animation", "text_duration"]
    ]) {
      if (a[length] !== void 0 && a[animation] === void 0) {
        throw new UsageError(`${ctx.where} animate_items.${length}: needs ${animation}`);
      }
    }
    const page = (id, length) => id ? { id, ...length !== void 0 ? { durationSec: length } : {} } : void 0;
    const looks = {
      in: page(a.animation, a.duration),
      out: page(a.out_animation, a.out_duration),
      combo: page(a.loop_animation, a.loop_duration),
      textAnimation: page(a.text_animation, a.text_duration)
    };
    checkTextAnimation(a, ctx);
    const given2 = Object.entries(looks).filter(([, v]) => v !== void 0);
    if (given2.length === 0) {
      ctx.notes.push("No animation preset: animations skipped.");
      return;
    }
    for (let k = 0; k < count; k++) {
      ctx.steps.add(
        "set_animation",
        { projectId: PROJECT, itemId: item(ref, k), ...Object.fromEntries(given2) },
        { targets: [item(ref, k)] }
      );
    }
  }
};
function textRoom(content, a) {
  const width = estimateWidth(content, {
    size: a.font_size,
    em: a.em,
    font: typeof a.font === "string" ? a.font : void 0,
    letterSpacing: a.letter_spacing,
    monospaced: a.monospaced === true,
    textCase: a.text_case
  });
  const middle = typeof a.x === "number" ? a.x : 0.5;
  return middle - width / 2 < -0.01 ? "left" : middle + width / 2 > 1.01 ? "right" : void 0;
}
var titleTextBlock = {
  name: "title_text",
  kind: "output",
  needsAs: true,
  args: {
    content: { type: "string" },
    // Break the content into lines of this width (a wide character counts 1, another 0.55); VN does not wrap a title.
    wrap: { type: "number", min: 2 },
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", required: true },
    // A text template of VN's Text panel (an id from search_resources): it brings its own words and look.
    template_id: { type: "string", nullable: true },
    // One of VN's 14 default text styles (search_resources kind text_style): it brings its own look; content is optional (a placeholder).
    text_style_id: { type: "string", nullable: true, enum: VN_TEXT_STYLES },
    // VN's default text type: title, subtitle or caption (caption only picks the font; captions are still import_srt).
    type: { type: "string", enum: ["title", "subtitle", "caption"] },
    opacity: { type: "number", min: 0, max: 1 },
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // text: VN's text track, above every overlay (default); overlay: among the overlays, on a layer (higher layers cover it)
    track: { type: "string", enum: ["text", "overlay"] },
    layer: { type: "integer", min: 0, max: 1e3 },
    // VN's defaults put a title small at the bottom: give y and font_size.
    ...TEXT_LOOK_ARGS,
    // A glow and a curve of the letters (a plain text only).
    ...TEXT_EFFECT_ARGS,
    // Hold the left or right edge of the text at a place instead of its middle (see edge.ts).
    ...EDGE_ARGS
  },
  run(raw, ctx) {
    if (raw.layer !== void 0 && raw.track !== "overlay")
      throw new UsageError(`${ctx.where} title_text.layer: goes with track "overlay" only`);
    const size = raw.font_size;
    const a = typeof size === "number" && !Number.isInteger(size) ? { ...raw, font_size: Math.round(size) } : raw;
    if (a !== raw) {
      ctx.notes.push(
        `title_text: VN takes whole font sizes, so a size of ${String(size)} is set as ${String(a.font_size)}.`
      );
    }
    const template = nonEmpty(a, "template_id");
    const style = nonEmpty(a, "text_style_id");
    if (template && style) {
      throw new UsageError(`${ctx.where} title_text.text_style_id: not with template_id (give one of them)`);
    }
    const wordless = style !== void 0 && textStyleTakesNoContent(style);
    const banned = template ? {
      keys: ["content", "wrap", ...Object.keys(TEXT_LOOK_ARGS), ...Object.keys(TEXT_EFFECT_ARGS), ...EDGE_KEYS],
      why: "template_id"
    } : wordless ? { keys: ["content", "wrap", ...EDGE_KEYS], why: `the ${style} style, which takes no content` } : void 0;
    for (const k of banned?.keys ?? []) {
      if (a[k] !== void 0 && a[k] !== null) {
        throw new UsageError(`${ctx.where} title_text.${k}: not used with ${banned?.why}`);
      }
    }
    if (!template && a.content === void 0 && !style) {
      throw new UsageError(`${ctx.where} title_text.content: required unless template_id or text_style_id is given`);
    }
    if (style && a.content === void 0 && !wordless) {
      ctx.notes.push(`title_text: no content with the ${style} style: VN shows the style's placeholder text.`);
    }
    if (style) {
      ctx.notes.push(
        "title_text text_style_id: the style brings its own look, and the look fields given are sent on top of it. update_text cannot change the style of a text yet."
      );
    }
    const content = typeof a.content === "string" ? wrapTitle(a.content, a.wrap) : a.content;
    checkTextLength(content, `${ctx.where} title_text.content`);
    const look = template ? {} : textLook(a, ctx.where, "title_text");
    for (const k of Object.keys(TEXT_EFFECT_ARGS)) {
      if (style && a[k] !== void 0 && a[k] !== null) {
        throw new UsageError(`${ctx.where} title_text.${k}: not used with the ${style} style`);
      }
    }
    const effects = template || style ? {} : textEffects(a, ctx.where, "title_text");
    const edge = template ? void 0 : edgeOf(a, `${ctx.where} title_text`);
    if (edge !== void 0 && content === void 0) {
      throw new UsageError(
        `${ctx.where} title_text.${edge}: holding an edge needs content (its width is estimated from the words)`
      );
    }
    const room = edge === void 0 && !template && !style && a.duration !== 0 && typeof content === "string" && typeof a.font_size === "number" ? textRoom(content, a) : void 0;
    const { past, ...place } = edge === void 0 ? { past: room } : placeByEdge(a, edge, content);
    if (past) {
      const shown = String(content).split("\n")[0];
      ctx.notes.push(
        `title_text: "${shown}" runs past the ${past} edge of the picture by the estimated width: shorten it, make it smaller or wrap it.`
      );
    }
    const duration = a.duration;
    if (duration < 0 || duration > 0 && duration < MIN_DURATION) {
      throw new UsageError(`${ctx.where} title_text.duration: must be 0 (no title) or at least ${MIN_DURATION}`);
    }
    if (duration === 0) {
      ctx.notes.push("No title: its duration is 0.");
      return;
    }
    if (!template && !style && !a.font) ctx.notes.push("No title font preset: VN's default font is used.");
    ctx.steps.add(
      "add_text",
      {
        projectId: PROJECT,
        ...template ? { templateId: template } : {},
        ...content === void 0 ? {} : { content },
        ...style ? { textStyleId: style } : {},
        atSec: a.at,
        durationSec: a.duration,
        ...given(a, { type: "type", opacity: "opacity", blend_mode: "blendMode", track: "track", layer: "layer" }),
        ...look,
        ...effects,
        ...place
      },
      { saveAs: ctx.as ?? null }
    );
  }
};
var captionsSrtBlock = {
  name: "captions_srt",
  kind: "output",
  needsAs: true,
  args: {
    // One file (a single file input) or a list of files (a list input).
    srt_paths: { type: "any", fromInput: true },
    // Do nothing when there is no file (the project already has voiced captions from text to speech).
    optional: { type: "boolean" },
    at: { type: "number", min: 0 },
    caption_style: { type: "string", enum: VN_CAPTION_STYLES },
    replace_existing: { type: "boolean" },
    ...TEXT_LOOK_ARGS
  },
  run(a, ctx) {
    const raw = a.srt_paths;
    if (raw === void 0) {
      if (a.optional !== true) throw new UsageError(`${ctx.where} captions_srt.srt_paths: needs at least one file`);
      ctx.notes.push(
        "captions_srt: no subtitle file given, so no captions are imported (the voiced captions of text to speech stay)."
      );
      return;
    }
    const paths = pathList(raw, `${ctx.where} captions_srt.srt_paths`);
    if (paths.length === 0) throw new UsageError(`${ctx.where} captions_srt.srt_paths: needs at least one file`);
    ctx.steps.add(
      "import_srt",
      {
        projectId: PROJECT,
        srtPaths: paths,
        ...a.at !== void 0 ? { atSec: a.at } : {},
        ...a.caption_style ? { captionStyle: a.caption_style } : {},
        ...a.replace_existing !== void 0 ? { replaceExisting: a.replace_existing } : {},
        ...textLook(a, ctx.where, "captions_srt", { existingText: Boolean(a.caption_style) })
      },
      { saveAs: ctx.as ?? null }
    );
  }
};
var captionStyleBlock = {
  name: "caption_style",
  kind: "output",
  args: { style: { type: "string", required: true, enum: VN_CAPTION_STYLES } },
  run(a, ctx) {
    ctx.steps.add("set_caption_style", { projectId: PROJECT, styleId: a.style });
  }
};
var previewBlock = {
  name: "preview",
  kind: "output",
  args: {
    times: { type: "number[]", required: true },
    checkpoint: { type: "string", enum: ["rough_cut", "styled", "pre_export"] }
  },
  run(a, ctx) {
    ctx.steps.add(
      "preview_frames",
      { projectId: PROJECT, timesSec: a.times, maxSize: PREVIEW_MAX_SIZE },
      { checkpoint: a.checkpoint ?? null }
    );
  }
};
var EXPORT_RESOLUTIONS = [480, 720, 1080, 1520, 2160];
var EXPORT_FPS = [24, 25, 30, 50, 60, 120];
var exportVideoBlock = {
  name: "export_video",
  kind: "output",
  args: {
    resolution: { type: "integer", enum: EXPORT_RESOLUTIONS },
    fps: { type: "integer", enum: EXPORT_FPS },
    bitrate_kbps: { type: "integer", min: 1e3, max: 3e5 },
    audio_only: { type: "boolean" }
  },
  run(a, ctx) {
    if (a.audio_only === true) {
      for (const k of ["resolution", "fps", "bitrate_kbps"]) {
        if (a[k] !== void 0) throw new UsageError(`${ctx.where} export_video.${k}: not used with audio_only`);
      }
      ctx.notes.push(
        "export_video audio_only writes an .m4a: for verify-export leave width, height and fps out of spec.json."
      );
    }
    ctx.notes.push(
      "export_video waits for the file; a long export returns status running with a jobId: follow it with get_job and never start the export again. While it runs every edit of the project is project_busy."
    );
    ctx.steps.add("export_project", {
      projectId: PROJECT,
      ...given(a, { resolution: "resolution", fps: "fps", bitrate_kbps: "bitrateKbps", audio_only: "audioOnly" })
    });
  }
};
var replaceCellsBlock = {
  name: "replace_cells",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    path: { type: "string", required: true, fromInput: true },
    cells: { type: "array", required: true },
    order: { type: "number[]", required: true }
  },
  run(a, ctx) {
    if (ctx.facts.image?.path !== a.path) {
      throw new UsageError(
        `facts.image.path must be the new inputs.main_image for stage ${ctx.stage} (inspect_media the new photo)`
      );
    }
    const ref = a.ref;
    const cells = a.cells;
    a.order.forEach((cellIndex, k) => {
      const c = cells[cellIndex];
      if (!c) throw new UsageError(`${ctx.where} replace_cells.order: no cell ${cellIndex}`);
      ctx.steps.add(
        "replace_media",
        { projectId: PROJECT, itemId: item(ref, k), path: a.path },
        { targets: [item(ref, k)] }
      );
      ctx.steps.add(
        "update_overlay",
        { projectId: PROJECT, itemId: item(ref, k), frame: c.frame, crop: c.crop },
        { targets: [item(ref, k)] }
      );
    });
  }
};
var splitExportedBlock = {
  name: "split_exported",
  kind: "output",
  args: {
    clips: { type: "array", required: true },
    output_dir: { type: "string", fromInput: true }
  },
  run(a, ctx) {
    const at = `${ctx.where} split_exported.clips`;
    const list = a.clips;
    if (list.length === 0) throw new UsageError(`${at}: needs at least one clip`);
    const clips = list.map((c, i) => ({ id: String(c?.id), ...spanOf(c, `${at}[${i}]`) }));
    const lengths = clips.map((c) => c.endSec - c.startSec);
    const starts = startsOf(lengths);
    clips.forEach((_, i) => {
      ctx.steps.add("trim_media", {
        inputPath: { $fact: "export.outputPath" },
        startSec: starts[i],
        endSec: round3(starts[i] + lengths[i]),
        ...a.output_dir !== void 0 ? { outputDir: a.output_dir } : {}
      });
    });
    const ids = clips.map((c) => c.id);
    ctx.notes.push(
      `split_exported: replace {"$fact": "export.outputPath"} with the outputPath of the export step result (record it as facts.export.outputPath). The pieces are, in order, the clips ${ids.join(", ")}; each trim_media runs as a job (follow it with get_job) and writes <name>_trim.mp4: a piece durationSec must equal its clip length. Nothing is deleted: the full export stays.`
    );
  }
};
var OUTPUT_BLOCKS = [
  createProjectBlock,
  colorClipBlock,
  mediaClipsBlock,
  musicBlock,
  overlayCellsBlock,
  animateItemsBlock,
  titleTextBlock,
  captionsSrtBlock,
  captionStyleBlock,
  previewBlock,
  exportVideoBlock,
  replaceCellsBlock,
  splitExportedBlock
];

// src/recipe/blocks/voice.ts
var MAX_TEXT = 2e4;
var MAX_VOICE_CHANGE = 30;
var MAX_TEXT_VOICE = 100;
var PRICE_NOTE = "It sends the text or sound to VN's server and, for a real voice, spends credits: run the step without maxCredits to get the price, tell the user, and go on only if they agree.";
var voiceOverBlock = {
  name: "voice_over",
  kind: "output",
  needsAs: true,
  args: {
    text: { type: "string", required: true },
    // A voice id from search_resources kind tts_voice; null skips the block until the preset is chosen.
    voice_id: { type: "string", required: true, nullable: true },
    at: { type: "number", min: 0 },
    speed: { type: "number", min: 0.5, max: 2 },
    replace_existing: { type: "boolean" }
  },
  run(a, ctx) {
    if (!a.voice_id) {
      ctx.notes.push("No voice preset: the voice-over is skipped.");
      return;
    }
    const text = a.text;
    if (text === "") throw new UsageError(`${ctx.where} voice_over.text: must not be empty`);
    if (text.length > MAX_TEXT) throw new UsageError(`${ctx.where} voice_over.text: at most ${MAX_TEXT} characters`);
    ctx.notes.push(`voice_over: one voice-over per project (use replace_existing to replace it). ${PRICE_NOTE}`);
    ctx.steps.add(
      "generate_tts",
      {
        projectId: PROJECT,
        text: a.text,
        voiceId: a.voice_id,
        ...given(a, { at: "atSec", speed: "speed", replace_existing: "replaceExisting" })
      },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
var voiceChangeBlock = {
  name: "voice_change",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    voice_id: { type: "string", required: true, nullable: true }
  },
  run(a, ctx) {
    if (!a.voice_id) {
      ctx.notes.push("No voice preset: the voice change is skipped.");
      return;
    }
    if (a.voice_id === "none") {
      throw new UsageError(
        `${ctx.where} voice_change.voice_id: none belongs to text_voice; use original to bring the sound back`
      );
    }
    const refs = itemRefs(ctx, "voice_change", a.items, MAX_VOICE_CHANGE);
    if (a.voice_id !== "original") ctx.notes.push(`voice_change: ${PRICE_NOTE}`);
    ctx.steps.add(
      "change_voice",
      { projectId: PROJECT, itemIds: refs, voiceId: a.voice_id },
      { targets: refs, rebase: "bound" }
    );
  }
};
var textVoiceBlock = {
  name: "text_voice",
  kind: "output",
  args: {
    items: { type: "array" },
    all_captions: { type: "boolean" },
    // A voice id, or "none" to take the voice off; null counts as not given.
    voice_id: { type: "string", nullable: true },
    speed: { type: "number", min: 0.5, max: 2 }
  },
  run(a, ctx) {
    const useItems = a.items !== void 0;
    const useAll = a.all_captions === true;
    exactlyOne(
      ctx,
      "text_voice",
      { items: useItems ? a.items : void 0, all_captions: useAll ? true : void 0 },
      "items",
      "all_captions"
    );
    const voice = nonEmpty(a, "voice_id");
    if (voice === void 0 && a.speed === void 0) {
      if (a.voice_id === null) {
        ctx.notes.push("No voice preset: the voice change is skipped.");
        return;
      }
      throw new UsageError(`${ctx.where} text_voice: give voice_id or speed`);
    }
    if (voice === "original") {
      throw new UsageError(
        `${ctx.where} text_voice.voice_id: original belongs to voice_change; use none to take the voice off`
      );
    }
    const refs = useItems ? itemRefs(ctx, "text_voice", a.items, MAX_TEXT_VOICE) : void 0;
    if (voice !== void 0 && voice !== "none") ctx.notes.push(`text_voice: ${PRICE_NOTE}`);
    ctx.steps.add(
      "set_text_voice",
      {
        projectId: PROJECT,
        ...refs ? { itemIds: refs } : { allCaptions: true },
        ...voice !== void 0 ? { voiceId: voice } : {},
        ...given(a, { speed: "speed" })
      },
      { ...refs ? { targets: refs } : {}, rebase: "bound" }
    );
  }
};
var VOICE_BLOCKS = [voiceOverBlock, voiceChangeBlock, textVoiceBlock];

// src/recipe/blocks/pages.ts
function pagesOf(value, at) {
  const pages = value;
  if (pages.length === 0) throw new UsageError(`${at}: needs at least one page`);
  const short = pages.find((p) => p.durationSec < MIN_DURATION);
  if (short) throw new UsageError(`${at}: page ${short.id} is shorter than ${MIN_DURATION} s`);
  return pages;
}
var pageClipsBlock = {
  name: "page_clips",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", required: true, ownLimit: true },
    // One picture per page, in order (a list input); a page without one is a colour card.
    media: { type: "any", fromInput: true },
    color: { type: "string", required: true },
    scale: { type: "string", enum: ["fill", "fit"] },
    // true: the one picture given is the backdrop of every page (cards that share a background).
    repeat_media: { type: "boolean" }
  },
  run(a, ctx) {
    const at = `${ctx.where} page_clips`;
    const pages = pagesOf(a.pages, `${at}.pages`);
    const colour = a.color;
    colorOf(colour, `${at}.color`, { names: VN_COLORS });
    let media = a.media === void 0 || a.media === null ? [] : pathList(a.media, `${at}.media`);
    if (a.repeat_media === true && media.length > 0) {
      if (media.length !== 1) throw new UsageError(`${at}.repeat_media: needs one file, got ${media.length}`);
      media = pages.map(() => media[0]);
    }
    if (media.length > pages.length)
      throw new UsageError(`${at}.media: ${media.length} files for ${pages.length} pages`);
    ctx.notes.push(
      "page_clips: each page is a clip on the main track as long as the page; VN has no page tool; set the transitions between the pages in the style stage with transitions, when the ids of the clips are known."
    );
    const clips = pages.map((p, i) => {
      const path3 = media[i];
      return path3 === void 0 ? { color: colour, durationSec: p.durationSec } : { path: path3, durationSec: p.durationSec };
    });
    for (let i = 0; i < clips.length; i += MAX_CLIPS_PER_CALL) {
      ctx.steps.add(
        "add_clips",
        { projectId: PROJECT, clips: clips.slice(i, i + MAX_CLIPS_PER_CALL), ...given(a, { scale: "scaleMode" }) },
        { saveAs: ctx.as ?? null, rebase: "bound" }
      );
    }
  }
};
function roman(n) {
  const table = [
    [1e3, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"]
  ];
  let rest = n;
  let out = "";
  for (const [value, letters] of table) {
    while (rest >= value) {
      out += letters;
      rest -= value;
    }
  }
  return out;
}
var pageTitlesBlock = {
  name: "page_titles",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    // true: a list the facts may not have (one kind of callout) is skipped when it is not there.
    optional: { type: "boolean" },
    // Break a long title into lines of this width (VN does not wrap a title).
    wrap: { type: "number", min: 2 },
    // What each page shows: its title (default), its text (a page without text shows nothing), or its number (1, 2, ...;
    // with prefix, suffix and numbering: "Chapter " and "roman" give Chapter I, Chapter II, ...; "padded" gives 01, 02, ...;
    // "total" gives the number of pages, padded, on every page, for a "01 / 04" made of two texts; "none" gives no number,
    // so prefix and suffix are the whole text: the same small line on every page).
    field: { type: "string", enum: ["title", "text", "number"] },
    prefix: { type: "string" },
    suffix: { type: "string" },
    numbering: { type: "string", enum: ["digits", "roman", "padded", "total", "none"] },
    opacity: { type: "number", min: 0, max: 1 },
    // How the text mixes with what is under it (screen on a coloured layer, for a title split in colours).
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // The text starts this many seconds after its page and lasts to the end of the page.
    delay: { type: "number", min: 0, max: MAX_SECONDS },
    // Only the upper or the lower half of the wrapped lines, as one text of their own, with the cut between the halves
    // put at a line across the picture (a quote across the seam of two panels that shows in a colour on each). Needs
    // `wrap`, takes no `y`: { at_y, line_height (a fraction of the picture's height), part, overhang (how far the last
    // upper line reaches below the line, default 0, negative to stop short of it) }.
    split: { type: "object" },
    // With field text: a page without text is refused (instead of getting no text), for a video whose later stages need
    // one text for every page.
    require_text: { type: "boolean" },
    ...EDGE_ARGS,
    ...TEXT_LOOK_ARGS
  },
  run(a, ctx) {
    const {
      pages: raw,
      field,
      optional,
      prefix,
      suffix,
      numbering,
      delay,
      split: rawSplit,
      require_text: requireText,
      ...rest
    } = a;
    if (raw === void 0 && optional === true) return;
    const at = `${ctx.where} page_titles`;
    for (const k of ["prefix", "suffix", "numbering"]) {
      if (a[k] !== void 0 && field !== "number") throw new UsageError(`${at}.${k}: only with field number`);
    }
    if (requireText === true && field !== "text") throw new UsageError(`${at}.require_text: only with field text`);
    edgeOf(rest, at);
    const pages = pagesOf(raw, `${at}.pages`);
    const empty = requireText === true ? pages.find((p) => p.text.trim() === "") : void 0;
    if (empty) throw new UsageError(`${at}.require_text: page ${empty.id} has no text: give every page a text`);
    const shown = pages.filter((p) => field !== "text" || p.text.trim() !== "");
    if (shown.length === 0) {
      ctx.notes.push("page_titles: no page has text, so nothing is added.");
      return;
    }
    const pad = (n) => String(n).padStart(2, "0");
    const numeral = (i) => numbering === "roman" ? roman(i + 1) : numbering === "padded" ? pad(i + 1) : numbering === "total" ? pad(pages.length) : numbering === "none" ? "" : i + 1;
    const numberLabel = (i) => `${prefix ?? ""}${numeral(i)}${suffix ?? ""}`;
    const split = rawSplit === void 0 ? void 0 : splitOf(rawSplit, rest, `${at}.split`);
    const wait = delay ?? 0;
    for (const [i, p] of shown.entries()) {
      if (p.durationSec - wait < MIN_DURATION) {
        throw new UsageError(`${at}.delay: ${wait} s leaves page ${p.id} shorter than ${MIN_DURATION} s`);
      }
      const content = field === "text" ? p.text.trim() : field === "number" ? numberLabel(i) : p.title;
      const place = { at: round3(p.startSec + wait), duration: round3(p.durationSec - wait) };
      if (!split) {
        titleTextBlock.run({ ...rest, content, ...place }, ctx);
        continue;
      }
      const part = linesOf(wrapTitle(content, rest.wrap), split, `${at}.split (page ${p.id})`);
      const { wrap: _wrap, ...look } = rest;
      titleTextBlock.run({ ...look, content: part.text, y: part.y, ...place }, ctx);
    }
  }
};
function splitOf(value, rest, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be { "at_y", "line_height", "part" }`);
  for (const k of Object.keys(value)) {
    if (!["at_y", "line_height", "part", "overhang"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (!inRange(value.at_y, 0, 1)) throw new UsageError(`${at}.at_y: must be a number from 0 to 1`);
  if (!inRange(value.line_height, 1e-3, 1))
    throw new UsageError(`${at}.line_height: must be a number from 0.001 to 1`);
  if (value.overhang !== void 0 && !inRange(value.overhang, -1, 1)) {
    throw new UsageError(`${at}.overhang: must be a number from -1 to 1`);
  }
  if (value.part !== "above" && value.part !== "below") throw new UsageError(`${at}.part: must be above or below`);
  if (rest.y !== void 0) throw new UsageError(`${at}: y is not used with split (the place comes from at_y)`);
  if (typeof rest.wrap !== "number") throw new UsageError(`${at}: needs wrap`);
  return { ...value, overhang: value.overhang ?? 0 };
}
function linesOf(wrapped, split, where) {
  const lines = wrapped.split("\n");
  if (lines.length < 2)
    throw new UsageError(`${where}: a text of one line cannot be split: it needs at least two lines`);
  const cut = Math.ceil(lines.length / 2);
  const top = split.at_y + split.overhang - cut * split.line_height;
  const [from, to] = split.part === "above" ? [0, cut] : [cut, lines.length];
  const middle = top + (from + to) / 2 * split.line_height;
  return { text: lines.slice(from, to).join("\n"), y: Math.round(middle * 1e5) / 1e5 };
}
var pageNavBlock = {
  name: "page_nav",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    // Where the row ends (0 to 1, a fraction of the picture's width) and the space between two titles (same unit).
    right: { type: "number", required: true, min: 0, max: 1 },
    gap: { type: "number", required: true, min: 0, max: 1 },
    // The colour of the title of the page and of the others; their opacity.
    active_color: { type: "string", required: true },
    active_opacity: { type: "number", min: 0, max: 1 },
    dim_opacity: { type: "number", min: 0, max: 1 },
    em: { type: "number", positive: true },
    ...TEXT_LOOK_ARGS
  },
  run(a, ctx) {
    const { pages: raw, optional, right, gap, active_color, active_opacity, dim_opacity, em, ...look } = a;
    if (raw === void 0 && optional === true) return;
    const at = `${ctx.where} page_nav`;
    if (typeof look.font_size !== "number") {
      throw new UsageError(`${at}.font_size: needed, to estimate the width of each title`);
    }
    const pages = pagesOf(raw, `${at}.pages`);
    colorOf(active_color, `${at}.active_color`, { alpha: true });
    const width = (s) => estimateWidth(s, {
      size: Math.round(look.font_size),
      em,
      font: typeof look.font === "string" ? look.font : void 0,
      letterSpacing: look.letter_spacing,
      textCase: look.text_case
    });
    const edges = [];
    let edge = right;
    for (const p of [...pages].reverse()) {
      edges.unshift(edge);
      edge -= width(p.title) + gap;
    }
    for (const [i, p] of pages.entries()) {
      for (const [j, q] of pages.entries()) {
        titleTextBlock.run(
          {
            ...look,
            em,
            content: q.title,
            right: edges[j],
            at: p.startSec,
            duration: p.durationSec,
            ...i === j ? { color: active_color, opacity: active_opacity ?? 1 } : { opacity: dim_opacity ?? 0.35 }
          },
          ctx
        );
      }
    }
  }
};
var narrationAudioBlock = {
  name: "narration_audio",
  kind: "output",
  needsAs: true,
  args: {
    own_path: { type: "string", fromInput: true },
    tts_text: { type: "string" },
    voice_id: { type: "string", nullable: true },
    // The length of the recording (facts.narration.durationSec).
    duration: { type: "number", min: MIN_DURATION },
    at: { type: "number", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    speed: { type: "number", min: 0.5, max: 2 },
    // true: a video that may have no voice (cards timed in seconds): nothing is added without a recording or a text.
    optional: { type: "boolean" }
  },
  run(a, ctx) {
    const own = a.own_path;
    const text = a.tts_text;
    if (!own && !text) {
      if (a.optional !== true) throw new UsageError(`${ctx.where} narration_audio: give own_path or tts_text`);
      ctx.notes.push("narration_audio: no recording and no text, so the video has no voice.");
      return;
    }
    if (!own) {
      if (!a.voice_id) {
        throw new UsageError(
          `${ctx.where} narration_audio.voice_id: no voice chosen: search VN's voices (kind tts_voice), pick one with the user and record its id in the pack's vn-presets.json (narrator)`
        );
      }
      voiceOverBlock.run({ text, voice_id: a.voice_id, ...given(a, { at: "at", speed: "speed" }) }, ctx);
      return;
    }
    if (a.duration === void 0) {
      throw new UsageError(`${ctx.where} narration_audio.duration: needed with own_path (facts.narration.durationSec)`);
    }
    ctx.notes.push(
      "narration_audio: VN has no narration kind for an audio file, so the recording goes in as a music item (kind music, no beat analysis); it is the user's own file: nothing is uploaded and no credits are spent."
    );
    musicBlock.run(
      { own_path: own, duration: a.duration, analyze: false, ...given(a, { at: "at", volume: "volume" }) },
      ctx
    );
  }
};
var pageBlocksBlock = {
  name: "page_blocks",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    color: { type: "string", required: true },
    frame: { type: "object", required: true },
    opacity: { type: "number", min: 0, max: 1 },
    // Where each block starts: at the start (default) or at the end of its page, moved by offset (seconds, may be
    // negative); it lasts duration, or as long as the page when duration is not given.
    from: { type: "string", enum: ["start", "end"] },
    offset: { type: "number" },
    duration: { type: "number", min: MIN_DURATION }
  },
  run(a, ctx) {
    const at = `${ctx.where} page_blocks`;
    if (a.pages === void 0) return;
    const pages = pagesOf(a.pages, `${at}.pages`);
    colorOf(a.color, `${at}.color`, { names: VN_COLORS });
    checkFrame(a.frame, at);
    const offset = a.offset ?? 0;
    const delay = a.from === "end" ? 0 : Math.max(0, offset);
    for (const p of pages) {
      if (a.duration === void 0 && p.durationSec - delay < MIN_DURATION) {
        throw new UsageError(`${at}.offset: ${offset} s leaves page ${p.id} shorter than ${MIN_DURATION} s`);
      }
    }
    const overlays = pages.map((p) => ({
      color: a.color,
      atSec: round3(Math.max(0, (a.from === "end" ? p.endSec : p.startSec) + offset)),
      durationSec: round3(a.duration ?? p.durationSec - delay),
      frame: a.frame,
      ...given(a, { opacity: "opacity" })
    }));
    addOverlays(ctx, overlays);
  }
};
var GLITCH_MIN_STEP = 0.06;
var glitchKeyframesBlock = {
  name: "glitch_keyframes",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    // The place of the text at rest (its middle, fractions of the picture) and, for each shake, how far it is from there.
    x: { type: "number", required: true, min: 0, max: 1 },
    y: { type: "number", required: true, min: 0, max: 1 },
    shakes: { type: "array", required: true },
    // When each burst starts, in seconds from the start of the page, and the time between two shakes.
    at: { type: "number[]", required: true },
    step_sec: { type: "number", min: GLITCH_MIN_STEP }
  },
  run(a, ctx) {
    const at = `${ctx.where} glitch_keyframes`;
    if (a.pages === void 0 && a.optional === true) return;
    const pages = pagesOf(a.pages, `${at}.pages`);
    const shakes = a.shakes;
    if (shakes.length === 0) throw new UsageError(`${at}.shakes: needs at least one shake`);
    const moves = shakes.map((raw, i) => {
      const here = `${at}.shakes[${i}]`;
      if (!isObject(raw)) throw new UsageError(`${here}: must be { "dx", "dy" }`);
      for (const k of Object.keys(raw))
        if (k !== "dx" && k !== "dy") throw new UsageError(`${here}.${k}: unknown field`);
      for (const k of ["dx", "dy"]) {
        if (!inRange(raw[k], -1, 1)) throw new UsageError(`${here}.${k}: must be a number from -1 to 1`);
      }
      return { dx: raw.dx, dy: raw.dy };
    });
    const bursts = a.at;
    if (bursts.length === 0) throw new UsageError(`${at}.at: needs at least one time`);
    const step = a.step_sec ?? GLITCH_MIN_STEP;
    const length = (moves.length + 1) * step;
    for (const [i, t] of bursts.entries()) {
      const later = bursts[i + 1];
      if (later !== void 0 && later - t < length + GLITCH_MIN_STEP) {
        throw new UsageError(
          `${at}.at[${i + 1}]: a burst is ${round3(length)} s long, so the next one starts at least ${round3(length + GLITCH_MIN_STEP)} s later`
        );
      }
    }
    const [x, y] = [a.x, a.y];
    for (const [i, p] of pages.entries()) {
      const frames = [{ at: round3(p.startSec), x, y }];
      for (const t of bursts) {
        if (t < 0 || t + length >= p.durationSec) {
          throw new UsageError(
            `${at}.at: the burst at ${t} s does not end before page ${p.id} ends (${p.durationSec} s)`
          );
        }
        const from = p.startSec + t;
        if (t > 0) frames.push({ at: round3(from), x, y });
        for (const [k, m] of moves.entries()) {
          frames.push({ at: round3(from + (k + 1) * step), x: round5(x + m.dx), y: round5(y + m.dy) });
        }
        frames.push({ at: round3(from + length), x, y });
      }
      keyframesBlock.run({ ref: a.ref, index: i, frames }, ctx);
    }
  }
};
var PAGE_BLOCKS = [
  pageClipsBlock,
  pageTitlesBlock,
  pageNavBlock,
  narrationAudioBlock,
  pageBlocksBlock,
  glitchKeyframesBlock
];

// src/recipe/blocks/patches.ts
function mosaicOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["style", "shape", "strength"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.style !== void 0) oneOf(value.style, VN_MOSAIC_STYLES, `${at}.style`);
  if (value.shape !== void 0) oneOf(value.shape, VN_MOSAIC_SHAPES, `${at}.shape`);
  if (value.strength !== void 0 && (!inRange(value.strength, VN_MOSAIC_STRENGTH.min, VN_MOSAIC_STRENGTH.max) || !Number.isInteger(value.strength))) {
    throw new UsageError(
      `${at}.strength: must be an integer from ${VN_MOSAIC_STRENGTH.min} to ${VN_MOSAIC_STRENGTH.max}`
    );
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of style, shape, strength`);
  return value;
}
function magnifierOf(value, at) {
  if (!isObject(value)) throw new UsageError(`${at}: must be an object`);
  for (const k of Object.keys(value)) {
    if (!["shape", "zoom", "border"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (value.shape !== void 0) oneOf(value.shape, VN_MAGNIFIER_SHAPES, `${at}.shape`);
  if (value.zoom !== void 0 && !inRange(value.zoom, VN_MAGNIFIER_ZOOM.min, VN_MAGNIFIER_ZOOM.max)) {
    throw new UsageError(`${at}.zoom: must be a number from ${VN_MAGNIFIER_ZOOM.min} to ${VN_MAGNIFIER_ZOOM.max}`);
  }
  if (value.border !== void 0) {
    const border = value.border;
    if (!isObject(border)) throw new UsageError(`${at}.border: must be an object`);
    for (const k of Object.keys(border)) {
      if (k !== "width" && k !== "color") throw new UsageError(`${at}.border.${k}: unknown field`);
    }
    if (Object.keys(border).length === 0) throw new UsageError(`${at}.border: give at least one of width, color`);
    if (border.width !== void 0 && !inRange(border.width, VN_MAGNIFIER_BORDER_WIDTH.min, VN_MAGNIFIER_BORDER_WIDTH.max)) {
      throw new UsageError(
        `${at}.border.width: must be a number from ${VN_MAGNIFIER_BORDER_WIDTH.min} to ${VN_MAGNIFIER_BORDER_WIDTH.max}`
      );
    }
    if (border.color !== void 0) colorOf(border.color, `${at}.border.color`);
    if (VN_BORDERLESS_MAGNIFIERS.includes(value.shape)) {
      throw new UsageError(`${at}.border: not for style-1 and style-2`);
    }
  }
  if (Object.keys(value).length === 0) throw new UsageError(`${at}: give at least one of shape, zoom, border`);
  return value;
}
var FRAME_ARG = { type: "object" };
function patchArgs(a, where, block) {
  if (a.frame !== void 0) checkFrame(a.frame, `${where} ${block}`);
  return {
    atSec: a.at,
    ...a.duration !== void 0 ? { durationSec: a.duration } : {},
    ...a.frame !== void 0 ? { frame: a.frame } : {}
  };
}
var mosaicBlock = {
  name: "mosaic",
  kind: "output",
  needsAs: true,
  args: {
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.1 },
    frame: FRAME_ARG,
    style: { type: "string", enum: VN_MOSAIC_STYLES },
    shape: { type: "string", enum: VN_MOSAIC_SHAPES },
    strength: { type: "integer", ...VN_MOSAIC_STRENGTH }
  },
  run(a, ctx) {
    ctx.steps.add(
      "add_mosaic",
      {
        projectId: PROJECT,
        ...patchArgs(a, ctx.where, "mosaic"),
        ...given(a, { style: "style", shape: "shape", strength: "strength" })
      },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
var magnifierBlock = {
  name: "magnifier",
  kind: "output",
  needsAs: true,
  args: {
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", min: 0.1 },
    frame: FRAME_ARG,
    shape: { type: "string", enum: VN_MAGNIFIER_SHAPES },
    zoom: { type: "number", ...VN_MAGNIFIER_ZOOM },
    border_width: { type: "number", ...VN_MAGNIFIER_BORDER_WIDTH },
    border_color: { type: "string" }
  },
  run(a, ctx) {
    const at = `${ctx.where} magnifier`;
    if (a.border_color !== void 0) colorOf(a.border_color, `${at}.border_color`);
    if (VN_BORDERLESS_MAGNIFIERS.includes(a.shape) && (a.border_width !== void 0 || a.border_color !== void 0)) {
      throw new UsageError(`${at}.border: not for style-1 and style-2`);
    }
    ctx.steps.add(
      "add_magnifier",
      {
        projectId: PROJECT,
        ...patchArgs(a, ctx.where, "magnifier"),
        ...given(a, { shape: "shape", zoom: "zoom" }),
        ...group("border", given(a, { border_width: "width", border_color: "color" }))
      },
      { saveAs: ctx.as ?? null, rebase: "bound" }
    );
  }
};
var PATCH_BLOCKS = [mosaicBlock, magnifierBlock];

// src/recipe/blocks/overlays.ts
var MAX_SVG_COLORS = 64;
var TINY = 1e-6;
function timeProblem(t) {
  if (typeof t !== "number" || !Number.isFinite(t)) return "must be a number";
  if (t < 0) return "must be 0 or more";
  if (t > MAX_SECONDS) return `must be at most ${MAX_SECONDS}`;
  return void 0;
}
var overlaysBlock = {
  name: "overlays",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "any", fromInput: true },
    // true: nothing is added when there is no file (an input the user may leave out).
    optional: { type: "boolean" },
    color: { type: "string" },
    count: { type: "integer", min: 1, max: 100 },
    // When each overlay starts: one time, or one for each; or `pages`.
    at: { type: "any" },
    // The pages of the video (`$fact pages`): the overlays go on the pages, each from the start of its page for as long
    // as the page: the first file on the first page and so on (a page after the last file gets none, more files than
    // pages is refused); instead of `at` and `duration`.
    pages: { type: "array", ownLimit: true },
    // With pages and one file: that file on every page.
    repeat_media: { type: "boolean" },
    gap: { type: "number", min: 0 },
    duration: { type: "number", min: MIN_DURATION, max: MAX_SECONDS },
    trim_start: { type: "number", min: 0, max: MAX_SECONDS },
    trim_end: { type: "number", positive: true, max: MAX_SECONDS },
    opacity: { type: "number", min: 0, max: 1 },
    rotation: { type: "number", min: -3600, max: 3600 },
    frame: { type: "object" },
    fit: { type: "string", enum: ["fill", "fit"] },
    crop: { type: "object" }
  },
  run(a, ctx) {
    const at = `${ctx.where} overlays`;
    if (a.optional === true && a.paths === void 0 && a.color === void 0) {
      ctx.notes.push("overlays: no file was given, so none is added.");
      return;
    }
    exactlyOne(ctx, "overlays", a, "paths", "color");
    if (a.at === void 0 === (a.pages === void 0))
      throw new UsageError(`${at}: give at or pages (one of the two)`);
    if (a.pages !== void 0 && (a.duration !== void 0 || a.gap !== void 0 || a.color !== void 0)) {
      throw new UsageError(`${at}.pages: goes with files only, and instead of at, gap and duration`);
    }
    const pages = a.pages === void 0 ? void 0 : pagesOf(a.pages, `${at}.pages`);
    let sources;
    let svg = false;
    if (a.paths !== void 0) {
      const paths = pathList(a.paths, `${at}.paths`);
      if (paths.length === 0) throw new UsageError(`${at}.paths: needs at least one file`);
      if (a.count !== void 0) throw new UsageError(`${at}.count: only with color`);
      if (paths.some((p) => p.toLowerCase().endsWith(".svgz"))) {
        throw new UsageError(`${at}.paths: .svgz is not available through VN MCP yet`);
      }
      checkTrim(ctx, "overlays", a);
      if (paths.length > 1) {
        for (const k of ["trim_start", "trim_end"]) {
          if (a[k] !== void 0) throw new UsageError(`${at}.${k}: only for one file`);
        }
      }
      svg = paths.some(isSvg);
      sources = paths.map((path3) => ({ path: path3 }));
    } else {
      const color = a.color;
      colorOf(color, `${at}.color`, { names: VN_COLORS });
      if (a.duration === void 0) throw new UsageError(`${at}.duration: needed with color`);
      for (const k of ["trim_start", "trim_end"]) {
        if (a[k] !== void 0) throw new UsageError(`${at}.${k}: not with color`);
      }
      for (const k of ["crop", "fit"]) {
        if (a[k] !== void 0) throw new UsageError(`${at}.${k}: not with color`);
      }
      sources = Array.from({ length: a.count ?? 1 }, () => ({ color }));
    }
    if (a.repeat_media !== void 0 && !pages) throw new UsageError(`${at}.repeat_media: only with pages`);
    if (pages) {
      if (a.repeat_media === true) {
        if (sources.length !== 1) throw new UsageError(`${at}.repeat_media: needs one file, got ${sources.length}`);
        sources = pages.map(() => ({ ...sources[0] }));
      }
      if (sources.length > pages.length) {
        throw new UsageError(`${at}.paths: ${sources.length} files for ${pages.length} pages`);
      }
    }
    const n = sources.length;
    let times;
    if (pages) {
      times = pages.slice(0, n).map((p) => round3(p.startSec));
    } else if (Array.isArray(a.at)) {
      for (const [i, t] of a.at.entries()) {
        const problem = timeProblem(t);
        if (problem) throw new UsageError(`${at}.at[${i}]: ${problem}`);
      }
      if (a.at.length !== n) throw new UsageError(`${at}.at: needs ${n} times, got ${a.at.length}`);
      if (a.gap !== void 0) throw new UsageError(`${at}.gap: only with one start time`);
      times = a.at;
    } else {
      if (typeof a.at !== "number") throw new UsageError(`${at}.at: must be a number or a list of numbers`);
      const problem = timeProblem(a.at);
      if (problem) throw new UsageError(`${at}.at: ${problem}`);
      const start = a.at;
      const gap = a.gap ?? 0;
      times = sources.map((_, k) => round3(start + k * gap));
    }
    if (times.some((t) => t > MAX_SECONDS)) {
      throw new UsageError(`${at}.at: every start time must be at most ${MAX_SECONDS}`);
    }
    if (a.frame !== void 0) checkFrame(a.frame, at);
    if (a.crop !== void 0) {
      if (a.frame === void 0) throw new UsageError(`${at}.crop: needs frame`);
      cropOf(a.crop, `${at}.crop`, TINY);
      if (svg) throw new UsageError(`${at}.crop: not for an svg file`);
    }
    if (a.fit !== void 0) {
      if (a.frame === void 0) throw new UsageError(`${at}.fit: needs frame`);
      if (svg && a.fit === "fill") throw new UsageError(`${at}.fit: fill is not for an svg file (use fit)`);
    }
    const look = given(a, {
      duration: "durationSec",
      trim_start: "trimStartSec",
      trim_end: "trimEndSec",
      opacity: "opacity",
      rotation: "rotation",
      frame: "frame",
      fit: "fit",
      crop: "crop"
    });
    const list = sources.map((s, k) => ({
      ...s,
      atSec: times[k],
      ...pages ? { durationSec: round3(pages[k].durationSec) } : {},
      ...look
    }));
    ctx.notes.push(
      "overlays: without VN's Sub-Track Extension an overlay must start inside the main track, so add the main-track clips first."
    );
    addOverlays(ctx, list);
  }
};
function svgColorsOf(value, at) {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_SVG_COLORS) {
    throw new UsageError(`${at}: needs 1 to ${MAX_SVG_COLORS} colours`);
  }
  return value.map((raw, i) => {
    const here = `${at}[${i}]`;
    if (!isObject(raw)) throw new UsageError(`${here}: must be { "original": "#RRGGBB", "color": "#RRGGBB" }`);
    for (const k of Object.keys(raw)) {
      if (k !== "original" && k !== "color") throw new UsageError(`${here}.${k}: unknown field`);
    }
    for (const k of ["original", "color"]) {
      const v = raw[k];
      colorOf(v, `${here}.${k}`);
    }
    return { original: raw.original, color: raw.color };
  });
}
var EDIT_FIELDS = ["at", "frame", "crop", "svg_colors", "layer", "mosaic", "magnifier"];
var overlayEditBlock = {
  name: "overlay_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", min: 0, max: MAX_SECONDS },
    frame: { type: "object" },
    fit: { type: "string", enum: ["fill", "fit"] },
    crop: { type: "object" },
    svg_colors: { type: "array" },
    layer: { type: "integer", min: 0, max: 1e3 },
    mosaic: { type: "object" },
    magnifier: { type: "object" }
  },
  run(a, ctx) {
    const at = `${ctx.where} overlay_edit`;
    if (a.fit !== void 0 && a.frame === void 0) throw new UsageError(`${at}.fit: needs frame`);
    needAtLeastOne(ctx, "overlay_edit", a, EDIT_FIELDS);
    for (const k of ["mosaic", "magnifier"]) {
      if (a[k] !== void 0 && [...EDIT_FIELDS, "fit"].some((o) => o !== k && a[o] !== void 0)) {
        throw new UsageError(`${at}.${k}: give it on its own`);
      }
    }
    if (a.frame !== void 0) checkFrame(a.frame, at);
    if (a.crop !== void 0) cropOf(a.crop, `${at}.crop`, TINY);
    const svgColors = a.svg_colors === void 0 ? void 0 : svgColorsOf(a.svg_colors, `${at}.svg_colors`);
    if (svgColors) {
      if (a.crop !== void 0) throw new UsageError(`${at}.crop: not with svg_colors (an svg keeps its shape)`);
      if (a.fit === "fill") throw new UsageError(`${at}.fit: fill is not with svg_colors (use fit)`);
    }
    const mosaic = a.mosaic === void 0 ? void 0 : mosaicOf(a.mosaic, `${at}.mosaic`);
    const magnifier = a.magnifier === void 0 ? void 0 : magnifierOf(a.magnifier, `${at}.magnifier`);
    const { target } = oneItem(ctx, a);
    ctx.notes.push(
      "overlay_edit: a frame on an overlay with keyframes is refused (use keyframes); change its length with trim_clip and its look with clip_look."
    );
    ctx.steps.add(
      "update_overlay",
      {
        projectId: PROJECT,
        itemId: target,
        ...given(a, { at: "atSec", frame: "frame", fit: "fit", crop: "crop", layer: "layer" }),
        ...svgColors ? { svgColors } : {},
        ...mosaic ? { mosaic } : {},
        ...magnifier ? { magnifier } : {}
      },
      // A new start is a time of the timeline: the step is bound to its stage.
      { targets: [target], rebase: a.at !== void 0 ? "bound" : "safe" }
    );
  }
};
var ITEM_FIELDS = /* @__PURE__ */ new Set(["path", "color", "at", "duration", "frame", "fit", "crop", "opacity", "rotation"]);
var MAX_ITEMS = 500;
var overlayItemsBlock = {
  name: "overlay_items",
  kind: "output",
  needsAs: true,
  args: { items: { type: "array", required: true, ownLimit: true, itemFiles: ["path"] } },
  run(a, ctx) {
    const where = `${ctx.where} overlay_items`;
    const list = a.items;
    if (list.length > MAX_ITEMS) throw new UsageError(`${where}.items: at most ${MAX_ITEMS} overlays`);
    if (list.length === 0) {
      ctx.notes.push("overlay_items: the list is empty, so no overlay is added.");
      return;
    }
    const overlays = list.map((raw, i) => {
      const here = `${where}.items[${i}]`;
      if (!isObject(raw)) throw new UsageError(`${here}: must be an object`);
      for (const k of Object.keys(raw)) if (!ITEM_FIELDS.has(k)) throw new UsageError(`${here}.${k}: unknown field`);
      if (raw.path === void 0 === (raw.color === void 0)) throw new UsageError(`${here}: give path or color`);
      const problem = timeProblem(raw.at);
      if (problem) throw new UsageError(`${here}.at: ${problem}`);
      if (!inRange(raw.duration, MIN_DURATION, MAX_SECONDS)) {
        throw new UsageError(`${here}.duration: must be a number from ${MIN_DURATION} to ${MAX_SECONDS}`);
      }
      const svg = typeof raw.path === "string" && isSvg(raw.path);
      if (raw.path !== void 0 && (typeof raw.path !== "string" || raw.path === "")) {
        throw new UsageError(`${here}.path: must be a file`);
      }
      if (raw.color !== void 0) colorOf(raw.color, `${here}.color`, { names: VN_COLORS });
      if (raw.frame !== void 0) checkFrame(raw.frame, here);
      if (raw.fit !== void 0) {
        if (raw.fit !== "fill" && raw.fit !== "fit") throw new UsageError(`${here}.fit: must be fill or fit`);
        if (raw.frame === void 0) throw new UsageError(`${here}.fit: needs frame`);
        if (svg && raw.fit === "fill") throw new UsageError(`${here}.fit: fill is not for an svg file (use fit)`);
      }
      if (raw.crop !== void 0) {
        if (raw.frame === void 0) throw new UsageError(`${here}.crop: needs frame`);
        if (svg) throw new UsageError(`${here}.crop: not for an svg file`);
        cropOf(raw.crop, `${here}.crop`, TINY);
      }
      if (raw.opacity !== void 0 && !inRange(raw.opacity, 0, 1))
        throw new UsageError(`${here}.opacity: must be 0 to 1`);
      if (raw.rotation !== void 0 && !inRange(raw.rotation, -3600, 3600)) {
        throw new UsageError(`${here}.rotation: must be -3600 to 3600`);
      }
      return {
        ...raw.path !== void 0 ? { path: raw.path } : { color: raw.color },
        atSec: raw.at,
        durationSec: raw.duration,
        ...given(raw, { frame: "frame", fit: "fit", crop: "crop", opacity: "opacity", rotation: "rotation" })
      };
    });
    ctx.notes.push(
      "overlay_items: VN puts the overlays of one call on rows without looking at the others that call adds: give overlays that must stack in a set order their own overlay_items, one after the other."
    );
    addOverlays(ctx, overlays);
  }
};
var OVERLAY_BLOCKS = [overlaysBlock, overlayEditBlock, overlayItemsBlock];

// src/recipe/blocks/timeline.ts
var MAX_REMOVED = 100;
var MAX_DUPLICATED = 30;
var splitClipBlock = {
  name: "split_clip",
  kind: "output",
  needsAs: true,
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", required: true, min: 0 }
  },
  run(a, ctx) {
    const ref = a.ref;
    if (ctx.as === ref) {
      throw new UsageError(
        `${ctx.where} split_clip.as: must differ from ref (the original id is gone after the split)`
      );
    }
    const { target } = oneItem(ctx, a);
    ctx.steps.add(
      "split_item",
      { projectId: PROJECT, itemId: target, atSec: a.at },
      { saveAs: ctx.as ?? null, targets: [target], rebase: "bound" }
    );
  }
};
var moveClipBlock = {
  name: "move_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    to_index: { type: "integer", required: true, min: 0 }
  },
  run(a, ctx) {
    const { target } = oneItem(ctx, a);
    ctx.steps.add(
      "move_clip",
      { projectId: PROJECT, itemId: target, toIndex: a.to_index },
      { targets: [target], rebase: "bound" }
    );
  }
};
var removeItemsBlock = {
  name: "remove_items",
  kind: "output",
  args: { items: { type: "array", required: true } },
  run(a, ctx) {
    const refs = itemRefs(ctx, "remove_items", a.items, MAX_REMOVED);
    ctx.notes.push("remove_items removes items for good (one undo step): only what the user asked to delete.");
    ctx.steps.add("remove_items", { projectId: PROJECT, itemIds: refs }, { targets: refs, rebase: "bound" });
  }
};
var duplicateClipsBlock = {
  name: "duplicate_clips",
  kind: "output",
  needsAs: true,
  args: { items: { type: "array", required: true } },
  run(a, ctx) {
    const refs = itemRefs(ctx, "duplicate_clips", a.items, MAX_DUPLICATED);
    if (refs.some((r) => r.$ref === ctx.as)) {
      throw new UsageError(`${ctx.where} duplicate_clips.as: must differ from the refs in items`);
    }
    ctx.steps.add(
      "duplicate_items",
      { projectId: PROJECT, itemIds: refs },
      { saveAs: ctx.as ?? null, targets: refs, rebase: "bound" }
    );
  }
};
var TEXT_EDIT_FIELDS = [
  "content",
  "at",
  "duration",
  "opacity",
  "blend_mode",
  "active_word_color",
  "font",
  "color",
  "x",
  "y",
  "font_size",
  "alignment",
  "stroke_color",
  "stroke_width",
  "letter_spacing",
  "line_spacing",
  "text_case",
  "shadow_color",
  "shadow_blur",
  "background_color",
  "glow",
  "curve"
];
var textEditBlock = {
  name: "text_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    text_index: { type: "integer", min: 0, max: 50 },
    content: { type: "string" },
    at: { type: "number", min: 0 },
    duration: { type: "number", min: 0.05 },
    opacity: { type: "number", min: 0, max: 1 },
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // The colour of the current word of a text animation that paints one (see set_animation).
    active_word_color: { type: "string" },
    ...TEXT_LOOK_ARGS,
    ...TEXT_EFFECT_ARGS
  },
  run(a, ctx) {
    if (a.text_index !== void 0) {
      for (const k of ["active_word_color", ...Object.keys(TEXT_LOOK_ARGS), ...Object.keys(TEXT_EFFECT_ARGS)]) {
        if (a[k] !== void 0 && a[k] !== null) {
          throw new UsageError(
            `${ctx.where} text_edit.${k}: a text template's look cannot be changed; give content with text_index`
          );
        }
      }
      if (a.content === void 0) throw new UsageError(`${ctx.where} text_edit.text_index: needs content`);
    }
    if (a.active_word_color !== void 0) {
      colorOf(a.active_word_color, `${ctx.where} text_edit.active_word_color`, { alpha: true });
      ctx.notes.push(
        "text_edit active_word_color only works for a text animation that paints one (active-word, active-word-zoom, active-line-pop, active-word-pop, active-word-background, typewriter-background): set it with set_animation first."
      );
    }
    needAtLeastOne(
      ctx,
      "text_edit",
      {
        ...a,
        font: a.font ?? void 0,
        color: a.color ?? void 0,
        glow: a.glow ?? void 0,
        curve: a.curve ?? void 0
      },
      TEXT_EDIT_FIELDS
    );
    const { ref, index } = oneItem(ctx, a);
    if (a.content === "") throw new UsageError(`${ctx.where} text_edit.content: must not be empty`);
    checkTextLength(a.content, `${ctx.where} text_edit.content`);
    eachItem(ctx, "update_text", ref, [index], {
      ...given(a, {
        content: "content",
        at: "atSec",
        duration: "durationSec",
        opacity: "opacity",
        blend_mode: "blendMode",
        active_word_color: "activeWordColor",
        text_index: "textIndex"
      }),
      ...textLook(a, ctx.where, "text_edit", { existingText: true }),
      ...textEffects(a, ctx.where, "text_edit", { existingText: true })
    });
  }
};
var TIMELINE_BLOCKS = [
  splitClipBlock,
  moveClipBlock,
  removeItemsBlock,
  duplicateClipsBlock,
  textEditBlock
];

// src/recipe/blocks/index.ts
var BLOCKS = Object.fromEntries(
  [
    ...COMPUTE_BLOCKS,
    ...OUTPUT_BLOCKS,
    ...EDIT_BLOCKS,
    ...LOOK_BLOCKS,
    ...TIMELINE_BLOCKS,
    ...KEYFRAME_BLOCKS,
    ...VOICE_BLOCKS,
    ...CLIP_BLOCKS,
    ...AUDIO_BLOCKS,
    ...OVERLAY_BLOCKS,
    ...SVG_BLOCKS,
    ...PAGE_BLOCKS,
    ...PATCH_BLOCKS,
    ...CREDIT_BLOCKS
  ].map((b) => [b.name, b])
);

// src/recipe/engine.ts
var RESERVED = /* @__PURE__ */ new Set(["block", "as", "when_mode", "when"]);
var MAX_LOOP = 500;
var MAX_ENTRIES = 5e3;
function blockCallsOf(entries) {
  return entries.flatMap((e) => isBlockCall(e) ? [e] : blockCallsOf(e.blocks ?? []));
}
var isBlockCall = (e) => typeof e.block === "string";
var isSlicingPack = (pack) => Array.isArray(pack.kinds) && pack.kinds.includes("clip-slicing");
var isExplainerPack = (pack) => Array.isArray(pack.kinds) && pack.kinds.includes("courseware");
var isVideoStylePack = (pack) => Array.isArray(pack.kinds) && pack.kinds.includes("video-style");
function pathsForMode(entries, mode) {
  return entries.flatMap((e) => typeof e === "string" ? [e] : e.when_mode === mode ? [e.path] : []);
}
function blockSpec(name) {
  return Object.hasOwn(BLOCKS, name) ? BLOCKS[name] : void 0;
}
function sequenceProblems(stage, steps, facts, state) {
  const seq = {
    format: SEQUENCE_FORMAT,
    pack: "",
    packVersion: "",
    flow: "",
    stage,
    steps,
    needsFacts: [],
    notes: []
  };
  const known = [...facts.projectId ? ["project"] : [], ...Object.keys(facts.items ?? {})];
  return checkSequence(seq, { knownItems: known, state }).map(
    (v) => `build.stages.${stage}: the generated steps break a sequence rule: ${v.stepId} ${v.rule} (${v.message})`
  );
}
function checkInputArgs(spec, call, args, stage) {
  for (const [k, raw] of Object.entries(callArgs(call))) {
    if (!isObject(raw) || !Object.hasOwn(raw, "$input")) continue;
    const id = String(raw.$input);
    const arg = Object.hasOwn(spec.args, k) ? spec.args[k] : void 0;
    const v = args[k];
    if (v === void 0 && arg?.required) throw new UsageError(`inputs.${id} is required for stage ${stage}`);
    if (Array.isArray(v) && arg?.type === "string")
      throw new UsageError(`inputs.${id}: expected one value, got a list`);
    if (typeof v === "string" && (arg?.type === "string[]" || arg?.type === "array")) {
      throw new UsageError(`inputs.${id}: expected a list`);
    }
  }
}
function checkRequires(facts, paths, stage) {
  for (const p of paths) {
    if (p === "image") {
      const img = facts.image;
      if (!img?.path || !(img.width > 0) || !(img.height > 0)) {
        throw new UsageError(`facts.image (path, width, height) is required for stage ${stage}`);
      }
      continue;
    }
    const v = getPath(facts, p);
    if (v === void 0 || v === null || v === "" || Array.isArray(v) && v.length === 0) {
      throw new UsageError(`facts.${p} is required for stage ${stage}`);
    }
  }
}
function allowedFiles(env) {
  const files = /* @__PURE__ */ new Set();
  for (const a of env.pack.assets ?? []) files.add(path2.join(env.pack.dir, ...a.split("/")));
  for (const v of Object.values(env.inputs))
    for (const f of Array.isArray(v) ? v : [v]) if (typeof f === "string") files.add(f);
  return files;
}
function checkFiles(spec, call, args, allowed, where) {
  const refuse = (k, f) => {
    if (typeof f === "string" && !allowed.has(f)) {
      throw new UsageError(`${where} ${spec.name}.${k}: ${f} is neither an $input nor an $asset of the pack`);
    }
  };
  for (const [k, arg] of Object.entries(spec.args)) {
    if (arg.itemFiles && Array.isArray(args[k])) {
      for (const item2 of args[k]) {
        if (isObject(item2)) for (const field of arg.itemFiles) refuse(`${k}.${field}`, item2[field]);
      }
    }
    if (!arg.fromInput || !isFileExpr(call[k]) || args[k] === void 0 || args[k] === null) continue;
    for (const f of Array.isArray(args[k]) ? args[k] : [args[k]]) refuse(k, f);
  }
}
function callArgs(call) {
  return Object.fromEntries(Object.entries(call).filter(([k]) => !RESERVED.has(k)));
}
function evaluateStage(env, stage) {
  const stageRecipe = env.recipe.stages[stage];
  if (!stageRecipe) throw new UsageError(`pack ${env.pack.name} has no stage ${stage} in its build block`);
  const mode = env.mode ?? "per-clip";
  checkRequires(env.facts, pathsForMode(stageRecipe.requires, mode), stage);
  const vars = /* @__PURE__ */ new Map();
  const refs = {
    params: env.recipe.params,
    inputs: env.inputs,
    inputIds: new Set(env.pack.inputs.map((i) => i.id)),
    facts: env.facts,
    vars,
    tokens: env.pack.tokens,
    presets: env.pack.presets,
    packDir: env.pack.dir,
    assets: env.pack.assets,
    ...env.recipe.defs ? { defs: env.recipe.defs } : {},
    budget: { left: MAX_WORK }
  };
  const steps = new StepList();
  const notes = [];
  const allowed = allowedFiles(env);
  let ran = 0;
  const runBlock = (spec, call, where) => {
    if (spec.needsAs && !call.as) throw new UsageError(`${where} ${spec.name}: needs "as"`);
    const args = resolveValue(callArgs(call), refs, where);
    checkInputArgs(spec, call, args, stage);
    checkFiles(spec, call, args, allowed, where);
    validateArgs(spec, args, where);
    const result = spec.run(args, {
      pack: env.pack,
      inputs: env.inputs,
      facts: env.facts,
      stage,
      mode,
      steps,
      notes,
      where,
      as: call.as
    });
    if (spec.kind === "compute" && call.as) vars.set(call.as, result);
  };
  const runEntries = (entries, at) => {
    entries.forEach((entry, i) => {
      const where = `${at}[${i}]`;
      if (++ran > MAX_ENTRIES) throw new UsageError(`${where}: the stage runs more than ${MAX_ENTRIES} entries`);
      if (isBlockCall(entry)) {
        const spec = blockSpec(entry.block);
        if (!spec) throw new UsageError(`${where}: unknown block ${entry.block}`);
        if (entry.when_mode !== void 0 && entry.when_mode !== mode) return;
        if (entry.when !== void 0 && !truthy(resolveValue(entry.when, refs, `${where}.when`))) return;
        runBlock(spec, entry, where);
        return;
      }
      if (entry.when !== void 0 && !truthy(resolveValue(entry.when, refs, `${where}.when`))) return;
      if (entry.let !== void 0) {
        for (const [name, expr] of Object.entries(entry.let))
          vars.set(name, resolveValue(expr, refs, `${where}.let.${name}`));
      }
      if (entry.assert !== void 0 && !truthy(resolveValue(entry.assert, refs, `${where}.assert`))) {
        throw new UsageError(`${where}: ${entry.message ?? "assert failed"}`);
      }
      if (entry.for_each !== void 0) {
        const list = resolveValue(entry.for_each, refs, `${where}.for_each`);
        if (!Array.isArray(list)) throw new UsageError(`${where}.for_each: must be a list`);
        if (list.length > MAX_LOOP) throw new UsageError(`${where}.for_each: more than ${MAX_LOOP} items`);
        const names = [entry.item ?? "item", entry.index ?? "index"];
        const before = names.map((n) => vars.has(n) ? [vars.get(n)] : []);
        list.forEach((value, n) => {
          vars.set(names[0], value);
          vars.set(names[1], n);
          runEntries(entry.blocks ?? [], `${where}(${names[0]} ${n}).blocks`);
        });
        names.forEach((n, k) => {
          const old = before[k];
          if (old.length > 0) vars.set(n, old[0]);
          else vars.delete(n);
        });
      }
    });
  };
  runEntries(stageRecipe.blocks, `build.stages.${stage}`);
  return {
    steps: steps.steps,
    notes: [...new Set(notes)],
    needsFacts: [...pathsForMode(stageRecipe.record, mode), "revision"]
  };
}
var placeholderClips = (count) => Array.from({ length: count }, (_, i) => ({
  id: `c${i + 1}`,
  startSec: 10 + i * 60,
  endSec: 40 + i * 60,
  title: "planned"
}));
var PLACEHOLDER_PAGES = 3;
var placeholderPages = (count = PLACEHOLDER_PAGES) => Array.from({ length: count }, (_, i) => ({
  id: `p${i + 1}`,
  title: "planned",
  // long enough to wrap to a few lines, so that a block that splits a text by lines can be dry-run
  text: "planned text for a dry run",
  startSec: i * 5,
  endSec: i * 5 + 5,
  durationSec: 5
}));
var placeholderCallouts = () => Object.fromEntries(
  CALLOUT_KINDS.map((kind, i) => [
    kind,
    [{ id: `${kind}1`, title: "planned", text: "planned", startSec: 1 + i * 4, endSec: 4 + i * 4, durationSec: 3 }]
  ])
);
function placeholderFacts(opts = {}) {
  const facts = {
    projectId: "planned",
    image: { path: "planned.png", width: 1080, height: 1920 },
    music: { beatSource: "interval" },
    items: {},
    callouts: placeholderCallouts()
  };
  if (opts.video) facts.source = { path: "planned.mp4", width: 1920, height: 1080, durationSec: 30 };
  if (opts.explainer) {
    const count = Math.max(1, opts.pages ?? PLACEHOLDER_PAGES);
    facts.pages = placeholderPages(count);
    facts.narration = { durationSec: count * 5 };
  }
  if (!opts.slicing) return facts;
  const list = placeholderClips(opts.mode === "single-project" ? Math.max(1, opts.clips ?? 2) : 1);
  facts.source = { path: "planned.mp4", width: 1920, height: 1080, durationSec: 60 * list.length + 600 };
  if (opts.mode === "single-project") facts.clips = list;
  else facts.clip = list[0];
  return facts;
}
function simulateFacts(steps, facts) {
  const out = { ...facts, items: { ...facts.items ?? {} } };
  const items = out.items;
  for (const s of steps) {
    if (!s.saveAs) continue;
    if (s.tool === "create_project") {
      out.projectId = "planned";
      continue;
    }
    const list = s.tool === "add_overlay" ? s.args.overlays : s.tool === "add_clips" ? s.args.clips : s.tool === "add_sticker" ? s.args.stickers : s.tool === "duplicate_items" ? s.args.itemIds : void 0;
    const count = s.tool === "split_item" ? 2 : Array.isArray(list) ? list.length : 1;
    const existing = items[s.saveAs] ?? [];
    items[s.saveAs] = [
      ...existing,
      ...Array.from({ length: count }, (_, n) => `planned-${s.saveAs}-${existing.length + n}`)
    ];
  }
  return out;
}

export {
  assetRefError,
  isListIndex,
  LIST_INDEX_ERROR,
  MAX_DEPTH,
  isFileExpr,
  resolveValue,
  range,
  given,
  blockCallsOf,
  isBlockCall,
  isSlicingPack,
  isExplainerPack,
  isVideoStylePack,
  pathsForMode,
  blockSpec,
  sequenceProblems,
  callArgs,
  evaluateStage,
  PLACEHOLDER_PAGES,
  placeholderFacts,
  simulateFacts
};
