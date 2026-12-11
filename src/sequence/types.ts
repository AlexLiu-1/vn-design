import { UsageError } from "../cli/errors.js";

/** Format id written into every sequence file. */
export const SEQUENCE_FORMAT = "vn-design.sequence/1";

export const STAGES = ["setup", "rough", "style", "export", "replace"] as const;
export type Stage = (typeof STAGES)[number];

/** How a slicing pack is built: one project per clip, or (when VN limits the projects) one project for every clip. */
export const MODES = ["per-clip", "single-project"] as const;
export type Mode = (typeof MODES)[number];

/** The kinds of callout a video can carry (facts.callouts). */
export const CALLOUT_KINDS = ["panel", "takeover", "side", "brand"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

/** The mode named by a --mode flag; per-clip when it is not given. */
export function parseMode(value: unknown): Mode {
  const mode = value ?? "per-clip";
  if (!(MODES as readonly unknown[]).includes(mode)) throw new UsageError(`--mode must be one of ${MODES.join(", ")}`);
  return mode as Mode;
}

export type Checkpoint = "rough_cut" | "styled" | "pre_export";

/** Placeholder the agent replaces with an item id: facts.items[ref][index], or the project id for ref "project". */
export interface RefArg {
  $ref: string;
  index?: number;
}

export interface Step {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  /** Name under which the agent stores this step's new item ids (the project id for create_project). */
  saveAs: string | null;
  /** Items this step changes, so a user's edits to them can be detected before running it. */
  targets: RefArg[];
  /** safe: still valid after the user edits the project; bound: depends on the structure the plan assumed. */
  rebase: "safe" | "bound";
  /** Stop here and let the user look before going on. */
  checkpoint: Checkpoint | null;
  /** VN quotes credits for this step; ask before running it with maxCredits. */
  quote: boolean;
  /** This step uploads the user's media: the plan lists it, and the go-ahead on the plan covers it. */
  upload: boolean;
  /** Pass the latest revision as expectedRevision (only tools that accept it). */
  revision: boolean;
  note?: string;
}

export interface Sequence {
  format: typeof SEQUENCE_FORMAT;
  pack: string;
  packVersion: string;
  flow: string;
  stage: Stage;
  steps: Step[];
  /** Facts the agent must record after this stage for the next one. */
  needsFacts: string[];
  notes: string[];
}

/** What the agent learned while running earlier stages; written by the agent, read by `build`. */
export interface Facts {
  projectId?: string;
  revision?: string;
  image?: { path: string; width: number; height: number };
  music?: { itemId?: string; beatsSec?: number[]; beatSource?: "vn" | "vn-auto" | "bpm" | "interval"; bpm?: number };
  items?: Record<string, string[]>;
  /** The long video a slicing pack cuts its clips from. */
  source?: { path: string; width: number; height: number; durationSec: number };
  /** The clip this project is for (mode per-clip). */
  clip?: ClipFact;
  /** Every clip of the project (mode single-project), in the order they play. */
  clips?: ClipFact[];
  /** The pages of an explainer video, from `explain pages`: they tile the narration. */
  pages?: PageFact[];
  /**
   * Timed callouts over a video, by kind (a panel, a full-screen takeover, a side note, a closing brand line): each is
   * shaped like a page (a title, a text and its time), so the page blocks can draw them.
   */
  callouts?: Partial<Record<CalloutKind, PageFact[]>>;
  /** The effects of a rig video (`effect_rig`): `total_sec`, `intro`, optional `params` and `effects`; the block checks its shape. */
  timeline?: unknown;
  /** The narration of an explainer video: the recording (when the user made one) and its length. */
  narration?: NarrationFact;
}

/** One page of an explainer video: a title and the stretch of the narration it shows. */
export interface PageFact {
  id: string;
  title: string;
  text: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface NarrationFact {
  path?: string;
  durationSec: number;
}

export interface ClipFact {
  id: string;
  startSec: number;
  endSec: number;
  title?: string;
}

export function isRefArg(v: unknown): v is RefArg {
  return typeof v === "object" && v !== null && typeof (v as RefArg).$ref === "string";
}
