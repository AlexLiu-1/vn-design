import { spawn } from "node:child_process";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { ToolMissingError } from "../media/ffmpeg.js";
import { findTool, probe, probeColorSpace } from "../media/ffprobe.js";
import { platformInfo } from "../platform/index.js";

type MediaIo = Pick<Io, "env" | "platform" | "home">;

/** Small rgb24 pictures of a video, one per frame, with the time of each frame in the whole file. */
export interface Frames {
  width: number;
  height: number;
  fps: number;
  count: number;
  /** Time in the file of the first frame read. */
  startSec: number;
  data: Uint8Array[];
  timeOf(index: number): number;
}

export interface ReadOptions {
  /** Width of the pictures in pixels; the height follows the video's shape. */
  width: number;
  /** Frames per second to keep; the video's own rate when left out. */
  fps?: number;
  start?: number;
  duration?: number;
  /** Only this part of the picture, in the video's own pixels; the width above is then the width of the part. */
  crop?: { x: number; y: number; width: number; height: number };
}

/** What a file is, asked of ffprobe once per file: a command reads one video many times, at several sizes. */
const known = new Map<string, Promise<{ specs: Awaited<ReturnType<typeof probe>>; tagged: boolean }>>();

function describe(file: string, io: MediaIo) {
  let found = known.get(file);
  if (!found) {
    found = Promise.all([probe(file, io), probeColorSpace(file, io)]).then(([specs, space]) => ({
      specs,
      tagged: space !== null,
    }));
    known.set(file, found);
    // a failed look is asked again next time
    found.catch(() => known.delete(file));
  }
  return found;
}

/** Decode frames of a video as small rgb24 pictures through ffmpeg's raw pipe. */
export async function readFrames(file: string, io: MediaIo, opts: ReadOptions): Promise<Frames> {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg)
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  const { specs, tagged } = await describe(file, io);
  if (!specs?.width || !specs.height) throw new UsageError(`cannot read the video stream of ${file}`);
  const shape = opts.crop ?? { x: 0, y: 0, width: specs.width, height: specs.height };
  const width = Math.max(2, Math.round(opts.width));
  const height = Math.max(2, Math.round((width * shape.height) / shape.width));
  const fps = opts.fps ?? specs.fps;
  const start = opts.start ?? 0;
  // Files without colour tags (VN exports) would be read as BT.601 and look redder and darker. HD video is BT.709, so an untagged
  // HD file is read as that; a tagged file (including a BT.601 standard definition one) is left to its own tag.
  const untaggedHd = Math.max(specs.width, specs.height) >= 1000 && !tagged;
  const filters = [`scale=${width}:${height}:flags=area${untaggedHd ? ":in_color_matrix=bt709" : ""}`];
  if (opts.crop) filters.unshift(`crop=${shape.width}:${shape.height}:${shape.x}:${shape.y}`);
  if (opts.fps !== undefined) filters.unshift(`fps=${opts.fps}`);
  const args = ["-v", "error", ...(start > 0 ? ["-ss", String(start)] : []), "-i", file];
  if (opts.duration !== undefined) args.push("-t", String(opts.duration));
  args.push("-an", "-vf", filters.join(","), "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1");
  const size = width * height * 3;
  const data: Uint8Array[] = [];
  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
    let pending: Buffer = Buffer.alloc(0);
    let err = "";
    child.stderr.on("data", (c: Buffer) => {
      err += c.toString("utf8");
    });
    child.stdout.on("data", (c: Buffer) => {
      pending = pending.length ? Buffer.concat([pending, c]) : c;
      while (pending.length >= size) {
        data.push(Uint8Array.from(pending.subarray(0, size)));
        pending = pending.subarray(size);
      }
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new UsageError(`ffmpeg failed: ${err.trim().split(/\r?\n/).slice(-3).join(" | ")}`));
    });
  });
  return { width, height, fps, count: data.length, startSec: start, data, timeOf: (i) => start + i / fps };
}
