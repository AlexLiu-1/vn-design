import {
  evaluateStage,
  sequenceProblems
} from "./recipe-output.mjs";
import {
  CALLOUT_KINDS,
  SEQUENCE_FORMAT
} from "./sequence-invariants.mjs";
import {
  spanOf
} from "./util-spans.mjs";
import {
  isFileInput,
  isListInput
} from "./pack-load.mjs";
import {
  isObject
} from "./pack-types.mjs";
import {
  readJson,
  readText
} from "./pack-files.mjs";
import {
  UsageError
} from "./cli-main.mjs";

// src/sequence/facts.ts
var BEAT_SOURCES = ["vn", "vn-auto", "bpm", "interval"];
var isNumberList = (v) => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
var isStringList = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
var positive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
function checkClip(c, at) {
  spanOf(c, at);
  const { id, title } = c;
  if (typeof id !== "string" || id === "" || title !== void 0 && typeof title !== "string") {
    throw new UsageError(`${at} needs id (string), startSec and endSec (numbers, 0 <= startSec < endSec)`);
  }
}
function checkPages(list, where = "facts.pages") {
  if (!Array.isArray(list) || list.length === 0) throw new UsageError(`${where} must be a non-empty list of pages`);
  const seen = /* @__PURE__ */ new Set();
  for (const [i, p] of list.entries()) {
    const at = `${where}[${i}]`;
    const span = spanOf(p, at);
    const v = p;
    if (typeof v.id !== "string" || v.id === "" || typeof v.title !== "string" || v.title.trim() === "" || typeof v.text !== "string") {
      throw new UsageError(`${at} needs id, title and text (strings)`);
    }
    if (seen.has(v.id)) throw new UsageError(`${at}.id: ${v.id} is used twice`);
    seen.add(v.id);
    if (typeof v.durationSec !== "number" || Math.abs(v.durationSec - (span.endSec - span.startSec)) > 0.01) {
      throw new UsageError(`${at}.durationSec must be endSec minus startSec`);
    }
  }
}
function validateFacts(raw) {
  if (!isObject(raw)) throw new UsageError("facts must be a JSON object");
  const bad = (message) => {
    throw new UsageError(message);
  };
  for (const k of ["projectId", "revision"]) {
    if (raw[k] !== void 0 && typeof raw[k] !== "string") bad(`facts.${k} must be a string`);
  }
  const img = raw.image;
  if (img !== void 0 && !(isObject(img) && typeof img.path === "string" && positive(img.width) && positive(img.height))) {
    bad("facts.image needs path (string), width and height (positive numbers)");
  }
  const music = raw.music;
  if (music !== void 0) {
    if (!isObject(music)) bad("facts.music must be an object");
    const m = music;
    if (m.beatsSec !== void 0 && !isNumberList(m.beatsSec)) bad("facts.music.beatsSec must be a list of numbers");
    if (m.beatSource !== void 0 && !BEAT_SOURCES.includes(m.beatSource)) {
      bad(`facts.music.beatSource must be one of ${BEAT_SOURCES.join(", ")}`);
    }
  }
  const source = raw.source;
  if (source !== void 0 && !(isObject(source) && typeof source.path === "string" && source.path !== "" && positive(source.width) && positive(source.height) && positive(source.durationSec))) {
    bad("facts.source needs path (string), width, height and durationSec (positive numbers)");
  }
  if (raw.clip !== void 0) checkClip(raw.clip, "facts.clip");
  if (raw.clips !== void 0) {
    if (!Array.isArray(raw.clips) || raw.clips.length === 0) bad("facts.clips must be a non-empty list of clips");
    for (const [i, c] of raw.clips.entries()) checkClip(c, `facts.clips[${i}]`);
  }
  if (raw.pages !== void 0) checkPages(raw.pages);
  if (raw.callouts !== void 0) {
    if (!isObject(raw.callouts)) bad(`facts.callouts must be an object of lists by kind (${CALLOUT_KINDS.join(", ")})`);
    for (const [kind, list] of Object.entries(raw.callouts)) {
      if (!CALLOUT_KINDS.includes(kind)) {
        bad(`facts.callouts.${kind}: not a kind of callout (${CALLOUT_KINDS.join(", ")})`);
      }
      checkPages(list, `facts.callouts.${kind}`);
    }
  }
  if (raw.narration !== void 0) {
    const n = raw.narration;
    const ok = isObject(n) && positive(n.durationSec) && (n.path === void 0 || typeof n.path === "string");
    if (!ok)
      bad("facts.narration needs durationSec (a positive number) and, when there is a recording, path (a string)");
  }
  const items = raw.items;
  if (items !== void 0) {
    if (!isObject(items)) bad("facts.items must be an object of id lists");
    for (const [k, v] of Object.entries(items)) {
      if (!isStringList(v)) bad(`facts.items.${k} must be a list of strings`);
    }
  }
  return raw;
}

