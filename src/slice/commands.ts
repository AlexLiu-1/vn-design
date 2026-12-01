import path from "node:path";
import { splitSentences } from "../analyze/sentences.js";
import { formatSrt, parseSrt } from "../analyze/srt.js";
import { numberFlag, type ParsedArgs, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { registerCommand } from "../cli/main.js";
import { readText, stripBom, writeFileEnsured } from "../pack/files.js";
import { isObject } from "../pack/types.js";
import { round3 } from "../util/round.js";
import { type Span, spanOf, startsOf } from "../util/spans.js";
import { candidates } from "./candidates.js";
import { clipCaptions } from "./captions.js";
import { checkSelection, type SelectedClip } from "./check.js";

async function readTranscript(io: Io, value: unknown) {
  if (typeof value !== "string") throw new UsageError("give --transcript <file.srt>");
  const file = path.resolve(io.cwd, value);
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`transcript not found: ${file}`);
  const parsed = parseSrt(text);
  if (parsed.cues.length === 0) {
    throw new UsageError(`no subtitle cues found in ${file}: it must be an SRT file with times`);
  }
  return { file, ...parsed };
}

/** A selection file: an object with a "clips" list of {id, startSec, endSec, title, reason?}. */
async function loadSelection(io: Io, value: unknown): Promise<SelectedClip[]> {
  if (typeof value !== "string") throw new UsageError("give --selection <file.json>");
  const file = path.resolve(io.cwd, value);
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`selection file not found: ${file}`);
  let raw: unknown;
  try {
    raw = JSON.parse(stripBom(text));
  } catch (e) {
    throw new UsageError(`selection file is not valid JSON: ${file} (${e instanceof Error ? e.message : String(e)})`);
  }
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
      ...(typeof c.reason === "string" ? { reason: c.reason } : {}),
    };
  });
}

async function writeOut(io: Io, target: string, text: string): Promise<string> {
  const file = path.resolve(io.cwd, target);
  await writeFileEnsured(file, text);
  return file;
}

function range(values: ParsedArgs["values"]): { minSec: number; maxSec: number } {
  const minSec = numberFlag(values, "min-sec", { required: true, positive: true }) as number;
  const maxSec = numberFlag(values, "max-sec", { required: true, positive: true }) as number;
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
      out: { type: "string" },
    },
    0,
  );
  const tr = await readTranscript(io, values.transcript);
  const { minSec, maxSec } = range(values);
  const sentences = splitSentences(tr.cues, { gapSec: numberFlag(values, "gap-sec", { positive: true }) });
  const list = candidates(sentences, {
    minSec,
    maxSec,
    limit: numberFlag(values, "limit", { positive: true, integer: true }),
  });
  const file = {
    format: "vn-design.candidates/1",
    transcript: tr.file,
    minSec,
    maxSec,
    sentenceCount: sentences.length,
    candidates: list,
  };
  if (typeof values.out !== "string") {
    return { exit: 0, result: file, text: `${sentences.length} sentences, ${list.length} candidates` };
  }
  const wrote = await writeOut(io, values.out, `${JSON.stringify(file, null, 2)}\n`);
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
      "gap-sec": { type: "string" },
    },
    0,
  );
  const [clips, tr] = await Promise.all([loadSelection(io, values.selection), readTranscript(io, values.transcript)]);
  const { minSec, maxSec } = range(values);
  const sentences = splitSentences(tr.cues, { gapSec: numberFlag(values, "gap-sec", { positive: true }) });
  const problems = checkSelection(clips, sentences, {
    minSec,
    maxSec,
    maxClips: numberFlag(values, "max-clips", { positive: true, integer: true }),
    sourceSec: numberFlag(values, "source-sec", { positive: true }),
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
      out: { type: "string" },
    },
    0,
  );
  const tr = await readTranscript(io, values.transcript);
  const byRange = values.start !== undefined || values.end !== undefined;
  if (byRange === (values.selection !== undefined)) {
    throw new UsageError("give either --start and --end (one clip) or --selection <file.json> (every clip, joined)");
  }
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  // One clip is a selection of one. Clips play one after another (single-project mode): the captions of each
  // clip move to where the clip starts.
  let spans: Span[];
  if (byRange) {
    const start = numberFlag(values, "start", { required: true }) as number;
    const end = numberFlag(values, "end", { required: true }) as number;
    if (end <= start) throw new UsageError("--end must be larger than --start");
    spans = [{ startSec: start, endSec: end }];
  } else {
    spans = await loadSelection(io, values.selection);
  }
  const starts = startsOf(spans.map((s) => s.endSec - s.startSec));
  const cues = spans.flatMap((s, i) =>
    clipCaptions(tr.cues, s.startSec, s.endSec).map((q) => ({
      ...q,
      startSec: round3(q.startSec + (starts[i] as number)),
      endSec: round3(q.endSec + (starts[i] as number)),
    })),
  );
  if (cues.length === 0) {
    // An empty SRT cannot be imported into VN: say so instead of writing it.
    const text = "no cues: nothing is said inside that range, so the clip would have no captions (no file written)";
    return { exit: 1, result: { cues: 0, wrote: null }, text };
  }
  const wrote = await writeOut(io, values.out, formatSrt(cues.map((c, i) => ({ ...c, index: i + 1 }))));
  return { exit: 0, result: { wrote, cues: cues.length }, text: `${cues.length} cues written to ${wrote}` };
});
