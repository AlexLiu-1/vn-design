import {
  TOKEN_GROUPS
} from "../chunks/chunk-XU273MVU.mjs";
import "../chunks/chunk-5J6Q6VRB.mjs";
import {
  parseSrt,
  transcriptStats
} from "../chunks/chunk-EUMJ5SXJ.mjs";
import {
  COMMA,
  charSet
} from "../chunks/chunk-KP6Z76ED.mjs";
import {
  contactSheet,
  regionAverage,
  samplePixel,
  toHex
} from "../chunks/chunk-KKB5HCUM.mjs";
import "../chunks/chunk-TYOALUQW.mjs";
import "../chunks/chunk-5SB5JUZ4.mjs";
import {
  round3
} from "../chunks/chunk-NEIM264E.mjs";
import {
  isObject
} from "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  isDir,
  readJson,
  readText,
  writeFileEnsured
} from "../chunks/chunk-DYUKX4XQ.mjs";
import "../chunks/chunk-7AK6HYRQ.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/analyze/commands.ts
import { readdir } from "node:fs/promises";
import path2 from "node:path";

// src/analyze/draft.ts
import path from "node:path";
var SOURCE_RIGHTS = "Third-party creator's work. Reference only: do not publish its picture, voice, text, handle or series name.";
function isEmptyJson(v) {
  if (Array.isArray(v)) return v.every(isEmptyJson);
  if (isObject(v)) return Object.values(v).every(isEmptyJson);
  return v === null || v === void 0 || v === "";
}
async function hasContent(file, rel) {
  const text = await readText(file);
  if (text === void 0 || text.trim() === "") return false;
  if (rel.endsWith(".md")) return true;
  const json = await readJson(file);
  if (json === void 0) return true;
  return !isEmptyJson(json);
}
function tokensOf(m) {
  const out = {};
  for (const t of m.tokens) {
    const [group = "", ...rest] = t.path.split(".");
    const leaf = { [group === "fonts" ? "family" : "value"]: t.value, source: t.source, from: t.from };
    if (group === "aspect") {
      out.aspect = leaf;
      continue;
    }
    const named = out[group] ?? {};
    named[rest.join("_")] = leaf;
    out[group] = named;
  }
  return out;
}
function cardSkeleton(pack, m) {
  const s = m.source;
  const lines = m.tokens.map((t) => `- ${t.path}: ${t.value} [${t.source}] (${t.from})`);
  return [
    `# Style card: ${pack}`,
    "",
    "Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].",
    `Measured on one reference video: ${s.width}x${s.height}, ${s.fps} fps, ${s.durationSec} s.`,
    "The data files hold the values; this card gives the reasons. Fill in each section.",
    "",
    "## 0. When to use",
    "",
    "- Fits: (fill in)",
    "- Needs: (fill in)",
    "- Does not fit: (fill in)",
    "- In one line: (fill in)",
    "",
    "## 1. Design tokens",
    "",
    "Fill in with the reasons for each choice.",
    "",
    ...lines.length ? lines : ["- (no tokens measured yet)"],
    "",
    "## 2. Media and inputs",
    "",
    "(fill in)",
    "",
    "## 3. How to make it in VN",
    "",
    "See feasibility.json.",
    "",
    "## 4. Do not copy",
    "",
    "The reference is a third-party work. Keep measurements and descriptions only.",
    ""
  ].join("\n");
}
async function writeDraft(packDir, m, opts) {
  const manifest = await readJson(path.join(packDir, "manifest.json"));
  const pack = isObject(manifest) && typeof manifest.pack === "string" ? manifest.pack : path.basename(packDir);
  const files = {
    "tokens/tokens.json": `${JSON.stringify(tokensOf(m), null, 2)}
`,
    "unrecovered.json": `${JSON.stringify({ items: m.unknown.map((u) => ({ question: u.question, how_to_confirm: u.howToConfirm })) }, null, 2)}
`,
    "style-card.md": cardSkeleton(pack, m)
  };
  const written = [];
  const skipped = [];
  const sourceFile = path.join(packDir, "source", "source.json");
  const existing = await readJson(sourceFile);
  const record = isObject(existing) ? existing : {};
  await writeFileEnsured(
    sourceFile,
    `${JSON.stringify(
      {
        ...record,
        original_file: m.source.file,
        vn_inbox_copy: record.vn_inbox_copy ?? null,
        language: record.language ?? "en",
        rights: record.rights ?? SOURCE_RIGHTS
      },
      null,
      2
    )}
`
  );
  written.push("source/source.json");
  for (const [rel, text] of Object.entries(files)) {
    const file = path.join(packDir, ...rel.split("/"));
    if (!opts.force && await hasContent(file, rel)) {
      skipped.push(rel);
      continue;
    }
    await writeFileEnsured(file, text);
    written.push(rel);
  }
  return { written, skipped };
}

