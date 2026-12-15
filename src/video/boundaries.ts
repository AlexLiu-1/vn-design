import { round3 } from "../util/round.js";
import type { Frames } from "./frames.js";
import { maskFeatures } from "./mask-features.js";
import { flashFit } from "./moves.js";
import { meanAbsDiff, median } from "./num.js";
import { type PresetMatch, presetScores, topPresets } from "./presets.js";
import { buildTrack, changedShare, localMedian, type Track } from "./track.js";
import { type Described, describeTransition, discFit, type Picture } from "./transitions.js";
import { matchVnLooks, transitionLook, type VnMatch } from "./vn-transition-looks.js";
import { dominantColour, presetDirection, usableShape, type WipeShape, wipeShape } from "./wipe-shape.js";

/** A change of the picture that carries the viewer from one thing to another: a hard cut or a transition. */
export interface Boundary extends Partial<Omit<Described, "kind" | "fit">> {
  kind: "cut" | "mask" | Described["kind"];
  /** Frame index of the first frame that already shows the new picture. */
  startFrame: number;
  endFrame: number;
  /** Time of the first changed frame; for a cut, the first frame of the new shot. */
  startSec: number;
  endSec: number;
  durationSec: number;
  /** How different the pictures on the two sides are, 0 to 1. */
  strength: number;
  /** For a transition: how well the reading explains the frames in between. */
  fit?: number;
  /** For a wipe that no preset covers: how it moves, enough to draw it as a cover (`coverSvg`). */
  shape?: WipeShape;
  /** VN transitions whose guide descriptions the change meets, best first: candidates to look at, not a reading. */
  presets?: PresetMatch[];
  /** Why the reading is less sure than the kind says, when something in the picture kept changing after it. */
  note?: string;
  /** Set when the reading is what the user said (`corrections.json`), not what the frames gave. */
  corrected?: boolean;
  /** VN's own transitions whose looks are nearest to this change, closest first. */
  vnMatches?: VnMatch[];
}

/** A change between the pictures on the two sides must be at least this strong (0 to 1) to be a boundary at all. */
const MIN_STRENGTH = 0.04;

/** A change must be this strong (0 to 1) to be held against the descriptions of VN's masks: a smaller one is something moving inside a shot. */
const MIN_MASK_STRENGTH = 0.08;

/** A change must reach this share of the picture (0 to 1) to carry the viewer to another thing: a smaller one is a piece appearing or moving inside the picture. */
const MIN_SCENE_SHARE = 0.25;

/** After the first changed frame, no later frame of the run may move away from it by more than this share of the first step: then the new picture began there and the rest is things happening inside it. */
const AFTER_STEP_SHARE = 0.5;

/** Small changes this close together (seconds) are pieces appearing one after another; a lone one can still be a cut that keeps most of the picture. */
const BUILD_UP_GAP_SEC = 0.6;

/** Whether the new picture began in the first changed frame `s` of a run and the later frames only move inside it. */
function settlesAtOnce(track: Track, s: number, e: number): boolean {
  if (e <= s || (track.changed[s] as number) < MIN_SCENE_SHARE) return false;
  const step = (track.pix[s] as number) * 255;
  const first = track.gray[s] as Float32Array;
  for (let k = s + 1; k <= e; k++)
    if (meanAbsDiff(first, track.gray[k] as Float32Array) > AFTER_STEP_SHARE * step) return false;
  return true;
}

/** Runs of frames that change more than their surroundings, as [first changed frame, last changed frame]. */
function activeRuns(track: Track): [number, number][] {
  const n = track.count;
  const radius = Math.max(4, Math.round(track.fps * 0.5));
  const gap = Math.max(1, Math.round(track.fps * 0.04));
  const active: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const s = track.score[i] as number;
    active.push(i > 0 && s > Math.max(0.04, 2.5 * localMedian(track.score, i, radius) + 0.02));
  }
  const runs: [number, number][] = [];
  let i = 1;
  while (i < n) {
    if (!active[i]) {
      i++;
      continue;
    }
    let j = i;
    let k = i + 1;
    while (k < n && k - j <= gap + 1) {
      if (active[k]) j = k;
      k++;
    }
    runs.push([i, j]);
    i = j + 1;
  }
  // a fade through black or white has flat frames in the middle that do not change: they join the two halves
  const flat = (k: number) => (track.luma[k] as number) < 20 || (track.luma[k] as number) > 235;
  const merged: [number, number][] = [];
  for (const run of mergeRuns([...runs, ...gradualRuns(track)])) {
    const last = merged[merged.length - 1];
    let bridged = last !== undefined && run[0] - last[1] > 1;
    for (let k = (last?.[1] ?? 0) + 1; bridged && k < run[0]; k++) if (!flat(k)) bridged = false;
    if (last && bridged) last[1] = run[1];
    else merged.push([run[0], run[1]]);
  }
  return merged;
}

