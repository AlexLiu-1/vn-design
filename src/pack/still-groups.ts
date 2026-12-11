/**
 * Groups of still colour blocks: colour overlays that share their start and length, never move, have no animation,
 * mask or effect, and do not fill the picture. Such a group (corner marks, grid lines, ticks, a fixed frame) can be one
 * SVG with `steps` to save overlay layers (vn-native.md, rule 6): project audit suggests it, pack from-project
 * --merge-static does it, and svgOfGroup draws it.
 */

import { aspectValue } from "../flows/geometry.js";
import type { Overlay } from "../project/dump.js";
import type { Frame } from "../recipe/blocks/svg.js";
import { svgRoot } from "../svg/root.js";
import { round3 as round } from "../util/round.js";

/** A group this large is worth one SVG. */
export const MERGE_AT_LEAST = 4;
/** A block at least this wide and tall is a background, not a piece of a frame. */
const FILLS = 0.9;

export interface StillGroup {
  atSec: number;
  durationSec: number;
  /** Indexes into the dump's overlays, in order. */
  overlays: number[];
}

const isStill = (o: Overlay) =>
  o.type === "color" &&
  typeof o.color === "string" &&
  o.frame !== undefined &&
  !(o.frame.width >= FILLS && o.frame.height >= FILLS) &&
  !o.keyframes?.length &&
  !o.animation &&
  !o.mask &&
  !o.fx &&
  !o.chromaKey &&
  !o.blendMode;

/** The groups of still colour blocks with at least MERGE_AT_LEAST members, in the order they first appear. */
export function stillGroups(overlays: Overlay[]): StillGroup[] {
  const byTime = new Map<string, StillGroup>();
  overlays.forEach((o, i) => {
    if (!isStill(o)) return;
    const key = `${round(o.atSec)}:${round(o.durationSec)}`;
    const group = byTime.get(key) ?? { atSec: round(o.atSec), durationSec: round(o.durationSec), overlays: [] };
    group.overlays.push(i);
    byTime.set(key, group);
  });
  return [...byTime.values()].filter((g) => g.overlays.length >= MERGE_AT_LEAST);
}

/** The canvas of an aspect ratio in pixels, 1080 on the short side (9:16 when it is not one). */
function aspectCanvas(aspect: string | undefined): { width: number; height: number } {
  let ratio = 9 / 16;
  try {
    if (aspect) ratio = aspectValue(aspect);
  } catch {
    // not an aspect ratio: keep 9:16
  }
  return ratio <= 1
    ? { width: 1080, height: Math.round(1080 / ratio) }
    : { width: Math.round(1080 * ratio), height: 1080 };
}

/** One SVG the size of the picture that draws the blocks of a group where they were, with `steps` as its reason. */
export function svgOfGroup(blocks: Overlay[], aspect: string | undefined): string {
  const { width: w, height: h } = aspectCanvas(aspect);
  const rects = blocks.map((o) => {
    const f = o.frame as Frame;
    const x = round(f.x * w);
    const y = round(f.y * h);
    const rw = round(f.width * w);
    const rh = round(f.height * h);
    const turn = o.rotation ? ` transform="rotate(${o.rotation} ${round(x + rw / 2)} ${round(y + rh / 2)})"` : "";
    const alpha = o.opacity !== undefined && o.opacity < 1 ? ` opacity="${o.opacity}"` : "";
    return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${o.color}"${alpha}${turn}/>`;
  });
  return svgRoot(w, h, "steps", rects.join(""));
}
