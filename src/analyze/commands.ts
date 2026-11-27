import { readdir } from "node:fs/promises";
import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type Command, registerCommand } from "../cli/main.js";
import { contactSheet, regionAverage, samplePixel, sceneChanges, toHex } from "../media/ffmpeg.js";
import { isDir, readJson, readText } from "../pack/files.js";
import { isObject } from "../pack/types.js";
import { cutStats } from "./cuts.js";
import { writeDraft } from "./draft.js";
import { checkMeasurements, type Measurements } from "./measurements.js";
import { parseSrt, transcriptStats } from "./srt.js";

const transcript: Command = async (args, io) => {
  const { positionals } = parseCommandArgs(args, {}, 1);
  const file = path.resolve(io.cwd, positionals[0] as string);
  const text = await readText(file);
  if (text === undefined) throw new UsageError(`SRT file not found: ${file}`);
  const { cues, skipped } = parseSrt(text);
  const stats = transcriptStats(cues, skipped);
  const lines = [
    `${stats.cues} cues over ${stats.durationSec} s (${stats.skipped} skipped), ${stats.sentences} sentences`,
    `cue length: average ${stats.avgCueSec} s, longest ${stats.longestCueSec} s`,
    `words per minute: ${stats.unitsPerMinute.join(", ") || "none"}`,
  ];
  return { exit: 0, result: { stats }, text: lines.join("\n") };
};

const cuts: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { duration: { type: "string" } }, 1);
  const file = path.resolve(io.cwd, positionals[0] as string);
  if ((await readText(file)) === undefined) throw new UsageError(`cuts file not found: ${file}`);
  const raw = await readJson(file);
  if (!isObject(raw) || !Array.isArray(raw.cutsSec) || !raw.cutsSec.every((n) => typeof n === "number")) {
    throw new UsageError(`cuts file must be {"durationSec": n, "cutsSec": [numbers]}: ${file}`);
  }
  const given = values.duration === undefined ? raw.durationSec : Number(values.duration);
  if (typeof given !== "number" || !Number.isFinite(given) || given <= 0) {
    throw new UsageError("give the video duration: durationSec in the file or --duration <seconds>");
  }
  const stats = cutStats(raw.cutsSec as number[], given);
  const s = stats.shotSec;
  const text = `${stats.count} cuts, ${stats.cutsPerMinute} per minute; shots average ${s.avg} s, median ${s.median} s, from ${s.min} to ${s.max} s`;
  return { exit: 0, result: { stats }, text };
};

/** Whole numbers written as "a,b" or "a,b,c,d"; anything else is a usage error naming the flag. */
function numbers(flag: string, value: string, count: number): number[] {
  const parts = value.split(",").map((p) => p.trim());
  const nums = parts.map(Number);
  if (parts.length !== count || nums.some((n, i) => parts[i] === "" || !Number.isInteger(n))) {
    const shape = count === 2 ? "x,y" : "x,y,width,height";
    throw new UsageError(`--${flag} must look like ${shape} (whole numbers): ${value}`);
  }
  return nums;
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

const colors: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { at: { type: "string", multiple: true }, region: { type: "string", multiple: true } },
    1,
  );
  const file = path.resolve(io.cwd, positionals[0] as string);
  const points = list(values.at).map((v) => numbers("at", v, 2));
  const regions = list(values.region).map((v) => numbers("region", v, 4));
  if (points.length + regions.length === 0) throw new UsageError("give at least one --at or --region");
  const out: Record<string, unknown>[] = [];
  for (const p of points) out.push({ at: p, hex: toHex(await samplePixel(file, p[0] as number, p[1] as number, io)) });
  for (const r of regions) {
    const [x, y, width, height] = r as [number, number, number, number];
    out.push({ region: r, hex: toHex(await regionAverage(file, { x, y, width, height }, io)) });
  }
  const text = out.map((o) => `${JSON.stringify(o.at ?? o.region)}: ${o.hex}`).join("\n");
  return { exit: 0, result: { colors: out }, text };
};

