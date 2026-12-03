import path from "node:path";
import { parseCommandArgs as parse } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { packBrief } from "./brief.js";
import { checkPack } from "./check/index.js";
import { isDir, readJson } from "./files.js";
import { initPack } from "./init.js";
import { loadPack } from "./load.js";
import { mergeAssets } from "./merge.js";
import type { CheckResult, PackKind } from "./types.js";

async function packDir(arg: string, io: Io): Promise<string> {
  const dir = path.resolve(io.cwd, arg);
  if (!(await isDir(dir))) throw new UsageError(`not a folder: ${dir}`);
  return dir;
}

/** Text rendering of a check: summary line, empty folders, then the problems or OK. */
function checkText(r: CheckResult): string {
  const lines: string[] = [];
  if (r.summary) {
    const kind = Array.isArray(r.summary.kind) ? r.summary.kind.join(", ") : String(r.summary.kind ?? "-");
    lines.push(
      `spec: ${r.specVersion} | kind: ${kind || "-"} | assets: ${r.summary.assets} | ` +
        `for_generation: ${r.summary.forGeneration.join(", ") || "-"} | reusable files: ${r.summary.reusableFiles}`,
    );
  }
  if (r.emptyFolders.length) lines.push(`empty folders (fine if not applicable): ${r.emptyFolders.join(", ")}`);
  if (r.problems.length) lines.push("PROBLEMS:", ...r.problems.map((p) => `- ${p.message} [${p.rule}]`));
  else lines.push("OK");
  if (r.warnings.length) lines.push("WARNINGS:", ...r.warnings.map((p) => `- ${p.message} [${p.rule}]`));
  return lines.join("\n");
}

const packCheck: Command = async (args, io) => {
  const { values, positionals } = parse(args, { public: { type: "boolean", default: false } }, 1);
  const r = await checkPack(await packDir(positionals[0] as string, io), { public: values.public === true });
  return { exit: r.ok ? 0 : 1, result: r, text: checkText(r) };
};

const packInit: Command = async (args, io) => {
  const { values, positionals } = parse(
    args,
    {
      kind: { type: "string", multiple: true },
      cawcut: { type: "boolean", default: false },
      source: { type: "string" },
      language: { type: "string", default: "" },
      "no-copy": { type: "boolean", default: false },
    },
    1,
  );
  const r = await initPack(
    {
      name: positionals[0] as string,
      kinds: (values.kind as PackKind[] | undefined) ?? [],
      cawcut: values.cawcut === true,
      source: values.source as string | undefined,
      language: values.language as string,
      noCopy: values["no-copy"] === true,
    },
    io,
  );
  return { exit: 0, result: r, text: [`created ${r.pack}`, ...r.warnings.map((w) => `warning: ${w}`)].join("\n") };
};

const packMerge: Command = async (args, io) => {
  const { positionals } = parse(args, {}, 2);
  const dir = await packDir(positionals[0] as string, io);
  const file = path.resolve(io.cwd, positionals[1] as string);
  const entries = await readJson(file);
  if (!Array.isArray(entries)) throw new UsageError(`entries file must contain a JSON list: ${file}`);
  const count = await mergeAssets(dir, entries);
  return { exit: 0, result: { pack: dir, assets: count }, text: `assets: ${count}` };
};

const packBriefCommand: Command = async (args, io) => {
  const { values, positionals } = parse(args, { variant: { type: "string" } }, 1);
  const variant = typeof values.variant === "string" ? values.variant : undefined;
  const brief = packBrief(await loadPack(await packDir(positionals[0] as string, io), variant));
  return { exit: 0, result: { brief, chars: brief.length }, text: brief };
};

registerCommand("pack brief", packBriefCommand);
registerCommand("pack check", packCheck);
registerCommand("pack init", packInit);
registerCommand("pack merge", packMerge);
