import {
  auditSvgPath
} from "../chunks/chunk-JAFTG63H.mjs";
import "../chunks/chunk-OG5XFYMA.mjs";
import "../chunks/chunk-DYUKX4XQ.mjs";
import {
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  findingLines,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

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
