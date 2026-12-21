import {
  CJK,
  OTHER_SCRIPT,
  USER_PATH,
  checkPack
} from "../chunks/pack-public.mjs";
import "../chunks/recipe-check.mjs";
import "../chunks/verify-expect.mjs";
import "../chunks/pack-data.mjs";
import {
  snapshotProblems
} from "../chunks/sequence-facts.mjs";
import "../chunks/recipe-output.mjs";
import "../chunks/svg-files.mjs";
import {
  SUPPORTED_TOOLS
} from "../chunks/sequence-invariants.mjs";
import "../chunks/svg-audit.mjs";
import "../chunks/util-spans.mjs";
import {
  loadPack
} from "../chunks/pack-load.mjs";
import "../chunks/svg-root.mjs";
import "../chunks/text-faces.mjs";
import "../chunks/flows-geometry.mjs";
import "../chunks/text-chars.mjs";
import "../chunks/util-colour.mjs";
import "../chunks/util-round.mjs";
import {
  KNOWN_KINDS,
  isObject
} from "../chunks/pack-types.mjs";
import {
  MAX_SCAN_BYTES,
  readJson,
  stripBom
} from "../chunks/pack-files.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/guard/index.ts
import { execFile } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import path2 from "node:path";
import { promisify } from "node:util";

// src/evals/evals.ts
var EVALS_FORMAT = "vn-design.evals/1";
var TEXT_FIELDS = ["title", "pack", "promptWithout", "promptWith"];
var isText = (v) => typeof v === "string" && v.trim() !== "";
var isAbsolute = (p) => /^([A-Za-z]:|[/\\])/.test(p);
function checkCase(c, i, seen) {
  const at = `evals[${i}]`;
  if (!isObject(c)) return [`${at}: must be an object`];
  const out = [];
  if (!isText(c.id) || !/^E\d+$/.test(c.id)) out.push(`${at}.id: must look like E1`);
  else if (seen.has(c.id)) out.push(`${at}.id: ${c.id} is used twice`);
  else seen.add(c.id);
  for (const k of TEXT_FIELDS) if (!isText(c[k])) out.push(`${at}.${k}: required`);
  if (!isObject(c.inputs)) out.push(`${at}.inputs: must be an object`);
  else {
    for (const [id, v] of Object.entries(c.inputs)) {
      if (!isText(v) || isAbsolute(v)) out.push(`${at}.inputs.${id}: must be a relative path`);
      else if (v.split(/[/\\]/).includes("..")) out.push(`${at}.inputs.${id}: must stay inside the repository`);
    }
  }
  const e = c.expected;
  if (!Array.isArray(e) || e.length === 0 || !e.every(isText)) {
    out.push(`${at}.expected: must be a non-empty list of texts`);
  }
  return out;
}
function checkEvalFile(json) {
  if (!isObject(json)) return ["the file must contain a JSON object"];
  const out = [];
  if (json.format !== EVALS_FORMAT) out.push(`format must be ${EVALS_FORMAT}`);
  if (!Array.isArray(json.evals) || json.evals.length === 0) {
    out.push("evals must be a non-empty list");
    return out;
  }
  const seen = /* @__PURE__ */ new Set();
  for (const [i, c] of json.evals.entries()) out.push(...checkCase(c, i, seen));
  return out;
}

// src/guard/hygiene.ts
import path from "node:path";
var INTERNAL_SEGMENTS = /* @__PURE__ */ new Set(["reference", "specs", "plans", "vn-mcp", "runs"]);
var PRIVATE_FILES = /* @__PURE__ */ new Set(["local.json", "metrics.jsonl"]);
function scanPaths(paths) {
  return paths.filter((p) => {
    const parts = p.split("/");
    const base = parts[parts.length - 1] ?? "";
    const envFile = (base === ".env" || base.startsWith(".env.")) && base !== ".env.example";
    return parts.slice(0, -1).some((s) => INTERNAL_SEGMENTS.has(s)) || PRIVATE_FILES.has(base) || /\.local\./.test(base) || envFile;
  }).map((file) => ({ rule: "path.internal", file, message: "internal material must not be committed" }));
}
var SECRETS = [
  /Bearer\s+[A-Za-z0-9._~+/-]{20,}/,
  /\bsk-[A-Za-z0-9_-]{20,}/,
  /\bghp_[A-Za-z0-9]{36}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  new RegExp(["-----BEGIN [A-Z ]*", "PRIVATE KEY-----"].join(""))
];
var EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
var EMAIL_ALWAYS_OK = /@example\.(com|org|net)$/i;
var NOT_AN_EMAIL = /^git@|\.(png|jpe?g|gif|webp|avif|svg|heic|mp4|mov|m4a|mp3|wav|json|md|txt|ttf|otf|woff2?)$/i;
var INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      re += ".*";
      i++;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}