// src/flows/index.ts
function buildSequence(input) {
  const recipe = input.pack.build;
  if (!recipe) throw new UsageError(`pack ${input.pack.name} has no build block`);
  const facts = validateFacts(input.facts);
  for (const declared of input.pack.inputs) {
    const v = input.inputs[declared.id];
    if (v === void 0) continue;
    if (isListInput(declared) && !Array.isArray(v)) throw new UsageError(`inputs.${declared.id}: expected a list`);
    if (!isListInput(declared) && Array.isArray(v)) {
      throw new UsageError(`inputs.${declared.id}: expected one value, got a list`);
    }
  }
  const r = evaluateStage({ pack: input.pack, recipe, inputs: input.inputs, facts, mode: input.mode }, input.stage);
  const seq = {
    format: SEQUENCE_FORMAT,
    pack: input.pack.name,
    packVersion: input.pack.version,
    flow: recipe.name,
    stage: input.stage,
    steps: r.steps,
    needsFacts: r.needsFacts,
    notes: r.notes
  };
  const problems = sequenceProblems(input.stage, r.steps, facts);
  if (problems.length) throw new UsageError(problems.join("; "));
  return seq;
}

// src/flows/snapshot.ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
var SNAPSHOT_STAGES = ["setup", "rough", "style", "export"];
var PACK_PLACEHOLDER = "<pack>";
var snapshotStages = (pack) => [
  ...SNAPSHOT_STAGES,
  ...pack.build?.stages.replace ? ["replace"] : []
];
var exampleDir = (pack) => pack.variant === void 0 ? path.join(pack.dir, "example") : path.join(pack.dir, "example", pack.variant);
var exampleFile = (pack, name) => path.join(exampleDir(pack), name);
var exampleRel = (pack, name) => pack.variant === void 0 ? `example/${name}` : `example/${pack.variant}/${name}`;
async function readExample(pack, name) {
  if (pack.variant !== void 0 && await readText(exampleFile(pack, name)) === void 0) {
    return readJson(path.join(pack.dir, "example", name));
  }
  return readJson(exampleFile(pack, name));
}
var serialize = (seq) => `${JSON.stringify(seq, null, 2)}
`;
async function exampleInputs(pack) {
  const raw = await readExample(pack, "inputs.json");
  const media = new Set(pack.inputs.filter(isFileInput).map((i) => i.id));
  const inputs = {};
  for (const [k, v] of Object.entries(isObject(raw) ? raw : {})) {
    const place = (x) => media.has(k) ? path.posix.normalize(`${PACK_PLACEHOLDER}/${exampleRel(pack, x)}`) : x;
    if (typeof v === "string") inputs[k] = place(v);
    else if (Array.isArray(v)) inputs[k] = v.filter((x) => typeof x === "string").map(place);
  }
  return inputs;
}
function portablePaths(value, dir) {
  const slashed = (s) => s.replace(/\\/g, "/");
  const base = `${slashed(dir).replace(/\/$/, "")}/`;
  const walk = (v) => {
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
async function exampleSequence(pack, inputs, stage) {
  const facts = await readExample(pack, `facts.${stage}.json`);
  const seq = buildSequence({ pack, inputs, facts: isObject(facts) ? facts : {}, stage });
  return portablePaths(seq, pack.dir);
}
async function exampleSequences(pack) {
  const inputs = await exampleInputs(pack);
  const out = {};
  for (const stage of snapshotStages(pack)) out[stage] = await exampleSequence(pack, inputs, stage);
  return out;
}
async function snapshotProblems(pack) {
  const problems = [];
  const inputs = await exampleInputs(pack);
  for (const stage of snapshotStages(pack)) {
    const rel = exampleRel(pack, `sequence.${stage}.json`);
    let seq;
    try {
      seq = await exampleSequence(pack, inputs, stage);
    } catch (e) {
      problems.push(`${rel} cannot be generated: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const current = await readFile(exampleFile(pack, `sequence.${stage}.json`), "utf8").catch(() => void 0);
    if (current === void 0) problems.push(`${rel} is missing`);
    else if (current.replace(/\r\n/g, "\n") !== serialize(seq))
      problems.push(`${rel} differs from what build generates`);
  }
  return problems;
}
async function writeSnapshots(pack) {
  const written = [];
  await mkdir(exampleDir(pack), { recursive: true });
  for (const [stage, seq] of Object.entries(await exampleSequences(pack))) {
    const file = exampleFile(pack, `sequence.${stage}.json`);
    await writeFile(file, serialize(seq));
    written.push(file);
  }
  return written;
}

export {
  validateFacts,
  buildSequence,
  exampleSequences,
  snapshotProblems,
  writeSnapshots
};
