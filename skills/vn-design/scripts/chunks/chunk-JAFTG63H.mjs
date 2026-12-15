import {
  auditSvg
} from "./chunk-OG5XFYMA.mjs";
import {
  exists,
  isDir,
  listFiles,
  readText
} from "./chunk-DYUKX4XQ.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/svg/files.ts
import path from "node:path";
var isSvg = (p) => p.toLowerCase().endsWith(".svg");
async function svgFiles(target) {
  if (!await exists(target)) throw new UsageError(`not found: ${target}`);
  if (!await isDir(target)) return [{ abs: target, rel: path.basename(target) }];
  return (await listFiles(target)).filter((f) => isSvg(f.rel));
}
async function auditSvgPath(target) {
  const files = await Promise.all(
    (await svgFiles(target)).map(async (f) => {
      const text = await readText(f.abs);
      const audit = text === void 0 ? { reason: null, problems: [{ rule: "svg.unreadable", message: "cannot read the file" }], warnings: [] } : auditSvg(text);
      return { file: f.rel, ...audit };
    })
  );
  const problems = files.reduce((n, f) => n + f.problems.length, 0);
  const warnings = files.reduce((n, f) => n + f.warnings.length, 0);
  return { ok: problems === 0, files, summary: { files: files.length, problems, warnings } };
}

export {
  isSvg,
  auditSvgPath
};
