import {
  spanOf,
  startsOf
} from "../chunks/chunk-PH2VDFGY.mjs";
import {
  SENTENCE_END,
  formatSrt,
  parseSrt
} from "../chunks/chunk-EUMJ5SXJ.mjs";
import {
  readJsonInput,
  writeOut
} from "../chunks/chunk-3WAYHCLL.mjs";
import {
  CLOSERS,
  charSet
} from "../chunks/chunk-KP6Z76ED.mjs";
import {
  round3
} from "../chunks/chunk-NEIM264E.mjs";
import {
  isObject
} from "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  readText
} from "../chunks/chunk-DYUKX4XQ.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/slice/commands.ts
import path from "node:path";

// src/analyze/sentences.ts
var END_MARKS = /* @__PURE__ */ new Set([...SENTENCE_END, ...charSet(8230)]);
function endsSentence(text) {
  let i = text.trimEnd().length - 1;
  while (i >= 0 && CLOSERS.has(text.charAt(i))) i--;
  return i >= 0 && END_MARKS.has(text.charAt(i));
}
function splitSentences(cues, opts = {}) {
  const gapSec = opts.gapSec ?? 0.8;
  if (cues.some((c, i) => i > 0 && c.startSec < cues[i - 1].startSec)) {
    cues = [...cues].sort((a, b) => a.startSec - b.startSec);
  }
  const out = [];
  let open = [];
  const close = () => {
    const first = open[0];
    const last = open[open.length - 1];
    out.push({
      startSec: first.startSec,
      endSec: open.reduce((m, c) => Math.max(m, c.endSec), 0),
      text: open.map((c) => c.text.trim()).join(" "),
      firstCue: first.index,
      lastCue: last.index
    });
    open = [];
  };
  cues.forEach((c, i) => {
    open.push(c);
    const next = cues[i + 1];
    if (next === void 0 || endsSentence(c.text) || next.startSec - c.endSec >= gapSec) close();
  });
  return out;
}

// src/slice/candidates.ts
var MAX_TEXT = 600;
var KEEP = 300;
var shorten = (text) => text.length <= MAX_TEXT ? text : `${text.slice(0, KEEP)} \u2026 ${text.slice(text.length - KEEP)}`;
function spread(n, count) {
  if (count >= n) return Array.from({ length: n }, (_, i) => i);
  if (count < 2) return [0];
  const picked = /* @__PURE__ */ new Set();
  for (let k = 0; k < count; k++) picked.add(Math.round(k * (n - 1) / (count - 1)));
  return [...picked].sort((a, b) => a - b);
}
function candidates(sentences, opts) {
  const { minSec, maxSec } = opts;
  const limit = opts.limit ?? 200;
  const runs = [];
  let shortest = 0;
  let longest = -1;
  for (let i = 0; i < sentences.length; i++) {
    const start = sentences[i].startSec;
    const dur = (j) => sentences[j].endSec - start;
    shortest = Math.max(shortest, i);
    while (shortest < sentences.length && dur(shortest) < minSec - 1e-9) shortest++;
    longest = Math.max(longest, i - 1);
    while (longest + 1 < sentences.length && dur(longest + 1) <= maxSec + 1e-9) longest++;
    if (shortest > longest) continue;
    runs.push([i, shortest]);
    if (longest !== shortest) runs.push([i, longest]);
  }
  const chosen = spread(runs.length, limit).map((k) => runs[k]);
  return chosen.map(([i, j], k) => {
    const first = sentences[i];
    const last = sentences[j];
    return {
      id: `c${k + 1}`,
      startSec: first.startSec,
      endSec: last.endSec,
      durationSec: round3(last.endSec - first.startSec),
      text: shorten(
        sentences.slice(i, j + 1).map((s) => s.text).join(" ")
      )
    };
  });
}

// src/slice/captions.ts
function clipCaptions(cues, startSec, endSec, opts = {}) {
  const minCueSec = opts.minCueSec ?? 0.3;
  const out = [];
  for (const c of cues) {
    const from = Math.max(c.startSec, startSec);
    const to = Math.min(c.endSec, endSec);
    if (to - from < minCueSec - 1e-9) continue;
    out.push({
      index: out.length + 1,
      startSec: round3(from - startSec),
      endSec: round3(to - startSec),
      text: c.text
    });
  }
  return out;
}

