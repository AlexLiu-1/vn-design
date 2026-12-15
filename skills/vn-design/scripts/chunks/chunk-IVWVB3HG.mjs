import {
  buildSequence,
  snapshotProblems,
  validateFacts,
  writeSnapshots
} from "./chunk-A2X77NZY.mjs";
import {
  STAGES,
  parseMode
} from "./chunk-HBDIOAIS.mjs";
import {
  isFileInput,
  loadPack
} from "./chunk-5J6Q6VRB.mjs";
import {
  folderArg
} from "./chunk-3WAYHCLL.mjs";
import {
  isObject
} from "./chunk-3KI3ZWQ5.mjs";
import {
  readText,
  stripBom
} from "./chunk-DYUKX4XQ.mjs";
import {
  parseCommandArgs
} from "./chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "./chunk-5XCWF63A.mjs";

// src/flows/commands.ts
import { writeFile } from "node:fs/promises";
import path from "node:path";
async function loadJson(file, label) {
  const text = await readText(file);
  if (text === void 0) throw new UsageError(`${label} file not found: ${file}`);
  try {
    return JSON.parse(stripBom(text));
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new UsageError(
      `${label} file is not valid JSON: ${file} (${why}). On Windows write paths with forward slashes (C:/Users/<you>/a.png) or double backslashes.`
    );
  }
}
async function readInputs(file, pack) {
  return (await readInputsFile(file, pack)).inputs;
}
async function readInputsFile(file, pack) {
  const raw = await loadJson(file, "inputs");
  if (!isObject(raw)) throw new UsageError(`inputs file must contain a JSON object: ${file}`);
  const media = new Set(pack.inputs.filter(isFileInput).map((i) => i.id));
  const out = {};
  const resolve = (k, v) => media.has(k) ? path.resolve(path.dirname(file), v) : v;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") out[k] = resolve(k, v);
    else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v.map((x) => resolve(k, x));
  }
  const unused = Object.entries(raw).filter(([, v]) => v === null).map(([k]) => k);
  return { inputs: out, unused };
}
async function readFacts(file) {
  if (!file) return {};
  return validateFacts(await loadJson(file, "facts"));
}
async function packAt(arg, io, opts = {}) {
  const dir = await folderArg(io, arg);
  const variant = typeof opts.variant === "string" ? opts.variant : void 0;
  const pack = await loadPack(dir, variant, typeof opts.theme === "string" ? opts.theme : void 0);
  if (variant === void 0 && pack.variants.length > 0 && !opts.allVariants) {
    throw new UsageError(
      `pack ${pack.name} has several styles: give --variant <id> (${pack.variants.map((v) => v.id).join(", ")})`
    );
  }
  return pack;
}
async function packsAt(arg, io, variant) {
  const pack = await packAt(arg, io, { variant, allVariants: true });
  if (pack.variant !== void 0 || pack.variants.length === 0) return [pack];
  return Promise.all(pack.variants.map((v) => loadPack(pack.dir, v.id)));
}
function sequenceText(seq) {
  const lines = [`stage ${seq.stage} (${seq.steps.length} steps)`];
  for (const s of seq.steps) {
    const flags = [
      s.saveAs ? `-> ${s.saveAs}` : "",
      s.checkpoint ? `[stop: ${s.checkpoint}]` : "",
      s.quote ? "[quote]" : "",
      s.upload ? "[upload]" : ""
    ];
    lines.push(`${s.id} ${s.tool} ${flags.filter(Boolean).join(" ")}`.trimEnd());
  }
  for (const n of seq.notes) lines.push(`note: ${n}`);
  if (seq.needsFacts.length) lines.push(`record facts: ${seq.needsFacts.join(", ")}`);
  return lines.join("\n");
}
var build = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      stage: { type: "string" },
      inputs: { type: "string" },
      facts: { type: "string" },
      out: { type: "string" },
      mode: { type: "string" },
      variant: { type: "string" },
      theme: { type: "string" }
    },
    1
  );
  const stage = values.stage;
  if (!stage || !STAGES.includes(stage)) {
    throw new UsageError(`--stage must be one of ${STAGES.join(", ")}`);
  }
  const mode = parseMode(values.mode);
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const pack = await packAt(positionals[0], io, { variant: values.variant, theme: values.theme });
  const inputs = await readInputs(path.resolve(io.cwd, values.inputs), pack);
  const facts = await readFacts(typeof values.facts === "string" ? path.resolve(io.cwd, values.facts) : void 0);
  const seq = buildSequence({ pack, inputs, facts, stage, mode });
  if (typeof values.out !== "string") return { exit: 0, result: seq, text: sequenceText(seq) };
  const out = path.resolve(io.cwd, values.out);
  await writeFile(out, `${JSON.stringify(seq, null, 2)}
`);
  const summary = { out, stage, steps: seq.steps.length, needsFacts: seq.needsFacts, notes: seq.notes };
  return { exit: 0, result: summary, text: `wrote ${out}
${sequenceText(seq)}` };
};
var devSequences = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { write: { type: "boolean", default: false }, variant: { type: "string" } },
    1
  );
  const packs = await packsAt(positionals[0], io, values.variant);
  if (values.write === true) {
    const written = (await Promise.all(packs.map(writeSnapshots))).flat();
    return { exit: 0, result: { written }, text: written.map((f) => `wrote ${f}`).join("\n") };
  }
  const problems = (await Promise.all(packs.map(snapshotProblems))).flat();
  return { exit: problems.length ? 1 : 0, result: { problems }, text: problems.join("\n") || "OK" };
};
registerCommand("build", build);
registerCommand("dev sequences", devSequences);

export {
  readInputs,
  readInputsFile,
  readFacts,
  packAt,
  packsAt,
  sequenceText
};
