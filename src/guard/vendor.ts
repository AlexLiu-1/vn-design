import { isObject, nonEmpty } from "../pack/types.js";

const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** One source in skills/<skill>/vendor/index.json, after its shape has been checked. */
export interface VendorRow {
  name: string;
  tier: "vendored" | "link";
  license: string;
  commit: string;
  entry: string;
  usedBy: string[];
}

/** The first word after "Key:" in a SOURCE.md line: "License: MIT, see LICENSE" gives MIT. */
export function sourceField(text: string, key: string): string | undefined {
  return new RegExp(`^${key}:[ \\t]*([^\\s,;]+)`, "m").exec(text)?.[1];
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * The shape of vendor/index.json: a "sources" list with one row for each source, either vendored (a folder in
 * vendor/) or a link (only where to get it). `names` holds every name that was given, valid or not, so that a folder
 * with a row that has another problem is not reported again as having no row.
 */
export function checkVendorIndex(json: unknown): {
  listed: boolean;
  rows: VendorRow[];
  names: Set<string>;
  problems: string[];
} {
  const rows: VendorRow[] = [];
  const names = new Set<string>();
  const problems: string[] = [];
  const list = isObject(json) && Array.isArray(json.sources) ? json.sources : undefined;
  if (!list) return { listed: false, rows, names, problems: ['needs a "sources" list'] };
  for (const [i, row] of list.entries()) {
    const at = `sources[${i}]`;
    if (!isObject(row)) {
      problems.push(`${at}: not an object`);
      continue;
    }
    const name = text(row.name);
    if (!NAME.test(name)) {
      problems.push(`${at}.name: lower-case letters, digits and hyphens`);
      continue;
    }
    if (names.has(name)) {
      problems.push(`${name}: listed twice`);
      continue;
    }
    names.add(name);
    for (const k of ["license", "take", "skip"]) if (!nonEmpty(row[k])) problems.push(`${name}.${k}: missing`);
    const tier = text(row.tier);
    if (tier === "link") {
      if (!/^https:\/\/\S+$/.test(text(row.source))) problems.push(`${name}.source: a link source needs an https URL`);
    } else if (tier !== "vendored") {
      problems.push(`${name}.tier: vendored or link`);
      continue;
    } else {
      if (!nonEmpty(row.commit)) problems.push(`${name}.commit: missing`);
      if (!Array.isArray(row.usedBy) || !row.usedBy.some(nonEmpty)) {
        problems.push(`${name}.usedBy: name the reference files that use it`);
      }
    }
    rows.push({
      name,
      tier,
      license: text(row.license),
      commit: text(row.commit),
      entry: text(row.entry),
      usedBy: Array.isArray(row.usedBy) ? row.usedBy.filter(nonEmpty) : [],
    });
  }
  return { listed: true, rows, names, problems };
}