/** A slow change must last at least this long (seconds) to be read as one: shorter ones are found by the local test. */
const MIN_GRADUAL_SEC = 0.25;

/** A quiet stretch on each side of a slow change, in seconds: it separates a transition from a shot where everything moves. */
const QUIET_SIDE_SEC = 0.2;

/**
 * Slow changes the local test misses: a transition of 0.8 s changes every frame a little, so the frames around each one
 * change as much and none stands out. A stretch that keeps changing between two quiet stretches is one run.
 */
function gradualRuns(track: Track): [number, number][] {
  const n = track.count;
  // the quiet level of this video: the noise of its stillest frames
  const sorted = Array.from(track.score).sort((x, y) => x - y);
  const floor = sorted[Math.floor(n / 4)] ?? 0;
  const quietLevel = Math.max(0.008, 2 * floor);
  const quiet = (k: number) => (track.score[k] as number) <= quietLevel;
  const side = Math.max(2, Math.round(track.fps * QUIET_SIDE_SEC));
  const minLen = Math.max(3, Math.round(track.fps * MIN_GRADUAL_SEC));
  const runs: [number, number][] = [];
  let k = 1;
  while (k < n) {
    if (quiet(k)) {
      k++;
      continue;
    }
    let j = k;
    while (j + 1 < n && !quiet(j + 1)) j++;
    // a side is quiet next to the change: under 15% of its level (the encoder leaves a little noise after a big move), and one
    // frame that is not still does not make the side busy
    const level = median(Array.from(track.score.subarray(k, j + 1)));
    const still = (f: number) => (track.score[f] as number) <= Math.max(quietLevel, 0.15 * level);
    const quietSide = (from: number, step: number) =>
      Array.from({ length: side }, (_, d) => from + step * d).filter((f) => f >= 1 && f < n && still(f)).length >=
      side - 1;
    const before = k - side >= 1 && quietSide(k - 1, -1);
    const after = j + side < n && quietSide(j + 1, 1);
    if (before && after && j - k + 1 >= minLen) runs.push([k, j]);
    k = j + 1;
  }
  return runs;
}

/** Runs that overlap or touch become one. */
function mergeRuns(runs: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [s, e] of [...runs].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && s <= last[1] + 2) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/**
 * Cuts and transitions of a video, with start and end frames. A run that is longer than `maxSec` is a busy stretch
 * (everything moves), not a boundary, and is left out.
 */
export function detectBoundaries(frames: Frames, track: Track = buildTrack(frames), maxSec = 2.5): Boundary[] {
  return detectChanges(frames, track, maxSec).boundaries;
}

/** A small change inside a picture that is not a boundary: a piece appearing or moving while the rest stays. */
export interface InnerChange {
  startSec: number;
  /** How much of the picture changed, 0 to 1. */
  share: number;
}

