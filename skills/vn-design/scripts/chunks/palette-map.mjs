import {
  isHex
} from "./util-colour.mjs";
import {
  isObject
} from "./pack-types.mjs";
import {
  readJson
} from "./pack-files.mjs";
import {
  UsageError
} from "./cli-main.mjs";

// src/palette/registry.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/palette/colour.ts
var clamp = (n, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, n));
function toRgb(hex) {
  if (!isHex(hex)) throw new Error(`not a #RRGGBB colour: ${hex}`);
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16)
  ];
}
function toHex(rgb) {
  return `#${rgb.map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}
function mix(from, to, t) {
  const a = toRgb(from);
  const b = toRgb(to);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}
function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function toHsl(hex) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l) {
  const hue = (h % 360 + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0) => {
    const t = (t0 + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return toHex([l * 255, l * 255, l * 255]);
  return toHex([channel(hue + 1 / 3) * 255, channel(hue) * 255, channel(hue - 1 / 3) * 255]);
}
function shift(hex, deg, dl = 0, ds = 1) {
  const [h, s, l] = toHsl(hex);
  return fromHsl(h + deg, Math.min(1, s * ds), Math.min(1, Math.max(0, l + dl)));
}

// src/palette/derive.ts
var SLOT_NAMES = [
  "bg",
  "bg_deep",
  "surface",
  "panel",
  "line",
  "track",
  "text",
  "muted",
  "dim",
  "paper",
  "ink",
  "accent",
  "accent_soft",
  "accent_dark",
  "accent_on",
  "secondary",
  "secondary_light",
  "tertiary",
  "tertiary_deep",
  "warm_tint",
  "warm_ground"
];
var WHITE = "#FFFFFF";
var BLACK = "#000000";
function reach(color, on, min, target) {
  let c = color;
  for (let i = 0; i < 25 && contrast(c, on) < min; i++) c = mix(c, target, 0.08);
  return c;
}
var isLight = (bg) => luminance(bg) > 0.4;
function derive(p) {
  const light = isLight(p.bg);
  const { bg, accent } = p;
  const to = light ? BLACK : WHITE;
  const text = reach(light ? mix(BLACK, bg, 0.1) : mix(WHITE, accent, 0.04), bg, 7, to);
  const secondary = shift(accent, 16, light ? -0.02 : 0.04, 0.95);
  const slots = {
    bg,
    bg_deep: mix(bg, BLACK, light ? 0.05 : 0.42),
    surface: light ? mix(bg, WHITE, 0.5) : mix(bg, WHITE, 0.06),
    panel: mix(bg, light ? BLACK : WHITE, light ? 0.06 : 0.12),
    line: mix(bg, light ? BLACK : WHITE, light ? 0.14 : 0.2),
    track: mix(bg, light ? BLACK : WHITE, light ? 0.1 : 0.26),
    text,
    muted: reach(mix(text, bg, 0.38), bg, 4.5, text),
    dim: reach(mix(text, bg, 0.5), bg, 3, text),
    paper: light ? mix(bg, WHITE, 0.6) : text,
    ink: light ? text : mix(bg, BLACK, 0.42),
    accent,
    accent_soft: mix(accent, bg, 0.3),
    accent_dark: mix(bg, accent, light ? 0.12 : 0.18),
    accent_on: contrast(accent, BLACK) >= contrast(accent, WHITE) ? mix(BLACK, bg, 0.12) : WHITE,
    secondary,
    secondary_light: light ? mix(secondary, bg, 0.55) : mix(secondary, WHITE, 0.5),
    tertiary: light ? mix(accent, bg, 0.7) : mix(accent, WHITE, 0.62),
    tertiary_deep: light ? mix(accent, BLACK, 0.25) : mix(accent, bg, 0.3),
    warm_tint: mix(bg, accent, light ? 0.15 : 0.28),
    warm_ground: mix(bg, BLACK, light ? 0.08 : 0.55)
  };
  for (const [slot, value] of Object.entries(p.overrides ?? {})) {
    if (SLOT_NAMES.includes(slot) && typeof value === "string")
      slots[slot] = value.toUpperCase();
  }
  const warnings = [];
  const need = (a, b, min, what) => {
    const c = contrast(slots[a], slots[b]);
    if (c < min)
      warnings.push(`${what}: ${a} ${slots[a]} on ${b} ${slots[b]} has contrast ${c.toFixed(1)}, below ${min}`);
  };
  need("text", "bg", 4.5, "text");
  need("muted", "bg", 4.5, "secondary text");
  need("accent", "bg", 3, "accent");
  need("accent_on", "accent", 4.5, "text on the accent");
  need("text", "panel", 4.5, "text on a panel");
  need("accent", "panel", 3, "accent on a panel");
  return { id: p.id, name: p.name, mode: light ? "light" : "dark", slots, warnings };
}

// src/palette/registry.ts
var ID = /^[a-z0-9][a-z0-9-]*$/;
var cache;
function registryPath() {
  const env = process.env.VN_DESIGN_PALETTES;
  if (env) return env;
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    for (const rel of ["palettes/palettes.json", "skills/vn-design/palettes/palettes.json"]) {
      const file = path.join(dir, ...rel.split("/"));
      try {
        readFileSync(file);
        return file;
      } catch {
      }
    }
    dir = path.dirname(dir);
  }
  throw new UsageError("palettes.json was not found: reinstall the skill or set VN_DESIGN_PALETTES to the file");
}
function presets() {
  if (cache) return cache;
  const file = registryPath();
  const raw = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(raw.palettes)) throw new UsageError(`${file}: palettes must be a list`);
  const seen = /* @__PURE__ */ new Set();
  cache = raw.palettes.map((e, i) => {
    const x = e;
    const at = `${file}: palettes[${i}]`;
    if (typeof x.id !== "string" || !ID.test(x.id))
      throw new UsageError(`${at} needs an id of lowercase letters, digits and -`);
    if (seen.has(x.id)) throw new UsageError(`${at}: duplicate id ${x.id}`);
    seen.add(x.id);
    if (!isHex(x.bg) || !isHex(x.accent)) throw new UsageError(`${at} (${x.id}): bg and accent must be #RRGGBB`);
    const overrides = {};
    if (x.overrides !== void 0) {
      for (const [slot, v] of Object.entries(x.overrides ?? {})) {
        if (!SLOT_NAMES.includes(slot) || !isHex(v)) {
          throw new UsageError(`${at} (${x.id}): overrides.${slot} is not a slot with a #RRGGBB value`);
        }
        overrides[slot] = v;
      }
    }
    return {
      no: String(x.no ?? String(i + 1).padStart(2, "0")),
      id: x.id,
      name: String(x.name ?? x.id),
      bg: x.bg.toUpperCase(),
      accent: x.accent.toUpperCase(),
      ...Object.keys(overrides).length ? { overrides } : {}
    };
  });
  return cache;
}
function resolvePalette(spec) {
  const custom = /^custom:#?([0-9a-fA-F]{6}):#?([0-9a-fA-F]{6})$/.exec(spec);
  if (custom) {
    const bg = `#${custom[1]}`.toUpperCase();
    const accent = `#${custom[2]}`.toUpperCase();
    return derive({
      id: `custom-${custom[1]}-${custom[2]}`.toLowerCase(),
      name: `Custom ${bg} / ${accent}`,
      bg,
      accent
    });
  }
  const all = presets();
  const found = all.find((p) => p.id === spec) ?? all.find((p) => p.no === spec || Number(p.no) === Number(spec));
  if (!found || !/^[a-z0-9-]+$/i.test(spec)) {
    throw new UsageError(
      `no palette ${spec}: give a preset id (${all.map((p) => p.id).join(", ")}), its number, or custom:<bg>:<accent> (six hex digits each)`
    );
  }
  return derive(found);
}

