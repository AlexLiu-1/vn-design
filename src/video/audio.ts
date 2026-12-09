import { spawn } from "node:child_process";
import type { Io } from "../cli/io.js";
import { ToolMissingError } from "../media/ffmpeg.js";
import { findTool } from "../media/ffprobe.js";
import { platformInfo } from "../platform/index.js";
import { round1, round3 } from "../util/round.js";
import { median } from "./num.js";

type MediaIo = Pick<Io, "env" | "platform" | "home">;

const RATE = 8000;
/** Energy is measured in windows of this many seconds. */
const STEP = 0.01;

/** Mono audio of a file as floats from -1 to 1 at 8 kHz, through ffmpeg's raw pipe; null when the file has no audio. */
export async function readAudio(file: string, io: MediaIo, start = 0, duration?: number): Promise<Float32Array | null> {
  const ffmpeg = await findTool("ffmpeg", io);
  if (!ffmpeg)
    throw new ToolMissingError(`ffmpeg not found on PATH. Install it with: ${platformInfo(io).ffmpegInstallHint}`);
  const args = [
    "-v",
    "error",
    ...(start > 0 ? ["-ss", String(start)] : []),
    "-i",
    file,
    ...(duration !== undefined ? ["-t", String(duration)] : []),
    "-vn",
    "-ac",
    "1",
    "-ar",
    String(RATE),
    "-f",
    "s16le",
    "pipe:1",
  ];
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const p = spawn(ffmpeg, args, { stdio: ["ignore", "pipe", "ignore"] });
    p.stdout.on("data", (d: Buffer) => chunks.push(d));
    p.on("error", reject);
    p.on("close", () => resolve());
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < RATE) return null;
  const out = new Float32Array(Math.floor(buf.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}

/** Loudness per 10 ms window, in decibels below full scale. */
export function envelope(samples: Float32Array): number[] {
  const n = Math.round(RATE * STEP);
  const out: number[] = [];
  for (let i = 0; i + n <= samples.length; i += n) {
    let s = 0;
    for (let k = 0; k < n; k++) s += (samples[i + k] as number) ** 2;
    out.push(10 * Math.log10(s / n + 1e-10));
  }
  return out;
}

export type TransientKind = "click" | "pop" | "hit" | "swell";

/** A sudden rise in loudness: a candidate for a sound effect (a tap, a whoosh, an impact). Never more than a candidate on a mixed track. */
export interface Transient {
  t: number;
  /** Rise over the loudness just before, in decibels. */
  rise: number;
  kind: TransientKind;
}

const RISE = 12;
const MIN_GAP = 0.08;
/** At most this many transients are kept: the loudest. */
const MAX_TRANSIENTS = 12;
/** A cut is on the beat when it is within this many seconds of one. */
const BEAT_WINDOW = 0.06;

/** Onsets: windows that are a local peak and clearly louder than the median of the half second before. Strongest first, at most `MAX_TRANSIENTS`. */
export function transients(env: number[]): Transient[] {
  const found: Transient[] = [];
  for (let i = 4; i < env.length - 2; i++) {
    const before = median(env.slice(Math.max(0, i - 50), i - 3));
    const rise = (env[i] as number) - before;
    if (rise < RISE || (env[i] as number) < (env[i - 1] as number) || (env[i] as number) < (env[i + 1] as number))
      continue;
    // how long it takes to fall to half its loudness above the floor
    let k = i;
    while (k < env.length - 1 && (env[k] as number) > before + rise / 2 && k - i < 80) k++;
    const length = (k - i) * STEP;
    const kind: TransientKind = length < 0.05 ? "click" : length < 0.15 ? "pop" : length < 0.4 ? "hit" : "swell";
    const last = found[found.length - 1];
    if (last && i * STEP - last.t < MIN_GAP) {
      if (rise > last.rise) found[found.length - 1] = { t: round3(i * STEP), rise: round1(rise), kind };
      continue;
    }
    found.push({ t: round3(i * STEP), rise: round1(rise), kind });
  }
  return found
    .sort((a, b) => b.rise - a.rise)
    .slice(0, MAX_TRANSIENTS)
    .sort((a, b) => a.t - b.t);
}

/** The tempo and where the beats fall: the best repeat of the onset curve between 60 and 200 beats a minute, or null when none stands out. */
export function tempo(env: number[]): { bpm: number; confidence: number; beats: number[] } | null {
  const onset = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));
  if (onset.length < 300) return null;
  const lags: [number, number][] = [];
  for (let lag = Math.round(0.3 / STEP); lag <= Math.round(1.0 / STEP); lag++) {
    let s = 0;
    for (let i = lag; i < onset.length; i++) s += (onset[i] as number) * (onset[i - lag] as number);
    lags.push([lag, s / (onset.length - lag)]);
  }
  const best = lags.reduce((a, b) => (b[1] > a[1] ? b : a));
  const typical = lags.reduce((sum, l) => sum + l[1], 0) / lags.length;
  if (typical <= 0 || best[1] < 2 * typical) return null;
  // the period to a fraction of a window (a parabola through the peak and its neighbours): whole windows would drift off the beat over a minute
  const at = (lag: number) => lags.find((l) => l[0] === lag)?.[1] ?? best[1];
  const lo = at(best[0] - 1);
  const hi = at(best[0] + 1);
  const curve = lo - 2 * best[1] + hi;
  const lag = best[0] + (curve < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (lo - hi)) / curve)) : 0);
  const period = lag * STEP;
  // the phase: the offset in the first period at which the onsets add up most
  let phase = 0;
  let top = -1;
  for (let o = 0; o < Math.round(lag); o++) {
    let s = 0;
    for (let k = 0; Math.round(o + k * lag) < onset.length; k++) s += onset[Math.round(o + k * lag)] as number;
    if (s > top) {
      top = s;
      phase = o;
    }
  }
  const beats: number[] = [];
  for (let t = phase * STEP; t < env.length * STEP; t += period) beats.push(round3(t));
  return { bpm: round1(60 / period), confidence: round1(best[1] / typical), beats };
}

