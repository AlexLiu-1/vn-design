import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { checkVerification } from "./check/data.js";
import { readText, stripBom } from "./files.js";
import { readManifest } from "./manifest.js";
import { isObject, type Json } from "./types.js";

const ID = /^[a-z0-9][a-z0-9-]*$/;
/** A path inside the pack: relative, forward slashes, no drive. */
const INSIDE = /^(?![a-zA-Z]:|[/\\])[^\\\n]+$/;
const oneLine = (v: unknown): v is string => typeof v === "string" && !/[\r\n]/.test(v);

/** What one variant brings to the shared files of its pack (the "parts" of a variant, written by whoever made it). */
export interface VariantBundle {
  variant: { id: string; use: string; build: string };
  assets?: Json[];
  inputs?: Json[];
  tokens?: { colors?: Json; fonts?: Json };
  checklist?: string[];
  feasibility?: Json;
  verification?: Json;
  readme_row?: string;
  style_card_line?: string;
}

const list = (v: unknown, at: string): unknown[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new UsageError(`${at}: must be a list`);
  return v;
};

/** The bundle, checked: every part has the shape the shared file it goes into needs. */
function checked(raw: unknown): VariantBundle {
  if (!isObject(raw)) throw new UsageError("the bundle must be a JSON object");
  const v = raw.variant;
  if (!isObject(v) || typeof v.id !== "string" || !ID.test(v.id)) {
    throw new UsageError("variant.id: must be lower case letters, digits and dashes");
  }
  for (const k of ["use", "build"]) {
    if (typeof v[k] !== "string" || v[k] === "") throw new UsageError(`variant.${k}: must be text`);
  }
  for (const [i, a] of list(raw.assets, "assets").entries()) {
    if (!isObject(a) || typeof a.path !== "string" || !INSIDE.test(a.path) || a.path.split("/").includes("..")) {
      throw new UsageError(`assets[${i}].path: must be a path inside the pack, such as reusable/svg/a.svg`);
    }
  }
  for (const [i, a] of list(raw.inputs, "inputs").entries()) {
    if (!isObject(a) || typeof a.id !== "string" || typeof a.type !== "string") {
      throw new UsageError(`inputs[${i}]: needs an id and a type`);
    }
  }
  if (raw.checklist !== undefined && !(Array.isArray(raw.checklist) && raw.checklist.every(oneLine))) {
    throw new UsageError("checklist: must be a list of lines (text, one line each)");
  }
  if (raw.feasibility !== undefined) {
    const f = raw.feasibility;
    if (!isObject(f) || f.id !== v.id) throw new UsageError(`feasibility.id: must be ${v.id}`);
    for (const k of ["name", "status"]) {
      if (typeof f[k] !== "string" || f[k] === "") throw new UsageError(`feasibility.${k}: must be text`);
    }
  }
  if (raw.verification !== undefined) {
    const r = raw.verification;
    if (!isObject(r) || typeof r.inputs !== "string" || r.inputs === "") {
      throw new UsageError("verification: needs inputs (text, what was built)");
    }
    // the run goes into verification.json as pack check reads it
    const found = checkVerification(true, { runs: [{ ...r, variant: v.id }] }, [v.id]);
    if (found.length)
      throw new UsageError(
        found.map((p) => p.message.replace("verification.json: runs[0]", "verification")).join("; "),
      );
  }
  if (raw.readme_row !== undefined && !(oneLine(raw.readme_row) && raw.readme_row.startsWith(`| \`${v.id}\` |`))) {
    throw new UsageError(`readme_row: must be one table row that starts with | \`${v.id}\` |`);
  }
  if (
    raw.style_card_line !== undefined &&
    !(oneLine(raw.style_card_line) && raw.style_card_line.startsWith(`- \`${v.id}\`:`))
  ) {
    throw new UsageError(`style_card_line: must be one line that starts with - \`${v.id}\`:`);
  }
  return raw as unknown as VariantBundle;
}

/** The entries with the new one in the place of the old one with the same key, or after the last. */
function replaceBy(entries: Json[], entry: Json, key: string): Json[] {
  const at = entries.findIndex((e) => e[key] === entry[key]);
  return at < 0 ? [...entries, entry] : entries.map((e, i) => (i === at ? entry : e));
}

/** The text of a file the pack may not have yet; JSON read without the byte order mark. */
async function readJsonFile(file: string, fallback: Json): Promise<Json> {
  const text = await readText(file);
  if (text === undefined) return fallback;
  let data: unknown;
  try {
    data = JSON.parse(stripBom(text));
  } catch {
    throw new UsageError(`${path.basename(file)} is not valid JSON`);
  }
  if (!isObject(data)) throw new UsageError(`${path.basename(file)} must hold a JSON object`);
  return data;
}

/** `after` written with the line ends `before` had (a file with CRLF stays a file with CRLF). */
const sameLineEnds = (before: string, after: string) =>
  before.includes("\r\n") ? after.replace(/\n/g, "\r\n") : after;

