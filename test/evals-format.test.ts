import { describe, expect, it } from "vitest";
import { checkEvalFile, EVALS_FORMAT } from "../src/evals/evals.js";

const good = () => ({
  format: EVALS_FORMAT,
  evals: [
    {
      id: "E1",
      title: "grid on the beat",
      pack: "city-grid-beat",
      promptWithout: "Make a video ...",
      promptWith: "Use the pack ...",
      inputs: { main_image: "packs/video-style/city-grid-beat/example/grid-sample.png" },
      expected: ["The nine cells tile the canvas."],
    },
  ],
});

describe("checkEvalFile", () => {
  it("a valid file passes", () => {
    expect(checkEvalFile(good())).toEqual([]);
  });

  it("rejects a wrong format and a file that is not an object", () => {
    expect(checkEvalFile({ ...good(), format: "x" })).toContain("format must be vn-design.evals/1");
    expect(checkEvalFile([])).toEqual(["the file must contain a JSON object"]);
  });

  it("rejects an empty list of evals", () => {
    expect(checkEvalFile({ ...good(), evals: [] })).toContain("evals must be a non-empty list");
  });

  it("rejects duplicate and malformed ids", () => {
    const g = good();
    const one = g.evals[0] as Record<string, unknown>;
    g.evals = [one, { ...one }, { ...one, id: "e2" }] as never;
    const problems = checkEvalFile(g);
    expect(problems).toContain("evals[1].id: E1 is used twice");
    expect(problems).toContain("evals[2].id: must look like E1");
  });

  it("rejects a missing prompt", () => {
    const g = good();
    delete (g.evals[0] as Record<string, unknown>).promptWith;
    expect(checkEvalFile(g)).toContain("evals[0].promptWith: required");
  });

  it("rejects absolute input paths", () => {
    const g = good();
    g.evals[0] = { ...(g.evals[0] as object), inputs: { main_image: "C:/x.png", other: "/x.png" } } as never;
    const problems = checkEvalFile(g);
    expect(problems).toContain("evals[0].inputs.main_image: must be a relative path");
    expect(problems).toContain("evals[0].inputs.other: must be a relative path");
  });

  it("rejects input paths that climb out of the repository", () => {
    const g = good();
    g.evals[0] = { ...(g.evals[0] as object), inputs: { a: "../x.png", b: "packs/../../x.png" } } as never;
    const problems = checkEvalFile(g);
    expect(problems).toContain("evals[0].inputs.a: must stay inside the repository");
    expect(problems).toContain("evals[0].inputs.b: must stay inside the repository");
  });

  it("expected must be a non-empty list of texts", () => {
    const g = good();
    g.evals[0] = { ...(g.evals[0] as object), expected: [] } as never;
    expect(checkEvalFile(g)).toContain("evals[0].expected: must be a non-empty list of texts");
    g.evals[0] = { ...(g.evals[0] as object), expected: ["ok", ""] } as never;
    expect(checkEvalFile(g)).toContain("evals[0].expected: must be a non-empty list of texts");
  });
});