// src/slice/check.ts
var near = (value, edges, tol) => edges.some((e) => Math.abs(e - value) <= tol + 1e-9);
var round = (n) => Math.round(n * 100) / 100;
function checkSelection(clips, sentences, opts) {
  const tol = opts.toleranceSec ?? 0.25;
  const starts = sentences.map((s) => s.startSec);
  const ends = sentences.map((s) => s.endSec);
  const out = [];
  const add = (rule, clip, message) => out.push({ rule, clip, message });
  if (opts.maxClips !== void 0 && clips.length > opts.maxClips) {
    add("slice.too_many", "*", `${clips.length} clips selected, at most ${opts.maxClips} allowed`);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const c of clips) {
    if (seen.has(c.id)) add("slice.duplicate_id", c.id, `clip id ${c.id} is used more than once`);
    seen.add(c.id);
    const len = c.endSec - c.startSec;
    if (c.startSec < 0 || len <= 0 || opts.sourceSec !== void 0 && c.endSec > opts.sourceSec + 1e-9) {
      add("slice.out_of_range", c.id, `clip ${c.id} (${c.startSec}-${c.endSec} s) is outside the video`);
    }
    if (!near(c.startSec, starts, tol)) {
      add("slice.start_mid_sentence", c.id, `clip ${c.id} starts at ${c.startSec} s, inside a sentence`);
    }
    if (!near(c.endSec, ends, tol)) {
      add("slice.end_mid_sentence", c.id, `clip ${c.id} ends at ${c.endSec} s, inside a sentence`);
    }
    if (len > 0 && len < opts.minSec - 1e-9) {
      add("slice.too_short", c.id, `clip ${c.id} is ${round(len)} s, under the ${opts.minSec} s minimum`);
    }
    if (len > opts.maxSec + 1e-9) {
      add("slice.too_long", c.id, `clip ${c.id} is ${round(len)} s, over the ${opts.maxSec} s maximum`);
    }
    if (c.title.trim() === "") add("slice.title_missing", c.id, `clip ${c.id} has no title`);
  }
  const byStart = [...clips].sort((a, b) => a.startSec - b.startSec);
  for (let i = 1; i < byStart.length; i++) {
    const prev = byStart[i - 1];
    const cur = byStart[i];
    if (cur.startSec < prev.endSec - 1e-9) {
      add(
        "slice.overlap",
        cur.id,
        `clip ${cur.id} starts at ${cur.startSec} s, before clip ${prev.id} ends at ${prev.endSec} s`
      );
    }
  }
  return out;
}

