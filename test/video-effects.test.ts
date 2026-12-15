import { describe, expect, it } from "vitest";
import { adviceCell, eventAdvice } from "../src/video/vn-effects.js";

describe("eventAdvice", () => {
  it("names a slide after the edge it starts from, as VN does", () => {
    expect(eventAdvice({ kind: "appear", easing: "ease_out", slide: "right" })).toMatchObject({
      tool: "set_animation",
      slot: "in",
      id: "slide-from-left",
    });
    expect(eventAdvice({ kind: "disappear", easing: "ease_in", slide: "up" })).toMatchObject({
      slot: "out",
      id: "slide-from-bottom",
    });
  });

  it("reads a sweep as a wipe, a growth as a scale, a fade as a fade", () => {
    expect(eventAdvice({ kind: "appear", easing: "linear", sweep: "right" })).toMatchObject({
      id: "gradient-mask-from-left",
    });
    expect(eventAdvice({ kind: "appear", easing: "ease_out", scale: true })).toMatchObject({ id: "scale-up" });
    expect(eventAdvice({ kind: "appear", easing: "ease_in_out" })).toMatchObject({ id: "fade" });
    expect(eventAdvice({ kind: "disappear", easing: "ease_in_out" })).toMatchObject({ slot: "out", id: "fade" });
  });

  it("an instant start or end needs no animation, and a change in place is keyframes", () => {
    expect(eventAdvice({ kind: "appear", easing: "instant" })).toMatchObject({ tool: "none" });
    expect(eventAdvice({ kind: "change", easing: "ease_out", slide: "down" })).toMatchObject({ tool: "set_keyframes" });
    expect(eventAdvice({ kind: "change", easing: "linear" })).toMatchObject({ tool: "set_keyframes" });
  });

  it("writes a short table cell", () => {
    expect(adviceCell(eventAdvice({ kind: "appear", easing: "ease_out", slide: "left" }))).toBe(
      "set_animation in slide-from-right",
    );
    expect(adviceCell(eventAdvice({ kind: "appear", easing: "instant" }))).toBe("-");
  });

  it("asks to check a slide that covers a large part of the picture", () => {
    const small = eventAdvice({ kind: "disappear", easing: "ease_in", slide: "left", area: 0.05 });
    const big = eventAdvice({ kind: "disappear", easing: "ease_in", slide: "left", area: 0.4 });
    expect(small.check).toBeUndefined();
    expect(adviceCell(big)).toContain("(check: a large part of the picture");
    expect(adviceCell(small)).toBe("set_animation out slide-from-right");
  });
});
