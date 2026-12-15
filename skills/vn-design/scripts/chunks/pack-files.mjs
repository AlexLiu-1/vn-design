// src/pack/files.ts
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
var MAX_SCAN_BYTES = 2e6;
function isPackJsonPath(file) {
  return !path.isAbsolute(file) && !file.includes("\\") && !file.split("/").includes("..") && file.endsWith(".json");
}
function stripBom(text) {
  return text.replace(/^\uFEFF/, "");
}
async function listFiles(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile()).map((e) => {
    const abs = path.join(e.parentPath, e.name);
    return { rel: path.relative(dir, abs).split(path.sep).join("/"), abs };
  }).sort((a, b) => a.rel.localeCompare(b.rel));
}
async function readText(file) {
  try {
    return await readFile(file, "utf8");
  } catch {
    return void 0;
  }
}
async function readJson(file) {
  const text = await readText(file);
  if (text === void 0) return void 0;
  try {
    return JSON.parse(stripBom(text));
  } catch {
    return void 0;
  }
}
async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}
async function isDir(p) {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}
async function emptyTopFolders(dir) {
  const top = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const result = [];
  for (const d of top) {
    if (d.isDirectory() && (await listFiles(path.join(dir, d.name))).length === 0) result.push(d.name);
  }
  return result.sort();
}
async function writeFileEnsured(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

export {
  MAX_SCAN_BYTES,
  isPackJsonPath,
  stripBom,
  listFiles,
  readText,
  readJson,
  exists,
  isDir,
  emptyTopFolders,
  writeFileEnsured
};
