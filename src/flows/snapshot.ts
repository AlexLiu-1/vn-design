import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readJson, readText } from "../pack/files.js";
import { type Inputs, isMediaInput, type LoadedPack } from "../pack/load.js";
import { isObject } from "../pack/types.js";
import type { Facts, Sequence, Stage } from "../sequence/types.js";
import { buildSequence } from "./index.js";

/** Stages a sample pack always keeps snapshots for. */
const SNAPSHOT_STAGES: Stage[] = ["setup", "rough", "style", "export"];

/** Media inputs in snapshots are written under this placeholder instead of a machine-specific absolute path. */
const PACK_PLACEHOLDER = "<pack>";

/** The stages with a snapshot: the four above, and `replace` when the pack's recipe has that stage. */
const snapshotStages = (pack: LoadedPack): Stage[] => [
  ...SNAPSHOT_STAGES,
  ...(pack.build?.stages.replace ? (["replace"] as Stage[]) : []),
];

/** An example file of the pack; a variant keeps its own in example/<variant>/ (inputs and facts fall back to the shared ones). */
const exampleDir = (pack: LoadedPack) =>
  pack.variant === undefined ? path.join(pack.dir, "example") : path.join(pack.dir, "example", pack.variant);
const exampleFile = (pack: LoadedPack, name: string) => path.join(exampleDir(pack), name);
const exampleRel = (pack: LoadedPack, name: string) =>
  pack.variant === undefined ? `example/${name}` : `example/${pack.variant}/${name}`;
async function readExample(pack: LoadedPack, name: string): Promise<unknown> {
  // only a file that is not there is replaced by the shared one: a broken file of the style is not hidden
  if (pack.variant !== undefined && (await readText(exampleFile(pack, name))) === undefined) {
    return readJson(path.join(pack.dir, "example", name));
  }
  return readJson(exampleFile(pack, name));
}
const serialize = (seq: Sequence) => `${JSON.stringify(seq, null, 2)}\n`;

async function exampleInputs(pack: LoadedPack): Promise<Inputs> {
  const raw = await readExample(pack, "inputs.json");
  const media = new Set(pack.inputs.filter(isMediaInput).map((i) => i.id));
  const inputs: Inputs = {};
  for (const [k, v] of Object.entries(isObject(raw) ? raw : {})) {
    const place = (x: string) =>
      media.has(k) ? path.posix.normalize(`${PACK_PLACEHOLDER}/${exampleRel(pack, x)}`) : x;
    if (typeof v === "string") inputs[k] = place(v);
    else if (Array.isArray(v)) inputs[k] = v.filter((x): x is string => typeof x === "string").map(place);
  }
  return inputs;
}

/** The value with every path inside the pack's folder (a recipe's `$asset`) written as `<pack>/...`, the same on every machine. */
function portablePaths(value: unknown, dir: string): unknown {
  const slashed = (s: string) => s.replace(/\\/g, "/");
  const base = `${slashed(dir).replace(/\/$/, "")}/`;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const s = slashed(v);
      return s.startsWith(base) ? `${PACK_PLACEHOLDER}/${s.slice(base.length)}` : v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value);
}

async function exampleSequence(pack: LoadedPack, inputs: Inputs, stage: Stage): Promise<Sequence> {
  const facts = await readExample(pack, `facts.${stage}.json`);
  const seq = buildSequence({ pack, inputs, facts: (isObject(facts) ? facts : {}) as Facts, stage });
  return portablePaths(seq, pack.dir) as Sequence;
}

/** The sequences `build` generates for the pack's example inputs and example facts, one per snapshot stage. */
export async function exampleSequences(pack: LoadedPack): Promise<Partial<Record<Stage, Sequence>>> {
  const inputs = await exampleInputs(pack);
  const out: Partial<Record<Stage, Sequence>> = {};
  for (const stage of snapshotStages(pack)) out[stage] = await exampleSequence(pack, inputs, stage);
  return out;
}

/** Snapshots that are missing, cannot be generated from the example files, or no longer match what `build` generates. */
export async function snapshotProblems(pack: LoadedPack): Promise<string[]> {
  const problems: string[] = [];
  const inputs = await exampleInputs(pack);
  for (const stage of snapshotStages(pack)) {
    const rel = exampleRel(pack, `sequence.${stage}.json`);
    let seq: Sequence;
    try {
      seq = await exampleSequence(pack, inputs, stage);
    } catch (e) {
      problems.push(`${rel} cannot be generated: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const current = await readFile(exampleFile(pack, `sequence.${stage}.json`), "utf8").catch(() => undefined);
    if (current === undefined) problems.push(`${rel} is missing`);
    else if (current.replace(/\r\n/g, "\n") !== serialize(seq))
      problems.push(`${rel} differs from what build generates`);
  }
  return problems;
}

/** Regenerate the example sequence snapshots of a pack. */
export async function writeSnapshots(pack: LoadedPack): Promise<string[]> {
  const written: string[] = [];
  await mkdir(exampleDir(pack), { recursive: true });
  for (const [stage, seq] of Object.entries(await exampleSequences(pack))) {
    const file = exampleFile(pack, `sequence.${stage}.json`);
    await writeFile(file, serialize(seq));
    written.push(file);
  }
  return written;
}
