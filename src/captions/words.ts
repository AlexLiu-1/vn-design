import type { Cue } from "../analyze/srt.js";
import { faceWidths } from "../text/faces.js";
import { FULL_LINE_MIDDLE, inkMiddle, inkMiddleOfLine } from "../text/ink.js";
import { estimateWidth, VN_EM } from "../text/width.js";
import { round3, round4 } from "../util/round.js";

/**
 * VN's line pitch for one unit of font size, as a fraction of the picture's width: measured on Windows 0.7.0.300, Inter
 * at size 5 sets its lines 20.7 px apart on a 1280 px wide picture.
 */
export const VN_LINE_PITCH = 20.7 / 1280 / 5;

export interface WordLook {
  /** The face's PostScript name; its glyph widths should be known (Inter) for the places to be right. */
  font: string;
  /** VN's font size. */
  size: number;
  /** The centre of the caption block, as a fraction of the picture's height. */
  y: number;
  /** The picture's width divided by its height (16 / 9 for 16:9). */
  aspect: number;
  /** The widest a line may be, as a fraction of the picture's width; longer captions wrap. */
  maxWidth: number;
  /** The words that matter (case and marks aside); without them, the longest word of each caption. */
  keywords?: string[];
  /** An emoji to pop up above a word, by the word (case and marks aside). */
  emoji?: Record<string, string>;
  /** Captions start with their speaker's name and a colon ("Ana: ..."): take it off and number the speakers. */
  speakers?: boolean;
  /** Two words a line with the keyword large on a line of its own, instead of one wrapped line. */
  stack?: boolean;
  /** With stack: how many times larger the keyword is than the other words (default 1.7). */
  keyScale?: number;
}

export interface CaptionWord {
  text: string;
  /** The caption the word belongs to, counted from 0. */
  cue: number;
  /** Its line in the caption, counted from 0. */
  line: number;
  startSec: number;
  endSec: number;
  /** The y to give the word as a text of its own so that its baseline is on the line's: VN centres a text's ink on y. */
  inkY: number;
  /** The same on a baseline that does not depend on the caption: add it to a y that is the middle of a full line (words of different captions on one row). */
  baseDy: number;
  /** The word's centre, as fractions of the picture's width and height. */
  x: number;
  y: number;
  /** Its size, as fractions of the picture's width and height. */
  width: number;
  height: number;
  /** The font size to draw it in: the caption's, or the keyword's in a stack. */
  size: number;
  /** The first and the last word of its caption. */
  first: boolean;
  last: boolean;
  /** The caption's keyword: the first of its words that is a keyword (at most one a caption). */
  key: boolean;
  /** The emoji given for this word, if any. */
  emoji?: string;
}

export interface CaptionPage {
  index: number;
  text: string;
  startSec: number;
  endSec: number;
  lines: number;
  firstWord: number;
  wordCount: number;
  /** The first line's left edge and width, as fractions of the picture's width (where a mask over the text starts). */
  left: number;
  width: number;
  /** With speakers: the name taken off the caption, and the speaker's number in order of first line (0 without one). */
  speaker?: string;
  speakerIndex?: number;
}

/** A word without its case and the marks around it, for matching keywords. */
const bare = (text: string) => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** The index of a caption's keyword among its words: the first that is a keyword, or the longest word. */
function keyIndex(texts: string[], wanted: Set<string>): number {
  if (wanted.size > 0) return texts.findIndex((t) => wanted.has(bare(t)));
  let best = 0;
  let bestLength = -1;
  for (const [i, t] of texts.entries()) {
    const length = bare(t).length;
    if (length > bestLength) [best, bestLength] = [i, length];
  }
  return best;
}

/** "Ana: hello" → ["Ana", "hello"]: a name that starts with a capital, up to 25 letters, before a colon and a space. */
const SPEAKER = /^(\p{Lu}[\p{L}\p{N} .'-]{0,24}):\s+(.+)$/su;

type Placed = { text: string; width: number };
type Line = { words: Placed[]; width: number; scale: number };

/** Greedy lines: a word goes on the next line when it would make this one wider than maxWidth. */
function wrapLines(texts: string[], widthOf: (text: string) => number, space: number, maxWidth: number): Line[] {
  const lines: Line[] = [];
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

/** Two words a line, the keyword alone on a line of its own, `scale` times larger. */
function stackLines(
  texts: string[],
  key: number,
  scale: number,
  widthOf: (text: string) => number,
  space: number,
): Line[] {
  const line = (items: string[], s: number): Line => {
    const words = items.map((text) => ({ text, width: widthOf(text) * s }));
    return { words, width: words.reduce((sum, w) => sum + w.width, 0) + space * s * (words.length - 1), scale: s };
  };
  const pairs = (items: string[]) =>
    Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => line(items.slice(2 * i, 2 * i + 2), 1));
  const at = Math.max(key, 0);
  return [...pairs(texts.slice(0, at)), line([texts[at] as string], scale), ...pairs(texts.slice(at + 1))];
}

/**
 * Where and when each word of the captions shows: each caption's time shared evenly over its words (as VN's own word
 * animations share it), its words set on centred lines no wider than `maxWidth`, the lines centred on `y`. The places are
 * estimates from the face's glyph widths: VN kerns, so a word can sit about 1% of a line away.
 */
export function layoutCaptionWords(cues: Cue[], look: WordLook): { cues: CaptionPage[]; words: CaptionWord[] } {
  const widthOf = (text: string) => estimateWidth(text, { size: look.size, font: look.font });
  const space = widthOf("a a") - 2 * widthOf("a");
  const pitch = look.size * VN_LINE_PITCH * look.aspect;
  const em = look.size * VN_EM * look.aspect;
  // the ink metrics are Inter's: another face keeps its words on the caption's y
  const inked = faceWidths(look.font) !== undefined;
  const wanted = new Set((look.keywords ?? []).map(bare));
  const emojiOf = new Map(Object.entries(look.emoji ?? {}).map(([w, e]) => [bare(w), e]));
  const speakerOf = new Map<string, number>();
  const words: CaptionWord[] = [];
  const pages: CaptionPage[] = [];
  for (const raw of cues) {
    const named = look.speakers ? SPEAKER.exec(raw.text) : null;
    const cue = named ? { ...raw, text: named[2] as string } : raw;
    const speaker = named ? (named[1] as string) : undefined;
    if (speaker !== undefined && !speakerOf.has(speaker)) speakerOf.set(speaker, speakerOf.size);
    const texts = cue.text.split(/\s+/).filter((t) => t !== "");
    if (texts.length === 0) continue;
    // greedy lines: a word goes on the next line when it would make this one wider than maxWidth
    const key = keyIndex(texts, wanted);
    const lines = look.stack
      ? stackLines(texts, key, look.keyScale ?? 1.7, widthOf, space)
      : wrapLines(texts, widthOf, space, look.maxWidth);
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
          ...(emoji !== undefined ? { emoji } : {}),
        });
        left += w.width + space * line.scale;
        n++;
      }
    }
    const firstLine = lines[0] as Line;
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
      ...(look.speakers
        ? {
            ...(speaker !== undefined ? { speaker } : {}),
            speakerIndex: speaker === undefined ? 0 : speakerOf.get(speaker),
          }
        : {}),
    });
  }
  return { cues: pages, words };
}
