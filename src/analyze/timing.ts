import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";

/** A stretch of silence in the voice (seconds), as analyze_audio reports it. */
export interface Silence {
  startSec: number;
  endSec: number;
}

/** One piece VN's text to speech voiced: a voiced caption with its text and its times on the timeline. */
export interface Chunk {
  text: string;
  startSec: number;
  endSec: number;
}

export interface SentenceTime {
  text: string;
  startSec: number;
  endSec: number;
  /** Silences inside the sentence that match its commas. */
  pauses: [number, number][];
}

export interface Timing {
  voEnd: number;
  sentences: SentenceTime[];
  /** What had to be estimated: a sentence boundary or a comma pause no silence matched. */
  unmatched: string[];
  /** Why the chunks were not used, when they were not. */
  warnings: string[];
  chunksUsed: boolean;
}

export interface TimingInput {
  sentences: string[];
  silences: Silence[];
  /** The voice chunks, in order: each ends where a sentence ends. */
  chunks?: Chunk[];
  /** Where the voice stops (the start of the silence after it). */
  voEnd: number;
  window?: number;
}

/** Written as code points: this repository holds English text only. */
const chars = (...codes: number[]) => new Set(codes.map((c) => String.fromCharCode(c)));
/** Comma marks: , ; : and the ideographic comma, enumeration comma, semicolon and colon. */
const COMMA = new Set([...chars(0xff0c, 0x3001, 0xff1b, 0xff1a), ",", ";", ":"]);
/** Sentence end marks: ? ! and the ideographic full stop, question mark and exclamation mark. */
const END = new Set([...chars(0x3002, 0xff1f, 0xff01), "?", "!"]);
/** A character that is spoken: a Chinese character, a letter or a digit. */
const isWord = (ch: string) =>
  /[A-Za-z0-9]/.test(ch) || ((ch.codePointAt(0) as number) >= 0x4e00 && (ch.codePointAt(0) as number) <= 0x9fff);
/** A silence this close to a chunk end (seconds) is the seam between two chunks. */
const SEAM = 0.3;
/** How far (seconds) a sentence boundary may be from where its length says it should be. */
const WINDOW = 2.0;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

const charWeight = (ch: string) => (isWord(ch) ? 1 : 0) + (COMMA.has(ch) ? 1 : 0) + (END.has(ch) ? 2 : 0);
const weight = (s: string) => [...s].reduce((n, ch) => n + charWeight(ch), 0);

/** Relative position (0 to 1) of each comma inside a sentence, by character weight. */
function commaFractions(s: string): number[] {
  const total = Math.max(weight(s), 1);
  const out: number[] = [];
  let acc = 0;
  for (const ch of s) {
    acc += charWeight(ch);
    if (COMMA.has(ch)) out.push(acc / total);
  }
  return out;
}

/** Letters and digits only, in lower case: what two spellings of the same text have in common. */
const squash = (s: string) => [...s.toLowerCase()].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).join("");

interface Span {
  first: number;
  last: number;
  startSec: number;
  endSec: number;
}

/**
 * The sentences each voice chunk holds, by matching the chunks' text to the narration in order. A chunk that ends in
 * the middle of a sentence is joined to the next one. Chunks that do not fit give no spans and the reason.
 */
function chunkSpans(sentences: string[], chunks: Chunk[], voEnd: number): { spans?: Span[]; why?: string } {
  const bad = (why: string) => ({ why });
  for (const [k, c] of chunks.entries()) {
    const n = k + 1;
    if (!(c.endSec > c.startSec)) return bad(`chunk ${n} ends before it starts`);
    if (k > 0 && c.endSec <= (chunks[k - 1] as Chunk).endSec) return bad(`chunk ${n} does not end after chunk ${k}`);
    if (k < chunks.length - 1 && c.endSec >= voEnd) return bad(`chunk ${n} ends after the voice (${voEnd} s)`);
  }
  const spans: Span[] = [];
  let i = 0;
  let acc = "";
  let got = "";
  let first = 0;
  let spanStart = (chunks[0] as Chunk).startSec;
  for (const [k, c] of chunks.entries()) {
    acc += squash(c.text);
    while (i < sentences.length && got.length < acc.length) {
      got += squash(sentences[i] as string);
      i += 1;
    }
    if (acc !== "" && got === acc) {
      spans.push({ first, last: i - 1, startSec: spanStart, endSec: c.endSec });
      first = i;
      acc = "";
      got = "";
      spanStart = chunks[k + 1]?.startSec ?? 0;
    } else if (!(got.length > acc.length && got.startsWith(acc))) {
      return bad(`chunk ${k + 1} does not match the narration`);
    }
  }
  if (acc !== "") return bad("the last chunk ends in the middle of a sentence");
  if (i !== sentences.length) return bad(`the chunks cover ${i} of ${sentences.length} sentences`);
  return { spans };
}

