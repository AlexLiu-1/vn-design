import {
  SENTENCE_END,
  formatSrt,
  parseSrt
} from "../chunks/chunk-EUMJ5SXJ.mjs";
import {
  readInputFile,
  writeOut
} from "../chunks/chunk-3WAYHCLL.mjs";
import {
  CLOSERS,
  COMMA,
  OPENERS,
  isCjk
} from "../chunks/chunk-KP6Z76ED.mjs";
import {
  round3
} from "../chunks/chunk-NEIM264E.mjs";
import "../chunks/chunk-DYUKX4XQ.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/captions/group.ts
var CJK_WORD = 1 / 3;
function tokens(text) {
  const out = [];
  for (const run of text.split(/\s+/).filter((w) => w !== "")) {
    let latin = "";
    let opener = "";
    for (const ch of run) {
      if (isCjk(ch)) {
        if (latin) out.push({ text: latin, cjk: false });
        latin = "";
        out.push({ text: opener + ch, cjk: true });
        opener = "";
      } else if (latin === "" && OPENERS.has(ch)) {
        opener += ch;
      } else if (out.at(-1)?.cjk && latin === "" && opener === "" && (SENTENCE_END.has(ch) || COMMA.has(ch) || CLOSERS.has(ch))) {
        out.at(-1).text += ch;
      } else {
        latin += opener + ch;
        opener = "";
      }
    }
    if (latin || opener) out.push({ text: latin + opener, cjk: false });
  }
  return out;
}
var weight = (group) => Math.max(
  1,
  group.reduce((n, t) => n + [...t.text].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).length, 0)
);
var join = (group) => group.reduce((s, t, i) => s + (i > 0 && !(t.cjk && group[i - 1]?.cjk) ? " " : "") + t.text, "");
var pauses = (t) => {
  const last = [...t.text].reverse().find((ch) => !CLOSERS.has(ch)) ?? "";
  return SENTENCE_END.has(last) || COMMA.has(last);
};
function groupCaptionWords(cues, maxWords) {
  const out = [];
  for (const cue of cues) {
    const groups = [];
    let current = [];
    let words = 0;
    const flush = () => {
      if (current.length > 0) groups.push(current);
      current = [];
      words = 0;
    };
    for (const t of tokens(cue.text)) {
      const size = t.cjk ? CJK_WORD : 1;
      if (words + size > maxWords + 1e-9) flush();
      current.push(t);
      words += size;
      if (pauses(t)) flush();
    }
    flush();
    if (groups.length === 0) continue;
    const weights = groups.map(weight);
    const total = weights.reduce((n, w) => n + w, 0);
    const length = cue.endSec - cue.startSec;
    let at = cue.startSec;
    let done = 0;
    for (const [i, g] of groups.entries()) {
      done += weights[i];
      const end = i === groups.length - 1 ? cue.endSec : round3(cue.startSec + length * done / total);
      out.push({ index: out.length + 1, startSec: round3(at), endSec: end, text: join(g) });
      at = end;
    }
  }
  return out;
}

// src/captions/commands.ts
registerCommand("captions group", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    { srt: { type: "string" }, "max-words": { type: "string" }, out: { type: "string" } },
    0
  );
  const { text } = await readInputFile(io, values.srt, "give --srt <file.srt>", "captions");
  const maxWords = numberFlag(values, "max-words", { positive: true, integer: true }) ?? 3;
  if (typeof values.out !== "string") throw new UsageError("give --out <file.srt>");
  const { cues } = parseSrt(text);
  const grouped = groupCaptionWords(cues, maxWords);
  const wrote = await writeOut(io, values.out, formatSrt(grouped));
  return {
    exit: 0,
    result: { wrote, cues: grouped.length, from: cues.length },
    text: `${cues.length} captions became ${grouped.length} groups of at most ${maxWords} words, written to ${wrote}`
  };
});
