import { describe, expect, it } from "vitest";
import { vnAdvice } from "../src/video/vn-map.js";

describe("vnAdvice", () => {
  it("a hard cut needs no transition", () => {
    expect(vnAdvice({ kind: "cut" })).toEqual({ support: "none" });
  });

  it("fades and dissolves map to VN's own names", () => {
    expect(vnAdvice({ kind: "fade", via: "black" })).toMatchObject({ type: "fade-black" });
    expect(vnAdvice({ kind: "fade", via: "white" })).toMatchObject({ type: "fade-white" });
    expect(vnAdvice({ kind: "dissolve" })).toMatchObject({ type: "dissolve" });
  });

  it("names a wipe or a slide after the way its edge travels, as VN does", () => {
    // measured on VN's exports: in wipe-left the new picture comes in from the right and the edge travels left
    expect(vnAdvice({ kind: "wipe", direction: "left" })).toMatchObject({ type: "wipe-left" });
    expect(vnAdvice({ kind: "wipe", direction: "up" })).toMatchObject({ type: "wipe-top" });
    expect(vnAdvice({ kind: "slide", direction: "right", mode: "push" })).toMatchObject({ type: "push-right" });
    expect(vnAdvice({ kind: "slide", direction: "down", mode: "cover" })).toMatchObject({ type: "slide-bottom" });
  });

  it("maps circular wipes to the circle presets", () => {
    expect(vnAdvice({ kind: "wipe", direction: "center_out" })).toMatchObject({ type: "circle-crop" });
    expect(vnAdvice({ kind: "wipe", direction: "edges_in" })).toMatchObject({ type: "circle-crop-reverse" });
  });

  it("says what is missing and offers the free overlay and the paid AI transition", () => {
    const a = vnAdvice({ kind: "slide", direction: "left", mode: "reveal" });
    expect(a).toMatchObject({ support: "unsupported", nearest: "push-left", ai: ["ai:custom"] });
    expect(vnAdvice({ kind: "wipe", direction: "diagonal" })).toMatchObject({ support: "unsupported" });
    expect(vnAdvice({ kind: "uncertain" })).toMatchObject({ support: "unsupported" });
  });
});
