import path from "node:path";
import { parseCommandArgs as parse } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { folderArg, readJsonInput, writeOut } from "../cli/files.js";
import { type Command, registerCommand } from "../cli/main.js";
import { findingLines } from "../cli/output.js";
import { addVariant } from "./add-variant.js";
import { packBrief } from "./brief.js";
import { checkPack } from "./check/index.js";
import { readJson, writeFileEnsured } from "./files.js";
import { fromProject } from "./from-project.js";
import { initPack } from "./init.js";
import { loadPack } from "./load.js";
import { mergeAssets } from "./merge.js";
import { type CheckResult, isObject, type PackKind } from "./types.js";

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
  lines.push(...findingLines(r.problems, r.warnings));
  return lines.join("\n");
}

const packCheck: Command = async (args, io) => {
  const { values, positionals } = parse(args, { public: { type: "boolean", default: false } }, 1);
  const r = await checkPack(await folderArg(io, positionals[0] as string), { public: values.public === true });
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
  const dir = await folderArg(io, positionals[0] as string);
  const file = path.resolve(io.cwd, positionals[1] as string);
  const entries = await readJson(file);
  if (!Array.isArray(entries)) throw new UsageError(`entries file must contain a JSON list: ${file}`);
  const count = await mergeAssets(dir, entries);
  return { exit: 0, result: { pack: dir, assets: count }, text: `assets: ${count}` };
};

const packAddVariant: Command = async (args, io) => {
  const { positionals } = parse(args, {}, 2);
  const dir = await folderArg(io, positionals[0] as string);
  const file = path.resolve(io.cwd, positionals[1] as string);
  const r = await addVariant(dir, await readJson(file));
  return { exit: 0, result: r, text: `added ${r.variant}: ${r.files.join(", ")}` };
};

const packBriefCommand: Command = async (args, io) => {
  const { values, positionals } = parse(args, { variant: { type: "string" } }, 1);
  const variant = typeof values.variant === "string" ? values.variant : undefined;
  const brief = packBrief(await loadPack(await folderArg(io, positionals[0] as string), variant));
  return { exit: 0, result: { brief, chars: brief.length }, text: brief };
};

const packFromProject: Command = async (args, io) => {
  const { values, positionals } = parse(
    args,
    { out: { type: "string" }, tokens: { type: "string" }, "merge-static": { type: "boolean", default: false } },
    1,
  );
  const { json } = await readJsonInput(io, positionals[0], "give the project dump file", "project dump");
  // the pack's own tokens: a colour they already name keeps its name in the recipe
  const tokens =
    typeof values.tokens === "string"
      ? (await readJsonInput(io, values.tokens, "give the pack's tokens/tokens.json", "tokens")).json
      : undefined;
  const r = fromProject(json, {
    tokens: isObject(tokens) ? tokens : undefined,
    mergeStatic: values["merge-static"] === true,
  });
  if (typeof values.out !== "string") {
    if (r.write.length)
      throw new UsageError("--merge-static draws SVG files: give --out <file> to write them beside it");
    return { exit: 0, result: r };
  }
  const file = await writeOut(
    io,
    values.out,
    `${JSON.stringify(r, null, 2)}
`,
  );
  // the SVG files it drew go beside the draft, under the path they have in the pack (reusable/merged-1.svg)
  await Promise.all(r.write.map((w) => writeFileEnsured(path.join(path.dirname(file), ...w.to.split("/")), w.content)));
  const note =
    `${r.unconverted.length} item(s) not converted, ${r.copy.length} file(s) to copy into the pack` +
    (r.write.length ? `, ${r.write.length} SVG file(s) drawn beside it` : "");
  return {
    exit: 0,
    result: { out: file, unconverted: r.unconverted.length, copy: r.copy.length },
    text: `wrote ${file}: ${note}`,
  };
};

registerCommand("pack brief", packBriefCommand);
registerCommand("pack from-project", packFromProject);

registerCommand("pack check", packCheck);
registerCommand("pack init", packInit);
registerCommand("pack merge", packMerge);
registerCommand("pack add-variant", packAddVariant);
