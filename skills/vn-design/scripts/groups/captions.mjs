import {
  SENTENCE_END,
  formatSrt,
  parseSrt
} from "../chunks/analyze-srt.mjs";
import {
  VN_EM,
  estimateWidth,
  faceWidths
} from "../chunks/text-faces.mjs";
import {
  aspectValue
} from "../chunks/flows-geometry.mjs";
import {
  readInputFile,
  writeOut
} from "../chunks/cli-files.mjs";
import {
  CLOSERS,
  COMMA,
  OPENERS,
  isCjk
} from "../chunks/text-chars.mjs";
import {
  round3,
  round4
} from "../chunks/util-round.mjs";
import "../chunks/pack-files.mjs";
import {
  numberFlag,
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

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

// src/text/ink.ts
var X_HEIGHT = 0.55;
var ASCENDER = 0.76;
var T_STEM = 0.66;
var CAPITAL = 0.72;
var DESCENDER = 0.2;
function heightOf(ch) {
  if (/[bdfhklij]/.test(ch)) return ASCENDER;
  if (ch === "t") return T_STEM;
  if (/[\p{Lu}\p{N}]/u.test(ch)) return CAPITAL;
  return new RegExp("\\p{Ll}", "u").test(ch) ? X_HEIGHT : 0;
}
function inkMiddle(text) {
  let top = 0;
  for (const ch of text) top = Math.max(top, heightOf(ch));
  const bottom = /[gjpqy]/.test(text) ? -DESCENDER : 0;
  return { top, bottom, middle: (top + bottom) / 2 };
}
function inkMiddleOfLine(texts) {
  const reaches = texts.map(inkMiddle);
  let top = 0;
  let bottom = 0;
  for (const r of reaches) {
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return (top + bottom) / 2;
}
var FULL_LINE_MIDDLE = (ASCENDER - DESCENDER) / 2;

// src/captions/words.ts
var VN_LINE_PITCH = 20.7 / 1280 / 5;
var bare = (text) => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
function keyIndex(texts, wanted) {
  if (wanted.size > 0) return texts.findIndex((t) => wanted.has(bare(t)));
  let best = 0;
  let bestLength = -1;
  for (const [i, t] of texts.entries()) {
    const length = bare(t).length;
    if (length > bestLength) [best, bestLength] = [i, length];
  }
  return best;
}
var SPEAKER = new RegExp("^(\\p{Lu}[\\p{L}\\p{N} .'-]{0,24}):\\s+(.+)$", "su");
function wrapLines(texts, widthOf, space, maxWidth) {
  const lines = [];
  for (const text of texts) {
    const width = widthOf(text);
    const line = lines.at(-1);
    if (line && line.width + space + width <= maxWidth) {
      line.words.push({ text, width });
      line.width += space + width;
    } else lines.push({ words: [{ text, width }], width, scale: 1 });
  }
  return lines;
}
function stackLines(texts, key, scale, widthOf, space) {
  const line = (items, s) => {
    const words = items.map((text) => ({ text, width: widthOf(text) * s }));
    return { words, width: words.reduce((sum, w) => sum + w.width, 0) + space * s * (words.length - 1), scale: s };
  };
  const pairs = (items) => Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => line(items.slice(2 * i, 2 * i + 2), 1));
  const at = Math.max(key, 0);
  return [...pairs(texts.slice(0, at)), line([texts[at]], scale), ...pairs(texts.slice(at + 1))];
}
function layoutCaptionWords(cues, look) {
  const widthOf = (text) => estimateWidth(text, { size: look.size, font: look.font });
  const space = widthOf("a a") - 2 * widthOf("a");
  const pitch = look.size * VN_LINE_PITCH * look.aspect;
  const em = look.size * VN_EM * look.aspect;
  const inked = faceWidths(look.font) !== void 0;
  const wanted = new Set((look.keywords ?? []).map(bare));
  const emojiOf = new Map(Object.entries(look.emoji ?? {}).map(([w, e]) => [bare(w), e]));
  const speakerOf = /* @__PURE__ */ new Map();
  const words = [];
  const pages = [];
  for (const raw of cues) {
    const named = look.speakers ? SPEAKER.exec(raw.text) : null;
    const cue = named ? { ...raw, text: named[2] } : raw;
    const speaker = named ? named[1] : void 0;
    if (speaker !== void 0 && !speakerOf.has(speaker)) speakerOf.set(speaker, speakerOf.size);
    const texts = cue.text.split(/\s+/).filter((t) => t !== "");
    if (texts.length === 0) continue;
    const key = keyIndex(texts, wanted);
    const lines = look.stack ? stackLines(texts, key, look.keyScale ?? 1.7, widthOf, space) : wrapLines(texts, widthOf, space, look.maxWidth);
    const slot = (cue.endSec - cue.startSec) / texts.length;
    const blockHeight = lines.reduce((sum, line) => sum + pitch * line.scale, 0);
    let top = look.y - blockHeight / 2;
    const first = words.length;
    let n = 0;
    for (const [l, line] of lines.entries()) {
      let left = 0.5 - line.width / 2;
      const lineHeight = pitch * line.scale;
      const y = top + lineHeight / 2;
      top += lineHeight;
      const lineEm = em * line.scale;
      const lineMiddle = inked ? inkMiddleOfLine(line.words.map((w) => w.text)) : 0;
      for (const w of line.words) {
        const wordMiddle = inked ? inkMiddle(w.text).middle : 0;
        const emoji = emojiOf.get(bare(w.text));
        words.push({
          text: w.text,
          cue: pages.length,
          line: l,
          startSec: round3(cue.startSec + n * slot),
          endSec: round3(cue.startSec + (n + 1) * slot),
          x: round4(left + w.width / 2),
          y: round4(y),
          inkY: round4(y + (lineMiddle - wordMiddle) * lineEm),
          baseDy: round4(inked ? (FULL_LINE_MIDDLE - wordMiddle) * lineEm : 0),
          width: round4(w.width),
          height: round4(lineHeight),
          size: look.size * line.scale,
          first: n === 0,
          last: n === texts.length - 1,
          key: n === key,
          ...emoji !== void 0 ? { emoji } : {}
        });
        left += w.width + space * line.scale;
        n++;
      }
    }
    const firstLine = lines[0];
    pages.push({
      index: pages.length,
      text: cue.text,
      startSec: cue.startSec,
      endSec: cue.endSec,
      lines: lines.length,
      firstWord: first,
      wordCount: texts.length,
      left: round4(0.5 - firstLine.width / 2),
      width: round4(firstLine.width),
      ...look.speakers ? {
        ...speaker !== void 0 ? { speaker } : {},
        speakerIndex: speaker === void 0 ? 0 : speakerOf.get(speaker)
      } : {}
    });
  }
  return { cues: pages, words };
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
function aspectOf(text) {
  try {
    return aspectValue(text);
  } catch {
    throw new UsageError("give --aspect as width:height, such as 16:9");
  }
}
var listOf = (value) => typeof value === "string" ? value.split(",").map((k) => k.trim()).filter((k) => k !== "") : void 0;
registerCommand("captions words", async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      srt: { type: "string" },
      font: { type: "string" },
      size: { type: "string" },
      y: { type: "string" },
      aspect: { type: "string" },
      "max-width": { type: "string" },
      keywords: { type: "string" },
      emoji: { type: "string" },
      speakers: { type: "boolean" },
      stack: { type: "boolean" },
      "key-scale": { type: "string" },
      out: { type: "string" }
    },
    0
  );
  const size = numberFlag(values, "size", { positive: true });
  if (size === void 0) throw new UsageError("give --size <VN font size>");
  if (typeof values.out !== "string") throw new UsageError("give --out <file.json>");
  const { text } = await readInputFile(io, values.srt, "give --srt <file.srt>", "captions");
  const y = numberFlag(values, "y") ?? 0.85;
  const maxWidth = numberFlag(values, "max-width", { positive: true }) ?? 0.8;
  if (y < 0 || y > 1 || maxWidth > 1) throw new UsageError("--y and --max-width are fractions of the picture (0 to 1)");
  const font = typeof values.font === "string" ? values.font : "Inter-SemiBold";
  const { cues } = parseSrt(text);
  const pairs = listOf(values.emoji)?.map((pair) => pair.split("=").map((x) => x.trim()));
  const emoji = pairs && Object.fromEntries(pairs.filter((p) => p.length === 2 && p[0] !== "" && p[1] !== ""));
  const timeline = layoutCaptionWords(cues, {
    font,
    size,
    y,
    aspect: aspectOf(typeof values.aspect === "string" ? values.aspect : "16:9"),
    maxWidth,
    keywords: listOf(values.keywords),
    emoji,
    speakers: values.speakers === true,
    stack: values.stack === true,
    keyScale: numberFlag(values, "key-scale", { positive: true })
  });
  const wrote = await writeOut(io, values.out, `${JSON.stringify({ timeline }, null, 2)}
`);
  return {
    exit: 0,
    result: { wrote, cues: timeline.cues.length, words: timeline.words.length },
    text: `${timeline.cues.length} captions, ${timeline.words.length} words placed and timed, written to ${wrote} (facts.timeline)`
  };
});
