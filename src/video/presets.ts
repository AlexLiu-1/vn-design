import { round2 } from "../util/round.js";
import type { MaskFeatures } from "./mask-features.js";

/**
 * VN's mask and basic transitions that no direct reading covers, each described by what its guide says it looks like, as conditions on
 * the measured features: where it starts, which way it spreads, how ragged and how soft the front is, whether it goes through black or a
 * glow. The names are the `tool_value` of VN's transition catalog (what `set_transition` takes). The conditions are written from the
 * descriptions and not calibrated against VN's own output, so a match is a candidate to look at, never a certainty; presets of one
 * family (the two inks, the three lines) come out close together and are listed together.
 */
interface Condition {
  /** 0 to 1: how well the features meet it. */
  score: (f: MaskFeatures) => number;
  weight: number;
}

const ramp = (v: number, lo: number, hi: number): number => Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
const low = (v: number, hi: number, lo: number): number => 1 - ramp(v, lo, hi);
/** Direction `deg` (0 right, 90 down) within `tol` degrees. */
const heading =
  (deg: number, tol = 45) =>
  (f: MaskFeatures): number => {
    if (f.angle === null) return 0;
    const d = Math.abs(((f.angle - deg + 540) % 360) - 180);
    return Math.max(0, 1 - d / tol);
  };
const startsAt =
  (x: number, y: number, tol = 0.35) =>
  (f: MaskFeatures): number =>
    Math.max(0, 1 - Math.hypot(f.origin[0] - x, f.origin[1] - y) / tol);
const radial = (f: MaskFeatures): number => ramp(f.radial, 0.25, 0.6) * (f.radial >= f.linear - 0.05 ? 1 : 0.4);
const sweeps = (f: MaskFeatures): number => ramp(f.linear, 0.3, 0.7);
const ragged = (f: MaskFeatures): number => ramp(f.ragged, 0.04, 0.12);
const neat = (f: MaskFeatures): number => low(f.ragged, 0.12, 0.04);
const soft = (f: MaskFeatures): number => ramp(f.soft, 0.15, 0.45);
const hard = (f: MaskFeatures): number => low(f.soft, 0.4, 0.1);
/** One straight front rather than a front spreading out from a point. */
const straight = (f: MaskFeatures): number => ramp(f.linear - f.radial, -0.02, 0.12);
/** 1 when the flag holds. */
const flag = (on: boolean): number => (on ? 1 : 0);
const unordered = (f: MaskFeatures): number => Math.min(low(f.linear, 0.3, 0.1), low(f.radial, 0.3, 0.1));

const CLOSES_TO_A_LINE: Condition[] = [
  { score: (f) => low(f.dark, 0.6, 0.3), weight: 3 },
  { score: startsAt(0.5, 0.5, 0.4), weight: 1 },
];