// src/analyze/measurements.ts
var MEASUREMENTS_FORMAT = "vn-design.measurements/1";
var MEASURED_SOURCES = ["measured", "seen", "inferred", "chosen"];
var isText = (v) => typeof v === "string" && v.trim() !== "";
var isPositive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
var HOLDS_PATH = /([A-Za-z]:[\\/]|\/Users\/|\/home\/)/;
function checkToken(t, i) {
  const at = `measurements.tokens[${i}]`;
  if (!isObject(t)) return [`${at}: must be an object`];
  const out = [];
  if (!isText(t.path)) out.push(`${at}.path: required`);
  else {
    const [group = "", ...rest] = t.path.split(".");
    if (!TOKEN_GROUPS.includes(group)) out.push(`${at}.path: unknown group ${group}`);
    else if (group !== "aspect" && rest.length === 0) {
      out.push(`${at}.path: needs a name after the group, like ${group}.accent`);
    }
  }
  if (!(typeof t.value === "number" || isText(t.value))) out.push(`${at}.value: must be text or a number`);
  if (!MEASURED_SOURCES.includes(t.source)) {
    out.push(`${at}.source: must be one of ${MEASURED_SOURCES.join(", ")}`);
  }
  if (!isText(t.from)) out.push(`${at}.from: required`);
  else if (HOLDS_PATH.test(t.from)) out.push(`${at}.from: must not hold a file path`);
  return out;
}
function checkMeasurements(json) {
  if (!isObject(json)) return ["the file must contain a JSON object"];
  const out = [];
  if (json.format !== MEASUREMENTS_FORMAT) out.push(`format must be ${MEASUREMENTS_FORMAT}`);
  const s = json.source;
  if (!isObject(s)) out.push("measurements.source: required");
  else {
    if (!isText(s.file)) out.push("measurements.source.file: required");
    else if (/[\\/]/.test(s.file)) out.push("measurements.source.file: must be a file name, not a path");
    for (const k of ["durationSec", "width", "height", "fps"]) {
      if (!isPositive(s[k])) out.push(`measurements.source.${k}: must be a positive number`);
    }
  }
  if (!Array.isArray(json.tokens)) out.push("measurements.tokens: must be a list");
  else for (const [i, t] of json.tokens.entries()) out.push(...checkToken(t, i));
  const unknown = json.unknown ?? [];
  if (!Array.isArray(unknown)) out.push("measurements.unknown: must be a list");
  else {
    unknown.forEach((u, i) => {
      if (!isObject(u) || !isText(u.question) || !isText(u.howToConfirm)) {
        out.push(`measurements.unknown[${i}]: needs question and howToConfirm`);
      }
    });
  }
  return out;
}

