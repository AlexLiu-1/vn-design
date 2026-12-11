import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Io } from "../cli/io.js";

const run = promisify(execFile);

export interface MediaSpecs {
  duration_sec: number;
  width: number | null;
  height: number | null;
  fps: number;
  codec: string | null;
  has_audio: boolean;
}

/** Find a tool on PATH (ffmpeg, ffprobe, or this program's own vnd). Returns null when it is not there; vn-design never installs anything. */
export async function findTool(
  name: "ffmpeg" | "ffprobe" | "vnd",
  io: Pick<Io, "env" | "platform">,
): Promise<string | null> {
  const win = io.platform === "win32";
  const pathVar = io.env.PATH ?? (win ? io.env.Path : undefined) ?? "";
  // Only vnd is an npm shim (.cmd); ffmpeg and ffprobe run without a shell, so a .cmd wrapper of theirs is no use.
  const names = win ? [`${name}.exe`, ...(name === "vnd" ? [`${name}.cmd`] : []), name] : [name];
  for (const dir of pathVar.split(win ? ";" : ":").filter(Boolean)) {
    for (const n of names) {
      const candidate = path.join(dir, n);
      try {
        if ((await stat(candidate)).isFile()) return candidate;
      } catch {
        // not here
      }
    }
  }
  return null;
}

function fps(rate: string | undefined): number {
  const [num, den] = (rate ?? "0/1").split("/").map(Number);
  if (!num || !den) return 0;
  return Math.round((num / den) * 1000) / 1000;
}

/** Duration, size, frame rate, codec and audio presence; null when ffprobe is not installed. */
export async function probe(file: string, io: Pick<Io, "env" | "platform">): Promise<MediaSpecs | null> {
  const ffprobe = await findTool("ffprobe", io);
  if (!ffprobe) return null;
  const { stdout } = await run(ffprobe, [
    "-v",
    "error",
    "-show_entries",
    "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate",
    "-of",
    "json",
    file,
  ]);
  const data = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: { codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string }[];
  };
  const streams = data.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  return {
    duration_sec: Math.round(Number(data.format?.duration ?? 0) * 1000) / 1000,
    width: video?.width ?? null,
    height: video?.height ?? null,
    fps: fps(video?.r_frame_rate),
    codec: video?.codec_name ?? null,
    has_audio: streams.some((s) => s.codec_type === "audio"),
  };
}

/** The colour matrix the first video stream is tagged with (`bt709`, `bt470bg`, ...); null when it has no tag or ffprobe is missing. */
export async function probeColorSpace(file: string, io: Pick<Io, "env" | "platform">): Promise<string | null> {
  const ffprobe = await findTool("ffprobe", io);
  if (!ffprobe) return null;
  const { stdout } = await run(ffprobe, [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=color_space",
    "-of",
    "default=nw=1:nk=1",
    file,
  ]);
  const tag = stdout.trim();
  return tag && tag !== "unknown" && tag !== "unspecified" ? tag : null;
}
