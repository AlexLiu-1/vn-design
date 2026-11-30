import { stat } from "node:fs/promises";
import path from "node:path";
import { listFiles } from "./files.js";

/** File types that run as programs. A public pack is data only (the rule `public.executable`). */
const EXECUTABLE = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".py",
  ".ps1",
  ".psm1",
  ".sh",
  ".bash",
  ".bat",
  ".cmd",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".jar",
  ".vbs",
  ".applescript",
  ".pyw",
  ".rb",
  ".pl",
  ".php",
  ".lua",
  ".r",
  ".zsh",
  ".fish",
  ".command",
  ".wsf",
  ".hta",
  ".msi",
  ".com",
  ".scr",
  ".lnk",
]);

/** The files of a pack that run as programs, as sorted relative paths: by extension, or by the executable bit (not on Windows, where every file looks executable). */
export async function findPrograms(packDir: string): Promise<string[]> {
  const hits: string[] = [];
  for (const f of await listFiles(packDir)) {
    const byName = EXECUTABLE.has(path.extname(f.rel).toLowerCase());
    const byMode = process.platform !== "win32" && ((await stat(f.abs)).mode & 0o111) !== 0;
    if (byName || byMode) hits.push(f.rel);
  }
  // Code unit order, the same in every locale, so the same pack always gives the same text.
  return hits.sort();
}

const SHOWN = 5;
const MAX_NAME = 80;

/** A file name comes from the pack: control characters become "?" and a long name is cut, so it cannot carry lines of text. */
function safeName(name: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the point is to find control characters
  const plain = name.replace(/[\u0000-\u001f\u007f]/g, "?");
  return plain.length > MAX_NAME ? `${plain.slice(0, MAX_NAME - 3)}...` : plain;
}

/** "2 program files: a, b" with at most five names; the brief, the plan and `pack check` say it the same way. */
export function programsSummary(programs: string[]): string {
  const names = programs.slice(0, SHOWN).map(safeName).join(", ");
  return `${programs.length} program file${programs.length === 1 ? "" : "s"}: ${names}${programs.length > SHOWN ? ", ..." : ""}`;
}
