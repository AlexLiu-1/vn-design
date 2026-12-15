import {
  startsOf
} from "../chunks/chunk-PH2VDFGY.mjs";
import {
  SENTENCE_END,
  formatSrt
} from "../chunks/chunk-EUMJ5SXJ.mjs";
import {
  readInputFile,
  readJsonInput,
  writeOut
} from "../chunks/chunk-3WAYHCLL.mjs";
import {
  CLOSERS,
  COMMA,
  charSet
} from "../chunks/chunk-KP6Z76ED.mjs";
import {
  round3
} from "../chunks/chunk-NEIM264E.mjs";
import {
  isObject
} from "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  stripBom
} from "../chunks/chunk-DYUKX4XQ.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/explain/captions.ts
function cut(text) {
  const mid = text.length / 2;
  const nearest = (at2) => at2.reduce((best, i) => best === null || Math.abs(i - mid) < Math.abs(best - mid) ? i : best, null);
  const after = [];
  const spaces = [];
  for (let i = 1; i < text.length - 1; i++) {
    const ch = text.charAt(i);
    if (COMMA.has(ch)) after.push(i + 1);
    else if (ch === " ") spaces.push(i);
  }
  const commas = after.filter((i) => i >= text.length / 4 && i <= text.length * 3 / 4);
  const at = nearest(commas) ?? nearest(spaces) ?? nearest(after);
  if (at === null) return null;
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}
function pieces(text, max) {
  if (text.length <= max) return [text];
  const two = cut(text);
  return two === null ? [text] : [...pieces(two[0], max), ...pieces(two[1], max)];
}
function captionsFromTiming(sentences, opts = {}) {
  const max = opts.maxChars ?? 84;
  const cues = [];
  for (const s of sentences) {
    const parts = pieces(s.text.trim(), max);
    const total = parts.reduce((n, p) => n + p.length, 0);
    let used = 0;
    for (const p of parts) {
      const startSec = round3(s.startSec + (s.endSec - s.startSec) * used / total);
      used += p.length;
      const endSec = used === total ? s.endSec : round3(s.startSec + (s.endSec - s.startSec) * used / total);
      cues.push({ index: cues.length + 1, startSec, endSec, text: p });
    }
  }
  return cues;
}

