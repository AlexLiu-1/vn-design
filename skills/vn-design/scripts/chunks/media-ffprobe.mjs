// src/media/ffprobe.ts
import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
var run = promisify(execFile);
async function findTool(name, io) {
  const win = io.platform === "win32";
  const pathVar = io.env.PATH ?? (win ? io.env.Path : void 0) ?? "";
  const names = win ? [`${name}.exe`, ...name === "vnd" ? [`${name}.cmd`] : [], name] : [name];
  for (const dir of pathVar.split(win ? ";" : ":").filter(Boolean)) {
    for (const n of names) {
      const candidate = path.join(dir, n);
      try {
        if ((await stat(candidate)).isFile()) return candidate;
      } catch {
      }
    }
  }
  return null;
}
function fps(rate) {
  const [num, den] = (rate ?? "0/1").split("/").map(Number);
  if (!num || !den) return 0;
  return Math.round(num / den * 1e3) / 1e3;
}
async function probe(file, io) {
  const ffprobe = await findTool("ffprobe", io);
  if (!ffprobe) return null;
  const { stdout } = await run(ffprobe, [
    "-v",
    "error",
    "-show_entries",
    "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate",
    "-of",
    "json",
    file
  ]);
  const data = JSON.parse(stdout);
  const streams = data.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  return {
    duration_sec: Math.round(Number(data.format?.duration ?? 0) * 1e3) / 1e3,
    width: video?.width ?? null,
    height: video?.height ?? null,
    fps: fps(video?.r_frame_rate),
    codec: video?.codec_name ?? null,
    has_audio: streams.some((s) => s.codec_type === "audio")
  };
}
async function probeColorSpace(file, io) {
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
    file
  ]);
  const tag = stdout.trim();
  return tag && tag !== "unknown" && tag !== "unspecified" ? tag : null;
}

export {
  findTool,
  probe,
  probeColorSpace
};
