import { KNOWN_KINDS } from "../pack/types.js";
import { SUPPORTED_TOOLS } from "../sequence/invariants.js";

type Value = string | boolean | string[] | { [key: string]: Value };
type Frontmatter = Record<string, Value>;

const NEEDS = ["node", "ffmpeg"];
/** VN tools skills use directly besides the ones sequences contain. */
const AGENT_TOOLS = new Set([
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
  "transcribe_media",
]);
const MAX_DESCRIPTION = 1024;

function scalar(raw: string): Value {
  const v = raw.trim();
  if (v === "true") return true;
  if (v === "false") return false;
  if (v.startsWith("[") && v.endsWith("]")) {
    return v
      .slice(1, -1)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return v.replace(/^["']|["']$/g, "");
}

/**
 * Parse the restricted YAML subset skills use in their frontmatter: `key: value` lines, one level of nested maps
 * (two-space indent), inline lists `[a, b]` and booleans. Returns null when the file has no frontmatter block.
 */
export function parseFrontmatter(text: string): Frontmatter | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return null;
  const out: Frontmatter = {};
  let parent: Frontmatter | null = null;
  for (const line of (m[1] as string).split(/\r?\n/)) {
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

const list = (v: Value | undefined): string[] => (Array.isArray(v) ? v : []);

/** Problems with a skill's frontmatter: standard fields plus the `vn:` block vn-design reads. */
export function checkSkill(folder: string, text: string, references: { name: string; text: string }[] = []): string[] {
  const fm = parseFrontmatter(text);
  if (!fm) return ["SKILL.md has no frontmatter block"];
  const problems: string[] = [];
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
    if (!(KNOWN_KINDS as readonly string[]).includes(k)) problems.push(`vn.kinds: unknown kind ${k}`);
  }
  const listed = new Set<string>();
  for (const t of list(vn.tools)) {
    if (listed.has(t)) problems.push(`vn.tools: ${t} is listed twice`);
    listed.add(t);
    if (!SUPPORTED_TOOLS.has(t) && !AGENT_TOOLS.has(t))
      problems.push(`vn.tools: ${t} is not a VN tool vn-design supports`);
  }
  // A tool the text tells the agent to call must be in the list, or the skill's own rules cannot be checked against it.
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---/, "");
  const texts = [
    { where: "the text", text: body },
    ...references.map((r) => ({ where: `references/${r.name}`, text: r.text })),
  ];
  for (const { where, text: t } of texts) {
    for (const m of t.matchAll(/`([a-z][a-z0-9_]*)`/g)) {
      const tool = m[1] as string;
      if ((SUPPORTED_TOOLS.has(tool) || AGENT_TOOLS.has(tool)) && !listed.has(tool)) {
        const msg = `vn.tools: ${tool} is used in ${where} but not listed`;
        if (!problems.includes(msg)) problems.push(msg);
      }
    }
  }
  // A reference nobody points to is never read.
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
