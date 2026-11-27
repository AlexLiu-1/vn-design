import { stripBom } from "../pack/files.js";

export interface Cue {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface TranscriptStats {
  cues: number;
  durationSec: number;
  /** Words (and CJK characters) in each whole minute, by the start of the cue. */
  unitsPerMinute: number[];
  avgCueSec: number;
  longestCueSec: number;
  sentences: number;
  skipped: number;
}

const TIME = /(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/;
const ARROW = new RegExp(`${TIME.source}\\s*-->\\s*${TIME.source}`);
/** Code point ranges of Chinese, Japanese and Korean characters (written as numbers: this repository holds English text only). */
const CJK_RANGES: [number, number][] = [
  [0x3040, 0x30ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xac00, 0xd7af],
];
const isCjk = (ch: string) =>
  CJK_RANGES.some(([a, b]) => (ch.codePointAt(0) as number) >= a && (ch.codePointAt(0) as number) <= b);
/** Sentence end marks: . ? ! and the ideographic full stop, question mark and exclamation mark. */
const SENTENCE_END = new Set([
  ".",
  "?",
  "!",
  String.fromCharCode(0x3002),
  String.fromCharCode(0xff1f),
  String.fromCharCode(0xff01),
]);
const round2 = (n: number) => Math.round(n * 100) / 100;

const seconds = (h: string, m: string, s: string, ms: string) =>
  Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;

/** The cues of an SRT file; cues without text or without a positive length are counted, not returned. */
export function parseSrt(text: string): { cues: Cue[]; skipped: number } {
  const cues: Cue[] = [];
  let skipped = 0;
  for (const block of stripBom(text)
    .replace(/\r/g, "")
    .split(/\n{2,}/)) {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const at = lines.findIndex((l) => ARROW.test(l));
    if (at === -1) continue;
    const m = ARROW.exec(lines[at] as string) as RegExpExecArray;
    const startSec = seconds(m[1] as string, m[2] as string, m[3] as string, m[4] as string);
    const endSec = seconds(m[5] as string, m[6] as string, m[7] as string, m[8] as string);
    const body = lines
      .slice(at + 1)
      .join(" ")
      .trim();
    if (body === "" || endSec <= startSec) {
      skipped++;
      continue;
    }
    cues.push({ index: cues.length + 1, startSec, endSec, text: body });
  }
  return { cues, skipped };
}

/** Words split by spaces, plus every CJK character as one unit. */
function units(text: string): number {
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

/** How many sentences a text holds: pieces between end marks that are not empty. */
function sentenceCount(text: string): number {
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

export function transcriptStats(cues: Cue[], skipped = 0): TranscriptStats {
  if (cues.length === 0) {
    return { cues: 0, durationSec: 0, unitsPerMinute: [], avgCueSec: 0, longestCueSec: 0, sentences: 0, skipped };
  }
  const durationSec = Math.max(...cues.map((c) => c.endSec));
  const perMinute = Array.from({ length: Math.ceil(durationSec / 60) }, () => 0);
  for (const c of cues) {
    const minute = Math.min(Math.floor(c.startSec / 60), perMinute.length - 1);
    perMinute[minute] = (perMinute[minute] as number) + units(c.text);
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
    skipped,
  };
}
