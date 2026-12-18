import { UsageError } from "../../cli/errors.js";
import { estimateWidth } from "../../text/width.js";
import type { ArgSpec } from "../types.js";
import { round3 } from "./shared.js";

/** One em of one size unit, as a fraction of the picture's width: measured for an italic serif face in VN on Windows. */

/**
 * VN places a text box by its middle, so a text's edges move with its length. `left` or `right` (0 to 1, a fraction of the
 * picture's width) hold the text's left or right edge at that place instead, by an estimate of the text's width.
 */
export const EDGE_ARGS = {
  left: { type: "number", min: 0, max: 1 },
  right: { type: "number", min: 0, max: 1 },
  // How much of the picture's width one em takes for one unit of font_size: about 0.0029 for the italic serif face of
  // the film sample pack in a run on Windows; it is the same for any picture ratio. With monospaced: the width of one
  // letter for one unit of font_size (required).
  em: { type: "number", positive: true },
  // A face whose letters are all as wide (a typewriter face): the width is the number of letters.
  monospaced: { type: "boolean" },
} as const satisfies Record<string, ArgSpec>;

export const EDGE_KEYS = Object.keys(EDGE_ARGS);

/** The edge asked for ("left" or "right"), checked; undefined when the text is placed by x as before. */
export function edgeOf(a: Record<string, unknown>, at: string): "left" | "right" | undefined {
  const { left, right } = a;
  if (left !== undefined && right !== undefined) throw new UsageError(`${at}.right: give left or right, not both`);
  const edge = left !== undefined ? "left" : right !== undefined ? "right" : undefined;
  if (edge === undefined) return undefined;
  if (a.x !== undefined) throw new UsageError(`${at}.${edge}: not with x`);
  if (typeof a.font_size !== "number") {
    throw new UsageError(`${at}.font_size: needed with ${edge}, to estimate the width of the text`);
  }
  if (a.monospaced === true && a.em === undefined) {
    throw new UsageError(`${at}.em: needed with monospaced: the width of one letter for one unit of font_size`);
  }
  return edge;
}

/**
 * The x (the middle of the box) that holds the edge at the place asked for, and the alignment that goes with it; and
 * which edge of the picture the text runs past by the estimate, if any (the box is held, but the text is cut off).
 */
export function placeByEdge(
  a: Record<string, unknown>,
  edge: "left" | "right",
  content: string,
): { x: number; alignment: "left" | "right"; past?: "left" | "right" } {
  const width = estimateWidth(content, {
    size: a.font_size as number,
    em: a.em as number | undefined,
    font: typeof a.font === "string" ? a.font : undefined,
    letterSpacing: a.letter_spacing as number | undefined,
    monospaced: a.monospaced === true,
    textCase: a.text_case as string | undefined,
  });
  const at = a[edge] as number;
  const x = edge === "left" ? at + width / 2 : at - width / 2;
  const far = edge === "left" ? at + width : at - width;
  const past = far > 1 ? "right" : far < 0 ? "left" : undefined;
  return { x: round3(Math.min(1, Math.max(0, x))), alignment: edge, ...(past ? { past } : {}) };
}