/** The boundaries of a video, and the small changes that were left out of them because pieces were appearing one after another. */
export function detectChanges(
  frames: Frames,
  track: Track = buildTrack(frames),
  maxSec = 2.5,
): { boundaries: Boundary[]; inner: InnerChange[] } {
  const out: Boundary[] = [];
  /** Small changes, kept only when they stand alone. */
  const small: Boundary[] = [];
  const pic = (i: number): Picture => ({
    width: frames.width,
    height: frames.height,
    gray: track.gray[i] as Float32Array,
  });
  for (const [s, e] of activeRuns(track)) {
    const a = s - 1;
    if (a < 0 || e - s + 1 > maxSec * frames.fps) continue;
    const strength = meanAbsDiff(track.gray[a] as Float32Array, track.gray[e] as Float32Array) / 255;
    if (strength < MIN_STRENGTH) continue;
    const base = {
      startFrame: s,
      endFrame: e,
      startSec: round3(frames.timeOf(s)),
      endSec: round3(frames.timeOf(e)),
      durationSec: round3(frames.timeOf(e) - frames.timeOf(s)),
      strength: round3(strength),
    };
    const cut = { kind: "cut" as const, ...base, durationSec: 0, endFrame: s, endSec: base.startSec };
    // the new picture began in the first changed frame and what follows moves inside it
    if (settlesAtOnce(track, s, e) && flashFit(pic(a), pic(e), [pic(s)]) < 0.5) {
      out.push({ ...cut, note: "the picture keeps changing after the cut" });
      continue;
    }
    // a small change is a piece appearing or moving inside the picture: it is not read further
    if (changedShare(track.gray[a] as Float32Array, track.gray[e] as Float32Array) < MIN_SCENE_SHARE) {
      small.push(cut);
      continue;
    }
    if (e - s + 1 <= 2) {
      // one in-between frame may still show a disc that is opening: a very quick circle wipe
      const disc = e - s + 1 === 2 ? discFit(pic(a), pic(e), [pic(s)]) : null;
      out.push(disc ? { kind: "wipe", direction: disc.direction, fit: disc.fit, ...base } : cut);
      continue;
    }
    const mids: Picture[] = [];
    for (let i = s; i < e; i++) mids.push(pic(i));
    const fp = transitionLook(
      track.gray[a] as Float32Array,
      track.gray[e] as Float32Array,
      mids.map((m) => m.gray),
      frames.width,
      frames.height,
    );
    // the looks decide which of VN's transitions it resembles; the descriptions in VN's guide only break ties
    const features = fp ? maskFeatures(pic(a), pic(e), mids) : null;
    const descriptions = features ? presetScores(features) : [];
    const vnMatches = fp ? matchVnLooks(fp, descriptions) : [];
    const matched = vnMatches.length ? { vnMatches } : {};
    const d = describeTransition(pic(a), pic(e), mids);
    // a wipe with no preset direction, or a change that was not read: measure its shape so that it can be drawn
    const open = (d.kind === "wipe" && (!d.direction || d.direction === "diagonal")) || d.kind === "uncertain";
    const shape = open ? wipeShape(pic(a), pic(e), mids, dominantColour(frames.data[e] as Uint8Array)) : null;
    const usable = shape !== null && usableShape(shape, d.kind === "uncertain");
    const direction = usable ? presetDirection(shape) : null;
    if (usable && direction) {
      // a straight sweep along an axis is a VN preset, not a cover to draw
      out.push({ kind: "wipe", direction, fit: shape.fit, ...base, ...matched });
      continue;
    }
    // the same change against the descriptions VN's guide gives of its masks: candidates, offered next to whatever else was read
    const matches = open && strength >= MIN_MASK_STRENGTH ? topPresets(descriptions) : [];
    const [best] = matches;
    const withPresets = { ...base, ...matched, ...(best ? { presets: matches } : {}) };
    if (usable) {
      out.push({ kind: "wipe", fit: shape.fit, shape, ...withPresets });
      continue;
    }
    // nothing else read it, but a description of one of VN's masks fits
    if (d.kind === "uncertain" && best) {
      out.push({ kind: "mask", fit: best.score, ...withPresets });
      continue;
    }
    const { kind, fit, ...rest } = d;
    out.push({ kind, ...rest, fit, ...withPresets });
  }
  // small changes that come one after another are pieces appearing inside a picture (the sections list them as events); a lone one stays
  const alone = small.filter(
    (b) => !small.some((o) => o !== b && Math.abs(o.startSec - b.startSec) <= BUILD_UP_GAP_SEC),
  );
  return {
    boundaries: [...out, ...alone].sort((x, y) => x.startFrame - y.startFrame),
    inner: small
      .filter((b) => !alone.includes(b))
      .map((b) => ({
        startSec: b.startSec,
        share: round3(
          changedShare(track.gray[b.startFrame - 1] as Float32Array, track.gray[b.endFrame] as Float32Array),
        ),
      })),
  };
}
