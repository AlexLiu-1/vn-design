import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readJson, readText } from "../pack/files.js";
import { isObject } from "../pack/types.js";
import type { Measurements } from "./measurements.js";

const SOURCE_RIGHTS =
  "Third-party creator's work. Reference only: do not publish its picture, voice, text, handle or series name.";

/** True when a value holds nothing: empty objects and lists, nested to any depth. */
function isEmptyJson(v: unknown): boolean {
  if (Array.isArray(v)) return v.every(isEmptyJson);
  if (isObject(v)) return Object.values(v).every(isEmptyJson);
  return v === null || v === undefined || v === "";
}

/** Whether a file in the pack has content the author would lose: scaffold files such as {} do not count. */
async function hasContent(file: string, rel: string): Promise<boolean> {
  const text = await readText(file);
  if (text === undefined || text.trim() === "") return false;
  if (rel.endsWith(".md")) return true;
  const json = await readJson(file);
  if (json === undefined) return true; // not valid JSON: someone wrote it, keep it
  return !isEmptyJson(json);
}

function tokensOf(m: Measurements): Record<string, unknown> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const t of m.tokens) {
    const [group = "", ...rest] = t.path.split(".");
    const leaf = { [group === "fonts" ? "family" : "value"]: t.value, source: t.source, from: t.from };
    if (group === "aspect") {
      (out as Record<string, unknown>).aspect = leaf;
      continue;
    }
    const named = out[group] ?? {};
    named[rest.join("_")] = leaf;
    out[group] = named;
  }
  return out;
}

function cardSkeleton(pack: string, m: Measurements): string {
  const s = m.source;
  const lines = m.tokens.map((t) => `- ${t.path}: ${t.value} [${t.source}] (${t.from})`);
  return [
    `# Style card: ${pack}`,
    "",
    "Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].",
    `Measured on one reference video: ${s.width}x${s.height}, ${s.fps} fps, ${s.durationSec} s.`,
    "The data files hold the values; this card gives the reasons. Fill in each section.",
    "",
    "## 0. When to use",
    "",
    "- Fits: (fill in)",
    "- Needs: (fill in)",
    "- Does not fit: (fill in)",
    "- In one line: (fill in)",
    "",
    "## 1. Design tokens",
    "",
    "Fill in with the reasons for each choice.",
    "",
    ...(lines.length ? lines : ["- (no tokens measured yet)"]),
    "",
    "## 2. Media and inputs",
    "",
    "(fill in)",
    "",
    "## 3. How to make it in VN",
    "",
    "See feasibility.json.",
    "",
    "## 4. Do not copy",
    "",
    "The reference is a third-party work. Keep measurements and descriptions only.",
    "",
  ].join("\n");
}

/**
 * Write the data files a measurement run can fill in: tokens, open questions, the source record and a card skeleton.
 * A file that already has content is left alone and listed in `skipped`, unless `force` is set.
 */
export async function writeDraft(
  packDir: string,
  m: Measurements,
  opts: { force: boolean },
): Promise<{ written: string[]; skipped: string[] }> {
  const manifest = await readJson(path.join(packDir, "manifest.json"));
  const pack = isObject(manifest) && typeof manifest.pack === "string" ? manifest.pack : path.basename(packDir);
  const files: Record<string, string> = {
    "tokens/tokens.json": `${JSON.stringify(tokensOf(m), null, 2)}\n`,
    "unrecovered.json": `${JSON.stringify({ items: m.unknown.map((u) => ({ question: u.question, how_to_confirm: u.howToConfirm })) }, null, 2)}\n`,
    "style-card.md": cardSkeleton(pack, m),
  };
  const written: string[] = [];
  const skipped: string[] = [];
  // The source record always names the reference by file name only; other fields the author set are kept.
  const sourceFile = path.join(packDir, "source", "source.json");
  const existing = await readJson(sourceFile);
  const record = isObject(existing) ? existing : {};
  await mkdir(path.dirname(sourceFile), { recursive: true });
  await writeFile(
    sourceFile,
    `${JSON.stringify(
      {
        ...record,
        original_file: m.source.file,
        vn_inbox_copy: record.vn_inbox_copy ?? null,
        language: record.language ?? "en",
        rights: record.rights ?? SOURCE_RIGHTS,
      },
      null,
      2,
    )}\n`,
  );
  written.push("source/source.json");
  for (const [rel, text] of Object.entries(files)) {
    const file = path.join(packDir, ...rel.split("/"));
    if (!opts.force && (await hasContent(file, rel))) {
      skipped.push(rel);
      continue;
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    written.push(rel);
  }
  return { written, skipped };
}
