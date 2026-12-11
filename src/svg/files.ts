import path from "node:path";
import { UsageError } from "../cli/errors.js";
import { exists, isDir, listFiles, type PackFile, readText } from "../pack/files.js";
import { auditSvg, type SvgAudit } from "./audit.js";

/** A path that names an SVG file. */
export const isSvg = (p: string) => p.toLowerCase().endsWith(".svg");

export interface SvgAuditReport {
  ok: boolean;
  files: Array<SvgAudit & { file: string }>;
  summary: { files: number; problems: number; warnings: number };
}

/** The .svg files of a file, or of a folder searched through (paths relative to it). */
async function svgFiles(target: string): Promise<PackFile[]> {
  if (!(await exists(target))) throw new UsageError(`not found: ${target}`);
  if (!(await isDir(target))) return [{ abs: target, rel: path.basename(target) }];
  return (await listFiles(target)).filter((f) => isSvg(f.rel));
}

/** Audit every .svg file of a file or a folder. */
export async function auditSvgPath(target: string): Promise<SvgAuditReport> {
  const files = await Promise.all(
    (await svgFiles(target)).map(async (f) => {
      const text = await readText(f.abs);
      const audit: SvgAudit =
        text === undefined
          ? { reason: null, problems: [{ rule: "svg.unreadable", message: "cannot read the file" }], warnings: [] }
          : auditSvg(text);
      return { file: f.rel, ...audit };
    }),
  );
  const problems = files.reduce((n, f) => n + f.problems.length, 0);
  const warnings = files.reduce((n, f) => n + f.warnings.length, 0);
  return { ok: problems === 0, files, summary: { files: files.length, problems, warnings } };
}
