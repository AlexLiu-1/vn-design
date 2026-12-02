import { UsageError } from "../cli/errors.js";
import type { PageFact } from "../sequence/types.js";
import { round3 } from "../util/round.js";
import { startsOf } from "../util/spans.js";
import { type ScriptPage, scriptSentences } from "./script.js";

/** When one sentence of the narration starts and ends (seconds). */
export interface TimedSentence {
  startSec: number;
  endSec: number;
}

export type Page = PageFact;

/** Pages of cards without narration: every page lasts `eachSec`, one after another from 0. */
export function pagesEvenly(script: ScriptPage[], eachSec: number): Page[] {
  if (!(eachSec > 0)) throw new UsageError("--each-sec: give a number of seconds above 0");
  return script.map((p, i) => ({
    id: p.id,
    title: p.title,
    text: p.sentences.join(" "),
    startSec: round3(i * eachSec),
    endSec: round3((i + 1) * eachSec),
    durationSec: round3(eachSec),
  }));
}

/**
 * The time of each page: the first starts at 0, every other where its first sentence starts, so the pages tile the
 * narration with no gap and no overlap, and the last ends `tailSec` (default 0.5) after the last sentence.
 */
export function pagesFromTiming(
  script: ScriptPage[],
  times: TimedSentence[],
  opts: { tailSec?: number | undefined } = {},
): Page[] {
  const total = scriptSentences(script).length;
  if (times.length !== total) {
    throw new UsageError(
      `the script has ${total} sentences but the timing has ${times.length}: run analyze timing on the sentences of explain sentences`,
    );
  }
  times.forEach((t, i) => {
    if (!(t.endSec > t.startSec) || (i > 0 && t.startSec < (times[i - 1] as TimedSentence).startSec)) {
      throw new UsageError(`the timing is out of order at sentence ${i + 1}`);
    }
  });
  const tail = opts.tailSec ?? 0.5;
  // The index of the first sentence of each page.
  const first = startsOf(script.map((p) => p.sentences.length));
  const begin = (i: number) => (times[first[i] as number] as TimedSentence).startSec;
  return script.map((p, i) => {
    const startSec = i === 0 ? 0 : begin(i);
    const endSec = i === script.length - 1 ? (times[total - 1] as TimedSentence).endSec + tail : begin(i + 1);
    return {
      id: p.id,
      title: p.title,
      text: p.sentences.join(" "),
      startSec: round3(startSec),
      endSec: round3(endSec),
      durationSec: round3(endSec - startSec),
    };
  });
}
