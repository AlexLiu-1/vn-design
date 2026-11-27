import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";
import type { Facts } from "./types.js";

export const BEAT_SOURCES = ["vn", "vn-auto", "bpm", "interval"] as const;

const isNumberList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
const isStringList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
const positive = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;

/** Check the shape of facts.json written by the agent; a wrong field is a usage error naming the field. */
export function validateFacts(raw: unknown): Facts {
  if (!isObject(raw)) throw new UsageError("facts must be a JSON object");
  const bad = (message: string): never => {
    throw new UsageError(message);
  };
  for (const k of ["projectId", "revision"]) {
    if (raw[k] !== undefined && typeof raw[k] !== "string") bad(`facts.${k} must be a string`);
  }
  const img = raw.image;
  if (
    img !== undefined &&
    !(isObject(img) && typeof img.path === "string" && positive(img.width) && positive(img.height))
  ) {
    bad("facts.image needs path (string), width and height (positive numbers)");
  }
  const music = raw.music;
  if (music !== undefined) {
    if (!isObject(music)) bad("facts.music must be an object");
    const m = music as Record<string, unknown>;
    if (m.beatsSec !== undefined && !isNumberList(m.beatsSec)) bad("facts.music.beatsSec must be a list of numbers");
    if (m.beatSource !== undefined && !(BEAT_SOURCES as readonly unknown[]).includes(m.beatSource)) {
      bad(`facts.music.beatSource must be one of ${BEAT_SOURCES.join(", ")}`);
    }
  }
  const items = raw.items;
  if (items !== undefined) {
    if (!isObject(items)) bad("facts.items must be an object of id lists");
    for (const [k, v] of Object.entries(items as Record<string, unknown>)) {
      if (!isStringList(v)) bad(`facts.items.${k} must be a list of strings`);
    }
  }
  return raw as Facts;
}
