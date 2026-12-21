import { execFile } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { checkEvalFile } from "../evals/evals.js";
import { snapshotProblems } from "../flows/snapshot.js";
import { checkPack } from "../pack/check/index.js";
import { MAX_SCAN_BYTES, readJson, stripBom } from "../pack/files.js";
import { loadPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import {
  type Finding,
  type GuardConfig,
  isScannedText,
  isVnFixture,
  scanContent,
  scanPaths,
  scanVnFixture,
} from "./hygiene.js";
import { checkSkill } from "./skills.js";

const run = promisify(execFile);

/** The top of the git work tree containing dir, so guard checks the whole repository from any subfolder. */
async function repoRoot(dir: string): Promise<string> {
  try {
    const { stdout } = await run("git", ["rev-parse", "--show-toplevel"], { cwd: dir });
    return path.resolve(stdout.trim());
  } catch {
    throw new UsageError(`not inside a git repository: ${dir}`);
  }
}

/** Files git would commit: tracked plus untracked-but-not-ignored, as POSIX paths. */
async function gitFiles(root: string): Promise<string[]> {
  const { stdout } = await run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
  });
  return [...new Set(stdout.split("\0").filter(Boolean))].sort();
}

/**
 * The guard's settings. Without `englishOnly` every file is checked for language, so a missing or misspelt key never turns
 * the check off; the key it replaced, `languageAllow`, is reported so that an old config is noticed.
 */
async function loadConfig(root: string): Promise<{ cfg: GuardConfig; findings: Finding[] }> {
  const raw = await readJson(path.join(root, "guard.config.json"));
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const c = isObject(raw) ? raw : {};
  const findings: Finding[] = [];
  if ("languageAllow" in c) {
    findings.push({
      rule: "config.language_allow",
      file: "guard.config.json",
      message: "languageAllow was replaced by englishOnly: list the globs of code that must be in English",
    });
  }
  const cfg = {
    allowEmails: list(c.allowEmails),
    englishOnly: Array.isArray(c.englishOnly) ? list(c.englishOnly) : ["**"],
    internalNames: list(c.internalNames),
  };
  return { cfg, findings };
}

async function scanFile(root: string, file: string, cfg: GuardConfig): Promise<Finding[]> {
  const abs = path.join(root, ...file.split("/"));
  let text: string;
  try {
    if ((await stat(abs)).size > MAX_SCAN_BYTES) return [];
    const bytes = await readFile(abs);
    if (!isScannedText(file, bytes)) return [];
    text = bytes.toString("utf8");
  } catch {
    return []; // listed by git but deleted from the working tree
  }
  const findings = scanContent(file, text, cfg);
  if (isVnFixture(file)) {
    try {
      findings.push(...scanVnFixture(file, JSON.parse(stripBom(text))));
    } catch {
      findings.push({ rule: "fixture.unscrubbed", file, message: "fixture is not valid JSON" });
    }
  }
  return findings;
}

/**
 * Every committed skills/<name>/SKILL.md has valid frontmatter, including the vn block. A source kept inside one
 * (skills/<name>/vendor/<other>) is somebody else's, follows its own conventions and is not matched here.
 */
async function scanSkills(root: string, files: string[]): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const file of files) {
    const m = /^skills\/([^/]+)\/SKILL\.md$/.exec(file);
    if (!m) continue;
    const text = await readFile(path.join(root, ...file.split("/")), "utf8").catch(() => undefined);
    if (text === undefined) continue;
    const prefix = `skills/${m[1]}/references/`;
    const references = await Promise.all(
      files
        .filter((f) => f.startsWith(prefix) && f.endsWith(".md") && !f.slice(prefix.length).includes("/"))
        .map(async (f) => ({
          name: f.slice(prefix.length),
          text: await readFile(path.join(root, ...f.split("/")), "utf8").catch(() => ""),
        })),
    );
    for (const message of checkSkill(m[1] as string, text, references)) {
      findings.push({ rule: "skill.frontmatter", file, message });
    }
  }
  return findings;
}

/** A licence file, as upstream projects name it. */
export const LICENSE_FILE = /^(LICENSE|LICENCE|COPYING)(\.[A-Za-z]+)?$/i;

/**
 * Folders of somebody else's work: the sources vendored inside a skill of ours, skills/<skill>/vendor/<name>.
 * Only there; a licence file anywhere else is just a file.
 */
export function keptAsIsFolders(files: string[]): string[] {
  const dirs = new Set<string>();
  for (const f of files) {
    const m = /^skills\/[^/]+\/vendor\/[^/]+(?=\/)/.exec(f);
    if (m) dirs.add(m[0]);
  }
  return [...dirs].sort();
}

/**
 * Such a folder keeps its own licence file and has a SOURCE.md that gives the source, the licence and the commit it was
 * taken from (lines "Source:", "License:", "Commit:" and "Changes:", each with a value), so that its licence and origin stay known.
 */
