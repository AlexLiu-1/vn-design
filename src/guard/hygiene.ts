import path from "node:path";

export interface GuardConfig {
  /** E-mail addresses that may appear in committed files. */
  allowEmails: string[];
  /** Globs of files allowed to contain CJK text (test fixtures that need it). */
  cjkAllow: string[];
  /** Names of internal repositories that must never be mentioned. */
  internalNames: string[];
}

export interface Finding {
  rule: string;
  file: string;
  line?: number;
  message: string;
}

const INTERNAL_SEGMENTS = new Set(["reference", "specs", "plans", "vn-mcp", "runs"]);
const PRIVATE_FILES = new Set(["local.json", "metrics.jsonl"]);

/** Paths that are internal material or private run data. */
export function scanPaths(paths: string[]): Finding[] {
  return paths
    .filter((p) => {
      const parts = p.split("/");
      const base = parts[parts.length - 1] ?? "";
      const envFile = (base === ".env" || base.startsWith(".env.")) && base !== ".env.example";
      return (
        parts.slice(0, -1).some((s) => INTERNAL_SEGMENTS.has(s)) ||
        PRIVATE_FILES.has(base) ||
        /\.local\./.test(base) ||
        envFile
      );
    })
    .map((file) => ({ rule: "path.internal", file, message: "internal material must not be committed" }));
}

// Patterns are built from pieces so this file does not match itself.
// The drive form accepts one or two backslashes (JSON escapes them) or a slash, in any case.
const USER_PATH =
  /(?:[A-Za-z]:(?:\\{1,2}|\/)[Uu][Ss][Ee][Rr][Ss](?:\\{1,2}|\/)|\/Users\/|\/home\/)(?!<|\.\.\.|\$|example\b|user\b)[A-Za-z0-9._-]+/;
const SECRETS = [
  /Bearer\s+[A-Za-z0-9._~+/-]{20,}/,
  /\bsk-[A-Za-z0-9_-]{20,}/,
  /\bghp_[A-Za-z0-9]{36}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  new RegExp(["-----BEGIN [A-Z ]*", "PRIVATE KEY-----"].join("")),
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const EMAIL_ALWAYS_OK = /@example\.(com|org|net)$/i;
/** "logo@2x.png" is an asset name and "git@github.com" a git remote, not addresses. */
const NOT_AN_EMAIL = /^git@|\.(png|jpe?g|gif|webp|avif|svg|heic|mp4|mov|m4a|mp3|wav|json|md|txt|ttf|otf|woff2?)$/i;
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]/;

/** Turn a config glob (`**` any depth, `*` within a folder, `?` one character) into an anchored RegExp. */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string;
    if (c === "*" && glob[i + 1] === "*") {
      re += ".*";
      i++;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

/** Private data or non-English text inside one committed text file. */
export function scanContent(file: string, text: string, cfg: GuardConfig): Finding[] {
  const findings: Finding[] = [];
  const cjkAllowed = cfg.cjkAllow.some((g) => globToRegExp(g).test(file));
  const allowEmails = new Set(cfg.allowEmails.map((e) => e.toLowerCase()));
  text.split(/\r?\n/).forEach((lineText, i) => {
    const at = (rule: string, message: string) => findings.push({ rule, file, line: i + 1, message });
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
    if (!cjkAllowed && CJK.test(lineText)) at("content.cjk", "non-English text; public files are English only");
  });
  return findings;
}

const SENSITIVE_KEY = /^(projectId|path|.*Path|userName|workspaceName|email)$/;

/** Recorded VN responses must replace ids, paths and names with placeholders containing "fixture". */
export function scanVnFixture(file: string, json: unknown): Finding[] {
  const findings: Finding[] = [];
  const walk = (v: unknown, where: string): void => {
    if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) walk(x, `${where}[${i}]`);
    } else if (typeof v === "object" && v !== null) {
      for (const [k, x] of Object.entries(v)) {
        const at = where ? `${where}.${k}` : k;
        if (SENSITIVE_KEY.test(k) && typeof x === "string" && !/fixture/i.test(x)) {
          findings.push({
            rule: "fixture.unscrubbed",
            file,
            message: `unscrubbed value at ${at}: use a placeholder containing 'fixture'`,
          });
        }
        walk(x, at);
      }
    }
  };
  walk(json, "");
  return findings;
}

/** Generated or configuration files that legitimately contain what the scan looks for. */
const SKIP_CONTENT = new Set(["package-lock.json", "guard.config.json"]);
const BINARY_SNIFF_BYTES = 8000;

/** Every committed file is scanned unless it is one of the skipped files or binary (a NUL byte near the start). */
export function isScannedText(file: string, head: Uint8Array): boolean {
  if (SKIP_CONTENT.has(path.posix.basename(file))) return false;
  return !head.subarray(0, BINARY_SNIFF_BYTES).includes(0);
}

/** Recorded VN MCP responses used as test data, which must be scrubbed. */
export function isVnFixture(file: string): boolean {
  return file.startsWith("test/fixtures/vn/") && file.endsWith(".json");
}