/** Assign silences to the sentence boundaries, then to the commas inside each sentence. */
function assign(input: TimingInput, spans: Span[], sil: [number, number][]): Omit<Timing, "warnings" | "chunksUsed"> {
  const { sentences, voEnd } = input;
  const window = input.window ?? WINDOW;
  const used = new Set<number>();
  const bounds: [number, number][] = [];
  const exact = new Set<number>();
  const w = sentences.map(weight);
  let last = 0;
  for (const [si, span] of spans.entries()) {
    const isLast = si === spans.length - 1;
    const spanEnd = isLast ? voEnd : span.endSec;
    // a silence at the end of a chunk is the seam to the next chunk, never a boundary inside this one
    const innerLimit = isLast ? spanEnd : spanEnd - SEAM;
    last = Math.max(last, span.startSec);
    for (let i = span.first; i < span.last; i++) {
      // re-anchor after every assigned boundary, so differences in speed do not pile up
      const rest = w.slice(i, span.last + 1).reduce((a, b) => a + b, 0);
      const share = rest > 0 ? (w[i] as number) / rest : 1 / (span.last - i + 1);
      const e = last + (spanEnd - last) * share;
      let best = -1;
      let cost = Number.POSITIVE_INFINITY;
      for (const [j, [a, b]] of sil.entries()) {
        const mid = (a + b) / 2;
        if (used.has(j) || a <= last || b >= innerLimit || Math.abs(mid - e) > window) continue;
        const c = Math.abs(mid - e) - 0.6 * Math.min(b - a, 1);
        if (c < cost) {
          best = j;
          cost = c;
        }
      }
      if (best < 0) {
        bounds.push([e, e]);
      } else {
        used.add(best);
        bounds.push(sil[best] as [number, number]);
        last = (sil[best] as [number, number])[1];
      }
    }
    if (!isLast) {
      let seam = -1;
      let near = Number.POSITIVE_INFINITY;
      for (const [j, [a, b]] of sil.entries()) {
        const d = Math.abs((a + b) / 2 - span.endSec);
        if (!used.has(j) && a - SEAM <= span.endSec && span.endSec <= b + SEAM && d < near) {
          seam = j;
          near = d;
        }
      }
      if (seam >= 0) {
        used.add(seam);
        bounds.push(sil[seam] as [number, number]);
        last = (sil[seam] as [number, number])[1];
      } else {
        bounds.push([span.endSec, span.endSec]);
        last = span.endSec;
      }
      exact.add(bounds.length - 1);
    }
  }
  const out: SentenceTime[] = [];
  const unmatched: string[] = [];
  for (const [i, text] of sentences.entries()) {
    const startSec = i === 0 ? 0 : (bounds[i - 1] as [number, number])[1];
    const endSec = i === sentences.length - 1 ? voEnd : (bounds[i] as [number, number])[0];
    if (
      i < sentences.length - 1 &&
      !exact.has(i) &&
      (bounds[i] as [number, number])[0] === (bounds[i] as [number, number])[1]
    ) {
      unmatched.push(`sentence boundary after #${i + 1} (estimated)`);
    }
    const inside = sil.flatMap(([a, b], k) => (!used.has(k) && a > startSec + 0.05 && b < endSec - 0.05 ? [k] : []));
    const pauses: [number, number][] = [];
    for (const f of commaFractions(text)) {
      const e = startSec + (endSec - startSec) * f;
      const free = inside.filter((k) => !used.has(k));
      if (free.length === 0) {
        unmatched.push(`comma in #${i + 1} (estimated)`);
        continue;
      }
      const dist = (k: number) => Math.abs(((sil[k] as [number, number])[0] + (sil[k] as [number, number])[1]) / 2 - e);
      const k = free.reduce((x, y) => (dist(y) < dist(x) ? y : x));
      if (dist(k) > 1.2) {
        unmatched.push(`comma in #${i + 1} (estimated)`);
        continue;
      }
      used.add(k);
      pauses.push([round3((sil[k] as [number, number])[0]), round3((sil[k] as [number, number])[1])]);
    }
    pauses.sort((a, b) => a[0] - b[0]);
    out.push({ text, startSec: round3(startSec), endSec: round3(endSec), pauses });
  }
  return { voEnd, sentences: out, unmatched };
}

