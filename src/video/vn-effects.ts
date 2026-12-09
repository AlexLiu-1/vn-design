import type { MotionEvent } from "./events.js";
import { ENTRY_SIDE } from "./vn-map.js";

/** What VN offers for something that appears, disappears or changes in a reference video. */
export interface EventAdvice {
  tool: "set_animation" | "set_keyframes" | "none";
  /** For `set_animation`: which slot of the element's life. */
  slot?: "in" | "out";
  /** For `set_animation`: the preset id (`search_resources` kind `clip_animation`). */
  id?: string;
  note: string;
}

/**
 * The VN tool and preset that come closest to one event. Presets apply to overlay clips and text, not to main-track clips
 * (`set_animation` refuses those: use `set_keyframes`). Nothing here spends credits.
 */
export function eventAdvice(e: Pick<MotionEvent, "kind" | "easing" | "sweep" | "slide" | "scale">): EventAdvice {
  const slot = e.kind === "disappear" ? "out" : "in";
  if (e.kind === "change") {
    return e.slide
      ? { tool: "set_keyframes", note: `x or y keyframes, travelling ${e.slide}; easing ${e.easing}` }
      : {
          tool: "set_keyframes",
          note: `keyframes for opacity, scale or rotation (follow the colour with analyze range --follow to read them); easing ${e.easing}`,
        };
  }
  if (e.sweep) {
    const side = ENTRY_SIDE[e.sweep];
    return {
      tool: "set_animation",
      slot,
      id: `gradient-mask-from-${side}`,
      note: `a wipe from the ${side} edge; reveal-from-${side} keeps a hard edge; for text expanding-lines`,
    };
  }
  if (e.slide)
    return {
      tool: "set_animation",
      slot,
      id: `slide-from-${ENTRY_SIDE[e.slide]}`,
      note: `moves ${e.slide} while fading`,
    };
  if (e.scale) return { tool: "set_animation", slot, id: "scale-up", note: "grows while fading" };
  if (e.easing === "instant")
    return {
      tool: "none",
      note:
        e.kind === "appear"
          ? "it simply starts: place the clip at the time"
          : "it simply ends: end the clip at the time",
    };
  return { tool: "set_animation", slot, id: "fade", note: "opacity only" };
}

/** One short cell for a table. */
export function adviceCell(a: EventAdvice): string {
  if (a.tool === "none") return "-";
  if (a.tool === "set_keyframes") return "set_keyframes";
  return `set_animation ${a.slot} ${a.id}`;
}
