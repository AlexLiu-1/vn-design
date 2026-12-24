import {
  buildSequence,
  exampleSequences,
  snapshotProblems,
  validateFacts,
  writeSnapshots
} from "./sequence-facts.mjs";
import {
  SEQUENCE_FORMAT,
  STAGES,
  parseMode
} from "./sequence-invariants.mjs";
import {
  isFileInput,
  loadPack
} from "./pack-load.mjs";
import {
  themeArg
} from "./palette-map.mjs";
import {
  folderArg
} from "./cli-files.mjs";
import {
  isObject
} from "./pack-types.mjs";
import {
  readText,
  stripBom
} from "./pack-files.mjs";
import {
  parseCommandArgs
} from "./cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "./cli-main.mjs";

// src/flows/commands.ts
import { writeFile } from "node:fs/promises";
import path from "node:path";

// src/flows/showreel.ts
var round6 = (n) => Math.round(n * 1e6) / 1e6;
var PACK = "<pack>/";
var LEFT_OUT = /* @__PURE__ */ new Set(["create_project", "preview_frames", "export_project"]);
function shifted(args, dt) {
  const out = structuredClone(args);
  if (typeof out.atSec === "number") out.atSec = round6(out.atSec + dt);
  for (const key of ["overlays", "keyframes"]) {
    const list = out[key];
    if (Array.isArray(list)) {
      for (const entry of list) {
        if (isObject(entry) && typeof entry.atSec === "number") entry.atSec = round6(entry.atSec + dt);
      }
    }
  }
  if (Array.isArray(out.remove)) out.remove = out.remove.map((t) => typeof t === "number" ? round6(t + dt) : t);
  return out;
}
function renamed(value, scene, dir, cards = /* @__PURE__ */ new Map()) {
  if (typeof value === "string") {
    return value.startsWith(PACK) ? `${dir.replace(/\\/g, "/").replace(/\/$/, "")}/${value.slice(PACK.length)}` : value;
  }
  if (Array.isArray(value)) return value.map((v) => renamed(v, scene, dir, cards));
  if (!isObject(value)) return value;
  const out = {};
  const offset = typeof value.$ref === "string" ? cards.get(value.$ref) : void 0;
  for (const [k, v] of Object.entries(value)) {
    if (k === "$ref" && typeof v === "string" && v !== "project")
      out[k] = offset === void 0 ? `${scene}:${v}` : "pages";
    else if (k === "index" && offset !== void 0) out[k] = offset + (typeof v === "number" ? v : 0);
    else out[k] = renamed(v, scene, dir, cards);
  }
  if (offset !== void 0 && !("index" in out)) out.index = offset;
  return out;
}
async function buildShowreel(opts) {
  if (opts.packs.length === 0) throw new UsageError("showreel: give at least one variant");
  const stages = opts.stages ?? ["rough", "style"];
  const cards = [];
  const scenes = [];
  const body = [];
  let start = 0;
  const names = opts.packs.map((p) => p.variant ?? p.name);
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== void 0) throw new UsageError(`showreel: ${twice} is listed twice`);
  for (const pack of opts.packs) {
    const variant = pack.variant ?? pack.name;
    const cardNames = /* @__PURE__ */ new Map();
    const sequences = await exampleSequences(pack);
    let length = 0;
    for (const stage of stages) {
      const seq = sequences[stage];
      if (!seq) continue;
      for (const step of seq.steps) {
        if (LEFT_OUT.has(step.tool)) continue;
        if (step.tool === "add_clips") {
          if (step.saveAs !== null) cardNames.set(step.saveAs, cards.length);
          const list = Array.isArray(step.args.clips) ? step.args.clips : [];
          for (const card of list) {
            const seconds = isObject(card) ? card.durationSec : void 0;
            if (typeof seconds !== "number") {
              throw new UsageError(
                `showreel: ${variant} has a main-track clip without durationSec: only cards of a length fit a reel`
              );
            }
            length += seconds;
            cards.push(renamed(card, variant, pack.dir, cardNames));
          }
          continue;
        }
        body.push({
          ...step,
          scene: variant,
          args: renamed(shifted(step.args, start), variant, pack.dir, cardNames),
          saveAs: step.saveAs === null ? null : `${variant}:${step.saveAs}`,
          targets: renamed(step.targets, variant, pack.dir, cardNames)
        });
      }
    }
    length = round6(length);
    if (length <= 0) {
      throw new UsageError(`showreel: ${variant} has no main-track card with a length, so it has no place in a reel`);
    }
    scenes.push({ variant, startSec: round6(start), lengthSec: length });
    start = round6(start + length);
  }
  const first = opts.packs[0];
  const make = (tool, args, saveAs, revision) => ({
    id: "",
    tool,
    args,
    saveAs,
    targets: [],
    rebase: "bound",
    checkpoint: null,
    quote: false,
    upload: false,
    revision
  });
  const steps = [
    make("create_project", { title: opts.title, aspectRatio: opts.aspect ?? "16:9" }, "project", false),
    ...cards.length ? [make("add_clips", { projectId: { $ref: "project" }, clips: cards }, "pages", true)] : [],
    ...body
  ].map((s, i) => ({ ...s, id: `s${String(i + 1).padStart(2, "0")}` }));
  return {
    format: SEQUENCE_FORMAT,
    pack: first.name,
    packVersion: first.version,
    flow: "showreel",
    stage: "rough",
    steps,
    needsFacts: [],
    notes: [
      `showreel of ${scenes.map((s) => s.variant).join(", ")}: ${round6(start)} s in one project`,
      "The previews and the export are not in the reel: look at the result with preview_frames, then export once.",
      "Run one VN call at a time, in order: an overlay added in parallel with other edits can be refused (editor_busy)."
    ],
    scenes,
    totalSec: round6(start)
  };
}

