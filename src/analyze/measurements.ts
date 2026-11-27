import { TOKEN_GROUPS } from "../pack/check/data.js";
import { isObject } from "../pack/types.js";

export const MEASUREMENTS_FORMAT = "vn-design.measurements/1";

/** The evidence levels a measured token may have. `unknown` is written as an open question, not as a token. */
export const MEASURED_SOURCES = ["measured", "seen", "inferred", "chosen"] as const;

export interface Measurement {
  /** Group and name, like colors.accent or fonts.title; `aspect` stands alone. */
  path: string;
  value: string | number;
  source: (typeof MEASURED_SOURCES)[number];
  /** Where the value comes from: the frame time, the tool, the reasoning. Never a file path. */
  from: string;
}

export interface Measurements {
  format: typeof MEASUREMENTS_FORMAT;
  source: { file: string; durationSec: number; width: number; height: number; fps: number };
  tokens: Measurement[];
  unknown: { question: string; howToConfirm: string }[];
}

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isPositive = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;
/** A drive letter path or a home folder path. */
const HOLDS_PATH = /([A-Za-z]:[\\/]|\/Users\/|\/home\/)/;

function checkToken(t: unknown, i: number): string[] {
  const at = `measurements.tokens[${i}]`;
  if (!isObject(t)) return [`${at}: must be an object`];
  const out: string[] = [];
  if (!isText(t.path)) out.push(`${at}.path: required`);
  else {
    const [group = "", ...rest] = t.path.split(".");
    if (!(TOKEN_GROUPS as readonly string[]).includes(group)) out.push(`${at}.path: unknown group ${group}`);
    else if (group !== "aspect" && rest.length === 0) {
      out.push(`${at}.path: needs a name after the group, like ${group}.accent`);
    }
  }
  if (!(typeof t.value === "number" || isText(t.value))) out.push(`${at}.value: must be text or a number`);
  if (!(MEASURED_SOURCES as readonly unknown[]).includes(t.source)) {
    out.push(`${at}.source: must be one of ${MEASURED_SOURCES.join(", ")}`);
  }
  if (!isText(t.from)) out.push(`${at}.from: required`);
  else if (HOLDS_PATH.test(t.from)) out.push(`${at}.from: must not hold a file path`);
  return out;
}

/** Problems in a measurements.json value; an empty list means it is valid. */
export function checkMeasurements(json: unknown): string[] {
  if (!isObject(json)) return ["the file must contain a JSON object"];
  const out: string[] = [];
  if (json.format !== MEASUREMENTS_FORMAT) out.push(`format must be ${MEASUREMENTS_FORMAT}`);
  const s = json.source;
  if (!isObject(s)) out.push("measurements.source: required");
  else {
    if (!isText(s.file)) out.push("measurements.source.file: required");
    else if (/[\\/]/.test(s.file)) out.push("measurements.source.file: must be a file name, not a path");
    for (const k of ["durationSec", "width", "height", "fps"]) {
      if (!isPositive(s[k])) out.push(`measurements.source.${k}: must be a positive number`);
    }
  }
  if (!Array.isArray(json.tokens)) out.push("measurements.tokens: must be a list");
  else for (const [i, t] of json.tokens.entries()) out.push(...checkToken(t, i));
  const unknown = json.unknown ?? [];
  if (!Array.isArray(unknown)) out.push("measurements.unknown: must be a list");
  else {
    unknown.forEach((u, i) => {
      if (!isObject(u) || !isText(u.question) || !isText(u.howToConfirm)) {
        out.push(`measurements.unknown[${i}]: needs question and howToConfirm`);
      }
    });
  }
  return out;
}
