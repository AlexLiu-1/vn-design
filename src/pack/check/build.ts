import { isObject, type Json, type Problem } from "../types.js";

/** Flows `vn-design build` knows. */
export const KNOWN_FLOWS = ["grid-beat"] as const;
/** VN's aspect ratio menu (Windows 0.6.4); circle is not available on Windows. */
export const VN_ASPECT_RATIOS = [
  "9:16",
  "1:1",
  "16:9",
  "4:5",
  "2:3",
  "3:4",
  "4:3",
  "3:2",
  "21:9",
  "42:9",
  "1.85:1",
  "2.35:1",
  "2:1",
  "1:2",
  "18:39",
];
/** VN's named colors for color blocks. */
export const VN_COLORS = [
  "clear",
  "white",
  "black",
  "green",
  "red",
  "navy",
  "sky-blue",
  "purple",
  "yellow",
  "sage-green",
];
export const REVEAL_ORDERS = ["row-major", "column-major", "spiral"] as const;
/** Cells must be at least this far apart; it also bounds the cell animation length. */
const MIN_GAP_SEC = 0.1;
/** add_overlay takes at most this many overlays in one call. */
const MAX_OVERLAYS_PER_CALL = 30;
/** No cell may start in the last half second (grid-beat's end margin). */
const END_MARGIN_SEC = 0.5;

const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);

function gridBeatProblems(p: Json): string[] {
  const out: string[] = [];
  const bad = (field: string, detail: string) => out.push(`build.params.${field}: ${detail}`);
  for (const f of ["rows", "cols"]) if (!isInt(p[f], 1, 6)) bad(f, "must be an integer from 1 to 6");
  if (!VN_ASPECT_RATIOS.includes(String(p.aspect))) bad("aspect", "must be a VN aspect ratio name");
  const duration = p.duration_sec;
  if (!(isNum(duration) && (duration as number) >= 3 && (duration as number) <= 60)) {
    bad("duration_sec", "must be a number from 3 to 60");
  }
  if (
    !(
      isNum(p.intro_sec) &&
      (p.intro_sec as number) >= 0 &&
      (!isNum(duration) || (p.intro_sec as number) < (duration as number))
    )
  ) {
    bad("intro_sec", "must be at least 0 and less than duration_sec");
  }
  if (!(isNum(p.min_gap_sec) && (p.min_gap_sec as number) >= MIN_GAP_SEC)) {
    bad("min_gap_sec", `must be a number of at least ${MIN_GAP_SEC}`);
  }
  if (!(isNum(p.fallback_interval_sec) && (p.fallback_interval_sec as number) > 0)) {
    bad("fallback_interval_sec", "must be a positive number");
  }
  const cells = isInt(p.rows, 1, 6) && isInt(p.cols, 1, 6) ? (p.rows as number) * (p.cols as number) : 0;
  if (cells > MAX_OVERLAYS_PER_CALL)
    bad("rows", `rows x cols must be at most ${MAX_OVERLAYS_PER_CALL} (one add_overlay call)`);
  if (
    cells > 0 &&
    isNum(duration) &&
    isNum(p.intro_sec) &&
    isNum(p.fallback_interval_sec) &&
    (p.intro_sec as number) + (cells - 1) * (p.fallback_interval_sec as number) > (duration as number) - END_MARGIN_SEC
  ) {
    bad(
      "fallback_interval_sec",
      `the last cell would start after the end: intro_sec + (cells - 1) x fallback_interval_sec must be at most duration_sec - ${END_MARGIN_SEC}`,
    );
  }
  const bg = String(p.background);
  if (!(VN_COLORS.includes(bg) || /^#[0-9A-Fa-f]{6}$/.test(bg)))
    bad("background", "must be a VN color name or #RRGGBB");
  if (!(REVEAL_ORDERS as readonly unknown[]).includes(p.reveal_order)) {
    bad("reveal_order", `must be one of ${REVEAL_ORDERS.join(", ")}`);
  }
  if (p.export_resolution !== 720 && p.export_resolution !== 1080) bad("export_resolution", "must be 720 or 1080");
  return out;
}

/** The optional `build` block that tells `vn-design build` which flow to run and with which parameters. */
export function checkBuild(m: Json): Problem[] {
  if (m.build === undefined) return [];
  const b = m.build;
  const problem = (message: string): Problem => ({ rule: "build.invalid", message });
  if (!isObject(b)) return [problem("build: must be an object with flow and params")];
  if (!(KNOWN_FLOWS as readonly unknown[]).includes(b.flow)) {
    return [problem(`build.flow: unknown flow ${String(b.flow)} (known: ${KNOWN_FLOWS.join(", ")})`)];
  }
  if (!isObject(b.params)) return [problem("build.params: must be an object")];
  return gridBeatProblems(b.params).map(problem);
}
