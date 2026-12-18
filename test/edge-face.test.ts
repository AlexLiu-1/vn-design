import { describe, expect, it } from "vitest";
import { placeByEdge } from "../src/recipe/blocks/edge.js";
import { estimateWidth } from "../src/text/width.js";

describe("holding a text in a known face by its left edge", () => {
  it("puts the middle of the box half the face's real width right of the edge", () => {
    const text = "Phone viewers left twice";
    const place = placeByEdge({ left: 0.2, font_size: 6, font: "Inter-SemiBold" }, "left", text);
    const width = estimateWidth(text, { size: 6, font: "Inter-SemiBold" });
    expect(place.x).toBeCloseTo(0.2 + width / 2, 3);
    // the measured width of this title in VN was 203 px of a 1080 px picture
    expect(place.x).toBeCloseTo(0.2 + 203 / 1080 / 2, 2);
  });
});
