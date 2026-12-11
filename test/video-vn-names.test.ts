import { describe, expect, it } from "vitest";
import { PRESET_TYPES } from "../src/video/presets.js";
import { vnAdvice } from "../src/video/vn-map.js";

/** The `tool_value` of every transition in VN's catalog (knowledge 2026.12.1), what `set_transition` takes. */
const VN_TRANSITIONS = new Set(
  `fade-black fade-white zoom-blur zoom-blur-reverse rotate-zoom rotate-zoom-reverse dissolve color-difference-dissolve
shake-top-left shake-bottom-left shake-bottom-right shake-top-right shake-top shake-left shake-bottom shake-right floodlight blur
pixelate circle-crop circle-crop-reverse push-top push-left push-bottom push-right rotate-blur rotate-blur-reverse spin spin-reverse
slide-top slide-left slide-bottom slide-right wipe-top wipe-left wipe-bottom wipe-right blink reveal-vertical reveal-horizontal
circle-1 circle-2 line-1 line-2 line-3 hexagon square-1 square-2 square-3 ink-1 ink-2 paint-1 paint-2 sea swirl zebra memory lens glitch`.split(
    /\s+/,
  ),
);

describe("the transition names this tool gives", () => {
  it("are all names VN has (a typo would make set_transition refuse)", () => {
    expect(VN_TRANSITIONS.size).toBe(59);
    for (const t of PRESET_TYPES) expect(VN_TRANSITIONS.has(t), t).toBe(true);
    const sides = ["left", "right", "up", "down"] as const;
    const given: string[] = [];
    const take = (a: ReturnType<typeof vnAdvice>) => {
      if (a.support === "supported") given.push(a.type);
    };
    take(vnAdvice({ kind: "fade", via: "black" }));
    take(vnAdvice({ kind: "fade", via: "white" }));
    take(vnAdvice({ kind: "dissolve" }));
    take(vnAdvice({ kind: "flash" }));
    take(vnAdvice({ kind: "blur" }));
    take(vnAdvice({ kind: "glitch" }));
    for (const d of ["center_out", "edges_in", "zoom_in", "zoom_out"] as const)
      take(vnAdvice({ kind: d.startsWith("zoom") ? "zoom" : "wipe", direction: d }));
    for (const d of sides) {
      take(vnAdvice({ kind: "wipe", direction: d }));
      for (const mode of ["push", "cover"] as const) take(vnAdvice({ kind: "slide", direction: d, mode }));
    }
    for (const from of ["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"])
      take(vnAdvice({ kind: "whip", from }));
    for (const turn of [120, -120, 40, -40])
      for (const grows of [true, false]) take(vnAdvice({ kind: "spin", turn, grows }));
    expect(given.length).toBeGreaterThan(30);
    for (const t of given) expect(VN_TRANSITIONS.has(t), t).toBe(true);
  });
});