const PRESETS: Record<string, Condition[]> = {
  // a round opening with scalloped edges growing from the top centre
  "circle-1": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.1), weight: 2 },
    { score: ragged, weight: 1 },
    { score: hard, weight: 1 },
  ],
  // soft cloud-like shapes with grey shadows expanding from the centre
  "circle-2": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: soft, weight: 2 },
  ],
  // a band of thin diagonal lines sweeping from left to right
  "line-1": [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 2 },
    { score: neat, weight: 1 },
    { score: hard, weight: 1 },
  ],
  // vertical bars of different widths that widen
  "line-2": [
    { score: (f) => ramp(f.barsX, 0.02, 0.1), weight: 3 },
    { score: hard, weight: 1 },
  ],
  // two sections, one expanding right at the top and one left at the bottom
  "line-3": [{ score: (f) => flag(f.opposed), weight: 4 }],
  // a honeycomb of hexagons growing from the top
  hexagon: [
    { score: heading(90, 60), weight: 1.5 },
    { score: startsAt(0.5, 0.1, 0.45), weight: 1.5 },
    { score: (f) => Math.min(ramp(f.barsX, 0.04, 0.12), ramp(f.barsY, 0.04, 0.12)), weight: 2 },
  ],
  // small square openings sweeping diagonally from the upper left
  "square-1": [
    { score: straight, weight: 1 },
    { score: heading(45), weight: 2.5 },
    { score: sweeps, weight: 1 },
    { score: hard, weight: 1 },
  ],
  // diamonds expanding at the centre, outlines first
  "square-2": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: hard, weight: 1 },
  ],
  // rows of tilted tiles with soft grey edges sweeping diagonally from the left
  "square-3": [
    { score: straight, weight: 1 },
    { score: heading(20, 40), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: soft, weight: 1 },
  ],
  // irregular ink blots spreading from the lower middle
  "ink-1": [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.8), weight: 2 },
    { score: ragged, weight: 1.5 },
  ],
  // irregular ink-like shapes spreading upward from the bottom
  "ink-2": [
    { score: straight, weight: 1 },
    { score: heading(270), weight: 2.5 },
    { score: ragged, weight: 1.5 },
  ],
  // brush strokes sweeping diagonally from the bottom right to the top left
  "paint-1": [
    { score: straight, weight: 1 },
    { score: heading(225), weight: 2.5 },
    { score: ragged, weight: 1.5 },
  ],
  // broad vertical brush strokes with ragged edges sweeping left to right
  "paint-2": [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: ragged, weight: 2 },
  ],
  // a wave-shaped edge moving down from the top
  sea: [
    { score: straight, weight: 1.5 },
    { score: heading(90), weight: 2.5 },
    { score: sweeps, weight: 1.5 },
    { score: (f) => ramp(f.ragged, 0.02, 0.08) * low(f.ragged, 0.2, 0.1), weight: 1 },
  ],
  // a spiral opening from the centre
  swirl: [
    { score: radial, weight: 2 },
    { score: startsAt(0.5, 0.5), weight: 2 },
    { score: ragged, weight: 1 },
  ],
  // a band of closely packed cells sweeping left to right
  zebra: [
    { score: straight, weight: 1 },
    { score: heading(0), weight: 2 },
    { score: sweeps, weight: 1 },
    { score: (f) => ramp(f.barsY, 0.03, 0.1), weight: 1 },
  ],
  // a smoky band with sparkles spreading from the centre, soft all through
  memory: [
    { score: radial, weight: 1.5 },
    { score: startsAt(0.5, 0.5), weight: 1.5 },
    { score: (f) => ramp(f.soft, 0.3, 0.6), weight: 3 },
  ],
  // soft light and blurred bokeh covering the shot
  lens: [
    { score: soft, weight: 2 },
    { score: (f) => ramp(f.glow, 10, 40), weight: 2 },
    { score: unordered, weight: 1 },
  ],
  // bright areas spreading into a glow that fills the frame
  floodlight: [
    { score: (f) => ramp(f.glow, 15, 50), weight: 4 },
    { score: soft, weight: 1 },
  ],
  // matching colours change first, the rest blends: no spatial order
  "color-difference-dissolve": [
    { score: unordered, weight: 2 },
    { score: (f) => ramp(f.soft, 0.1, 0.4), weight: 2 },
    { score: (f) => flag(f.dark > 0.6), weight: 1 },
  ],
  // coarse pixel blocks
  pixelate: [{ score: (f) => flag(f.blocky), weight: 4 }],
  // the frame closes from the top and bottom into black, then opens
  blink: [
    { score: (f) => low(f.dark, 0.5, 0.2), weight: 3 },
    { score: (f) => (f.angle === null ? 1 : 0.3), weight: 1 },
  ],
  // the shot closes to a centre line (horizontal for the vertical reveal, vertical for the horizontal one), black on both sides.
  // The two cannot be told apart by the features, so they come out together.
  "reveal-vertical": CLOSES_TO_A_LINE,
  "reveal-horizontal": CLOSES_TO_A_LINE,
};

/** The names of the transitions that have a description here. */
export const PRESET_TYPES: string[] = Object.keys(PRESETS);

export interface PresetMatch {
  /** The `tool_value` of the VN transition. */
  type: string;
  /** 0 to 1: how well the features meet the description. */
  score: number;
}

/** A match must reach this to be offered at all. */
const MIN_SCORE = 0.62;
/** At most this many candidates, the best first. */
const MAX_CANDIDATES = 3;

/** How well the features meet the description of every VN transition that has one. */
export function presetScores(f: MaskFeatures): PresetMatch[] {
  return Object.entries(PRESETS).map(([type, conditions]) => {
    const total = conditions.reduce((s, c) => s + c.weight, 0);
    const got = conditions.reduce((s, c) => s + c.weight * c.score(f), 0);
    return { type, score: round2(got / total) };
  });
}

/** The VN transitions whose descriptions the features meet best, the best first; empty when none is close. */
export function matchPresets(f: MaskFeatures): PresetMatch[] {
  return topPresets(presetScores(f));
}

/** The best of `scores`, the best first; empty when none is close. */
export function topPresets(scores: PresetMatch[]): PresetMatch[] {
  return scores
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CANDIDATES);
}
