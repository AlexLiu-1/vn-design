import { describe, expect, it } from "vitest";
import { sequenceText } from "../src/flows/commands.js";
import { SEQUENCE_FORMAT, type Sequence } from "../src/sequence/types.js";

describe("sequenceText", () => {
  it("shows the quote and upload flags of a step", () => {
    const seq: Sequence = {
      format: SEQUENCE_FORMAT,
      pack: "demo",
      packVersion: "0.1",
      flow: "d",
      stage: "rough",
      steps: [
        {
          id: "s01",
          tool: "set_cutout_image",
          args: {},
          saveAs: null,
          targets: [],
          rebase: "safe",
          checkpoint: null,
          quote: true,
          upload: true,
          revision: true,
        },
        {
          id: "s02",
          tool: "set_clip_zoom",
          args: {},
          saveAs: null,
          targets: [],
          rebase: "safe",
          checkpoint: null,
          quote: false,
          upload: false,
          revision: true,
        },
      ],
      needsFacts: [],
      notes: [],
    };
    const lines = sequenceText(seq).split("\n");
    expect(lines[1]).toBe("s01 set_cutout_image [quote] [upload]");
    expect(lines[2]).toBe("s02 set_clip_zoom");
  });
});
