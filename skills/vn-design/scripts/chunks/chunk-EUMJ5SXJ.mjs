import {
  charSet,
  isCjk
} from "./chunk-KP6Z76ED.mjs";
import {
  round2
} from "./chunk-NEIM264E.mjs";
import {
  stripBom
} from "./chunk-DYUKX4XQ.mjs";

// src/analyze/srt.ts
var TIME = /(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/;
var ARROW = new RegExp(`${TIME.source}\\s*-->\\s*${TIME.source}`);
var SENTENCE_END = charSet(".", "?", "!", 12290, 65311, 65281);
var seconds = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1e3;
function parseSrt(text) {
  const cues = [];
  let skipped = 0;
  for (const block of stripBom(text).replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const at = lines.findIndex((l) => ARROW.test(l));
    if (at === -1) continue;
    const m = ARROW.exec(lines[at]);
    const startSec = seconds(m[1], m[2], m[3], m[4]);
    const endSec = seconds(m[5], m[6], m[7], m[8]);
    const body = lines.slice(at + 1).join(" ").trim();
    if (body === "" || endSec <= startSec) {
      skipped++;
      continue;
    }
    cues.push({ index: cues.length + 1, startSec, endSec, text: body });
  }
  return { cues, skipped };
}
var two = (n) => String(n).padStart(2, "0");
function stamp(sec) {
  const ms = Math.round(Math.max(0, sec) * 1e3);
  const h = Math.floor(ms / 36e5);
  const m = Math.floor(ms % 36e5 / 6e4);
  const s = Math.floor(ms % 6e4 / 1e3);
  return `${two(h)}:${two(m)}:${two(s)},${String(ms % 1e3).padStart(3, "0")}`;
}
function formatSrt(cues) {
  return cues.map((c, i) => `${i + 1}
${stamp(c.startSec)} --> ${stamp(c.endSec)}
${c.text}
`).join("\n");
}
function units(text) {
  let cjk = 0;
  let rest = "";
  for (const ch of text) {
    if (isCjk(ch)) {
      cjk++;
      rest += " ";
    } else rest += ch;
  }
  return cjk + rest.split(/\s+/).filter((w) => w !== "").length;
}
function sentenceCount(text) {
  let n = 0;
  let open = false;
  for (const ch of text) {
    if (SENTENCE_END.has(ch)) {
      if (open) n++;
      open = false;
    } else if (ch.trim() !== "") open = true;
  }
  return open ? n + 1 : n;
}
function transcriptStats(cues, skipped = 0) {
  if (cues.length === 0) {
    return { cues: 0, durationSec: 0, unitsPerMinute: [], avgCueSec: 0, longestCueSec: 0, sentences: 0, skipped };
  }
  const durationSec = Math.max(...cues.map((c) => c.endSec));
  const perMinute = Array.from({ length: Math.ceil(durationSec / 60) }, () => 0);
  for (const c of cues) {
    const minute = Math.min(Math.floor(c.startSec / 60), perMinute.length - 1);
    perMinute[minute] = perMinute[minute] + units(c.text);
  }
  const lengths = cues.map((c) => c.endSec - c.startSec);
  const sentences = sentenceCount(cues.map((c) => c.text).join(" "));
  return {
    cues: cues.length,
    durationSec: round2(durationSec),
    unitsPerMinute: perMinute,
    avgCueSec: round2(lengths.reduce((a, b) => a + b, 0) / lengths.length),
    longestCueSec: round2(Math.max(...lengths)),
    sentences,
    skipped
  };
}

export {
  SENTENCE_END,
  parseSrt,
  formatSrt,
  transcriptStats
};
