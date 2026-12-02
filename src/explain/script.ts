import { SENTENCE_END } from "../analyze/srt.js";
import { UsageError } from "../cli/errors.js";
import { stripBom } from "../pack/files.js";
import { CLOSERS, charSet } from "../text/chars.js";

export interface ScriptPage {
  id: string;
  title: string;
  sentences: string[];
}

/** Marks that end a sentence even without a space after them (the ideographic ones). */
const WIDE_END = charSet(0x3002, 0xff1f, 0xff01);

/** The sentences of a text: each ends at . ? ! followed by a space or the end, or at an ideographic end mark. */
export function splitScriptSentences(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  const out: string[] = [];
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

/**
 * A script is pages: a line starting with "# " is a page title, and the text after it, up to the next title, is what
 * the narration says on that page. Blank lines are ignored. A page of cards without narration may be a heading alone
 * (`bodyOptional`); a narrated page must say something.
 */
export function parseScript(text: string, opts: { bodyOptional?: boolean } = {}): ScriptPage[] {
  if (!/^#\s+\S/m.test(text))
    throw new UsageError('script: no page heading: start each page with a line like "# Title"');
  const pages: { title: string; body: string[] }[] = [];
  for (const line of stripBom(text).split(/\r?\n/)) {
    const heading = /^#\s+(.+?)\s*$/.exec(line);
    if (heading) pages.push({ title: heading[1] as string, body: [] });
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

/** Every sentence of the script in reading order: the list `analyze timing` takes as the narration. */
export const scriptSentences = (pages: ScriptPage[]): string[] => pages.flatMap((p) => p.sentences);
