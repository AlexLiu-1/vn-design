import { UsageError } from "../cli/errors.js";
import { round3 } from "./round.js";

export interface Span {
  startSec: number;
  endSec: number;
}

/** Whether two time ranges share some time (touching ends do not count). */
export const spansOverlap = (a: Span, b: Span): boolean => a.startSec < b.endSec && b.startSec < a.endSec;

/** The time range of a clip: an object with finite numbers, 0 <= startSec < endSec. Anything else is a usage error naming `at`. */
export function spanOf(value: unknown, at: string): Span {
  const v = value as Record<string, unknown> | null;
  const ok =
    typeof v === "object" &&
    v !== null &&
    typeof v.startSec === "number" &&
    typeof v.endSec === "number" &&
    Number.isFinite(v.startSec) &&
    Number.isFinite(v.endSec) &&
    v.startSec >= 0 &&
    v.startSec < v.endSec;
  if (!ok) throw new UsageError(`${at} needs startSec and endSec (numbers, 0 <= startSec < endSec)`);
  return { startSec: v.startSec as number, endSec: v.endSec as number };
}

/** Where each range starts when the ranges play one after another: [0, length 1, length 1 + length 2, ...]. */
export function startsOf(lengths: number[]): number[] {
  let at = 0;
  return lengths.map((d) => {
    const start = round3(at);
    at += d;
    return start;
  });
}
