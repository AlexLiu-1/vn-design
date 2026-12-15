// Score the boundary reader on videos whose boundaries are known. Not part of the tests: run it before and after a change to
// the boundary reader and compare the numbers. The videos and the spec stay outside the repository (they are somebody's work).
//
// The spec is a JSON file:
//   { "videos": [ { "file": "<absolute path>", "provenance": "<where the truth comes from>", "holdout": false,
//                   "boundaries": [ { "at": 2.0, "length": 0.4, "kind": "wipe" } ] } ] }
// "at" is the start of the boundary in seconds (a cut: the first frame of the new picture), "length" and "kind" are optional.
// Provenance, best first: a production record (the project the video was exported from), a platform label, "eyes" (looked at
// by a person: write "doubtful" if unsure). A video with "holdout": true is only to be looked at after the rules are set:
// it is reported apart, so that a rule tuned on the other videos is judged on pictures it has not seen.
//
// Usage: npm run build && node scripts/eval-boundaries.mjs <spec.json> [--tolerance 0.15] [--width 96] [--json out.json]
import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { detectChanges } from "../dist/video/boundaries.js";
import { readFrames } from "../dist/video/frames.js";

const io = { env: process.env, platform: process.platform, home: os.homedir() };
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { tolerance: { type: "string", default: "0.15" }, width: { type: "string", default: "96" }, json: { type: "string" } },
});
if (positionals.length !== 1) throw new Error("give the spec file");
const spec = JSON.parse(await readFile(positionals[0], "utf8"));
const tolerance = Number(values.tolerance);

const rows = [];
for (const v of spec.videos) {
  const frames = await readFrames(v.file, io, { width: Number(values.width) });
  const { boundaries } = detectChanges(frames);
  // a boundary is found when a reading starts within the tolerance of the truth, or lies over its whole length
  const used = new Set();
  let found = 0;
  let kindRight = 0;
  let kindKnown = 0;
  for (const t of v.boundaries) {
    const end = t.at + (t.length ?? 0);
    const i = boundaries.findIndex((b, k) => !used.has(k) && b.startSec <= end + tolerance && b.endSec >= t.at - tolerance);
    if (i < 0) continue;
    used.add(i);
    found++;
    if (t.kind) {
      kindKnown++;
      if (boundaries[i].kind === t.kind) kindRight++;
    }
  }
  rows.push({
    file: path.basename(v.file),
    holdout: v.holdout === true,
    provenance: v.provenance ?? "unknown",
    truth: v.boundaries.length,
    read: boundaries.length,
    found,
    extra: boundaries.length - used.size,
    kindRight,
    kindKnown,
  });
}

const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "-");
const block = (label, list) =>
  list.length
    ? [
        `${label}: ${list.length} videos, ${sum(list, "truth")} boundaries`,
        `  recall ${pct(sum(list, "found"), sum(list, "truth"))} (found ${sum(list, "found")}), precision ${pct(sum(list, "found"), sum(list, "read"))} (${sum(list, "extra")} extra readings), kind right ${pct(sum(list, "kindRight"), sum(list, "kindKnown"))}`,
      ]
    : [`${label}: none${label === "holdout" ? " (add videos made after the last change to the rules)" : ""}`];
console.log(
  [
    ...block("tuned on", rows.filter((r) => !r.holdout)),
    ...block("holdout", rows.filter((r) => r.holdout)),
    "",
    "| video | truth | read | found | extra | provenance |",
    "|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.file}${r.holdout ? " (holdout)" : ""} | ${r.truth} | ${r.read} | ${r.found} | ${r.extra} | ${r.provenance} |`),
  ].join("\n"),
);
if (values.json) await writeFile(values.json, JSON.stringify({ tolerance, rows }, null, 2));
