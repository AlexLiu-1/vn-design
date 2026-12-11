import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { folderArg } from "../cli/files.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readText, stripBom } from "../pack/files.js";
import { type Inputs, isMediaInput, type LoadedPack, loadPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import { validateFacts } from "../sequence/facts.js";
import { type Facts, parseMode, type Sequence, STAGES, type Stage } from "../sequence/types.js";
import { buildSequence } from "./index.js";
import { snapshotProblems, writeSnapshots } from "./snapshot.js";

/** Parse a JSON file the user wrote; a missing file and a broken one get different messages. */
async function loadJson(file: string, label: string): Promise<unknown> {
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`${label} file not found: ${file}`);
  try {
    return JSON.parse(stripBom(text)) as unknown;
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new UsageError(
      `${label} file is not valid JSON: ${file} (${why}). On Windows write paths with forward slashes (C:/Users/<you>/a.png) or double backslashes.`,
    );
  }
}

/** Read inputs.json; media inputs given as relative paths are resolved against the file's folder (VN needs absolute paths). */
export async function readInputs(file: string, pack: LoadedPack): Promise<Inputs> {
  return (await readInputsFile(file, pack)).inputs;
}

/** The inputs of inputs.json, and the ids written as null: inputs the user does not use in this run (own material instead). */
export async function readInputsFile(file: string, pack: LoadedPack): Promise<{ inputs: Inputs; unused: string[] }> {
  const raw = await loadJson(file, "inputs");
  if (!isObject(raw)) throw new UsageError(`inputs file must contain a JSON object: ${file}`);
  const media = new Set(pack.inputs.filter(isMediaInput).map((i) => i.id));
  const out: Inputs = {};
  const resolve = (k: string, v: string) => (media.has(k) ? path.resolve(path.dirname(file), v) : v);
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") out[k] = resolve(k, v);
    else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v.map((x) => resolve(k, x));
  }
  const unused = Object.entries(raw)
    .filter(([, v]) => v === null)
    .map(([k]) => k);
  return { inputs: out, unused };
}

export async function readFacts(file: string | undefined): Promise<Facts> {
  if (!file) return {};
  return validateFacts(await loadJson(file, "facts"));
}

/**
 * The pack at a folder, for one of its variants when it has any (`--variant`). A pack with variants needs one for every
 * command that builds or plans, unless the command takes them all (`allVariants`).
 */
export async function packAt(
  arg: string,
  io: Io,
  opts: { variant?: unknown; theme?: unknown; allVariants?: boolean } = {},
): Promise<LoadedPack> {
  const dir = await folderArg(io, arg);
  const variant = typeof opts.variant === "string" ? opts.variant : undefined;
  const pack = await loadPack(dir, variant, typeof opts.theme === "string" ? opts.theme : undefined);
  if (variant === undefined && pack.variants.length > 0 && !opts.allVariants) {
    throw new UsageError(
      `pack ${pack.name} has several styles: give --variant <id> (${pack.variants.map((v) => v.id).join(", ")})`,
    );
  }
  return pack;
}

/** The pack for each of its variants, or the pack itself when it has none (or the one variant asked for). */
export async function packsAt(arg: string, io: Io, variant?: unknown): Promise<LoadedPack[]> {
  const pack = await packAt(arg, io, { variant, allVariants: true });
  if (pack.variant !== undefined || pack.variants.length === 0) return [pack];
  return Promise.all(pack.variants.map((v) => loadPack(pack.dir, v.id)));
}

export function sequenceText(seq: Sequence): string {
  const lines = [`stage ${seq.stage} (${seq.steps.length} steps)`];
  for (const s of seq.steps) {
    const flags = [
      s.saveAs ? `-> ${s.saveAs}` : "",
      s.checkpoint ? `[stop: ${s.checkpoint}]` : "",
      s.quote ? "[quote]" : "",
      s.upload ? "[upload]" : "",
    ];
    lines.push(`${s.id} ${s.tool} ${flags.filter(Boolean).join(" ")}`.trimEnd());
  }
  for (const n of seq.notes) lines.push(`note: ${n}`);
  if (seq.needsFacts.length) lines.push(`record facts: ${seq.needsFacts.join(", ")}`);
  return lines.join("\n");
}

const build: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      stage: { type: "string" },
      inputs: { type: "string" },
      facts: { type: "string" },
      out: { type: "string" },
      mode: { type: "string" },
      variant: { type: "string" },
      theme: { type: "string" },
    },
    1,
  );
  const stage = values.stage as Stage | undefined;
  if (!stage || !(STAGES as readonly string[]).includes(stage)) {
    throw new UsageError(`--stage must be one of ${STAGES.join(", ")}`);
  }
  const mode = parseMode(values.mode);
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const pack = await packAt(positionals[0] as string, io, { variant: values.variant, theme: values.theme });
  const inputs = await readInputs(path.resolve(io.cwd, values.inputs), pack);
  const facts = await readFacts(typeof values.facts === "string" ? path.resolve(io.cwd, values.facts) : undefined);
  const seq = buildSequence({ pack, inputs, facts, stage, mode });
  if (typeof values.out !== "string") return { exit: 0, result: seq, text: sequenceText(seq) };
  const out = path.resolve(io.cwd, values.out);
  await writeFile(out, `${JSON.stringify(seq, null, 2)}\n`);
  const summary = { out, stage, steps: seq.steps.length, needsFacts: seq.needsFacts, notes: seq.notes };
  return { exit: 0, result: summary, text: `wrote ${out}\n${sequenceText(seq)}` };
};

/** Maintainer command: check or rewrite a sample pack's example sequence snapshots. */
const devSequences: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { write: { type: "boolean", default: false }, variant: { type: "string" } },
    1,
  );
  const packs = await packsAt(positionals[0] as string, io, values.variant);
  if (values.write === true) {
    const written = (await Promise.all(packs.map(writeSnapshots))).flat();
    return { exit: 0, result: { written }, text: written.map((f) => `wrote ${f}`).join("\n") };
  }
  const problems = (await Promise.all(packs.map(snapshotProblems))).flat();
  return { exit: problems.length ? 1 : 0, result: { problems }, text: problems.join("\n") || "OK" };
};

registerCommand("build", build);
registerCommand("dev sequences", devSequences);