/** Whether cuts land on the beat more often than chance: the share within a beat window against the share chance would give. */
export function cutsOnBeat(
  cuts: number[],
  beats: number[],
): { n: number; share: number; chance: number; synced: boolean; medianOffsetMs: number } | null {
  if (cuts.length < 4 || beats.length < 4) return null;
  const period = ((beats[beats.length - 1] as number) - (beats[0] as number)) / (beats.length - 1);
  const near = cuts.map((t) =>
    beats.reduce((best, b) => (Math.abs(t - b) < Math.abs(best) ? t - b : best), Number.POSITIVE_INFINITY),
  );
  const inside = near.filter((d) => Math.abs(d) <= BEAT_WINDOW).length;
  const share = inside / cuts.length;
  const chance = Math.min(1, (2 * BEAT_WINDOW) / period);
  return {
    n: cuts.length,
    share: round3(share),
    chance: round3(chance),
    synced: share >= Math.max(0.5, 1.8 * chance),
    medianOffsetMs: Math.round(median(near) * 1000),
  };
}

/** What the sound of a video says that a plan for a recreation needs: sound candidates, the tempo, and whether the cuts follow the beat. */
export interface AudioReading {
  /** The loudest sudden rises: candidates for sound effects, at most 12, by time. Close to chance on a mixed track, so only candidates. */
  transients: Transient[];
  bpm: number | null;
  /** How far the tempo stands out from the rest of the repeats (above 2 is a clear pulse). */
  bpmConfidence: number | null;
  cutsOnBeat: ReturnType<typeof cutsOnBeat>;
}

/** Read the audio of a video, given the times of its cuts and transitions. */
export function readAudioFeatures(samples: Float32Array, cutTimes: number[], startSec = 0): AudioReading {
  const env = envelope(samples);
  const tp = tempo(env);
  const found = transients(env).map((t) => ({ ...t, t: round3(t.t + startSec) }));
  const beats = tp?.beats.map((b) => b + startSec) ?? [];
  return {
    transients: found,
    bpm: tp?.bpm ?? null,
    bpmConfidence: tp?.confidence ?? null,
    cutsOnBeat: tp ? cutsOnBeat(cutTimes, beats) : null,
  };
}
