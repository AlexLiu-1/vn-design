import { stripBom } from "../pack/files.js";
import { charSet, isCjk } from "../text/chars.js";
import { round2 } from "../util/round.js";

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
/** Sentence end marks: . ? ! and the ideographic full stop, question mark and exclamation mark. */
export const SENTENCE_END = charSet(".", "?", "!", 0x3002, 0xff1f, 0xff01);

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

const two = (n: number) => String(n).padStart(2, "0");

/** SRT time: HH:MM:SS,mmm. */
function stamp(sec: number): string {
  const ms = Math.round(Math.max(0, sec) * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${two(h)}:${two(m)}:${two(s)},${String(ms % 1000).padStart(3, "0")}`;
}

/** The text of an SRT file holding these cues, numbered from 1. */
export function formatSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.startSec)} --> ${stamp(c.endSec)}\n${c.text}\n`).join("\n");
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
