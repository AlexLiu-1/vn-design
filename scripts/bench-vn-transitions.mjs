// Benchmark the boundary reader on VN's own transitions: a VN project of two still pictures joined by each of VN's
// transitions, exported from VN, with a truth file that says where each transition is. Not part of the tests: run it
// before and after a change to the boundary reader and compare the tables.
// The truth file: {"video": "<export>", "requestedSec": 0.5, "items": [{"type", "storedSec", "startSec", "endSec"}]}
// Usage: npm run build && node scripts/bench-vn-transitions.mjs <truth.json> [more.json ...] [--width 96] [--json out.json]
import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import { parseArgs } from "node:util";
import { detectBoundaries } from "../dist/video/boundaries.js";
import { readFrames } from "../dist/video/frames.js";
import { withAdvice } from "../dist/video/report.js";

const io = { env: process.env, platform: process.platform, home: os.homedir() };
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { width: { type: "string", default: "96" }, json: { type: "string" } },
});
if (!positionals.length) throw new Error("give one or more truth files");
const width = Number(values.width);

/** Seconds read on each side of a transition: less than half a clip, so the neighbouring transitions stay out. */
const MARGIN = 0.8;
/** How far outside the transition a reading may start and still be the same change. */
const SLACK = 0.1;

const rows = [];
for (const file of positionals) {
  const truth = JSON.parse(await readFile(file, "utf8"));
  for (const t of truth.items) {
    const start = Math.max(0, t.startSec - MARGIN);
    const frames = await readFrames(truth.video, io, { width, start, duration: t.endSec - t.startSec + 2 * MARGIN });
    const found = withAdvice(detectBoundaries(frames));
    const inside = found.filter((b) => b.endSec >= t.startSec - SLACK && b.startSec <= t.endSec + SLACK);
    const one = found.length === 1 && inside.length === 1;
    const vn = inside[0]?.vn;
    const named = vn?.support === "supported" && vn.type === t.type;
    const candidate = vn?.support === "candidates" ? vn.types.includes(t.type) : (vn?.candidates ?? []).includes(t.type);
    const matches = one ? (inside[0].vnMatches ?? []) : [];
    rows.push({
      type: t.type,
      fp1: matches[0]?.type === t.type,
      fp3: matches.some((m) => m.type === t.type),
      fpDistance: matches[0]?.distance ?? null,
      fpBest: matches[0]?.type ?? null,
      sec: t.storedSec,
      // how far the reading's start and length are from the truth, in seconds
      startError: inside[0] ? Math.abs(inside[0].startSec - t.startSec) : null,
      lengthError: inside[0] ? Math.abs(inside[0].durationSec - (t.endSec - t.startSec)) : null,
      count: found.length,
      read: inside[0] ? [inside[0].kind, inside[0].direction ?? inside[0].via ?? ""].join(" ").trim() : null,
      advice: vn?.support === "supported" ? vn.type : (vn?.support ?? null),
      found: one,
      named: one && named,
      offered: one && (named || candidate),
      // the advice, its candidates or the presets whose looks are nearest: what the reader would preview
      previewed: one && (named || candidate || matches.some((m) => m.type === t.type)),
    });
  }
}

const mean = (k) => {
  const v = rows.map((r) => r[k]).filter((x) => x !== null);
  return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : "-";
};
const pct = (k, list = rows) => `${Math.round((100 * list.filter((r) => r[k]).length) / Math.max(1, list.length))}%`;
const lengths = [...new Set(rows.map((r) => r.sec))].sort((x, y) => x - y);
const lines = [
  `width ${width}, ${rows.length} VN transitions`,
  `found (one boundary on the transition): ${pct("found")}; advice names the VN type: ${pct("named")}; named or among the candidates: ${pct("offered")}`,
  `mean error of the start: ${mean("startError")} s; of the length: ${mean("lengthError")} s`,
  `nearest look is the VN type: ${pct("fp1")}; among the three nearest: ${pct("fp3")}`,
  `the VN type is named, a candidate or among the nearest looks: ${pct("previewed")}`,
  "",
  "| length | found | named | named or candidate |",
  "|---|---|---|---|",
  ...lengths.map((s) => {
    const list = rows.filter((r) => r.sec === s);
    return `| ${s} s | ${pct("found", list)} | ${pct("named", list)} | ${pct("offered", list)} |`;
  }),
  "",
  "Not named (type, length: boundaries, reading, advice):",
  ...rows
    .filter((r) => !r.named)
    .map((r) => `- ${r.type}, ${r.sec} s: ${r.count}, ${r.read ?? "-"}, ${r.advice ?? "-"}`),
];
console.log(lines.join("\n"));
if (values.json) await writeFile(values.json, JSON.stringify({ width, rows }, null, 2));
