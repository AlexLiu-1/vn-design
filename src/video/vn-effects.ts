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
  /** What to look at before trusting the preset, shown in the table next to it. */
  check?: string;
}

/** A share of the picture (0 to 1) from which a "travelling" event is probably not a small thing that moves. */
const BIG_AREA = 0.2;

/**
 * The VN tool and preset that come closest to one event. Presets apply to overlay clips and text, not to main-track clips
 * (`set_animation` refuses those: use `set_keyframes`). Nothing here spends credits.
 */
export function eventAdvice(
  e: Pick<MotionEvent, "kind" | "easing" | "sweep" | "slide" | "scale"> & { area?: number },
): EventAdvice {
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
      // a big part of the picture that "travels" is often a shape growing in from an edge or a front sweeping over it, which a
      // slide preset moves as a whole and so cannot draw: look at the frames, and build it from a block with scale keyframes
      note: `moves ${e.slide} while fading`,
      ...((e.area ?? 0) >= BIG_AREA
        ? {
            check:
              "a large part of the picture: a shape growing from an edge or a front sweeping over it is a block with scale keyframes or a mask, not a slide",
          }
        : {}),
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
  return `set_animation ${a.slot} ${a.id}${a.check ? ` (check: ${a.check})` : ""}`;
}