// src/analyze/timing.ts
var END = charSet(12290, 65311, 65281, "?", "!");
var isWord = (ch) => /[A-Za-z0-9]/.test(ch) || ch.codePointAt(0) >= 19968 && ch.codePointAt(0) <= 40959;
var SEAM = 0.3;
var WINDOW = 2;
var charWeight = (ch) => (isWord(ch) ? 1 : 0) + (COMMA.has(ch) ? 1 : 0) + (END.has(ch) ? 2 : 0);
var weight = (s) => [...s].reduce((n, ch) => n + charWeight(ch), 0);
function commaFractions(s) {
  const total = Math.max(weight(s), 1);
  const out = [];
  let acc = 0;
  for (const ch of s) {
    acc += charWeight(ch);
    if (COMMA.has(ch)) out.push(acc / total);
  }
  return out;
}
var squash = (s) => [...s.toLowerCase()].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).join("");
function chunkSpans(sentences, chunks, voEnd) {
  const bad = (why) => ({ why });
  for (const [k, c] of chunks.entries()) {
    const n = k + 1;
    if (!(c.endSec > c.startSec)) return bad(`chunk ${n} ends before it starts`);
    if (k > 0 && c.endSec <= chunks[k - 1].endSec) return bad(`chunk ${n} does not end after chunk ${k}`);
    if (k < chunks.length - 1 && c.endSec >= voEnd) return bad(`chunk ${n} ends after the voice (${voEnd} s)`);
  }
  const spans = [];
  let i = 0;
  let acc = "";
  let got = "";
  let first = 0;
  let spanStart = chunks[0].startSec;
  for (const [k, c] of chunks.entries()) {
    acc += squash(c.text);
    while (i < sentences.length && got.length < acc.length) {
      got += squash(sentences[i]);
      i += 1;
    }
    if (acc !== "" && got === acc) {
      spans.push({ first, last: i - 1, startSec: spanStart, endSec: c.endSec });
      first = i;
      acc = "";
      got = "";
      spanStart = chunks[k + 1]?.startSec ?? 0;
    } else if (!(got.length > acc.length && got.startsWith(acc))) {
      return bad(`chunk ${k + 1} does not match the narration`);
    }
  }
  if (acc !== "") return bad("the last chunk ends in the middle of a sentence");
  if (i !== sentences.length) return bad(`the chunks cover ${i} of ${sentences.length} sentences`);
  return { spans };
}
function assign(input, spans, sil) {
  const { sentences, voEnd } = input;
  const window = input.window ?? WINDOW;
  const used = /* @__PURE__ */ new Set();
  const bounds = [];
  const exact = /* @__PURE__ */ new Set();
  const w = sentences.map(weight);
  let last = 0;
  for (const [si, span] of spans.entries()) {
    const isLast = si === spans.length - 1;
    const spanEnd = isLast ? voEnd : span.endSec;
    const innerLimit = isLast ? spanEnd : spanEnd - SEAM;
    last = Math.max(last, span.startSec);
    for (let i = span.first; i < span.last; i++) {
      const rest = w.slice(i, span.last + 1).reduce((a, b) => a + b, 0);
      const share = rest > 0 ? w[i] / rest : 1 / (span.last - i + 1);
      const e = last + (spanEnd - last) * share;
      let best = -1;
      let cost = Number.POSITIVE_INFINITY;
      for (const [j, [a, b]] of sil.entries()) {
        const mid = (a + b) / 2;
        if (used.has(j) || a <= last || b >= innerLimit || Math.abs(mid - e) > window) continue;
        const c = Math.abs(mid - e) - 0.6 * Math.min(b - a, 1);
        if (c < cost) {
          best = j;
          cost = c;
        }
      }
      if (best < 0) {
        bounds.push([e, e]);
        last = e;
      } else {
        used.add(best);
        bounds.push(sil[best]);
        last = sil[best][1];
      }
    }
    if (!isLast) {
      let seam = -1;
      let near = Number.POSITIVE_INFINITY;
      for (const [j, [a, b]] of sil.entries()) {
        const d = Math.abs((a + b) / 2 - span.endSec);
        if (!used.has(j) && a - SEAM <= span.endSec && span.endSec <= b + SEAM && d < near) {
          seam = j;
          near = d;
        }
      }
      if (seam >= 0) {
        used.add(seam);
        bounds.push(sil[seam]);
        last = sil[seam][1];
      } else {
        bounds.push([span.endSec, span.endSec]);
        last = span.endSec;
      }
      exact.add(bounds.length - 1);
    }
  }
  const out = [];
  const unmatched = [];
  for (const [i, text] of sentences.entries()) {
    const startSec = i === 0 ? 0 : bounds[i - 1][1];
    const endSec = i === sentences.length - 1 ? voEnd : bounds[i][0];
    if (i < sentences.length - 1 && !exact.has(i) && bounds[i][0] === bounds[i][1]) {
      unmatched.push(`sentence boundary after #${i + 1} (estimated)`);
    }
    const inside = sil.flatMap(([a, b], k) => !used.has(k) && a > startSec + 0.05 && b < endSec - 0.05 ? [k] : []);
    const pauses = [];
    for (const f of commaFractions(text)) {
      const e = startSec + (endSec - startSec) * f;
      const free = inside.filter((k2) => !used.has(k2));
      if (free.length === 0) {
        unmatched.push(`comma in #${i + 1} (estimated)`);
        continue;
      }
      const dist = (k2) => Math.abs((sil[k2][0] + sil[k2][1]) / 2 - e);
      const k = free.reduce((x, y) => dist(y) < dist(x) ? y : x);
      if (dist(k) > 1.2) {
        unmatched.push(`comma in #${i + 1} (estimated)`);
        continue;
      }
      used.add(k);
      pauses.push([round3(sil[k][0]), round3(sil[k][1])]);
    }
    pauses.sort((a, b) => a[0] - b[0]);
    out.push({ text, startSec: round3(startSec), endSec: round3(endSec), pauses });
  }
  return { voEnd, sentences: out, unmatched };
}
var orderly = (t) => t.sentences.every(
  (s, i) => s.endSec > s.startSec && (i === 0 || s.startSec >= t.sentences[i - 1].startSec)
);
function sentenceTimes(input) {
  const { sentences } = input;
  const sil = input.silences.map((s) => [s.startSec, s.endSec]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).filter(([a, b]) => a > 0.05 && b < input.voEnd - 0.05);
  const whole = [{ first: 0, last: sentences.length - 1, startSec: 0, endSec: input.voEnd }];
  const warnings = [];
  if (input.chunks && input.chunks.length > 0) {
    const { spans, why } = chunkSpans(sentences, input.chunks, input.voEnd);
    if (spans) {
      const t = assign(input, spans, sil);
      if (orderly(t)) return { ...t, warnings, chunksUsed: true };
      warnings.push("chunks ignored: the chunk times do not fit the silences");
    } else {
      warnings.push(`chunks ignored: ${why}`);
    }
  }
  return { ...assign(input, whole, sil), warnings, chunksUsed: false };
}
var fail = (what, why) => {
  throw new UsageError(`${what}: ${why}`);
};
function parseNarration(raw) {
  const list2 = Array.isArray(raw) ? raw : isObject(raw) ? raw.narration : void 0;
  if (!Array.isArray(list2) || list2.length === 0 || !list2.every((s) => typeof s === "string" && s.trim() !== "")) {
    return fail("narration", 'must be a list of sentences, or a storyboard with a "narration" list');
  }
  return list2;
}
var finite = (v) => typeof v === "number" && Number.isFinite(v);
function parseSilences(raw) {
  const list2 = Array.isArray(raw) ? raw : isObject(raw) ? raw.silence : void 0;
  if (!Array.isArray(list2)) return fail("silences", "must be a list, or an analyze_audio result with a silence list");
  return list2.map((s, i) => {
    const pair = Array.isArray(s) ? s : isObject(s) ? [s.startSec, s.endSec] : [];
    if (!finite(pair[0]) || !finite(pair[1])) return fail("silences", `item ${i + 1} needs startSec and endSec`);
    return { startSec: pair[0], endSec: pair[1] };
  });
}
function parseChunks(raw) {
  const list2 = Array.isArray(raw) ? raw : isObject(raw) ? raw.captions : void 0;
  if (!Array.isArray(list2)) return fail("chunks", "must be a list, or a get_project captions result");
  const items = list2.filter(isObject);
  const voiced = items.filter((c) => c.voiced === true);
  const kept = voiced.length > 0 ? voiced : items;
  if (kept.length === 0) return fail("chunks", "no voiced captions");
  return kept.map((c, i) => {
    const startSec = c.startSec ?? c.start;
    const endSec = c.endSec ?? c.end;
    if (typeof c.text !== "string" || !finite(startSec) || !finite(endSec) || endSec <= startSec) {
      return fail("chunks", `item ${i + 1} needs text, and a start before its end`);
    }
    return { text: c.text, startSec, endSec };
  });
}
function defaultVoEnd(silences, chunks) {
  const end = chunks?.[chunks.length - 1]?.endSec;
  if (end === void 0) return void 0;
  const trailing = silences.filter((s) => s.endSec >= end - 0.5 && s.startSec < end).sort((a, b) => b.startSec - a.startSec)[0];
  return trailing ? trailing.startSec : end;
}

