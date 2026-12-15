import {
  round3
} from "./chunk-NEIM264E.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/util/spans.ts
var spansOverlap = (a, b) => a.startSec < b.endSec && b.startSec < a.endSec;
function spanOf(value, at) {
  const v = value;
  const ok = typeof v === "object" && v !== null && typeof v.startSec === "number" && typeof v.endSec === "number" && Number.isFinite(v.startSec) && Number.isFinite(v.endSec) && v.startSec >= 0 && v.startSec < v.endSec;
  if (!ok) throw new UsageError(`${at} needs startSec and endSec (numbers, 0 <= startSec < endSec)`);
  return { startSec: v.startSec, endSec: v.endSec };
}
function startsOf(lengths) {
  let at = 0;
  return lengths.map((d) => {
    const start = round3(at);
    at += d;
    return start;
  });
}

export {
  spansOverlap,
  spanOf,
  startsOf
};