async function scanKeptAsIs(root: string, files: string[], dirs: string[]): Promise<Finding[]> {
  const findings: Finding[] = [];
  const problem = (file: string, message: string) => findings.push({ rule: "thirdparty.provenance", file, message });
  for (const dir of dirs) {
    if (!files.some((f) => f.startsWith(`${dir}/`) && LICENSE_FILE.test(f.slice(dir.length + 1)))) {
      problem(dir, "no licence file (LICENSE, LICENCE or COPYING): a vendored source keeps its own");
    }
    if (!files.includes(`${dir}/SOURCE.md`)) {
      problem(dir, "no SOURCE.md: say where this comes from (Source:, License:, Commit:, Changes:)");
      continue;
    }
    const text = await readFile(path.join(root, ...dir.split("/"), "SOURCE.md"), "utf8").catch(() => "");
    for (const key of ["Source", "License", "Commit", "Changes"]) {
      if (!new RegExp(`^${key}:[ \\t]*\\S`, "m").test(text)) problem(dir, `SOURCE.md has no ${key}: line`);
    }
  }
  return findings;
}

const VENDOR_NAME = /^[a-z0-9][a-z0-9-]*$/;

/**
 * skills/<skill>/vendor/index.json routes the third-party sources: one row for each folder kept in vendor/ (tier
 * "vendored") and for each source we only point to (tier "link", no files). A row says what the source is licensed
 * under, which reference uses it (usedBy: files of the skill that name its folder), what to take and what to skip.
 */
async function scanVendor(root: string, files: string[]): Promise<Finding[]> {
  const findings: Finding[] = [];
  const skills = new Set<string>();
  for (const f of files) {
    const m = /^skills\/([^/]+)\/vendor\//.exec(f);
    if (m) skills.add(m[1] as string);
  }
  const kept = keptAsIsFolders(files);
  for (const skill of [...skills].sort()) {
    const skillDir = `skills/${skill}`;
    const base = `${skillDir}/vendor`;
    const file = `${base}/index.json`;
    const problem = (message: string, at = file) => findings.push({ rule: "vendor.index", file: at, message });
    const folders = kept.filter((d) => d.startsWith(`${base}/`)).map((d) => d.slice(base.length + 1));
    const text = files.includes(file)
      ? await readFile(path.join(root, ...file.split("/")), "utf8").catch(() => undefined)
      : undefined;
    if (text === undefined) {
      problem("no index.json: list each source kept in vendor/ (see references/vendor.md)", base);
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(stripBom(text));
    } catch {
      problem("not valid JSON");
      continue;
    }
    const rows = isObject(json) && Array.isArray(json.sources) ? json.sources : undefined;
    if (!rows) {
      problem('needs a "sources" list');
      continue;
    }
    const named = new Set<string>();
    for (const [i, row] of rows.entries()) {
      const at = `sources[${i}]`;
      if (!isObject(row)) {
        problem(`${at}: not an object`);
        continue;
      }
      const str = (k: string): string => (typeof row[k] === "string" ? (row[k] as string).trim() : "");
      const name = str("name");
      if (!VENDOR_NAME.test(name)) {
        problem(`${at}.name: lower-case letters, digits and hyphens`);
        continue;
      }
      if (named.has(name)) {
        problem(`${name}: listed twice`);
        continue;
      }
      named.add(name);
      for (const k of ["license", "take", "skip"]) if (!str(k)) problem(`${name}.${k}: missing`);
      const tier = str("tier");
      if (tier === "link") {
        if (!/^https:\/\/\S+$/.test(str("source"))) problem(`${name}.source: a link source needs an https URL`);
        if (folders.includes(name)) problem(`${name}: tier is link, but vendor/${name}/ has files`);
        continue;
      }
      if (tier !== "vendored") {
        problem(`${name}.tier: vendored or link`);
        continue;
      }
      if (!folders.includes(name)) {
        problem(`${name}: tier is vendored, but vendor/${name}/ is missing`);
        continue;
      }
      const dir = `${base}/${name}`;
      const sourceText = await readFile(path.join(root, ...dir.split("/"), "SOURCE.md"), "utf8").catch(() => "");
      for (const k of ["license", "commit"]) {
        const value = str(k);
        // the first word after the key: "License: MIT, see LICENSE" is MIT, "Commit: abc (a tag); upstream def" is abc
        const word = new RegExp(`^${k === "license" ? "License" : "Commit"}:[ \\t]*([^\\s,;]+)`, "m").exec(
          sourceText,
        )?.[1];
        if (!value) problem(`${name}.${k}: missing`);
        else if (word !== value) problem(`${name}.${k}: ${value} is not in the ${k} line of its SOURCE.md`);
      }
      if (files.includes(`${dir}/SKILL.md`)) {
        problem(`${name}: vendor/${name}/ has a SKILL.md: it is reference material, not a skill`, `${dir}/SKILL.md`);
      }
      const entry = str("entry");
      if (!entry || !files.includes(`${dir}/${entry}`))
        problem(`${name}.entry: ${entry || "missing"} is not a file in ${dir}`);
      const usedBy = Array.isArray(row.usedBy) ? row.usedBy.filter((u): u is string => typeof u === "string") : [];
      if (!usedBy.length) problem(`${name}.usedBy: name the reference files that use it`);
      for (const u of usedBy) {
        const target = `${skillDir}/${u}`;
        const body = files.includes(target)
          ? await readFile(path.join(root, ...target.split("/")), "utf8").catch(() => "")
          : undefined;
        if (body === undefined) problem(`${name}.usedBy: ${u} is not a file of the skill`);
        else if (!body.includes(`vendor/${name}/`)) problem(`${name}.usedBy: ${u} does not mention vendor/${name}/`);
      }
    }
    for (const f of folders) if (!named.has(f)) problem(`vendor/${f}/ has no row in index.json`, `${base}/${f}`);
  }
  return findings;
}