const motion: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { threshold: { type: "string" } }, 1);
  const file = path.resolve(io.cwd, positionals[0] as string);
  const threshold = values.threshold === undefined ? 0.0005 : Number(values.threshold);
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new UsageError("--threshold must be a number from 0 to 1");
  }
  const { timesSec } = await sceneChanges(file, threshold, io);
  const result = { changedFrames: timesSec.length, firstChangeSec: timesSec[0] ?? null, still: timesSec.length === 0 };
  const text = result.still
    ? "still: no frame changes"
    : `${result.changedFrames} changed frames, the first at ${result.firstChangeSec} s`;
  return { exit: 0, result: { motion: result }, text };
};

const draft: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { measurements: { type: "string" }, force: { type: "boolean" } },
    1,
  );
  const dir = path.resolve(io.cwd, positionals[0] as string);
  if (!(await isDir(dir))) throw new UsageError(`not a folder: ${dir}`);
  if (typeof values.measurements !== "string")
    throw new UsageError("give --measurements <file> (vn-design.measurements/1)");
  const file = path.resolve(io.cwd, values.measurements);
  if ((await readText(file)) === undefined) throw new UsageError(`measurements file not found: ${file}`);
  const raw = await readJson(file);
  const problems = checkMeasurements(raw);
  if (problems.length) throw new UsageError(`${file} is not valid: ${problems.join("; ")}`);
  const r = await writeDraft(
    dir,
    { ...(raw as Measurements), unknown: (raw as Partial<Measurements>).unknown ?? [] },
    { force: values.force === true },
  );
  const lines = [
    ...r.written.map((f) => `wrote ${f}`),
    ...r.skipped.map((f) => `kept ${f} (it has content; use --force to replace it)`),
  ];
  return { exit: 0, result: r, text: lines.join("\n") };
};

const MAX_SHEET_FRAMES = 36;
const PICTURE = /\.(png|jpe?g)$/i;

function positiveInt(values: Record<string, unknown>, flag: string, fallback: number): number {
  const v = values[flag];
  if (v === undefined) return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new UsageError(`--${flag} must be a positive whole number`);
  return n;
}

/** Pictures of a folder in name order (numbers inside names sort as numbers). */
async function pictures(dir: string, skip: string[] = []): Promise<string[]> {
  const names = (await readdir(dir).catch(() => [])).filter((n) => PICTURE.test(n) && !skip.includes(n));
  return names.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).map((n) => path.join(dir, n));
}

async function makeSheet(files: string[], out: string, columns: number, tileWidth: number, io: Io) {
  if (files.length > MAX_SHEET_FRAMES)
    throw new UsageError(`a sheet holds at most ${MAX_SHEET_FRAMES} frames, got ${files.length}`);
  await contactSheet(files, out, { columns, tileWidth }, io);
  return { out, frames: files.length, columns, tileWidth };
}

const sheet: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(
    args,
    { out: { type: "string" }, columns: { type: "string" }, "tile-width": { type: "string" } },
    1,
  );
  if (typeof values.out !== "string") throw new UsageError("give --out <file.png>");
  const dir = path.resolve(io.cwd, positionals[0] as string);
  const files = await pictures(dir);
  if (files.length === 0) throw new UsageError(`no pictures (png, jpg) in ${dir}`);
  const r = await makeSheet(
    files,
    path.resolve(io.cwd, values.out),
    positiveInt(values, "columns", 4),
    positiveInt(values, "tile-width", 320),
    io,
  );
  return { exit: 0, result: r, text: `wrote ${r.out} (${r.frames} frames)` };
};

const board: Command = async (args, io) => {
  const { values, positionals } = parseCommandArgs(args, { columns: { type: "string" } }, 1);
  const dir = path.join(path.resolve(io.cwd, positionals[0] as string), "00-style-board");
  const files = await pictures(dir, ["board.png"]);
  if (files.length === 0)
    throw new UsageError(`no pictures (png, jpg) in ${dir}: put the style board frames in 00-style-board`);
  const r = await makeSheet(files, path.join(dir, "board.png"), positiveInt(values, "columns", 4), 320, io);
  return { exit: 0, result: r, text: `wrote ${r.out} (${r.frames} frames)` };
};

registerCommand("analyze transcript", transcript);
registerCommand("analyze cuts", cuts);
registerCommand("analyze colors", colors);
registerCommand("analyze motion", motion);
registerCommand("analyze draft", draft);
registerCommand("analyze sheet", sheet);
registerCommand("analyze board", board);