function scanContent(file, text, cfg) {
  const findings = [];
  const englishOnly = cfg.englishOnly.some((g) => globToRegExp(g).test(file));
  const allowEmails = new Set(cfg.allowEmails.map((e) => e.toLowerCase()));
  text.split(/\r?\n/).forEach((lineText, i) => {
    const at = (rule, message) => findings.push({ rule, file, line: i + 1, message });
    if (USER_PATH.test(lineText)) at("content.user_path", "absolute user path; use a placeholder like ~/ or <you>");
    if (SECRETS.some((re) => re.test(lineText))) at("content.secret", "looks like a token or private key");
    for (const m of lineText.match(EMAIL) ?? []) {
      if (!allowEmails.has(m.toLowerCase()) && !EMAIL_ALWAYS_OK.test(m) && !NOT_AN_EMAIL.test(m)) {
        at("content.email", `e-mail address: ${m}`);
      }
    }
    for (const name of cfg.internalNames) {
      if (name && lineText.includes(name)) at("content.internal_name", `mentions internal repository ${name}`);
    }
    if (englishOnly && CJK.test(lineText)) at("content.cjk", "non-English text; code is written in English");
    if (englishOnly && OTHER_SCRIPT.test(lineText)) {
      at("content.script", "text in a script other than Latin; code is written in English");
    }
    if (INVISIBLE.test(lineText))
      at("content.invisible", "hidden character (zero-width, direction mark or BOM): write it as an escape");
  });
  return findings;
}
var SENSITIVE_KEY = /^(projectId|path|.*Path|userName|workspaceName|email)$/;
function scanVnFixture(file, json) {
  const findings = [];
  const walk = (v, where) => {
    if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) walk(x, `${where}[${i}]`);
    } else if (typeof v === "object" && v !== null) {
      for (const [k, x] of Object.entries(v)) {
        const at = where ? `${where}.${k}` : k;
        if (SENSITIVE_KEY.test(k) && typeof x === "string" && !/fixture/i.test(x)) {
          findings.push({
            rule: "fixture.unscrubbed",
            file,
            message: `unscrubbed value at ${at}: use a placeholder containing 'fixture'`
          });
        }
        walk(x, at);
      }
    }
  };
  walk(json, "");
  return findings;
}
var SKIP_CONTENT = /* @__PURE__ */ new Set(["package-lock.json", "guard.config.json"]);
var BINARY_SNIFF_BYTES = 8e3;
function isScannedText(file, head) {
  if (SKIP_CONTENT.has(path.posix.basename(file))) return false;
  return !head.subarray(0, BINARY_SNIFF_BYTES).includes(0);
}
function isVnFixture(file) {
  return file.startsWith("test/fixtures/vn/") && file.endsWith(".json");
}

