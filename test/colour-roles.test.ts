import { describe, expect, it } from "vitest";
import { colourRoles } from "../src/pack/colour-roles.js";

const recipe = {
  name: "demo",
  stages: {
    rough: {
      blocks: [
        { block: "color_clip", as: "main0", color: "#0f0f0c", duration: 2 },
        { block: "color_clip", as: "main1", color: "#F24D1F", duration: 2 },
        { block: "title_text", as: "text0", color: "#11110F", stroke_color: "#11110F00" },
        { block: "overlays", as: "overlay0", color: "#F24D1F", count: 1 },
      ],
    },
    style: {
      blocks: [
        { block: "overlay_edit", ref: "overlay1", svg_colors: [{ original: "#FFFFFF", color: "#F24D1F" }] },
        { block: "keyframes", ref: "text0", frames: [{ at: 0, color: "#11110F" }] },
      ],
    },
  },
};

describe("colour roles", () => {
  it("names every colour the recipe paints with and refers to it by $token", () => {
    const r = colourRoles(recipe);
    const rough = (r.build.stages as typeof recipe.stages).rough.blocks;
    // #F24D1F paints a scene, a block and a shape: three uses, named by the first most common one
    expect(Object.keys(r.tokens.colors as object)).toEqual(["scene-1", "text-1", "scene-2"]);
    expect(rough[0]).toMatchObject({ color: { $token: "colors.scene-2.value" } });
    expect(rough[1]).toMatchObject({ color: { $token: "colors.scene-1.value" } });
    expect(rough[3]).toMatchObject({ color: { $token: "colors.scene-1.value" } });
    expect(r.card).toHaveLength(3);
  });

  it("keeps a colour with an alpha byte and an SVG's original colour as they are", () => {
    const r = colourRoles(recipe);
    const stages = r.build.stages as typeof recipe.stages;
    expect(stages.rough.blocks[2]).toMatchObject({ stroke_color: "#11110F00" });
    expect(stages.style.blocks[0]).toMatchObject({
      svg_colors: [{ original: "#FFFFFF", color: { $token: "colors.scene-1.value" } }],
    });
  });

  it("keeps the names the pack's tokens already give, and adds only the colours they lack", () => {
    const tokens = { colors: { orange: { value: "#F24D1F", source: "measured", from: "x" } } };
    const r = colourRoles(recipe, tokens);
    expect(Object.keys(r.tokens.colors as object)).toEqual(["orange", "text-1", "scene-1"]);
    expect((r.build.stages as typeof recipe.stages).rough.blocks[1]).toMatchObject({
      color: { $token: "colors.orange.value" },
    });
    expect(r.card.join("\n")).not.toContain("orange");
  });
});
