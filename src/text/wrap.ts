import { UsageError } from "../cli/errors.js";
import { charSet, isCjk } from "./chars.js";

/** Width of a character in lines: 1 for a Chinese, Japanese, Korean or full-width character or an emoji, 0.55 for any other. */
function charWidth(ch: string): number {
  const c = ch.codePointAt(0) as number;
  const wide =
    isCjk(ch) ||
    (c >= 0x3000 && c <= 0x303f) ||
    (c >= 0xff00 && c <= 0xffef) ||
    (c >= 0x1100 && c <= 0x115f) ||
    (c >= 0x1f300 && c <= 0x1faff) ||
    (c >= 0x20000 && c <= 0x3fffd);
  return wide ? 1 : 0.55;
}

/** Marks a line must not start with: closing punctuation of both widths. */
const NO_LINE_START = charSet(...",.;:!?)]}", 0x3001, 0x3002, 0xff0c, 0xff01, 0xff1f, 0xff1b, 0xff1a, 0xff09, 0x300d);

/**
 * VN does not wrap a title: a long one runs past the edges of the picture. Break the text into lines of at most
 * `width` (a wide character counts 1, another 0.55), at a space when the line has one; line breaks already in the
 * text are kept and a line never starts with a closing mark.
 */
export function wrapTitle(text: string, width: number | undefined): string {
  if (width === undefined) return text;
  if (!(width >= 2)) throw new UsageError("title_text.wrap: must be at least 2");
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    let used = 0;
    for (const ch of para) {
      const w = charWidth(ch);
      if (used + w > width + 1e-9 && line !== "" && !NO_LINE_START.has(ch)) {
        const space = line.lastIndexOf(" ");
        if (space > 0 && ch !== " ") {
          lines.push(line.slice(0, space).trimEnd());
          line = line.slice(space + 1);
          used = [...line].reduce((n, c) => n + charWidth(c), 0);
        } else {
          lines.push(line.trimEnd());
          line = "";
          used = 0;
        }
      }
      if (line === "" && ch === " ") continue;
      line += ch;
      used += w;
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}