// src/guard/skills.ts
var NEEDS = ["node", "ffmpeg"];
var AGENT_TOOLS = /* @__PURE__ */ new Set([
  "get_job",
  "search_resources",
  "get_resource",
  "get_workspace",
  "get_guide",
  // read-only: explains what get_items lists as unsupported, never used to plan an edit
  "get_item_raw",
  // an SVG the agent writes as one editable overlay, only where VN items cannot make the element (references/vn-native.md)
  "add_svg",
  "update_svg",
  // project housekeeping the user may ask for while refining; never steps of a built sequence
  "undo",
  "list_projects",
  "cancel_job",
  "import_fonts",
  "duplicate_project",
  "rename_project",
  "trash_project",
  "restore_project",
  // measuring tools a skill may use; they are never steps of a built sequence
  "extract_frame",
  "detect_scenes",
  "analyze_audio",
  "transcribe_media"
]);
var MAX_DESCRIPTION = 1024;
function scalar(raw) {
  const v = raw.trim();
  if (v === "true") return true;
  if (v === "false") return false;
  if (v.startsWith("[") && v.endsWith("]")) {
    return v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
  }
  return v.replace(/^["']|["']$/g, "");
}
function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const out = {};
  let parent = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const nested = line.startsWith("  ");
    const sep = line.indexOf(":");
    if (sep < 0) continue;
    const key = line.slice(0, sep).trim();
    const rest = line.slice(sep + 1);
    if (nested && parent) parent[key] = scalar(rest);
    else if (rest.trim() === "") {
      parent = {};
      out[key] = parent;
    } else {
      parent = null;
      out[key] = scalar(rest);
    }
  }
  return out;
}
var list = (v) => Array.isArray(v) ? v : [];
function checkSkill(folder, text, references = []) {
  const fm = parseFrontmatter(text);
  if (!fm) return ["SKILL.md has no frontmatter block"];
  const problems = [];
  const raw = /^description:[ \t]*(.*)$/m.exec(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "")?.[1] ?? "";
  if (raw !== "" && !/^["'|>]/.test(raw) && raw.includes(": ")) {
    problems.push("description: put it in quotes when it contains ': ' (YAML would read it as a mapping)");
  }
  if (fm.name !== folder) problems.push(`name must equal the folder name ${folder}`);
  const d = fm.description;
  if (typeof d !== "string" || d.length < 1 || d.length > MAX_DESCRIPTION) {
    problems.push(`description must be 1-${MAX_DESCRIPTION} characters`);
  }
  const vn = fm.vn;
  if (typeof vn !== "object" || Array.isArray(vn)) return [...problems, "vn block missing"];
  for (const k of list(vn.kinds)) {
    if (!KNOWN_KINDS.includes(k)) problems.push(`vn.kinds: unknown kind ${k}`);
  }
  const listed = /* @__PURE__ */ new Set();
  for (const t of list(vn.tools)) {
    if (listed.has(t)) problems.push(`vn.tools: ${t} is listed twice`);
    listed.add(t);
    if (!SUPPORTED_TOOLS.has(t) && !AGENT_TOOLS.has(t))
      problems.push(`vn.tools: ${t} is not a VN tool vn-design supports`);
  }
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---/, "");
  const texts = [
    { where: "the text", text: body },
    ...references.map((r) => ({ where: `references/${r.name}`, text: r.text }))
  ];
  for (const { where, text: t } of texts) {
    for (const m of t.matchAll(/`([a-z][a-z0-9_]*)`/g)) {
      const tool = m[1];
      if ((SUPPORTED_TOOLS.has(tool) || AGENT_TOOLS.has(tool)) && !listed.has(tool)) {
        const msg = `vn.tools: ${tool} is used in ${where} but not listed`;
        if (!problems.includes(msg)) problems.push(msg);
      }
    }
  }
  for (const r of references) {
    if (!body.includes(`references/${r.name}`)) problems.push(`references/${r.name} is not mentioned in SKILL.md`);
  }
  for (const k of ["may_spend_credits", "may_upload_media"]) {
    if (typeof vn[k] !== "boolean") problems.push(`vn.${k} must be true or false`);
  }
  for (const n of list(vn.needs)) {
    if (!NEEDS.includes(n)) problems.push(`vn.needs: unknown requirement ${n} (known: ${NEEDS.join(", ")})`);
  }
  return problems;
}

