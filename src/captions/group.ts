import { type Cue, SENTENCE_END } from "../analyze/srt.js";
import { CLOSERS, COMMA, isCjk, OPENERS } from "../text/chars.js";
import { round3 } from "../util/round.js";

/** A Chinese, Japanese or Korean character counts as this much of a word. */
const CJK_WORD = 1 / 3;

interface Token {
  text: string;
  /** A CJK character, joined to its neighbours without a space. */
  cjk: boolean;
}

/** The words of a caption: runs split by spaces, and every CJK character on its own. */
function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const run of text.split(/\s+/).filter((w) => w !== "")) {
    let latin = "";
    // An opening quote or bracket waits for the character it belongs to.
    let opener = "";
    for (const ch of run) {
      if (isCjk(ch)) {
        if (latin) out.push({ text: latin, cjk: false });
        latin = "";
        out.push({ text: opener + ch, cjk: true });
        opener = "";
      } else if (latin === "" && OPENERS.has(ch)) {
        opener += ch;
      } else if (
        out.at(-1)?.cjk &&
        latin === "" &&
        opener === "" &&
        (SENTENCE_END.has(ch) || COMMA.has(ch) || CLOSERS.has(ch))
      ) {
        // A mark or a closing quote right after a CJK character belongs to it.
        (out.at(-1) as Token).text += ch;
      } else {
        latin += opener + ch;
        opener = "";
      }
    }
    if (latin || opener) out.push({ text: latin + opener, cjk: false });
  }
  return out;
}

/** How long a group takes to say, relatively: its letters and digits (each CJK character counts as one). */
const weight = (group: Token[]) =>
  Math.max(
    1,
    group.reduce((n, t) => n + [...t.text].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).length, 0),
  );

const join = (group: Token[]) =>
  group.reduce((s, t, i) => s + (i > 0 && !(t.cjk && group[i - 1]?.cjk) ? " " : "") + t.text, "");

/** A group ends after a comma or a sentence end, as a pause would. */
const pauses = (t: Token) => {
  // a closing quote or bracket after the mark does not hide it
  const last = [...t.text].reverse().find((ch) => !CLOSERS.has(ch)) ?? "";
  return SENTENCE_END.has(last) || COMMA.has(last);
};

/**
 * Captions cut into short groups for a talking-head video: at most `maxWords` words (a CJK character counts as a third
 * of a word), ending early after a comma or a sentence end. Each caption's time is shared by its groups by their
 * letters; the first group starts and the last ends where the caption did.
 */
export function groupCaptionWords(cues: Cue[], maxWords: number): Cue[] {
  const out: Cue[] = [];
  for (const cue of cues) {
    const groups: Token[][] = [];
    let current: Token[] = [];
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
      done += weights[i] as number;
      const end = i === groups.length - 1 ? cue.endSec : round3(cue.startSec + (length * done) / total);
      out.push({ index: out.length + 1, startSec: round3(at), endSec: end, text: join(g) });
      at = end;
    }
  }
  return out;
}
