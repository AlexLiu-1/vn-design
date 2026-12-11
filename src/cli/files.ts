import path from "node:path";
import { isDir, readText, stripBom, writeFileEnsured } from "../pack/files.js";
import { UsageError } from "./errors.js";
import type { Io } from "./io.js";

/** A folder the user named (relative to the working folder), as a full path; a usage error when it is not one. */
export async function folderArg(io: Io, arg: string): Promise<string> {
  const dir = path.resolve(io.cwd, arg);
  if (!(await isDir(dir))) throw new UsageError(`not a folder: ${dir}`);
  return dir;
}

/** Write a file the user named (relative to the working folder), making its folder; returns the full path. */
export async function writeOut(io: Io, target: string, text: string): Promise<string> {
  const file = path.resolve(io.cwd, target);
  await writeFileEnsured(file, text);
  return file;
}

/** The text of a file the user named, without a byte order mark; `usage` is the message when no file was named. */
export async function readInputFile(
  io: Io,
  value: unknown,
  usage: string,
  label: string,
): Promise<{ file: string; text: string }> {
  if (typeof value !== "string") throw new UsageError(usage);
  const file = path.resolve(io.cwd, value);
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`${label} file not found: ${file}`);
  return { file, text: stripBom(text) };
}

/** A JSON file the user named: a usage error naming the file when it is missing or not JSON. */
export async function readJsonInput(
  io: Io,
  value: unknown,
  usage: string,
  label: string,
): Promise<{ file: string; json: unknown }> {
  const { file, text } = await readInputFile(io, value, usage, label);
  try {
    return { file, json: JSON.parse(text) as unknown };
  } catch (e) {
    throw new UsageError(`${label} file is not valid JSON: ${file} (${e instanceof Error ? e.message : String(e)})`);
  }
}
