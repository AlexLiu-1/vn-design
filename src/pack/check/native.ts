import path from "node:path";
import { auditSvgPath } from "../../svg/files.js";
import { isDir } from "../files.js";
import type { Problem } from "../types.js";

/**
 * The SVG files a pack ships (reusable/), audited with the rules of svg audit; pack check decides what blocks. The whole
 * folder is audited, not only the files the manifest lists: an unlisted SVG still ships with the pack.
 */
export async function checkReusableSvgs(packDir: string): Promise<{ problems: Problem[]; warnings: Problem[] }> {
  const dir = path.join(packDir, "reusable");
  if (!(await isDir(dir))) return { problems: [], warnings: [] };
  const report = await auditSvgPath(dir);
  const of = (file: string, x: { rule: string; message: string }): Problem => ({
    rule: "svg.audit",
    message: `reusable/${file}: ${x.message} [${x.rule}]`,
  });
  return {
    problems: report.files.flatMap((f) => f.problems.map((x) => of(f.file, x))),
    warnings: report.files.flatMap((f) => f.warnings.map((x) => of(f.file, x))),
  };
}