const orderly = (t: { sentences: SentenceTime[] }) =>
  t.sentences.every(
    (s, i) => s.endSec > s.startSec && (i === 0 || s.startSec >= (t.sentences[i - 1] as SentenceTime).startSec),
  );

/**
 * When each sentence of a narration starts and ends, and where its comma pauses are, from the silences of the
 * voice. With the voice chunks (which end where a sentence ends) the chunk ends are exact sentence boundaries and
 * only the boundaries inside a chunk are guessed; without them every boundary is guessed from the silences, and a
 * comma pause longer than a seam can be taken for a sentence boundary.
 */
export function sentenceTimes(input: TimingInput): Timing {
  const { sentences } = input;
  const sil = input.silences
    .map((s): [number, number] => [s.startSec, s.endSec])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter(([a, b]) => a > 0.05 && b < input.voEnd - 0.05);
  const whole: Span[] = [{ first: 0, last: sentences.length - 1, startSec: 0, endSec: input.voEnd }];
  const warnings: string[] = [];
  if (input.chunks && input.chunks.length > 0) {
    const { spans, why } = chunkSpans(sentences, input.chunks, input.voEnd);
    if (spans) {
      const t = assign(input, spans, sil);
      if (orderly(t)) return { ...t, warnings, chunksUsed: true };
      warnings.push("chunks ignored: the chunk times do not fit the silences");
    } else {
      warnings.push(`chunks ignored: ${why}`);
    }
  }
  return { ...assign(input, whole, sil), warnings, chunksUsed: false };
}

const fail = (what: string, why: string): never => {
  throw new UsageError(`${what}: ${why}`);
};

/** The narration: a list of sentences, or a storyboard with a `narration` list. */
export function parseNarration(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : isObject(raw) ? raw.narration : undefined;
  if (!Array.isArray(list) || list.length === 0 || !list.every((s) => typeof s === "string" && s.trim() !== "")) {
    return fail("narration", 'must be a list of sentences, or a storyboard with a "narration" list');
  }
  return list as string[];
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The silences: a list of `{startSec, endSec}` or `[start, end]`, or an analyze_audio result with a `silence` list. */
export function parseSilences(raw: unknown): Silence[] {
  const list = Array.isArray(raw) ? raw : isObject(raw) ? raw.silence : undefined;
  if (!Array.isArray(list)) return fail("silences", "must be a list, or an analyze_audio result with a silence list");
  return list.map((s, i) => {
    const pair = Array.isArray(s) ? s : isObject(s) ? [s.startSec, s.endSec] : [];
    if (!finite(pair[0]) || !finite(pair[1])) return fail("silences", `item ${i + 1} needs startSec and endSec`);
    return { startSec: pair[0], endSec: pair[1] };
  });
}

/**
 * The voice chunks: a list of `{text, start, end}` or `{text, startSec, endSec}`, or a get_project captions result
 * with a `captions` list, of which only the voiced captions count when it says which are voiced.
 */
export function parseChunks(raw: unknown): Chunk[] {
  const list = Array.isArray(raw) ? raw : isObject(raw) ? raw.captions : undefined;
  if (!Array.isArray(list)) return fail("chunks", "must be a list, or a get_project captions result");
  const items = list.filter(isObject);
  const voiced = items.filter((c) => c.voiced === true);
  const kept = voiced.length > 0 ? voiced : items;
  if (kept.length === 0) return fail("chunks", "no voiced captions");
  return kept.map((c, i) => {
    const startSec = c.startSec ?? c.start;
    const endSec = c.endSec ?? c.end;
    if (typeof c.text !== "string" || !finite(startSec) || !finite(endSec) || endSec <= startSec) {
      return fail("chunks", `item ${i + 1} needs text, and a start before its end`);
    }
    return { text: c.text, startSec, endSec };
  });
}

/**
 * Where the voice stops when the user does not say: the start of the silence that runs to or past the end of the
 * last chunk, else the end of the last chunk. Without chunks it cannot be told.
 */
export function defaultVoEnd(silences: Silence[], chunks: Chunk[] | undefined): number | undefined {
  const end = chunks?.[chunks.length - 1]?.endSec;
  if (end === undefined) return undefined;
  const trailing = silences
    .filter((s) => s.endSec >= end - 0.5 && s.startSec < end)
    .sort((a, b) => b.startSec - a.startSec)[0];
  return trailing ? trailing.startSec : end;
}