// src/palette/pack.ts
import path2 from "node:path";

// src/palette/map.ts
var THEME_MAP_SCHEMA = "vn-design.theme-map/1";
var isSlot = (s) => typeof s === "string" && SLOT_NAMES.includes(s);
var slotOrHex = (s) => isSlot(s) || isHex(s);
function entryProblem(e) {
  if (typeof e === "string") return isSlot(e) ? void 0 : `${e} is not a palette slot (${SLOT_NAMES.join(", ")})`;
  if (!isObject(e)) return "must be a slot name or an object";
  if (e.alpha !== void 0 && !(typeof e.alpha === "string" && /^[0-9a-fA-F]{2}$/.test(e.alpha))) {
    return "alpha must be two hex digits";
  }
  if (typeof e.slot === "string") return isSlot(e.slot) ? void 0 : `${e.slot} is not a palette slot`;
  if (Array.isArray(e.mix)) {
    const [a, b, t] = e.mix;
    return slotOrHex(a) && slotOrHex(b) && typeof t === "number" && t >= 0 && t <= 1 ? void 0 : "mix needs [slot or #RRGGBB, slot or #RRGGBB, amount 0-1]";
  }
  if (isObject(e.shift)) {
    const s = e.shift;
    const nums = ["hue", "light", "sat"].every((k) => s[k] === void 0 || typeof s[k] === "number");
    return isSlot(s.slot) && nums ? void 0 : "shift needs a slot and numbers for hue (degrees), light and sat";
  }
  return "must have slot, mix or shift";
}
function parseThemeMap(raw) {
  if (!isObject(raw)) return { problems: ["theme-map.json must be an object"] };
  const problems = [];
  if (raw.schema !== THEME_MAP_SCHEMA) problems.push(`schema must be ${THEME_MAP_SCHEMA}`);
  const mode = raw.mode === "engine" ? "engine" : raw.mode === "roles" ? "roles" : void 0;
  if (!mode) problems.push('mode must be "roles" or "engine"');
  const roles = isObject(raw.roles) ? raw.roles : {};
  if (mode === "roles" && !isObject(raw.roles)) problems.push("roles must be an object of role: entry");
  for (const [role, e] of Object.entries(roles)) {
    const why = entryProblem(e);
    if (why) problems.push(`roles.${role}: ${why}`);
  }
  const fixed = Array.isArray(raw.fixed) ? raw.fixed.filter((x) => typeof x === "string") : [];
  if (raw.fixed !== void 0 && fixed.length !== raw.fixed.length)
    problems.push("fixed must be a list of role names");
  const pairs = Array.isArray(raw.contrast) ? raw.contrast : [];
  const contrastPairs = [];
  pairs.forEach((c, i) => {
    if (isObject(c) && typeof c.fg === "string" && typeof c.bg === "string" && typeof c.min === "number" && c.min > 1) {
      contrastPairs.push({ fg: c.fg, bg: c.bg, min: c.min });
    } else problems.push(`contrast[${i}] needs fg, bg (role names) and min (a ratio above 1)`);
  });
  let engine;
  if (mode === "engine") {
    if (isObject(raw.engine) && typeof raw.engine.arg === "string" && raw.engine.arg.includes("{")) {
      engine = { arg: raw.engine.arg, ...typeof raw.engine.note === "string" ? { note: raw.engine.note } : {} };
    } else problems.push('engine.arg is required in engine mode, with placeholders like "custom:{bg}:{accent}"');
  }
  if (problems.length || !mode) return { problems };
  return {
    map: {
      mode,
      roles,
      fixed,
      contrast: contrastPairs,
      ...engine ? { engine } : {}
    },
    problems
  };
}
function mapProblems(map, tokens) {
  if (map.mode === "engine") return [];
  const colors = isObject(tokens.colors) ? tokens.colors : {};
  const has = (r) => Object.hasOwn(colors, r);
  const problems = [];
  for (const role of Object.keys(map.roles))
    if (!has(role)) problems.push(`roles.${role}: tokens.json has no colour role ${role}`);
  for (const role of map.fixed) {
    if (!has(role)) problems.push(`fixed: tokens.json has no colour role ${role}`);
    else if (Object.hasOwn(map.roles, role)) problems.push(`fixed: ${role} is also mapped in roles`);
  }
  const left = Object.keys(colors).filter((r) => !Object.hasOwn(map.roles, r) && !map.fixed.includes(r));
  if (left.length) problems.push(`colour roles with no mapping and not fixed: ${left.join(", ")}`);
  for (const [i, c] of map.contrast.entries()) {
    for (const r of [c.fg, c.bg]) if (!has(r)) problems.push(`contrast[${i}]: tokens.json has no colour role ${r}`);
  }
  return problems;
}
function slotValue(e, slots) {
  const pick = (s) => isHex(s) ? s.toUpperCase() : slots[s];
  if (typeof e === "string") return slots[e];
  if ("slot" in e) return slots[e.slot];
  if ("mix" in e) return mix(pick(e.mix[0]), pick(e.mix[1]), e.mix[2]);
  return shift(slots[e.shift.slot], e.shift.hue ?? 0, e.shift.light ?? 0, e.shift.sat ?? 1);
}
function themeFromMap(map, palette, tokens) {
  const own = isObject(tokens.colors) ? tokens.colors : {};
  const colors = {};
  for (const [role, e] of Object.entries(map.roles)) {
    const base = slotValue(e, palette.slots);
    const was = isObject(own[role]) ? own[role].value : void 0;
    const alpha = typeof e === "object" && e.alpha ? e.alpha : typeof was === "string" && was.length === 9 ? was.slice(7) : "";
    colors[role] = { value: `${base}${alpha}`.toUpperCase() };
  }
  return { colors };
}
function contrastWarnings(map, theme, tokens) {
  const own = isObject(tokens.colors) ? tokens.colors : {};
  const colors = isObject(theme.colors) ? theme.colors : {};
  const hex = (r) => {
    const v = isObject(colors[r]) ? colors[r].value : isObject(own[r]) ? own[r].value : void 0;
    return typeof v === "string" ? v.slice(0, 7) : void 0;
  };
  const out = [];
  for (const c of map.contrast) {
    const [f, b] = [hex(c.fg), hex(c.bg)];
    if (f && b) {
      const ratio = contrast(f, b);
      if (ratio < c.min) out.push(`${c.fg} ${f} on ${c.bg} ${b}: contrast ${ratio.toFixed(1)}, below ${c.min}`);
    }
  }
  return out;
}
function engineArg(map, palette) {
  const arg = map.engine?.arg ?? "";
  return arg.replaceAll("{bg}", palette.slots.bg.slice(1)).replaceAll("{accent}", palette.slots.accent.slice(1)).replaceAll("{id}", palette.id).replaceAll("{secondary}", palette.slots.secondary.slice(1));
}