// src/guard/index.ts
var run = promisify(execFile);
async function repoRoot(dir) {
  try {
    const { stdout } = await run("git", ["rev-parse", "--show-toplevel"], { cwd: dir });
    return path2.resolve(stdout.trim());
  } catch {
    throw new UsageError(`not inside a git repository: ${dir}`);
  }
}
async function gitFiles(root) {
  const { stdout } = await run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024
  });
  return [...new Set(stdout.split("\0").filter(Boolean))].sort();
}
async function loadConfig(root) {
  const raw = await readJson(path2.join(root, "guard.config.json"));
  const list2 = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  const c = isObject(raw) ? raw : {};
  const findings = [];
  if ("languageAllow" in c) {
    findings.push({
      rule: "config.language_allow",
      file: "guard.config.json",
      message: "languageAllow was replaced by englishOnly: list the globs of code that must be in English"
    });
  }
  const cfg = {
    allowEmails: list2(c.allowEmails),
    englishOnly: Array.isArray(c.englishOnly) ? list2(c.englishOnly) : ["**"],
    internalNames: list2(c.internalNames)
  };
  return { cfg, findings };
}
async function scanFile(root, file, cfg) {
  const abs = path2.join(root, ...file.split("/"));
  let text;
  try {
    if ((await stat(abs)).size > MAX_SCAN_BYTES) return [];
    const bytes = await readFile(abs);
    if (!isScannedText(file, bytes)) return [];
    text = bytes.toString("utf8");
  } catch {
    return [];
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
async function scanSkills(root, files) {
  const findings = [];
  for (const file of files) {
    const m = /^skills\/([^/]+)\/SKILL\.md$/.exec(file);
    if (!m) continue;
    const text = await readFile(path2.join(root, ...file.split("/")), "utf8").catch(() => void 0);
    if (text === void 0) continue;
    const prefix = `skills/${m[1]}/references/`;
    const references = await Promise.all(
      files.filter((f) => f.startsWith(prefix) && f.endsWith(".md") && !f.slice(prefix.length).includes("/")).map(async (f) => ({
        name: f.slice(prefix.length),
        text: await readFile(path2.join(root, ...f.split("/")), "utf8").catch(() => "")
      }))
    );
    for (const message of checkSkill(m[1], text, references)) {
      findings.push({ rule: "skill.frontmatter", file, message });
    }
  }
  return findings;
}
var LICENSE_FILE = /^(LICENSE|LICENCE|COPYING)(\.[A-Za-z]+)?$/i;
function keptAsIsFolders(files) {
  const dirs = /* @__PURE__ */ new Set();
  for (const f of files) {
    const m = /^skills\/[^/]+\/vendor\/[^/]+(?=\/)/.exec(f);
    if (m) dirs.add(m[0]);
  }
  return [...dirs].sort();
}
async function scanKeptAsIs(root, files, dirs) {
  const findings = [];
  const problem = (file, message) => findings.push({ rule: "thirdparty.provenance", file, message });
  for (const dir of dirs) {
    if (!files.some((f) => f.startsWith(`${dir}/`) && LICENSE_FILE.test(f.slice(dir.length + 1)))) {
      problem(dir, "no licence file (LICENSE, LICENCE or COPYING): a vendored source keeps its own");
    }
    if (!files.includes(`${dir}/SOURCE.md`)) {
      problem(dir, "no SOURCE.md: say where this comes from (Source:, License:, Commit:, Changes:)");
      continue;
    }
    const text = await readFile(path2.join(root, ...dir.split("/"), "SOURCE.md"), "utf8").catch(() => "");
    for (const key of ["Source", "License", "Commit", "Changes"]) {
      if (!new RegExp(`^${key}:[ \\t]*\\S`, "m").test(text)) problem(dir, `SOURCE.md has no ${key}: line`);
    }
  }
  return findings;
}
var VENDOR_NAME = /^[a-z0-9][a-z0-9-]*$/;
async function scanVendor(root, files) {
  const findings = [];
  const skills = /* @__PURE__ */ new Set();
  for (const f of files) {
    const m = /^skills\/([^/]+)\/vendor\//.exec(f);
    if (m) skills.add(m[1]);
  }
  const kept = keptAsIsFolders(files);
  for (const skill of [...skills].sort()) {
    const skillDir = `skills/${skill}`;
    const base = `${skillDir}/vendor`;
    const file = `${base}/index.json`;
    const problem = (message, at = file) => findings.push({ rule: "vendor.index", file: at, message });
    const folders = kept.filter((d) => d.startsWith(`${base}/`)).map((d) => d.slice(base.length + 1));
    const text = files.includes(file) ? await readFile(path2.join(root, ...file.split("/")), "utf8").catch(() => void 0) : void 0;
    if (text === void 0) {
      problem("no index.json: list each source kept in vendor/ (see references/vendor.md)", base);
      continue;
    }
    let json;
    try {
      json = JSON.parse(stripBom(text));
    } catch {
      problem("not valid JSON");
      continue;
    }
    const rows = isObject(json) && Array.isArray(json.sources) ? json.sources : void 0;
    if (!rows) {
      problem('needs a "sources" list');
      continue;
    }
    const named = /* @__PURE__ */ new Set();
    for (const [i, row] of rows.entries()) {
      const at = `sources[${i}]`;
      if (!isObject(row)) {
        problem(`${at}: not an object`);
        continue;
      }
      const str = (k) => typeof row[k] === "string" ? row[k].trim() : "";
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
      const sourceText = await readFile(path2.join(root, ...dir.split("/"), "SOURCE.md"), "utf8").catch(() => "");
      for (const k of ["license", "commit"]) {
        const value = str(k);
        const word = new RegExp(`^${k === "license" ? "License" : "Commit"}:[ \\t]*([^\\s,;]+)`, "m").exec(
          sourceText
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
      const usedBy = Array.isArray(row.usedBy) ? row.usedBy.filter((u) => typeof u === "string") : [];
      if (!usedBy.length) problem(`${name}.usedBy: name the reference files that use it`);
      for (const u of usedBy) {
        const target = `${skillDir}/${u}`;
        const body = files.includes(target) ? await readFile(path2.join(root, ...target.split("/")), "utf8").catch(() => "") : void 0;
        if (body === void 0) problem(`${name}.usedBy: ${u} is not a file of the skill`);
        else if (!body.includes(`vendor/${name}/`)) problem(`${name}.usedBy: ${u} does not mention vendor/${name}/`);
      }
    }
    for (const f of folders) if (!named.has(f)) problem(`vendor/${f}/ has no row in index.json`, `${base}/${f}`);
  }
  return findings;
}
async function scanEvals(root) {
  const file = "evals/evals.json";
  const text = await readFile(path2.join(root, "evals", "evals.json"), "utf8").catch(() => void 0);
  if (text === void 0) return [];
  let json;
  try {
    json = JSON.parse(stripBom(text));
  } catch {
    return [{ rule: "evals.invalid", file, message: "not valid JSON" }];
  }
  const problems = checkEvalFile(json);
  const cases = isObject(json) && Array.isArray(json.evals) ? json.evals : [];
  for (const [i, c] of cases.entries()) {
    const inputs = isObject(c) && isObject(c.inputs) ? c.inputs : {};
    for (const [id, v] of Object.entries(inputs)) {
      if (typeof v !== "string" || problems.some((p) => p.startsWith(`evals[${i}].inputs.${id}:`))) continue;
      if (!await stat(path2.join(root, ...v.split("/"))).catch(() => void 0)) {
        problems.push(`evals[${i}].inputs.${id}: file not found: ${v}`);
      }
    }
  }
  return problems.map((message) => ({ rule: "evals.invalid", file, message }));
}
var subdirs = async (dir) => (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory()).map((e) => e.name).sort((a, b) => a.localeCompare(b));
var PACK_FOLDERS = /* @__PURE__ */ new Set(["example", "reusable", "source", "tokens", "pages"]);
async function looksLikePack(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  return entries.some((e) => !e.isDirectory() || PACK_FOLDERS.has(e.name));
}
async function samplePacks(root) {
  const out = [];
  for (const name of await subdirs(path2.join(root, "packs"))) {
    const dir = path2.join(root, "packs", name);
    if (await stat(path2.join(dir, "manifest.json")).catch(() => void 0) || await looksLikePack(dir)) {
      out.push({ dir, file: `packs/${name}` });
      continue;
    }
    for (const pack of await subdirs(dir)) out.push({ dir: path2.join(dir, pack), file: `packs/${name}/${pack}` });
  }
  return out;
}
async function scanPacks(root) {
  const findings = [];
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
async function runGuard(root, _io, listFiles = gitFiles) {
  const files = await listFiles(root);
  const { cfg, findings: configFindings } = await loadConfig(root);
  const findings = [...configFindings, ...scanPaths(files)];
  const keptAsIs = keptAsIsFolders(files);
  for (const f of files) findings.push(...await scanFile(root, f, cfg));
  findings.push(
    ...await scanSkills(root, files),
    ...await scanKeptAsIs(root, files, keptAsIs),
    ...await scanVendor(root, files),
    ...await scanEvals(root),
    ...await scanPacks(root)
  );
  return { ok: findings.length === 0, findings };
}
var guard = async (args, io) => {
  if (args.length) throw new UsageError(`guard takes no arguments, got: ${args.join(" ")}`);
  const r = await runGuard(await repoRoot(io.cwd), io);
  const text = r.ok ? "OK" : r.findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ""}: [${f.rule}] ${f.message}`).join("\n");
  return { exit: r.ok ? 0 : 1, result: r, text };
};
registerCommand("guard", guard);
export {
  LICENSE_FILE,
  keptAsIsFolders,
  runGuard
};
