import { formatSrt } from "../analyze/srt.js";
import { numberFlag, parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { readInputFile, readJsonInput, writeOut } from "../cli/files.js";
import type { Io } from "../cli/io.js";
import { registerCommand } from "../cli/main.js";
import { isObject } from "../pack/types.js";
import { type CaptionSentence, captionsFromTiming } from "./captions.js";
import { pagesEvenly, pagesFromTiming } from "./pages.js";
import { parseScript, type ScriptPage, scriptSentences } from "./script.js";

async function readScript(io: Io, value: unknown, opts: { bodyOptional?: boolean } = {}): Promise<ScriptPage[]> {
  return parseScript((await readInputFile(io, value, "give --script <file>", "script")).text, opts);
}

/** The file `analyze timing --out` writes: its sentences have `text`, `start` and `end` (`startSec` and `endSec` work too). */
async function readTiming(io: Io, value: unknown, opts: { needText?: boolean } = {}): Promise<CaptionSentence[]> {
  const { file, json: raw } = await readJsonInput(io, value, "give --timing <file>", "timing");
  const list = isObject(raw) ? raw.sentences : raw;
  if (!Array.isArray(list) || list.length === 0) throw new UsageError(`timing file needs a "sentences" list: ${file}`);
  return list.map((s, i) => {
    const t = isObject(s) ? s : {};
    const startSec = t.startSec ?? t.start;
    const endSec = t.endSec ?? t.end;
    if (typeof startSec !== "number" || typeof endSec !== "number") {
      throw new UsageError(`sentences[${i}] of the timing file needs a start and an end (numbers): ${file}`);
    }
    const sentence = typeof t.text === "string" ? t.text : "";
    if (opts.needText && sentence.trim() === "") {
      throw new UsageError(`sentences[${i}] of the timing file needs text (the sentence that was timed): ${file}`);
    }
    return { text: sentence, startSec, endSec };
  });
}

registerCommand("explain sentences", async (args, io) => {
  const { values } = parseCommandArgs(args, { script: { type: "string" }, out: { type: "string" } }, 0);
  const pages = await readScript(io, values.script);
  const narration = scriptSentences(pages);
  const summary = { pages: pages.length, sentences: narration.length };
  if (typeof values.out !== "string") return { exit: 0, result: { ...summary, narration }, text: narration.join("\n") };
  const wrote = await writeOut(io, values.out, `${JSON.stringify({ narration }, null, 2)}\n`);
  return {
    exit: 0,
    result: { wrote, ...summary },
    text: `${summary.sentences} sentences on ${summary.pages} pages, written to ${wrote}`,
  };
});

registerCommand("explain pages", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      script: { type: "string" },
      timing: { type: "string" },
      "each-sec": { type: "string" },
      "tail-sec": { type: "string" },
      out: { type: "string" },
    },
    0,
  );
  // Narrated pages follow a timing; cards without narration last the same number of seconds each.
  const eachSec = numberFlag(values, "each-sec", { positive: true });
  if ((eachSec === undefined) === (values.timing === undefined)) {
    throw new UsageError("give --timing <file> (a narrated video) or --each-sec <seconds> (cards without narration)");
  }
  if (eachSec !== undefined && values["tail-sec"] !== undefined) {
    throw new UsageError("--tail-sec goes with --timing: cards without narration have no tail");
  }
  const script = await readScript(io, values.script, { bodyOptional: eachSec !== undefined });
  const pages =
    eachSec !== undefined
      ? pagesEvenly(script, eachSec)
      : pagesFromTiming(script, await readTiming(io, values.timing), { tailSec: numberFlag(values, "tail-sec") });
  const file = { format: "vn-design.pages/1", pages };
  const lines = pages.map((p) => `${p.id}  ${p.startSec.toFixed(2)}-${p.endSec.toFixed(2)}  ${p.title}`);
  if (typeof values.out !== "string") return { exit: 0, result: file, text: lines.join("\n") };
  const wrote = await writeOut(io, values.out, `${JSON.stringify(file, null, 2)}\n`);
  const summary = { wrote, pages: pages.length, durationSec: pages.at(-1)?.endSec };
  return { exit: 0, result: summary, text: [...lines, `wrote ${wrote}`].join("\n") };
});

registerCommand("explain captions", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { timing: { type: "string" }, "max-chars": { type: "string" }, out: { type: "string" } },
    0,
  );
  const times = await readTiming(io, values.timing, { needText: true });
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  const cues = captionsFromTiming(times, {
    maxChars: numberFlag(values, "max-chars", { positive: true, integer: true }),
  });
  const wrote = await writeOut(io, values.out, formatSrt(cues));
  return { exit: 0, result: { wrote, cues: cues.length }, text: `${cues.length} cues written to ${wrote}` };
});
