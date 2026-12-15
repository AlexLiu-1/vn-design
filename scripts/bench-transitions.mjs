// Benchmark the boundary reader on transitions with a known answer: two still textures joined by every ffmpeg `xfade`
// transition at several lengths. Not part of the tests: run it before and after a change to the boundary reader and
// compare the tables.
// Usage: npm run build && node scripts/bench-transitions.mjs [--width 96] [--durations 0.2,0.4,0.8] [--only wipe] [--json out.json]
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { parseArgs } from "node:util";
import { detectBoundaries } from "../dist/video/boundaries.js";
import { readFrames } from "../dist/video/frames.js";
import { findTool } from "../dist/media/ffprobe.js";

const run = promisify(execFile);
const io = { env: process.env, platform: process.platform, home: os.homedir() };

const { values } = parseArgs({
  options: {
    width: { type: "string", default: "96" },
    durations: { type: "string", default: "0.2,0.4,0.8" },
    only: { type: "string" },
    json: { type: "string" },
  },
});
const width = Number(values.width);
const durations = values.durations.split(",").map(Number);

/** Two different still textures (a checkerboard, diagonal stripes), 160x90, the same as the tests use. */
const A = "nullsrc=s=160x90:r=30:d=3,geq=r='if(mod(floor(X/8)+floor(Y/8),2),230,30)':g=40:b=40,format=yuv420p";
const B =
  "nullsrc=s=160x90:r=30:d=3,geq=r=30:g='if(mod(floor((X+Y)/12),2),200,40)':b='if(mod(floor((X+Y)/12),2),60,220)',format=yuv420p";
const OFFSET = 1.0;

/** The kinds a reading may give for each transition and still count as the right family. */
const BLEND = ["dissolve", "fade"];
const WIPE = ["wipe", "mask"];
const families = [
  [/^(fade|fadefast|fadeslow|dissolve|fadegrays|distance)$/, BLEND],
  [/^fade(black|white)$/, ["fade"]],
  [/^(slide|cover|reveal)/, ["slide"]],
  [/^(wipe|smooth|diag|circle|rectcrop|vert|horz|radial)|slice$|wind$/, WIPE],
  [/^(zoomin|squeezeh|squeezev)$/, ["zoom"]],
  [/^hblur$/, ["blur", "dissolve"]],
  [/^pixelize$/, ["glitch", "blur", "dissolve"]],
];
const familyOf = (name) => families.find(([re]) => re.test(name))?.[1] ?? null;

const ffmpeg = await findTool("ffmpeg", io);
if (!ffmpeg) throw new Error("ffmpeg not found on PATH");
const helpRun = await run(ffmpeg, ["-hide_banner", "-h", "filter=xfade"]).catch((e) => e);
const help = `${helpRun.stdout ?? ""}${helpRun.stderr ?? ""}`;
const names = [...help.matchAll(/^\s+(\w+)\s+-?\d*\s*\.{2}FV/gm)]
  .map((m) => m[1])
  .filter((n) => n !== "custom" && familyOf(n) && (!values.only || n.includes(values.only)));
if (!names.length) throw new Error("no xfade transitions found in this ffmpeg");

const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-bench-"));
const rows = [];
const skipped = [];
async function one(name, dur) {
  const file = path.join(dir, `${name}-${dur}.mp4`);
  // some builds of ffmpeg crash on a transition: that clip is left out and named, not counted
  const made = await run(ffmpeg, [
    "-v", "error", "-y",
    "-f", "lavfi", "-i", A, "-f", "lavfi", "-i", B,
    "-filter_complex", `[0][1]xfade=transition=${name}:duration=${dur}:offset=${OFFSET}`,
    "-pix_fmt", "yuv420p", file,
  ]).then(() => true, () => false);
  if (!made) {
    skipped.push(`${name} ${dur} s`);
    return;
  }
  const found = detectBoundaries(await readFrames(file, io, { width }));
  const inside = found.filter((b) => b.startSec >= OFFSET - 0.05 && b.startSec <= OFFSET + dur + 0.05);
  const hit = found.length === 1 && inside.length === 1;
  const family = familyOf(name);
  const kind = inside[0]?.kind ?? null;
  rows.push({ name, dur, count: found.length, kind, found: hit, right: hit && family.includes(kind) });
}
// a few at a time: each one is an ffmpeg encode and a frame read
const jobs = names.flatMap((n) => durations.map((d) => [n, d]));
const POOL = Math.max(1, Math.min(4, os.cpus().length - 1));
await Promise.all(
  Array.from({ length: POOL }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await one(...job);
  }),
);
await rm(dir, { recursive: true, force: true });

rows.sort((x, y) => x.name.localeCompare(y.name) || x.dur - y.dur);
const pct = (k, list = rows) => `${Math.round((100 * list.filter((r) => r[k]).length) / list.length)}%`;
const lines = [
  `width ${width}, ${names.length} transitions x ${durations.length} lengths = ${rows.length} clips`,
  `found (one boundary inside the transition): ${pct("found")}; right family: ${pct("right")}`,
  "",
  "| length | found | right family |",
  "|---|---|---|",
  ...durations.map((d) => {
    const list = rows.filter((r) => r.dur === d);
    return `| ${d} s | ${pct("found", list)} | ${pct("right", list)} |`;
  }),
  "",
  ...(skipped.length ? [`ffmpeg could not make: ${skipped.join(", ")}`, ""] : []),
  "Misses (transition, length: what was read):",
  ...rows
    .filter((r) => !r.right)
    .map((r) => `- ${r.name}, ${r.dur} s: ${r.count} boundar${r.count === 1 ? "y" : "ies"}${r.kind ? `, ${r.kind}` : ""}`),
];
console.log(lines.join("\n"));
if (values.json) await writeFile(values.json, JSON.stringify({ width, durations, rows }, null, 2));
