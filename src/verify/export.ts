import { aspectValue } from "../flows/geometry.js";

/** What the agent copied from inspect_media on the exported file. */
export interface ExportSpec {
  durationSec: number;
  /** The picture of a video; a sound-only file has none. */
  width?: number;
  height?: number;
  fps?: number;
  hasAudio: boolean;
}

export interface ExportExpectation {
  /** Left out when the length depends on what VN generates (AI transitions). */
  durationSec?: number;
  /** A ratio like 9:16; left out or `original` when VN follows the first clip. */
  aspect?: string;
  /** Short edge in pixels; left out when VN picks it. */
  resolution?: number;
  checklistIds: string[];
}

export interface ExportCheck {
  id: string;
  ok: boolean;
  detail: string;
}

const DURATION_TOLERANCE_SEC = 0.2;
const ASPECT_TOLERANCE = 0.01;
const NO_PICTURE = "no picture in the spec";
const AUTOMATIC = "not checked: VN's automatic choice";

/**
 * Technical checks of an exported file. Passing them does not accept the work: `remainingChecks` lists the
 * pack's acceptance items a person still has to look at.
 */
export function verifyExport(opts: { spec: ExportSpec; expect: ExportExpectation }): {
  status: "pass" | "fail";
  checks: ExportCheck[];
  remainingChecks: string[];
} {
  const { spec, expect } = opts;
  const picture = spec.width !== undefined && spec.height !== undefined;
  const size = picture ? `${spec.width}x${spec.height}` : "";
  const wantsAspect = expect.aspect !== undefined && expect.aspect !== "original";
  const checks: ExportCheck[] = [
    expect.durationSec === undefined
      ? { id: "duration", ok: true, detail: "not checked: the pack states no duration" }
      : {
          id: "duration",
          ok: Math.abs(spec.durationSec - expect.durationSec) <= DURATION_TOLERANCE_SEC,
          detail: `${spec.durationSec} s, expected ${expect.durationSec} s`,
        },
    !wantsAspect
      ? { id: "aspect", ok: true, detail: AUTOMATIC }
      : !picture
        ? { id: "aspect", ok: false, detail: NO_PICTURE }
        : {
            id: "aspect",
            ok:
              Math.abs((spec.width as number) / (spec.height as number) - aspectValue(expect.aspect as string)) /
                aspectValue(expect.aspect as string) <=
              ASPECT_TOLERANCE,
            detail: `${size}, expected ${expect.aspect}`,
          },
    expect.resolution === undefined
      ? { id: "resolution", ok: true, detail: AUTOMATIC }
      : !picture
        ? { id: "resolution", ok: false, detail: NO_PICTURE }
        : {
            id: "resolution",
            ok: Math.min(spec.width as number, spec.height as number) === expect.resolution,
            detail: `short edge ${Math.min(spec.width as number, spec.height as number)}, expected ${expect.resolution}`,
          },
    { id: "audio", ok: spec.hasAudio, detail: spec.hasAudio ? "has audio" : "no audio track" },
  ];
  return { status: checks.every((c) => c.ok) ? "pass" : "fail", checks, remainingChecks: expect.checklistIds };
}