// src/flows/commands.ts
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
async function packsAt(arg, io, variant, theme) {
  const pack = await packAt(arg, io, { variant, theme, allVariants: true });
  if (pack.variant !== void 0 || pack.variants.length === 0) return [pack];
  return Promise.all(pack.variants.map((v) => loadPack(pack.dir, v.id, theme)));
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
      theme: { type: "string" },
      palette: { type: "string" }
    },
    1
  );
  const stage = values.stage;
  if (!stage || !STAGES.includes(stage)) {
    throw new UsageError(`--stage must be one of ${STAGES.join(", ")}`);
  }
  const mode = parseMode(values.mode);
  if (typeof values.inputs !== "string") throw new UsageError("--inputs <file> is required");
  const pack = await packAt(positionals[0], io, { variant: values.variant, theme: themeArg(values) });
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
function showreelText(reel) {
  const lines = [`showreel (${reel.steps.length} steps, ${reel.totalSec} s)`];
  for (const s of reel.scenes) lines.push(`${s.startSec} s  ${s.variant} (${s.lengthSec} s)`);
  for (const n of reel.notes) lines.push(`note: ${n}`);
  return lines.join("\n");
}
var showreel = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    {
      variants: { type: "string" },
      title: { type: "string" },
      aspect: { type: "string" },
      stages: { type: "string" },
      out: { type: "string" },
      theme: { type: "string" },
      palette: { type: "string" }
    },
    1
  );
  const dir = positionals[0];
  const theme = themeArg(values);
  const whole = await packAt(dir, io, { allVariants: true, theme });
  const wanted = typeof values.variants === "string" ? values.variants.split(",").map((v) => v.trim()).filter((v) => v !== "") : whole.variants.map((v) => v.id);
  if (whole.variants.length === 0)
    throw new UsageError(`pack ${whole.name} has no variants: a showreel plays variants`);
  const unknown = wanted.filter((v) => !whole.variants.some((x) => x.id === v));
  if (unknown.length)
    throw new UsageError(
      `unknown variant ${unknown.join(", ")} (the pack has ${whole.variants.map((v) => v.id).join(", ")})`
    );
  const stages = typeof values.stages === "string" ? values.stages.split(",").map((s) => s.trim()) : ["rough", "style"];
  for (const s of stages) {
    if (!STAGES.includes(s))
      throw new UsageError(`--stages: ${s} is not one of ${STAGES.join(", ")}`);
  }
  const packs = await Promise.all(wanted.map((v) => loadPack(whole.dir, v, theme)));
  const reel = await buildShowreel({
    packs,
    title: typeof values.title === "string" ? values.title : `${whole.name} showreel`,
    aspect: typeof values.aspect === "string" ? values.aspect : void 0,
    stages
  });
  if (typeof values.out !== "string") return { exit: 0, result: reel, text: showreelText(reel) };
  const out = path.resolve(io.cwd, values.out);
  await writeFile(out, `${JSON.stringify(reel, null, 2)}
`);
  return {
    exit: 0,
    result: { out, scenes: reel.scenes, totalSec: reel.totalSec, steps: reel.steps.length },
    text: `wrote ${out}
${showreelText(reel)}`
  };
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
registerCommand("showreel", showreel);

export {
  readInputs,
  readInputsFile,
  readFacts,
  packAt,
  packsAt,
  sequenceText
};
