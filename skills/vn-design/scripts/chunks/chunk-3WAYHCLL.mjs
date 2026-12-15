import {
  isDir,
  readText,
  stripBom,
  writeFileEnsured
} from "./chunk-DYUKX4XQ.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/cli/files.ts
import path from "node:path";
async function folderArg(io, arg) {
  const dir = path.resolve(io.cwd, arg);
  if (!await isDir(dir)) throw new UsageError(`not a folder: ${dir}`);
  return dir;
}
async function writeOut(io, target, text) {
  const file = path.resolve(io.cwd, target);
  await writeFileEnsured(file, text);
  return file;
}
async function readInputFile(io, value, usage, label) {
  if (typeof value !== "string") throw new UsageError(usage);
  const file = path.resolve(io.cwd, value);
  const text = await readText(file);
  if (text === void 0) throw new UsageError(`${label} file not found: ${file}`);
  return { file, text: stripBom(text) };
}
async function readJsonInput(io, value, usage, label) {
  const { file, text } = await readInputFile(io, value, usage, label);
  try {
    return { file, json: JSON.parse(text) };
  } catch (e) {
    throw new UsageError(`${label} file is not valid JSON: ${file} (${e instanceof Error ? e.message : String(e)})`);
  }
}

export {
  folderArg,
  writeOut,
  readInputFile,
  readJsonInput
};
