import type { Io } from "../cli/io.js";
import {
  colorShare,
  contentRows,
  edgeDetail,
  imageSize,
  type Region,
  type Rgb,
  regionAverage,
} from "../media/ffmpeg.js";

export interface CompareOptions {
  /** A color to look for, #RRGGBB. */
  accent?: string;
  /** A rectangle (pixels) whose content height is compared. */
  region?: Region;
  /** Allowed relative differences (the share of the reference). */
  brightnessTol: number;
  detailTol: number;
  heightTol: number;
  accentTol: number;
}

export const DEFAULT_TOLERANCES = { brightnessTol: 0.1, detailTol: 0.35, heightTol: 0.1, accentTol: 0.35 };

interface Check {
  reference: number;
  output: number;
  ok: boolean;
}

export interface PairResult {
  index: number;
  brightness: Check;
  detail: Check;
  accent: Check | null;
  regionHeight: Check | null;
}

/** The distance at which a pixel still counts as the accent color (of 441 at most). */
const ACCENT_DISTANCE = 40;

const luma = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Within a relative tolerance of the reference; against a reference near zero the tolerance is absolute. */
function within(reference: number, output: number, tol: number): boolean {
  return reference < 0.01 ? Math.abs(output - reference) <= tol : Math.abs(output - reference) / reference <= tol;
}

const check = (reference: number, output: number, ok: boolean): Check => ({
  reference: round3(reference),
  output: round3(output),
  ok,
});

export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) throw new Error(`not a #RRGGBB color: ${hex}`);
  const n = Number.parseInt(m[1] as string, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Compare each reference frame with the output frame at the same time: brightness, detail, accent share, region height. No combined score. */
export async function comparePairs(
  pairs: { reference: string; output: string }[],
  opts: CompareOptions,
  io: Pick<Io, "env" | "platform" | "home">,
): Promise<PairResult[]> {
  const accent = opts.accent === undefined ? undefined : parseHex(opts.accent);
  const results: PairResult[] = [];
  for (const [index, p] of pairs.entries()) {
    const whole = async (file: string) => {
      const { width, height } = await imageSize(file, io);
      return luma(await regionAverage(file, { x: 0, y: 0, width, height }, io));
    };
    const [rb, ob] = [await whole(p.reference), await whole(p.output)];
    const [rd, od] = [await edgeDetail(p.reference, io), await edgeDetail(p.output, io)];
    let accentCheck: Check | null = null;
    if (accent) {
      const [ra, oa] = [
        await colorShare(p.reference, accent, ACCENT_DISTANCE, io),
        await colorShare(p.output, accent, ACCENT_DISTANCE, io),
      ];
      accentCheck = check(ra, oa, oa >= ra * (1 - opts.accentTol));
    }
    let heightCheck: Check | null = null;
    if (opts.region) {
      const [rh, oh] = [await contentRows(p.reference, opts.region, io), await contentRows(p.output, opts.region, io)];
      heightCheck = check(rh, oh, within(rh, oh, opts.heightTol));
    }
    results.push({
      index,
      brightness: check(rb, ob, within(rb, ob, opts.brightnessTol)),
      detail: check(rd, od, within(rd, od, opts.detailTol)),
      accent: accentCheck,
      regionHeight: heightCheck,
    });
  }
  return results;
}

/** Whether every check that ran passed. */
export function allOk(results: PairResult[]): boolean {
  return results.every((r) => [r.brightness, r.detail, r.accent, r.regionHeight].every((c) => c === null || c.ok));
}
