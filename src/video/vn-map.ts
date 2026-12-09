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
  | { support: "effect"; tool: "set_clip_fx" | "set_keyframes" | "set_clip_appearance"; id: string; note: string }
  | { support: "unsupported"; reason: string; nearest?: string; overlay: string; ai: string[]; file?: string };

/** VN names a direction after the edge a picture comes in from; the analysis names it after where the edge travels to. */
export const ENTRY_SIDE: Record<string, string> = { left: "right", right: "left", up: "bottom", down: "top" };

const OVERLAY = "draw the change as an animated SVG overlay (add_svg) on top of the two clips";
/** Every VN AI transition style may be asked for by description; it spends credits, so quote first (call without maxCredits). */
const AI_CUSTOM = ["ai:custom"];

/** The `set_transition` type (or the reason there is none) for one boundary of an analysed video. */
export function vnAdvice(b: Pick<Boundary, "kind" | "direction" | "mode" | "via" | "shape">, index = 0): VnAdvice {
  const entry = b.direction ? ENTRY_SIDE[b.direction as Direction] : undefined;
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
      if (entry) return { support: "supported", tool: "set_transition", type: `wipe-${entry}` };
      return {
        support: "unsupported",
        reason: "a wipe whose shape or direction is not one of VN's presets",
        overlay: OVERLAY,
        ai: AI_CUSTOM,
        // a measured shape comes with a cover SVG (written by `analyze video`)
        ...(b.shape ? { file: coverPath(index) } : {}),
      };
    case "flash":
      return {
        support: "effect",
        tool: "set_clip_fx",
        id: "flash_white",
        note: "a burst of light at the cut (search_resources kind fx); the nearest transition is fade-white",
      };
    case "zoom":
      return {
        support: "effect",
        tool: "set_keyframes",
        id: "scale",
        note: `scale keyframes on the clips: ${b.direction === "zoom_out" ? "the new picture settles from larger to normal" : "the old picture grows"}; or set_clip_zoom (zoom-in, zoom-out) for a slow zoom over the whole clip`,
      };
    case "blur":
      return {
        support: "effect",
        tool: "set_clip_appearance",
        id: "blur",
        note: "blur the clips up and down around the cut (blur keyframes; search_resources kind clip_blur: gaussian, radial)",
      };
    case "slide":
      if (entry && b.mode === "push") return { support: "supported", tool: "set_transition", type: `push-${entry}` };
      if (entry && b.mode === "cover") return { support: "supported", tool: "set_transition", type: `slide-${entry}` };
      return {
        support: "unsupported",
        reason: "the old picture slides away from the new one, which VN has no preset for",
        ...(entry ? { nearest: `push-${entry}` } : {}),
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
