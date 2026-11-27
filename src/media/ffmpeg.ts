import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { platformInfo } from "../platform/index.js";
import { findTool } from "./ffprobe.js";

const run = promisify(execFile);

type MediaIo = Pick<Io, "env" | "platform" | "home">;

/** ffmpeg is not installed. vn-design never installs it; the message says how. */
export class ToolMissingError extends UsageError {
  override name = "ToolMissingError";
}

export type Rgb = [number, number, number];

/** Upper case #RRGGBB. */
export function toHex(c: Rgb): string {
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Run ffmpeg with an argument list (never through a shell, so paths may hold spaces and any script). */
export async function runFfmpeg(args: string[], io: MediaIo): Promise<{ stdout: Buffer; stderr: string }> {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg) {
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  }
  try {
    const r = await run(ffmpeg, args, { maxBuffer: 64 * 1024 * 1024, encoding: "buffer" });
    return { stdout: r.stdout, stderr: r.stderr.toString("utf8") };
  } catch (e) {
    const stderr = (e as { stderr?: Buffer }).stderr?.toString("utf8") ?? String(e);
    const tail = stderr.trim().split(/\r?\n/).slice(-3).join(" | ");
    throw new UsageError(`ffmpeg failed: ${tail}`);
  }
}

/** The width and height of a picture or the first video stream of a file. */
export async function imageSize(file: string, io: MediaIo): Promise<{ width: number; height: number }> {
  const { stderr } = await runFfmpeg(["-hide_banner", "-i", file, "-frames:v", "1", "-f", "null", "-"], io);
  const m = /Video:.*?, (\d{1,5})x(\d{1,5})[ ,[]/.exec(stderr);
  if (!m) throw new UsageError(`cannot read the size of ${file}`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

async function firstPixel(file: string, filter: string, io: MediaIo): Promise<Rgb> {
  const { stdout } = await runFfmpeg(
    ["-v", "error", "-i", file, "-vf", filter, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
    io,
  );
  if (stdout.length < 3) throw new UsageError(`cannot read a pixel of ${file}`);
  return [stdout[0] as number, stdout[1] as number, stdout[2] as number];
}

/** The color of one pixel; x and y are pixel coordinates from the top left. */
export async function samplePixel(file: string, x: number, y: number, io: MediaIo): Promise<Rgb> {
  const { width, height } = await imageSize(file, io);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
    throw new UsageError(`point ${x},${y} is outside the ${width}x${height} picture`);
  }
  return firstPixel(file, `crop=1:1:${x}:${y}`, io);
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The average color of a rectangle, in pixel coordinates. */
export async function regionAverage(file: string, r: Region, io: MediaIo): Promise<Rgb> {
  const size = await imageSize(file, io);
  const ints = [r.x, r.y, r.width, r.height].every(Number.isInteger);
  if (
    !ints ||
    r.x < 0 ||
    r.y < 0 ||
    r.width < 1 ||
    r.height < 1 ||
    r.x + r.width > size.width ||
    r.y + r.height > size.height
  ) {
    throw new UsageError(
      `region ${r.x},${r.y},${r.width},${r.height} is outside the ${size.width}x${size.height} picture`,
    );
  }
  return firstPixel(file, `crop=${r.width}:${r.height}:${r.x}:${r.y},scale=1:1:flags=area`, io);
}

/** Times at which the picture changes by more than `threshold` (0 to 1) from the frame before. */
export async function sceneChanges(file: string, threshold: number, io: MediaIo): Promise<{ timesSec: number[] }> {
  const { stderr } = await runFfmpeg(
    ["-hide_banner", "-i", file, "-an", "-vf", `select=gt(scene\\,${threshold}),metadata=print`, "-f", "null", "-"],
    io,
  );
  const timesSec = [...stderr.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1]));
  return { timesSec };
}

/** One picture made of the frames in rows: each scaled to `tileWidth`, `columns` per row, the last row padded with black. */
export async function contactSheet(
  frames: string[],
  out: string,
  opts: { columns: number; tileWidth: number },
  io: MediaIo,
): Promise<void> {
  const first = await imageSize(frames[0] as string, io);
  const evenHeight = Math.max(2, Math.round((opts.tileWidth * first.height) / first.width / 2) * 2);
  const rows = Math.ceil(frames.length / opts.columns);
  const scaled = frames.map((_, i) => `[${i}:v]scale=${opts.tileWidth}:${evenHeight}[t${i}]`);
  const layout = frames
    .map((_, i) => `${(i % opts.columns) * opts.tileWidth}_${Math.floor(i / opts.columns) * evenHeight}`)
    .join("|");
  const stack =
    frames.length === 1
      ? "[t0]null[s]"
      : `${frames.map((_, i) => `[t${i}]`).join("")}xstack=inputs=${frames.length}:layout=${layout}[s]`;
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
      out,
    ],
    io,
  );
}

/** How much edge there is in a picture, 0 (flat) to 1: the mean gradient (Sobel) of its 256x256 gray copy. */
export async function edgeDetail(file: string, io: MediaIo): Promise<number> {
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
      "pipe:1",
    ],
    io,
  );
  if (stdout.length === 0) throw new UsageError(`cannot read the pixels of ${file}`);
  let sum = 0;
  for (const v of stdout) sum += v;
  return sum / stdout.length / 255;
}

/** The pictures' pixels at 64x64 (or the part given), as rgb24 bytes. */
async function smallRgb(file: string, region: Region | undefined, io: MediaIo): Promise<Buffer> {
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
      "pipe:1",
    ],
    io,
  );
  if (stdout.length < 64 * 64 * 3) throw new UsageError(`cannot read the pixels of ${file}`);
  return stdout;
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pixelAt = (buf: Buffer, i: number): Rgb => [
  buf[i * 3] as number,
  buf[i * 3 + 1] as number,
  buf[i * 3 + 2] as number,
];

/** The share of a picture (at 64x64) whose pixels are within `maxDistance` of a color. */
export async function colorShare(file: string, color: Rgb, maxDistance: number, io: MediaIo): Promise<number> {
  const buf = await smallRgb(file, undefined, io);
  let n = 0;
  for (let i = 0; i < 64 * 64; i++) if (distance(pixelAt(buf, i), color) <= maxDistance) n++;
  return n / (64 * 64);
}

/** The share of rows of a region (at 64 rows) that hold a pixel unlike the region's top left pixel. */
export async function contentRows(file: string, region: Region, io: MediaIo, maxDistance = 25): Promise<number> {
  const size = await imageSize(file, io);
  if (
    region.x < 0 ||
    region.y < 0 ||
    region.width < 1 ||
    region.height < 1 ||
    region.x + region.width > size.width ||
    region.y + region.height > size.height
  ) {
    throw new UsageError(
      `region ${region.x},${region.y},${region.width},${region.height} is outside the ${size.width}x${size.height} picture`,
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