/** evals/evals.json, when present, follows the evals format. */
async function scanEvals(root: string): Promise<Finding[]> {
  const file = "evals/evals.json";
  const text = await readFile(path.join(root, "evals", "evals.json"), "utf8").catch(() => undefined);
  if (text === undefined) return [];
  let json: unknown;
  try {
    json = JSON.parse(stripBom(text));
  } catch {
    return [{ rule: "evals.invalid", file, message: "not valid JSON" }];
  }
  const problems = checkEvalFile(json);
  // The listed input files must exist, so a misspelled path is found here and not in the first run.
  const cases = isObject(json) && Array.isArray(json.evals) ? json.evals : [];
  for (const [i, c] of cases.entries()) {
    const inputs = isObject(c) && isObject(c.inputs) ? c.inputs : {};
    for (const [id, v] of Object.entries(inputs)) {
      if (typeof v !== "string" || problems.some((p) => p.startsWith(`evals[${i}].inputs.${id}:`))) continue;
      if (!(await stat(path.join(root, ...v.split("/"))).catch(() => undefined))) {
        problems.push(`evals[${i}].inputs.${id}: file not found: ${v}`);
      }
    }
  }
  return problems.map((message) => ({ rule: "evals.invalid", file, message }));
}

const subdirs = async (dir: string) =>
  (await readdir(dir, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

/** What a pack folder has and a folder of kind never has: files of its own, or one of the pack's own folders. */
const PACK_FOLDERS = new Set(["example", "reusable", "source", "tokens", "pages"]);
async function looksLikePack(dir: string): Promise<boolean> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  return entries.some((e) => !e.isDirectory() || PACK_FOLDERS.has(e.name));
}

/**
 * The sample packs: packs/<kind>/<pack>, or packs/<pack>. A folder with a manifest is a pack; so is one that has files or
 * a pack's own folders (a pack whose manifest is missing is reported as that pack); any other is a kind of packs.
 */
async function samplePacks(root: string): Promise<Array<{ dir: string; file: string }>> {
  const out: Array<{ dir: string; file: string }> = [];
  for (const name of await subdirs(path.join(root, "packs"))) {
    const dir = path.join(root, "packs", name);
    if ((await stat(path.join(dir, "manifest.json")).catch(() => undefined)) || (await looksLikePack(dir))) {
      out.push({ dir, file: `packs/${name}` });
      continue;
    }
    for (const pack of await subdirs(dir)) out.push({ dir: path.join(dir, pack), file: `packs/${name}/${pack}` });
  }
  return out;
}

async function scanPacks(root: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const { dir, file } of await samplePacks(root)) {
    const r = await checkPack(dir, { public: true });
    for (const p of r.problems) findings.push({ rule: `pack.${p.rule}`, file, message: p.message });
    if (r.problems.length) continue;
    const first = await loadPack(dir);
    const packs = first.variants.length ? await Promise.all(first.variants.map((v) => loadPack(dir, v.id))) : [first];
    for (const pack of packs) {
      if (!pack.build) continue;
      for (const message of await snapshotProblems(pack))
        findings.push({ rule: "pack.sequence_snapshot", file, message });
    }
  }
  return findings;
}

/** Repository gate: nothing internal, private or non-English gets committed, and sample packs pass --public. */
export async function runGuard(
  root: string,
  _io: Io,
  listFiles: (root: string) => Promise<string[]> = gitFiles,
): Promise<{ ok: boolean; findings: Finding[] }> {
  const files = await listFiles(root);
  const { cfg, findings: configFindings } = await loadConfig(root);
  const findings = [...configFindings, ...scanPaths(files)];
  const keptAsIs = keptAsIsFolders(files);
  for (const f of files) findings.push(...(await scanFile(root, f, cfg)));
  findings.push(
    ...(await scanSkills(root, files)),
    ...(await scanKeptAsIs(root, files, keptAsIs)),
    ...(await scanVendor(root, files)),
    ...(await scanEvals(root)),
    ...(await scanPacks(root)),
  );
  return { ok: findings.length === 0, findings };
}

const guard: Command = async (args, io) => {
  if (args.length) throw new UsageError(`guard takes no arguments, got: ${args.join(" ")}`);
  const r = await runGuard(await repoRoot(io.cwd), io);
  const text = r.ok
    ? "OK"
    : r.findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ""}: [${f.rule}] ${f.message}`).join("\n");
  return { exit: r.ok ? 0 : 1, result: r, text };
};

registerCommand("guard", guard);