// src/slice/commands.ts
async function readTranscript(io, value) {
  if (typeof value !== "string") throw new UsageError("give --transcript <file.srt>");
  const file = path.resolve(io.cwd, value);
  const text = await readText(file);
  if (text === void 0) throw new UsageError(`transcript not found: ${file}`);
  const parsed = parseSrt(text);
  if (parsed.cues.length === 0) {
    throw new UsageError(`no subtitle cues found in ${file}: it must be an SRT file with times`);
  }
  return { file, ...parsed };
}
async function loadSelection(io, value) {
  const { file, json: raw } = await readJsonInput(io, value, "give --selection <file.json>", "selection");
  if (!isObject(raw) || !Array.isArray(raw.clips)) {
    throw new UsageError(`selection file must be an object with a "clips" list: ${file}`);
  }
  return raw.clips.map((c, i) => {
    const at = `clips[${i}]`;
    const span = spanOf(c, at);
    if (!isObject(c) || typeof c.id !== "string") throw new UsageError(`${at} needs an id (string): ${file}`);
    return {
      id: c.id,
      ...span,
      title: typeof c.title === "string" ? c.title : "",
      ...typeof c.reason === "string" ? { reason: c.reason } : {}
    };
  });
}
function range(values) {
  const minSec = numberFlag(values, "min-sec", { required: true, positive: true });
  const maxSec = numberFlag(values, "max-sec", { required: true, positive: true });
  if (minSec > maxSec) throw new UsageError("--min-sec must not be larger than --max-sec");
  return { minSec, maxSec };
}
registerCommand("slice candidates", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      transcript: { type: "string" },
      "min-sec": { type: "string" },
      "max-sec": { type: "string" },
      limit: { type: "string" },
      "gap-sec": { type: "string" },
      out: { type: "string" }
    },
    0
  );
  const tr = await readTranscript(io, values.transcript);
  const { minSec, maxSec } = range(values);
  const sentences = splitSentences(tr.cues, { gapSec: numberFlag(values, "gap-sec", { positive: true }) });
  const list = candidates(sentences, {
    minSec,
    maxSec,
    limit: numberFlag(values, "limit", { positive: true, integer: true })
  });
  const file = {
    format: "vn-design.candidates/1",
    transcript: tr.file,
    minSec,
    maxSec,
    sentenceCount: sentences.length,
    candidates: list
  };
  if (typeof values.out !== "string") {
    return { exit: 0, result: file, text: `${sentences.length} sentences, ${list.length} candidates` };
  }
  const wrote = await writeOut(io, values.out, `${JSON.stringify(file, null, 2)}
`);
  const text = `${sentences.length} sentences, ${list.length} candidates, written to ${wrote}`;
  return { exit: 0, result: { wrote, sentences: sentences.length, candidates: list.length }, text };
});
registerCommand("slice check", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      selection: { type: "string" },
      transcript: { type: "string" },
      "min-sec": { type: "string" },
      "max-sec": { type: "string" },
      "max-clips": { type: "string" },
      "source-sec": { type: "string" },
      "gap-sec": { type: "string" }
    },
    0
  );
  const [clips, tr] = await Promise.all([loadSelection(io, values.selection), readTranscript(io, values.transcript)]);
  const { minSec, maxSec } = range(values);
  const sentences = splitSentences(tr.cues, { gapSec: numberFlag(values, "gap-sec", { positive: true }) });
  const problems = checkSelection(clips, sentences, {
    minSec,
    maxSec,
    maxClips: numberFlag(values, "max-clips", { positive: true, integer: true }),
    sourceSec: numberFlag(values, "source-sec", { positive: true })
  });
  const text = problems.length === 0 ? `OK: ${clips.length} clips` : problems.map((p) => `- ${p.message}`).join("\n");
  return { exit: problems.length === 0 ? 0 : 1, result: { clips: clips.length, problems }, text };
});
registerCommand("slice captions", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      transcript: { type: "string" },
      start: { type: "string" },
      end: { type: "string" },
      selection: { type: "string" },
      out: { type: "string" }
    },
    0
  );
  const tr = await readTranscript(io, values.transcript);
  const byRange = values.start !== void 0 || values.end !== void 0;
  if (byRange === (values.selection !== void 0)) {
    throw new UsageError("give either --start and --end (one clip) or --selection <file.json> (every clip, joined)");
  }
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  let spans;
  if (byRange) {
    const start = numberFlag(values, "start", { required: true });
    const end = numberFlag(values, "end", { required: true });
    if (end <= start) throw new UsageError("--end must be larger than --start");
    spans = [{ startSec: start, endSec: end }];
  } else {
    spans = await loadSelection(io, values.selection);
  }
  const starts = startsOf(spans.map((s) => s.endSec - s.startSec));
  const cues = spans.flatMap(
    (s, i) => clipCaptions(tr.cues, s.startSec, s.endSec).map((q) => ({
      ...q,
      startSec: round3(q.startSec + starts[i]),
      endSec: round3(q.endSec + starts[i])
    }))
  );
  if (cues.length === 0) {
    const text = "no cues: nothing is said inside that range, so the clip would have no captions (no file written)";
    return { exit: 1, result: { cues: 0, wrote: null }, text };
  }
  const wrote = await writeOut(io, values.out, formatSrt(cues.map((c, i) => ({ ...c, index: i + 1 }))));
  return { exit: 0, result: { wrote, cues: cues.length }, text: `${cues.length} cues written to ${wrote}` };
});
