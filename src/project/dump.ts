/**
 * A VN project as a file: `vn-design.project-dump/1`, written by the agent from VN's own answers (get_project
 * view=items and get_items), item by item, without the source of SVG overlays (it names their files in `assets`).
 * pack from-project turns it into a recipe; project audit and recolor read it as it is.
 */
import { UsageError } from "../cli/errors.js";
import { isObject } from "../pack/types.js";
import type { Frame } from "../recipe/blocks/svg.js";

export const DUMP_FORMAT = "vn-design.project-dump/1";

/** A keyframe as get_items lists it: atSec and the values VN keeps (x, y, scale, rotation, opacity, mask, color, ...). */
export interface Keyframe {
  atSec: number;
  [value: string]: unknown;
}
export interface Effect {
  id: string;
  startSec?: number;
  durationSec?: number;
  params?: Record<string, number>;
}
export interface Mask {
  shape: string;
  [field: string]: unknown;
}
export interface Animation {
  in?: string;
  inSec?: number;
  out?: string;
  outSec?: number;
  loop?: string;
  loopSec?: number;
}
/** The item's id in VN (get_project's itemId): optional for a pack, needed by recolor. */
export interface Identified {
  itemId?: string;
}
export interface MainClip extends Identified {
  type: "color" | "video" | "photo" | "svg";
  startSec: number;
  endSec: number;
  color?: string;
  transition?: { type: string; durationSec?: number };
  scaleMode?: "fill" | "fit";
  /** What fills the canvas behind a clip that does not cover it. */
  background?: { type: "color"; color: string };
  fx?: Effect;
  cutout?: { method: "quick" | "ai" };
}
export interface Overlay extends Identified {
  type: "color" | "svg" | "video" | "photo" | "sticker" | "mosaic" | "magnifier";
  atSec: number;
  durationSec: number;
  frame?: Frame;
  color?: string;
  stickerId?: string;
  source?: string;
  opacity?: number;
  rotation?: number;
  keyframes?: Keyframe[];
  animation?: Animation;
  crop?: Frame;
  layer?: number;
  /** A recoloured SVG or VN shape: get_items' svgColors. */
  svgColors?: { original: string; color: string }[];
  mask?: Mask;
  chromaKey?: { color: string; intensity?: number; spill?: number };
  blendMode?: string;
  fx?: Effect;
  speed?: number;
}
export interface DumpText extends Identified {
  content: string;
  atSec: number;
  durationSec: number;
  font?: string;
  fontSize?: number;
  x?: number;
  y?: number;
  color?: string;
  alignment?: string;
  keyframes?: Keyframe[];
  animation?: Animation;
  /** A text's own animation: its id, or { id, durationSec } as get_items lists it. */
  textAnimation?: string | { id: string; durationSec?: number };
  textStyleId?: string;
  templateId?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  backgroundColor?: string;
  letterSpacing?: number;
  lineSpacing?: number;
  /** A text on the overlay track (between overlays) rather than VN's text track. */
  track?: "text" | "overlay";
  layer?: number;
  mask?: Mask;
}
export interface DumpAudio {
  kind: "music" | "sound-effect" | "voice";
  atSec: number;
  durationSec: number;
  soundEffectId?: string;
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  trimStartSec?: number;
  trimEndSec?: number;
}
export interface ProjectDump {
  format: string;
  title?: string;
  aspect?: string;
  durationSec: number;
  main: MainClip[];
  overlays?: Overlay[];
  texts?: DumpText[];
  captions?: unknown[];
  audio?: DumpAudio[];
  /** Ids used as `source` to file paths of the project's assets. */
  assets?: Record<string, string>;
}

/** A project dump, checked for the fields every reader needs. */
export function parseDump(d: unknown): ProjectDump {
  if (!isObject(d) || d.format !== DUMP_FORMAT) throw new UsageError(`not a ${DUMP_FORMAT} file`);
  if (typeof d.durationSec !== "number" || !Array.isArray(d.main) || d.main.length === 0) {
    throw new UsageError("a project dump needs durationSec and at least one main-track clip");
  }
  return d as unknown as ProjectDump;
}
