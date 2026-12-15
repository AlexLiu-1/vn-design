import {
  findTool
} from "./chunk-TYOALUQW.mjs";
import {
  platformInfo
} from "./chunk-7AK6HYRQ.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/media/ffmpeg.ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";
var run = promisify(execFile);
var ToolMissingError = class extends UsageError {
  name = "ToolMissingError";
};
function parseHexColor(text) {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(text.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function toHex(c) {
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
async function runFfmpeg(args, io) {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg) {
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  }
  try {
    const r = await run(ffmpeg, args, { maxBuffer: 64 * 1024 * 1024, encoding: "buffer" });
    return { stdout: r.stdout, stderr: r.stderr.toString("utf8") };
  } catch (e) {
    const stderr = e.stderr?.toString("utf8") ?? String(e);
    const tail = stderr.trim().split(/\r?\n/).slice(-3).join(" | ");
    throw new UsageError(`ffmpeg failed: ${tail}`);
  }
}
async function imageSize(file, io) {
  const { stderr } = await runFfmpeg(["-hide_banner", "-i", file, "-frames:v", "1", "-f", "null", "-"], io);
  const m = /Video:.*?, (\d{1,5})x(\d{1,5})[ ,[]/.exec(stderr);
  if (!m) throw new UsageError(`cannot read the size of ${file}`);
  return { width: Number(m[1]), height: Number(m[2]) };
}
async function firstPixel(file, filter, io) {
  const { stdout } = await runFfmpeg(
    ["-v", "error", "-i", file, "-vf", filter, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
    io
  );
  if (stdout.length < 3) throw new UsageError(`cannot read a pixel of ${file}`);
  return [stdout[0], stdout[1], stdout[2]];
}
async function samplePixel(file, x, y, io) {
  const { width, height } = await imageSize(file, io);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
    throw new UsageError(`point ${x},${y} is outside the ${width}x${height} picture`);
  }
  return firstPixel(file, `crop=1:1:${x}:${y}`, io);
}
async function regionAverage(file, r, io) {
  const size = await imageSize(file, io);
  const ints = [r.x, r.y, r.width, r.height].every(Number.isInteger);
  if (!ints || r.x < 0 || r.y < 0 || r.width < 1 || r.height < 1 || r.x + r.width > size.width || r.y + r.height > size.height) {
    throw new UsageError(
      `region ${r.x},${r.y},${r.width},${r.height} is outside the ${size.width}x${size.height} picture`
    );
  }
  return firstPixel(file, `crop=${r.width}:${r.height}:${r.x}:${r.y},scale=1:1:flags=area`, io);
}
async function contactSheet(frames, out, opts, io) {
  const first = await imageSize(frames[0], io);
  const evenHeight = Math.max(2, Math.round(opts.tileWidth * first.height / first.width / 2) * 2);
  const rows = Math.ceil(frames.length / opts.columns);
  const scaled = frames.map((_, i) => `[${i}:v]scale=${opts.tileWidth}:${evenHeight}[t${i}]`);
  const layout = frames.map((_, i) => `${i % opts.columns * opts.tileWidth}_${Math.floor(i / opts.columns) * evenHeight}`).join("|");
  const stack = frames.length === 1 ? "[t0]null[s]" : `${frames.map((_, i) => `[t${i}]`).join("")}xstack=inputs=${frames.length}:layout=${layout}[s]`;
  const pad = `[s]pad=${opts.columns * opts.tileWidth}:${rows * evenHeight}:0:0:color=black[o]`;
  await runFfmpeg(
    [
      "-v",
      "error",
      "-y",
      ...frames.flatMap((f) => ["-i", f]),
      "-filter_complex",
      [...scaled, stack, pad].join(";"),
      "-map",
      "[o]",
      "-frames:v",
      "1",
      out
    ],
    io
  );
}
async function edgeDetail(file, io) {
  const { stdout } = await runFfmpeg(
    [
      "-v",
      "error",
      "-i",
      file,
      "-vf",
      "scale=256:256,format=gray,sobel",
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "gray",
      "pipe:1"
    ],
    io
  );
  if (stdout.length === 0) throw new UsageError(`cannot read the pixels of ${file}`);
  let sum = 0;
  for (const v of stdout) sum += v;
  return sum / stdout.length / 255;
}
async function smallRgb(file, region, io) {
  const crop = region ? `crop=${region.width}:${region.height}:${region.x}:${region.y},` : "";
  const { stdout } = await runFfmpeg(
    [
      "-v",
      "error",
      "-i",
      file,
      "-vf",
      `${crop}scale=64:64:flags=area`,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1"
    ],
    io
  );
  if (stdout.length < 64 * 64 * 3) throw new UsageError(`cannot read the pixels of ${file}`);
  return stdout;
}
var distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
var pixelAt = (buf, i) => [
  buf[i * 3],
  buf[i * 3 + 1],
  buf[i * 3 + 2]
];
async function colorShare(file, color, maxDistance, io) {
  const buf = await smallRgb(file, void 0, io);
  let n = 0;
  for (let i = 0; i < 64 * 64; i++) if (distance(pixelAt(buf, i), color) <= maxDistance) n++;
  return n / (64 * 64);
}
async function contentRows(file, region, io, maxDistance = 25) {
  const size = await imageSize(file, io);
  if (region.x < 0 || region.y < 0 || region.width < 1 || region.height < 1 || region.x + region.width > size.width || region.y + region.height > size.height) {
    throw new UsageError(
      `region ${region.x},${region.y},${region.width},${region.height} is outside the ${size.width}x${size.height} picture`
    );
  }
  const buf = await smallRgb(file, region, io);
  const corner = pixelAt(buf, 0);
  let rows = 0;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      if (distance(pixelAt(buf, y * 64 + x), corner) > maxDistance) {
        rows++;
        break;
      }
    }
  }
  return rows / 64;
}

export {
  ToolMissingError,
  parseHexColor,
  toHex,
  imageSize,
  samplePixel,
  regionAverage,
  contactSheet,
  edgeDetail,
  colorShare,
  contentRows
};