// src/explain/script.ts
var WIDE_END = charSet(12290, 65311, 65281);
function splitScriptSentences(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  const out = [];
  let start = 0;
  for (let i = 0; i < flat.length; i++) {
    const ch = flat.charAt(i);
    if (!SENTENCE_END.has(ch)) continue;
    let end = i + 1;
    while (end < flat.length && CLOSERS.has(flat.charAt(end))) end++;
    if (WIDE_END.has(ch) || end >= flat.length || flat.charAt(end) === " ") {
      out.push(flat.slice(start, end).trim());
      start = end;
      i = end - 1;
    }
  }
  const rest = flat.slice(start).trim();
  if (rest !== "") out.push(rest);
  return out.filter((s) => s !== "");
}
function parseScript(text, opts = {}) {
  if (!/^#\s+\S/m.test(text))
    throw new UsageError('script: no page heading: start each page with a line like "# Title"');
  const pages = [];
  for (const line of stripBom(text).split(/\r?\n/)) {
    const heading = /^#\s+(.+?)\s*$/.exec(line);
    if (heading) pages.push({ title: heading[1], body: [] });
    else if (line.trim() !== "") {
      const page = pages.at(-1);
      if (!page) throw new UsageError(`script: text before the first heading: ${line.trim().slice(0, 40)}`);
      page.body.push(line);
    }
  }
  return pages.map((p, i) => {
    const sentences = splitScriptSentences(p.body.join(" "));
    if (sentences.length === 0 && !opts.bodyOptional) throw new UsageError(`script: page "${p.title}" has no sentence`);
    return { id: `p${i + 1}`, title: p.title, sentences };
  });
}
var scriptSentences = (pages) => pages.flatMap((p) => p.sentences);

// src/explain/pages.ts
function pagesEvenly(script, eachSec) {
  if (!(eachSec > 0)) throw new UsageError("--each-sec: give a number of seconds above 0");
  return script.map((p, i) => ({
    id: p.id,
    title: p.title,
    text: p.sentences.join(" "),
    startSec: round3(i * eachSec),
    endSec: round3((i + 1) * eachSec),
    durationSec: round3(eachSec)
  }));
}
function pagesFromTiming(script, times, opts = {}) {
  const total = scriptSentences(script).length;
  if (times.length !== total) {
    throw new UsageError(
      `the script has ${total} sentences but the timing has ${times.length}: run analyze timing on the sentences of explain sentences`
    );
  }
  times.forEach((t, i) => {
    if (!(t.endSec > t.startSec) || i > 0 && t.startSec < times[i - 1].startSec) {
      throw new UsageError(`the timing is out of order at sentence ${i + 1}`);
    }
  });
  const tail = opts.tailSec ?? 0.5;
  const first = startsOf(script.map((p) => p.sentences.length));
  const begin = (i) => times[first[i]].startSec;
  return script.map((p, i) => {
    const startSec = i === 0 ? 0 : begin(i);
    const endSec = i === script.length - 1 ? times[total - 1].endSec + tail : begin(i + 1);
    return {
      id: p.id,
      title: p.title,
      text: p.sentences.join(" "),
      startSec: round3(startSec),
      endSec: round3(endSec),
      durationSec: round3(endSec - startSec)
    };
  });
}

// src/explain/commands.ts
async function readScript(io, value, opts = {}) {
  return parseScript((await readInputFile(io, value, "give --script <file>", "script")).text, opts);
}
async function readTiming(io, value, opts = {}) {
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
  const wrote = await writeOut(io, values.out, `${JSON.stringify({ narration }, null, 2)}
`);
  return {
    exit: 0,
    result: { wrote, ...summary },
    text: `${summary.sentences} sentences on ${summary.pages} pages, written to ${wrote}`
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
      out: { type: "string" }
    },
    0
  );
  const eachSec = numberFlag(values, "each-sec", { positive: true });
  if (eachSec === void 0 === (values.timing === void 0)) {
    throw new UsageError("give --timing <file> (a narrated video) or --each-sec <seconds> (cards without narration)");
  }
  if (eachSec !== void 0 && values["tail-sec"] !== void 0) {
    throw new UsageError("--tail-sec goes with --timing: cards without narration have no tail");
  }
  const script = await readScript(io, values.script, { bodyOptional: eachSec !== void 0 });
  const pages = eachSec !== void 0 ? pagesEvenly(script, eachSec) : pagesFromTiming(script, await readTiming(io, values.timing), { tailSec: numberFlag(values, "tail-sec") });
  const file = { format: "vn-design.pages/1", pages };
  const lines = pages.map((p) => `${p.id}  ${p.startSec.toFixed(2)}-${p.endSec.toFixed(2)}  ${p.title}`);
  if (typeof values.out !== "string") return { exit: 0, result: file, text: lines.join("\n") };
  const wrote = await writeOut(io, values.out, `${JSON.stringify(file, null, 2)}
`);
  const summary = { wrote, pages: pages.length, durationSec: pages.at(-1)?.endSec };
  return { exit: 0, result: summary, text: [...lines, `wrote ${wrote}`].join("\n") };
});
registerCommand("explain captions", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { timing: { type: "string" }, "max-chars": { type: "string" }, out: { type: "string" } },
    0
  );
  const times = await readTiming(io, values.timing, { needText: true });
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  const cues = captionsFromTiming(times, {
    maxChars: numberFlag(values, "max-chars", { positive: true, integer: true })
  });
  const wrote = await writeOut(io, values.out, formatSrt(cues));
  return { exit: 0, result: { wrote, cues: cues.length }, text: `${cues.length} cues written to ${wrote}` };
});