// src/palette/pack.ts
var PALETTE_PREFIX = "palette:";
var THEME_MAP_FILE = "tokens/theme-map.json";
async function readThemeMap(dir) {
  const raw = await readJson(path2.join(dir, ...THEME_MAP_FILE.split("/")));
  if (raw === void 0) return void 0;
  const { map, problems } = parseThemeMap(raw);
  if (!map) throw new UsageError(`${THEME_MAP_FILE}: ${problems[0] ?? "is not usable"}`);
  return map;
}
async function paletteFor(dir, spec, own) {
  const map = await readThemeMap(dir);
  const name = path2.basename(dir);
  if (!map)
    throw new UsageError(`pack ${name} has no ${THEME_MAP_FILE}: it does not support --palette yet (use --theme <id>)`);
  const palette = resolvePalette(spec);
  const use = {
    id: palette.id,
    name: palette.name,
    mode: palette.mode,
    bg: palette.slots.bg,
    accent: palette.slots.accent,
    warnings: [...palette.warnings]
  };
  if (map.mode === "engine") {
    use.engineArg = engineArg(map, palette);
    if (map.engine?.note) use.engineNote = map.engine.note;
    return { theme: { colors: {} }, use };
  }
  const problems = mapProblems(map, own);
  if (problems.length) throw new UsageError(`${THEME_MAP_FILE}: ${problems[0]}`);
  const theme = themeFromMap(map, palette, own);
  use.warnings.push(...contrastWarnings(map, theme, own));
  return { theme, use };
}
var paletteSpecOf = (theme) => theme?.startsWith(PALETTE_PREFIX) ? theme.slice(PALETTE_PREFIX.length) : void 0;
function themeArg(values) {
  const theme = typeof values.theme === "string" ? values.theme : void 0;
  const palette = typeof values.palette === "string" ? values.palette : void 0;
  if (theme !== void 0 && palette !== void 0) throw new UsageError("give --theme or --palette, not both");
  return palette !== void 0 ? `${PALETTE_PREFIX}${palette}` : theme;
}

export {
  parseThemeMap,
  mapProblems,
  themeFromMap,
  contrastWarnings,
  registryPath,
  presets,
  resolvePalette,
  paletteFor,
  paletteSpecOf,
  themeArg
};