// src/analyze/commands.ts
var transcript = async (args, io) => {
  const { positionals } = parseCommandArgs(args, {}, 1);
  const file = path2.resolve(io.cwd, positionals[0]);
  const text = await readText(file);
  if (text === void 0) throw new UsageError(`SRT file not found: ${file}`);
  const { cues, skipped } = parseSrt(text);
  const stats = transcriptStats(cues, skipped);
  const lines = [
    `${stats.cues} cues over ${stats.durationSec} s (${stats.skipped} skipped), ${stats.sentences} sentences`,
    `cue length: average ${stats.avgCueSec} s, longest ${stats.longestCueSec} s`,
    `words per minute: ${stats.unitsPerMinute.join(", ") || "none"}`
  ];
  return { exit: 0, result: { stats }, text: lines.join("\n") };
};
function numbers(flag, value, count) {
  const parts = value.split(",").map((p) => p.trim());
  const nums = parts.map(Number);
  if (parts.length !== count || nums.some((n, i) => parts[i] === "" || !Number.isInteger(n))) {
    const shape = count === 2 ? "x,y" : "x,y,width,height";
    throw new UsageError(`--${flag} must look like ${shape} (whole numbers): ${value}`);
  }
  return nums;
}
var list = (v) => Array.isArray(v) ? v.map(String) : [];
var colors = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { at: { type: "string", multiple: true }, region: { type: "string", multiple: true } },
    1
  );
  const file = path2.resolve(io.cwd, positionals[0]);
  const points = list(values.at).map((v) => numbers("at", v, 2));
  const regions = list(values.region).map((v) => numbers("region", v, 4));
  if (points.length + regions.length === 0) throw new UsageError("give at least one --at or --region");
  const out = [];
  for (const p of points) out.push({ at: p, hex: toHex(await samplePixel(file, p[0], p[1], io)) });
  for (const r of regions) {
    const [x, y, width, height] = r;
    out.push({ region: r, hex: toHex(await regionAverage(file, { x, y, width, height }, io)) });
  }
  const text = out.map((o) => `${JSON.stringify(o.at ?? o.region)}: ${o.hex}`).join("\n");
  return { exit: 0, result: { colors: out }, text };
};
var draft = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { measurements: { type: "string" }, force: { type: "boolean" } },
    1
  );
  const dir = path2.resolve(io.cwd, positionals[0]);
  if (!await isDir(dir)) throw new UsageError(`not a folder: ${dir}`);
  if (typeof values.measurements !== "string")
    throw new UsageError("give --measurements <file> (vn-design.measurements/1)");
  const file = path2.resolve(io.cwd, values.measurements);
  if (await readText(file) === void 0) throw new UsageError(`measurements file not found: ${file}`);
  const raw = await readJson(file);
  const problems = checkMeasurements(raw);
  if (problems.length) throw new UsageError(`${file} is not valid: ${problems.join("; ")}`);
  const r = await writeDraft(
    dir,
    { ...raw, unknown: raw.unknown ?? [] },
    { force: values.force === true }
  );
  const lines = [
    ...r.written.map((f) => `wrote ${f}`),
    ...r.skipped.map((f) => `kept ${f} (it has content; use --force to replace it)`)
  ];
  return { exit: 0, result: r, text: lines.join("\n") };
};
var MAX_SHEET_FRAMES = 36;
var PICTURE = /\.(png|jpe?g)$/i;
var positiveInt = (values, flag, fallback) => numberFlag(values, flag, { positive: true, integer: true }) ?? fallback;
async function pictures(dir, skip = []) {
  const names = (await readdir(dir).catch(() => [])).filter((n) => PICTURE.test(n) && !skip.includes(n));
  return names.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).map((n) => path2.join(dir, n));
}
async function makeSheet(files, out, columns, tileWidth, io) {
  if (files.length > MAX_SHEET_FRAMES)
    throw new UsageError(`a sheet holds at most ${MAX_SHEET_FRAMES} frames, got ${files.length}`);
  await contactSheet(files, out, { columns, tileWidth }, io);
  return { out, frames: files.length, columns, tileWidth };
}
var sheet = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { out: { type: "string" }, columns: { type: "string" }, "tile-width": { type: "string" } },
    1
  );
  if (typeof values.out !== "string") throw new UsageError("give --out <file.png>");
  const dir = path2.resolve(io.cwd, positionals[0]);
  const files = await pictures(dir);
  if (files.length === 0) throw new UsageError(`no pictures (png, jpg) in ${dir}`);
  const r = await makeSheet(
    files,
    path2.resolve(io.cwd, values.out),
    positiveInt(values, "columns", 4),
    positiveInt(values, "tile-width", 320),
    io
  );
  return { exit: 0, result: r, text: `wrote ${r.out} (${r.frames} frames)` };
};
var board = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { columns: { type: "string" } }, 1);
  const dir = path2.join(path2.resolve(io.cwd, positionals[0]), "00-style-board");
  const files = await pictures(dir, ["board.png"]);
  if (files.length === 0)
    throw new UsageError(`no pictures (png, jpg) in ${dir}: put the style board frames in 00-style-board`);
  const r = await makeSheet(files, path2.join(dir, "board.png"), positiveInt(values, "columns", 4), 320, io);
  return { exit: 0, result: r, text: `wrote ${r.out} (${r.frames} frames)` };
};
async function jsonFile(io, flag, value) {
  if (typeof value !== "string") throw new UsageError(`give --${flag} <file>`);
  const file = path2.resolve(io.cwd, value);
  if (await readText(file) === void 0) throw new UsageError(`--${flag} file not found: ${file}`);
  const raw = await readJson(file);
  if (raw === void 0) throw new UsageError(`--${flag} file is not valid JSON: ${file}`);
  return raw;
}
var timing = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      narration: { type: "string" },
      silences: { type: "string" },
      chunks: { type: "string" },
      "vo-end": { type: "string" },
      out: { type: "string" }
    },
    0
  );
  const sentences = parseNarration(await jsonFile(io, "narration", values.narration));
  const silences = parseSilences(await jsonFile(io, "silences", values.silences));
  const chunks = values.chunks === void 0 ? void 0 : parseChunks(await jsonFile(io, "chunks", values.chunks));
  const given = values["vo-end"];
  const voEnd = given === void 0 ? defaultVoEnd(silences, chunks) : Number(given);
  if (voEnd === void 0) {
    throw new UsageError("give --vo-end <seconds>: the end of the voice cannot be told without the chunks");
  }
  if (!Number.isFinite(voEnd) || voEnd <= 0) throw new UsageError("--vo-end must be a number of seconds");
  const result = sentenceTimes({ sentences, silences, chunks, voEnd });
  let wrote;
  if (typeof values.out === "string") {
    wrote = path2.resolve(io.cwd, values.out);
    const file = {
      method: "measured",
      vo_end: result.voEnd,
      sentences: result.sentences.map((t) => ({ text: t.text, start: t.startSec, end: t.endSec, pauses: t.pauses })),
      unmatched: result.unmatched
    };
    await writeFileEnsured(wrote, `${JSON.stringify(file, null, 1)}
`);
  }
  const lines = [
    ...result.sentences.map((t, i) => `${i + 1}  ${t.startSec.toFixed(2)}-${t.endSec.toFixed(2)}  ${t.text}`),
    ...result.warnings.map((w) => `warning: ${w}`),
    ...result.unmatched.map((u) => `estimated: ${u}`),
    ...wrote ? [`wrote ${wrote}`] : []
  ];
  return { exit: 0, result: { timing: result, ...wrote ? { wrote } : {} }, text: lines.join("\n") };
};
registerCommand("analyze transcript", transcript);
registerCommand("analyze colors", colors);
registerCommand("analyze draft", draft);
registerCommand("analyze sheet", sheet);
registerCommand("analyze board", board);
registerCommand("analyze timing", timing);
