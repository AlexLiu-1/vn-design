import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";
import { spanOf } from "../util/spans.js";
import { checkTimeline } from "./rig-timeline.js";
import { CALLOUT_KINDS, type Facts } from "./types.js";

const BEAT_SOURCES = ["vn", "vn-auto", "bpm", "interval"] as const;

const isNumberList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
const isStringList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
const positive = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;

/** A clip is an id and a time range of the source: 0 <= startSec < endSec. */
function checkClip(c: unknown, at: string): void {
  spanOf(c, at);
  const { id, title } = c as { id?: unknown; title?: unknown };
  if (typeof id !== "string" || id === "" || (title !== undefined && typeof title !== "string")) {
    throw new UsageError(`${at} needs id (string), startSec and endSec (numbers, 0 <= startSec < endSec)`);
  }
}

/** The pages of an explainer video: each has an id (unique), a title, its text and a time range of the narration. */
function checkPages(list: unknown, where = "facts.pages"): void {
  if (!Array.isArray(list) || list.length === 0) throw new UsageError(`${where} must be a non-empty list of pages`);
  const seen = new Set<string>();
  for (const [i, p] of list.entries()) {
    const at = `${where}[${i}]`;
    const span = spanOf(p, at);
    const v = p as Record<string, unknown>;
    if (
      typeof v.id !== "string" ||
      v.id === "" ||
      typeof v.title !== "string" ||
      v.title.trim() === "" ||
      typeof v.text !== "string"
    ) {
      throw new UsageError(`${at} needs id, title and text (strings)`);
    }
    if (seen.has(v.id)) throw new UsageError(`${at}.id: ${v.id} is used twice`);
    seen.add(v.id);
    if (typeof v.durationSec !== "number" || Math.abs(v.durationSec - (span.endSec - span.startSec)) > 0.01) {
      throw new UsageError(`${at}.durationSec must be endSec minus startSec`);
    }
  }
}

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
  const source = raw.source;
  if (
    source !== undefined &&
    !(
      isObject(source) &&
      typeof source.path === "string" &&
      source.path !== "" &&
      positive(source.width) &&
      positive(source.height) &&
      positive(source.durationSec)
    )
  ) {
    bad("facts.source needs path (string), width, height and durationSec (positive numbers)");
  }
  if (raw.clip !== undefined) checkClip(raw.clip, "facts.clip");
  if (raw.clips !== undefined) {
    if (!Array.isArray(raw.clips) || raw.clips.length === 0) bad("facts.clips must be a non-empty list of clips");
    for (const [i, c] of (raw.clips as unknown[]).entries()) checkClip(c, `facts.clips[${i}]`);
  }
  if (raw.pages !== undefined) checkPages(raw.pages);
  if (raw.callouts !== undefined) {
    if (!isObject(raw.callouts)) bad(`facts.callouts must be an object of lists by kind (${CALLOUT_KINDS.join(", ")})`);
    for (const [kind, list] of Object.entries(raw.callouts as Record<string, unknown>)) {
      if (!(CALLOUT_KINDS as readonly string[]).includes(kind)) {
        bad(`facts.callouts.${kind}: not a kind of callout (${CALLOUT_KINDS.join(", ")})`);
      }
      checkPages(list, `facts.callouts.${kind}`);
    }
  }
  if (raw.timeline !== undefined) checkTimeline(raw.timeline, "facts.timeline");
  if (raw.narration !== undefined) {
    const n = raw.narration;
    const ok = isObject(n) && positive(n.durationSec) && (n.path === undefined || typeof n.path === "string");
    if (!ok)
      bad("facts.narration needs durationSec (a positive number) and, when there is a recording, path (a string)");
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
