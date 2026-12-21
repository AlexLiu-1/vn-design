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
import { MAX_SCAN_BYTES, readJson, readText, stripBom } from "../pack/files.js";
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
import { checkVendorIndex, sourceField } from "./vendor.js";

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
 * Such a folder keeps its own licence file and has a SOURCE.md that gives the source, the licence, the commit it was
 * taken from and what was changed (lines "Source:", "License:", "Commit:" and "Changes:", each with a value), so that
 * its licence and origin stay known. It is reference material, not a skill, so it has no SKILL.md.
 * `sources` holds the text of each folder's SOURCE.md.
 */
function scanKeptAsIs(files: string[], dirs: string[], sources: Map<string, string>): Finding[] {
  const findings: Finding[] = [];
  const problem = (file: string, message: string) => findings.push({ rule: "thirdparty.provenance", file, message });
  const fileSet = new Set(files);
  const licensed = new Set<string>();
  for (const f of files) {
    const cut = f.lastIndexOf("/");
    if (LICENSE_FILE.test(f.slice(cut + 1))) licensed.add(f.slice(0, cut));
  }
  for (const dir of dirs) {
    if (!licensed.has(dir)) {
      problem(dir, "no licence file (LICENSE, LICENCE or COPYING): a vendored source keeps its own");
    }
    if (fileSet.has(`${dir}/SKILL.md`)) {
      problem(`${dir}/SKILL.md`, "a vendored source is reference material, not a skill: it has no SKILL.md");
    }
    const text = sources.get(dir);
    if (text === undefined) {
      problem(dir, "no SOURCE.md: say where this comes from (Source:, License:, Commit:, Changes:)");
      continue;
    }
    for (const key of ["Source", "License", "Commit", "Changes"]) {
      if (!sourceField(text, key)) problem(dir, `SOURCE.md has no ${key}: line`);
    }
  }
  return findings;
}

/**
 * skills/<skill>/vendor/index.json routes the third-party sources (its shape is checked in vendor.ts). Here it is
 * checked against the files: each vendored folder has a row and each vendored row a folder, the row's licence and
 * commit are the ones in SOURCE.md, its entry is a file in the folder, and every reference in usedBy is a file of the
 * skill that names the folder.
 */
async function scanVendor(
  root: string,
  files: string[],
  dirs: string[],
  sources: Map<string, string>,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const fileSet = new Set(files);
  const skills = new Set<string>();
  for (const f of files) {
    const m = /^skills\/([^/]+)\/vendor\//.exec(f);
    if (m) skills.add(m[1] as string);
  }
  for (const skill of [...skills].sort()) {
    const skillDir = `skills/${skill}`;
    const base = `${skillDir}/vendor`;
    const file = `${base}/index.json`;
    const problem = (message: string, at = file) => findings.push({ rule: "vendor.index", file: at, message });
    const folders = dirs.filter((d) => d.startsWith(`${base}/`)).map((d) => d.slice(base.length + 1));
    if (!fileSet.has(file)) {
      problem("no index.json: list each source kept in vendor/ (see references/vendor.md)", base);
      continue;
    }
    const json = await readJson(path.join(root, ...file.split("/")));
    if (json === undefined) {
      problem("not valid JSON");
      continue;
    }
    const { listed, rows, names, problems } = checkVendorIndex(json);
    for (const p of problems) problem(p);
    if (!listed) continue;
    for (const row of rows) {
      const { name } = row;
      if (row.tier === "link") {
        if (folders.includes(name)) problem(`${name}: tier is link, but vendor/${name}/ has files`);
        continue;
      }
      const dir = `${base}/${name}`;
      if (!folders.includes(name)) {
        problem(`${name}: tier is vendored, but vendor/${name}/ is missing`);
        continue;
      }
      for (const [k, key] of [
        ["license", "License"],
        ["commit", "Commit"],
      ] as const) {
        if (row[k] && sourceField(sources.get(dir) ?? "", key) !== row[k]) {
          problem(`${name}.${k}: ${row[k]} is not in the ${k} line of its SOURCE.md`);
        }
      }
      if (!row.entry || !fileSet.has(`${dir}/${row.entry}`)) {
        problem(`${name}.entry: ${row.entry || "missing"} is not a file in ${dir}`);
      }
      const bodies = await Promise.all(
        row.usedBy.map((u) =>
          fileSet.has(`${skillDir}/${u}`)
            ? readText(path.join(root, ...skillDir.split("/"), ...u.split("/")))
            : undefined,
        ),
      );
      for (const [i, u] of row.usedBy.entries()) {
        const body = bodies[i];
        if (body === undefined) problem(`${name}.usedBy: ${u} is not a file of the skill`);
        else if (!body.includes(`vendor/${name}/`)) problem(`${name}.usedBy: ${u} does not mention vendor/${name}/`);
      }
    }
    for (const f of folders) if (!names.has(f)) problem(`vendor/${f}/ has no row in index.json`, `${base}/${f}`);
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
  const sources = new Map<string, string>();
  await Promise.all(
    keptAsIs.map(async (dir) => {
      const text = files.includes(`${dir}/SOURCE.md`)
        ? await readText(path.join(root, ...dir.split("/"), "SOURCE.md"))
        : undefined;
      if (text !== undefined) sources.set(dir, text);
    }),
  );
  for (const f of files) findings.push(...(await scanFile(root, f, cfg)));
  const scans = await Promise.all([
    scanSkills(root, files),
    scanKeptAsIs(files, keptAsIs, sources),
    scanVendor(root, files, keptAsIs, sources),
    scanEvals(root),
    scanPacks(root),
  ]);
  findings.push(...scans.flat());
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
