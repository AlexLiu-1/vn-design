import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { findTool } from "../../src/media/ffprobe.js";

/** An Io for the media helpers that sees the real PATH of the machine running the tests. */
export const realIo = { env: process.env, platform: process.platform, home: os.homedir() };

/** Where ffmpeg is on this machine, or null: tests that need it are skipped without it. */
export const ffmpegPath = await findTool("ffmpeg", realIo);

/** Make a media file with ffmpeg from full arguments (inputs and filters); the output name picks the format. */
export function makeFile(dir: string, name: string, args: string[]): string {
  const out = path.join(dir, name);
  execFileSync(ffmpegPath as string, ["-v", "error", "-y", ...args, out]);
  return out;
}

/** A still picture from a lavfi source, for example `color=c=0xEE5C12:s=16x16`. */
export function makeImage(dir: string, name: string, lavfi: string): string {
  return makeFile(dir, name, ["-f", "lavfi", "-i", `${lavfi},format=rgb24`, "-frames:v", "1", "-pix_fmt", "rgb24"]);
}