/** The text with the line that starts with `start` replaced by `line`, or `line` put after the last line of the first table. */
function withRow(text: string, start: string, line: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => l.startsWith(start));
  if (at >= 0) {
    lines[at] = line;
    return lines.join("\n");
  }
  const first = lines.findIndex((l) => l.startsWith("|"));
  if (first < 0) return `${text.trimEnd()}\n\n${line}\n`;
  let last = first;
  while (lines[last + 1]?.startsWith("|")) last++;
  lines.splice(last + 1, 0, line);
  return lines.join("\n");
}

/** The text with the line that starts with `start` replaced by `line`, or `line` added at the end after a blank line. */
function withLine(text: string, start: string, line: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => l.startsWith(start));
  if (at >= 0) {
    lines[at] = line;
    return lines.join("\n");
  }
  return `${text.replace(/\r\n/g, "\n").trimEnd()}\n\n${line}\n`;
}

/**
 * Put one variant's parts into the pack's shared files: the variant, its assets and inputs into manifest.json, its colours and
 * fonts into the tokens, its checklist lines (the checklist ids stay C1, C2, ... in order), its feasibility entry, a run of
 * verification, its row of the README table and its line of the style card. A part the bundle leaves out is left as it is.
 * Run again with the same variant, it replaces what it put in. Nothing is written when any part is wrong.
 */
export async function addVariant(packDir: string, raw: unknown): Promise<{ variant: string; files: string[] }> {
  const b = checked(raw);
  const id = b.variant.id;
  const { manifest, problems } = await readManifest(packDir);
  if (!manifest) throw new UsageError(problems[0]?.message ?? "manifest.json is not usable");
  const writes: { file: string; text: string }[] = [];
  const asJson = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

  const variants = (Array.isArray(manifest.variants) ? manifest.variants.filter(isObject) : []) as Json[];
  manifest.variants = replaceBy(variants, b.variant, "id");
  let assets = (Array.isArray(manifest.assets) ? manifest.assets.filter(isObject) : []) as Json[];
  for (const a of b.assets ?? []) assets = replaceBy(assets, a, "path");
  manifest.assets = assets;
  let inputs = (Array.isArray(manifest.inputs) ? manifest.inputs.filter(isObject) : []) as Json[];
  for (const i of b.inputs ?? []) inputs = replaceBy(inputs, i, "id");
  manifest.inputs = inputs;
  writes.push({ file: "manifest.json", text: asJson(manifest) });

  if (b.tokens) {
    const tokens = await readJsonFile(path.join(packDir, "tokens", "tokens.json"), { colors: {}, fonts: {} });
    for (const group of ["colors", "fonts"] as const) {
      const given = b.tokens[group];
      if (given === undefined) continue;
      if (!isObject(given)) throw new UsageError(`tokens.${group}: must be an object`);
      tokens[group] = { ...(isObject(tokens[group]) ? tokens[group] : {}), ...given };
    }
    writes.push({ file: path.join("tokens", "tokens.json"), text: asJson(tokens) });
  }

  if (b.checklist) {
    const file = await readJsonFile(path.join(packDir, "checklist.json"), { items: [] });
    const kept = (Array.isArray(file.items) ? file.items.filter(isObject) : []).filter((i) => i.variant !== id);
    const items = [...kept, ...b.checklist.map((text) => ({ id: "", text, variant: id }) as Json)].map((item, n) => ({
      ...item,
      id: `C${n + 1}`,
    }));
    writes.push({ file: "checklist.json", text: asJson({ ...file, items }) });
  }

  if (b.feasibility) {
    const file = await readJsonFile(path.join(packDir, "feasibility.json"), { effects: [] });
    const effects = (Array.isArray(file.effects) ? file.effects.filter(isObject) : []) as Json[];
    writes.push({
      file: "feasibility.json",
      text: asJson({ ...file, effects: replaceBy(effects, b.feasibility, "id") }),
    });
  }

  if (b.verification) {
    const file = await readJsonFile(path.join(packDir, "verification.json"), { runs: [] });
    const runs = (Array.isArray(file.runs) ? file.runs.filter(isObject) : []) as Json[];
    // a run is the variant's own: a later run replaces the one of the same variant (or of the same inputs, for a run from before `variant`)
    const run: Json = { ...b.verification, variant: id };
    const at = runs.findIndex((r) => r.variant === id || r.inputs === run.inputs);
    writes.push({
      file: "verification.json",
      text: asJson({ ...file, runs: at < 0 ? [...runs, run] : runs.map((r, i) => (i === at ? run : r)) }),
    });
  }

  if (b.readme_row) {
    const text = (await readText(path.join(packDir, "README.md"))) ?? "";
    writes.push({
      file: "README.md",
      text: sameLineEnds(text, withRow(stripBom(text), `| \`${id}\` |`, b.readme_row)),
    });
  }
  if (b.style_card_line) {
    const text = (await readText(path.join(packDir, "style-card.md"))) ?? "";
    writes.push({
      file: "style-card.md",
      text: sameLineEnds(text, withLine(stripBom(text), `- \`${id}\`:`, b.style_card_line)),
    });
  }

  for (const w of writes) {
    await mkdir(path.dirname(path.join(packDir, w.file)), { recursive: true });
    await writeFile(path.join(packDir, w.file), w.text);
  }
  return { variant: id, files: writes.map((w) => w.file) };
}
