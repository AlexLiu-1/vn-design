import { readFile } from "node:fs/promises";
import { round3 } from "../util/round.js";
import type { Boundary } from "./boundaries.js";

/** What the user said about a boundary of a video: kept in the analysis folder, applied every time the video is analysed again. */
export interface Correction {
  /** Seconds in the video: the boundary near this time. */
  at: number;
  /** What it is: `cut` or one of the kinds of a boundary; `none` removes the boundary (it was something moving inside a picture). */
  kind: Boundary["kind"] | "none";
  direction?: string;
  via?: string;
  mode?: string;
  /** The user's words. */
  note?: string;
}

/** A correction applies to the boundary this close to its time (seconds), or adds a cut when there is none. */
const NEAR_SEC = 0.2;

/** Read `corrections.json`: a list of corrections; nothing when the file is not there. */
export async function readCorrections(file: string): Promise<Correction[]> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return [];
  }
  const list: unknown = JSON.parse(text);
  if (!Array.isArray(list)) throw new Error(`${file} must hold a list of corrections: [{ "at": 1.3, "kind": "cut" }]`);
  for (const c of list as Correction[])
    if (typeof c?.at !== "number" || typeof c.kind !== "string")
      throw new Error(`${file}: every correction needs "at" (seconds) and "kind"`);
  return list as Correction[];
}

/**
 * The boundaries with the user's corrections applied. What the user said wins over what the frames gave: the reading is
 * replaced (`corrected` is set, and the confidence is high), a boundary the user calls nothing is removed, and a place where
 * the user says there is one and the frames found none gets a cut.
 */
export function applyCorrections(boundaries: Boundary[], corrections: Correction[]): Boundary[] {
  const out = [...boundaries];
  for (const c of corrections) {
    const at = out.findIndex((b) => Math.abs(b.startSec - c.at) <= NEAR_SEC);
    const old = out[at];
    if (c.kind === "none") {
      if (old) out.splice(at, 1);
      continue;
    }
    // only where the boundary is is kept: what the frames said about its kind (direction, fit, presets, matches) no longer describes it
    const where = old ?? {
      startFrame: 0,
      endFrame: 0,
      startSec: round3(c.at),
      endSec: round3(c.at),
      durationSec: 0,
      strength: 0,
    };
    const fixed: Boundary = {
      kind: c.kind,
      startFrame: where.startFrame,
      endFrame: where.endFrame,
      startSec: where.startSec,
      endSec: where.endSec,
      durationSec: c.kind === "cut" ? 0 : where.durationSec,
      strength: where.strength,
      ...(c.direction ? { direction: c.direction } : {}),
      ...(c.via ? { via: c.via } : {}),
      ...(c.mode ? { mode: c.mode } : {}),
      corrected: true,
      note: c.note ?? "set by the user",
    } as Boundary;
    if (old) out[at] = fixed;
    else out.push(fixed);
  }
  return out.sort((a, b) => a.startSec - b.startSec);
}
