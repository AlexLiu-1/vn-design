import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/** Content scans (signed URLs, guard) skip files larger than this. */
export const MAX_SCAN_BYTES = 2_000_000;

export interface PackFile {
  /** Pack-relative POSIX path. */
  rel: string;
  abs: string;
}

/** A file path that stays inside the pack folder: relative, forward slashes, no "..", and a .json file. */
export function isPackJsonPath(file: string): boolean {
  return !path.isAbsolute(file) && !file.includes("\\") && !file.split("/").includes("..") && file.endsWith(".json");
}

/** Remove a leading UTF-8 byte order mark, which Windows editors often write. */
export function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

/** Every regular file under dir, without following symbolic links. */
export async function listFiles(dir: string): Promise<PackFile[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries
    .filter((e) => e.isFile())
    .map((e) => {
      const abs = path.join(e.parentPath, e.name);
      return { rel: path.relative(dir, abs).split(path.sep).join("/"), abs };
    })
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

/** A file's UTF-8 text; undefined when it cannot be read. */
export async function readText(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

/** Parse a JSON file; undefined when missing or invalid. */
export async function readJson(file: string): Promise<unknown> {
  const text = await readText(file);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(stripBom(text)) as unknown;
  } catch {
    return undefined;
  }
}

/** Whether a file or folder exists at p. */
export async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Whether p is an existing folder. */
export async function isDir(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}

/** Top-level folders that contain no files at any depth. */
export async function emptyTopFolders(dir: string): Promise<string[]> {
  const top = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const result: string[] = [];
  for (const d of top) {
    if (d.isDirectory() && (await listFiles(path.join(dir, d.name))).length === 0) result.push(d.name);
  }
  return result.sort();
}

/** Write a text or binary file, making its folders first. */
export async function writeFileEnsured(file: string, data: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}
