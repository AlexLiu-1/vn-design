import { isObject } from "../pack/types.js";

export const EVALS_FORMAT = "vn-design.evals/1";

/** One comparison task: the same job given to an agent without and with vn-design. */
export interface EvalCase {
  id: string;
  title: string;
  pack: string;
  /** Group A: only VN MCP. Describes the style and the media in words. */
  promptWithout: string;
  /** Group B: VN MCP and vn-design. Names the pack; the facts are the same as in group A's prompt. */
  promptWith: string;
  /** Input id to a path relative to the repository root. */
  inputs: Record<string, string>;
  /** What a good result looks like, one line per acceptance item of the pack. */
  expected: string[];
}

export interface EvalFile {
  format: typeof EVALS_FORMAT;
  evals: EvalCase[];
}

const TEXT_FIELDS = ["title", "pack", "promptWithout", "promptWith"] as const;
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isAbsolute = (p: string) => /^([A-Za-z]:|[/\\])/.test(p);

function checkCase(c: unknown, i: number, seen: Set<string>): string[] {
  const at = `evals[${i}]`;
  if (!isObject(c)) return [`${at}: must be an object`];
  const out: string[] = [];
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

/** Problems in an evals.json value; an empty list means it is valid. */
export function checkEvalFile(json: unknown): string[] {
  if (!isObject(json)) return ["the file must contain a JSON object"];
  const out: string[] = [];
  if (json.format !== EVALS_FORMAT) out.push(`format must be ${EVALS_FORMAT}`);
  if (!Array.isArray(json.evals) || json.evals.length === 0) {
    out.push("evals must be a non-empty list");
    return out;
  }
  const seen = new Set<string>();
  for (const [i, c] of json.evals.entries()) out.push(...checkCase(c, i, seen));
  return out;
}
