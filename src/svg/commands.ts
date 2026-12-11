import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { type Command, registerCommand } from "../cli/main.js";
import { findingLines } from "../cli/output.js";
import { auditSvgPath } from "./files.js";

const svgAudit: Command = async (args, io) => {
  const { positionals } = parseCommandArgs(args, {}, 1);
  const r = await auditSvgPath(path.resolve(io.cwd, positionals[0] as string));
  const lines = r.files.flatMap((f) => [
    `${f.file}${f.reason ? ` (${f.reason})` : ""}`,
    ...findingLines(f.problems, f.warnings).map((l) => `  ${l}`),
  ]);
  lines.push(`${r.summary.files} file(s), ${r.summary.problems} problem(s), ${r.summary.warnings} warning(s)`);
  return { exit: r.ok ? 0 : 1, result: r, text: lines.join("\n") };
};

registerCommand("svg audit", svgAudit);
