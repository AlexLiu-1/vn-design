import {
  auditSvgPath
} from "../chunks/svg-2.mjs";
import "../chunks/svg.mjs";
import "../chunks/pack-6.mjs";
import {
  parseCommandArgs
} from "../chunks/cli-2.mjs";
import {
  findingLines,
  registerCommand
} from "../chunks/cli.mjs";

// src/svg/commands.ts
import path from "node:path";
var svgAudit = async (args, io) => {
  const { positionals } = parseCommandArgs(args, {}, 1);
  const r = await auditSvgPath(path.resolve(io.cwd, positionals[0]));
  const lines = r.files.flatMap((f) => [
    `${f.file}${f.reason ? ` (${f.reason})` : ""}`,
    ...findingLines(f.problems, f.warnings).map((l) => `  ${l}`)
  ]);
  lines.push(`${r.summary.files} file(s), ${r.summary.problems} problem(s), ${r.summary.warnings} warning(s)`);
  return { exit: r.ok ? 0 : 1, result: r, text: lines.join("\n") };
};
registerCommand("svg audit", svgAudit);
