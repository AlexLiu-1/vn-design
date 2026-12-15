import type { Boundary } from "./boundaries.js";
import { coverPath } from "./cover-svg.js";
import type { Direction } from "./transitions.js";

/**
 * What VN can do for a transition seen in a reference video.
 * `supported`: a `set_transition` type; `unsupported`: no preset matches, with the free and the paid ways to get close; `none`: a hard cut.
 */
export type VnAdvice =
  | { support: "none" }
  | { support: "supported"; tool: "set_transition"; type: string }
  | { support: "candidates"; tool: "set_transition"; types: string[]; reason: string; overlay: string; ai: string[] }
  | {
      support: "unsupported";
      reason: string;
      nearest?: string;
      overlay: string;
      ai: string[];
      file?: string;
      candidates?: string[];
    };

/** The side an item comes in from when it travels this way: VN's clip animations (`slide-from-*`) are named after it. */
export const ENTRY_SIDE: Record<string, string> = { left: "right", right: "left", up: "bottom", down: "top" };

/**
 * VN's wipes, slides and pushes are named after the way the edge travels, as the analysis is (measured on VN's own exports:
 * in wipe-left the new picture comes in from the right and the edge travels left).
 */
const TRAVEL_SIDE: Record<string, string> = { left: "left", right: "right", up: "top", down: "bottom" };

/** VN items first (vn-native.md): what to build over a cut that no preset covers, in the table and in the JSON. */
export const NATIVE_CHANGE = "a colour block or shape with keyframes";
const OVERLAY = `build the change from VN items over the cut: ${NATIVE_CHANGE} (add_overlay color or add_sticker, then set_keyframes); an SVG cover only when the shape of the edge matters`;
/** Every VN AI transition style may be asked for by description; it spends credits, so quote first (call without maxCredits). */
const AI_CUSTOM = ["ai:custom"];

/** The `set_transition` type (or the reason there is none) for one boundary of an analysed video. */
export function vnAdvice(
  b: Pick<
    Boundary,
    "kind" | "direction" | "mode" | "via" | "shape" | "from" | "turn" | "grows" | "presets" | "vnMatches"
  >,
  index = 0,
): VnAdvice {
  const side = b.direction ? TRAVEL_SIDE[b.direction as Direction] : undefined;
  switch (b.kind) {
    case "cut":
      return { support: "none" };
    case "fade":
      return { support: "supported", tool: "set_transition", type: b.via === "white" ? "fade-white" : "fade-black" };
    case "dissolve":
      return { support: "supported", tool: "set_transition", type: "dissolve" };
    case "wipe":
      if (b.direction === "center_out") return { support: "supported", tool: "set_transition", type: "circle-crop" };
      if (b.direction === "edges_in")
        return { support: "supported", tool: "set_transition", type: "circle-crop-reverse" };
      if (side) return { support: "supported", tool: "set_transition", type: `wipe-${side}` };
      return {
        support: "unsupported",
        reason: "a wipe whose shape or direction is not one of VN's presets",
        overlay: OVERLAY,
        ai: AI_CUSTOM,
        // a measured shape comes with a cover SVG (written by `analyze video`)
        ...(b.shape ? { file: coverPath(index) } : {}),
        ...(b.presets?.length ? { candidates: (b.vnMatches ?? b.presets).map((m) => m.type) } : {}),
      };
    // VN's own transitions (the `tool_value` of its transition catalog): a burst of white, a zoom with radial blur, a spin, a whip, a glitch, a blur
    case "flash":
      return { support: "supported", tool: "set_transition", type: "fade-white" };
    case "zoom":
      return {
        support: "supported",
        tool: "set_transition",
        type: b.direction === "zoom_out" ? "zoom-blur-reverse" : "zoom-blur",
      };
    case "spin": {
      const left = (b.turn ?? 0) < 0;
      // a half turn is Rotate 1; a turn of up to about 45 degrees is Rotate 2 (it shrinks and turns left, or grows and turns)
      if (Math.abs(b.turn ?? 0) >= 90)
        return { support: "supported", tool: "set_transition", type: left ? "rotate-blur-reverse" : "rotate-blur" };
      return { support: "supported", tool: "set_transition", type: b.grows ? "rotate-zoom-reverse" : "rotate-zoom" };
    }
    case "whip":
      return b.from
        ? { support: "supported", tool: "set_transition", type: `shake-${b.from}` }
        : { support: "unsupported", reason: "a whip whose direction was not read", overlay: OVERLAY, ai: AI_CUSTOM };
    case "glitch":
      return { support: "supported", tool: "set_transition", type: "glitch" };
    case "blur":
      return { support: "supported", tool: "set_transition", type: "blur" };
    case "mask":
      return {
        support: "candidates",
        tool: "set_transition",
        types: (b.vnMatches ?? []).map((m) => m.type),
        reason:
          "matched against the descriptions of VN's masks, not read from the frames: preview each candidate against the reference",
        overlay: OVERLAY,
        ai: AI_CUSTOM,
      };
    case "slide":
      if (side && b.mode === "push") return { support: "supported", tool: "set_transition", type: `push-${side}` };
      if (side && b.mode === "cover") return { support: "supported", tool: "set_transition", type: `slide-${side}` };
      return {
        support: "unsupported",
        reason: "the old picture slides away from the new one, which VN has no preset for",
        ...(side ? { nearest: `push-${side}` } : {}),
        overlay: OVERLAY,
        ai: AI_CUSTOM,
      };
    default:
      return {
        support: "unsupported",
        reason: "the change was not read with confidence: look at the frames first",
        overlay: OVERLAY,
        ai: AI_CUSTOM,
      };
  }
}
