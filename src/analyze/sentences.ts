import { charSet } from "../text/chars.js";
import { type Cue, SENTENCE_END } from "./srt.js";

export interface Sentence {
  startSec: number;
  endSec: number;
  text: string;
  /** The `index` of the first and last cue of the sentence. */
  firstCue: number;
  lastCue: number;
}

/** Sentence end marks: those of `analyze transcript` and the ellipsis. */
const END_MARKS = new Set([...SENTENCE_END, ...charSet(0x2026)]);
/** Quotes and brackets that may follow an end mark: " ' ) ] and their curly, corner and full-width forms. */
const CLOSERS = charSet('"', "'", ")", "]", 0x201d, 0x2019, 0x300d, 0x300f, 0xff09, 0x3011, 0xff3d);

/** True when the text ends with an end mark, ignoring closing quotes and brackets after it (all the marks are in the basic plane). */
function endsSentence(text: string): boolean {
  let i = text.trimEnd().length - 1;
  while (i >= 0 && CLOSERS.has(text.charAt(i))) i--;
  return i >= 0 && END_MARKS.has(text.charAt(i));
}

/**
 * Whole sentences of a transcript. A sentence ends with a cue whose text ends in an end mark, or whose
 * next cue starts at least `gapSec` later (a transcript without punctuation still has pauses). A cue is never split.
 */
export function splitSentences(cues: Cue[], opts: { gapSec?: number | undefined } = {}): Sentence[] {
  const gapSec = opts.gapSec ?? 0.8;
  if (cues.some((c, i) => i > 0 && c.startSec < (cues[i - 1] as Cue).startSec)) {
    cues = [...cues].sort((a, b) => a.startSec - b.startSec);
  }
  const out: Sentence[] = [];
  let open: Cue[] = [];
  const close = () => {
    const first = open[0] as Cue;
    const last = open[open.length - 1] as Cue;
    out.push({
      startSec: first.startSec,
      endSec: open.reduce((m, c) => Math.max(m, c.endSec), 0),
      text: open.map((c) => c.text.trim()).join(" "),
      firstCue: first.index,
      lastCue: last.index,
    });
    open = [];
  };
  cues.forEach((c, i) => {
    open.push(c);
    const next = cues[i + 1];
    if (next === undefined || endsSentence(c.text) || next.startSec - c.endSec >= gapSec) close();
  });
  return out;
}
