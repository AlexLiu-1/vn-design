import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { writeDraft } from "../src/analyze/draft.js";
import { checkMeasurements, MEASUREMENTS_FORMAT, type Measurements } from "../src/analyze/measurements.js";
import { main } from "../src/cli/main.js";
import { checkPack } from "../src/pack/check/index.js";
import { listFiles } from "../src/pack/files.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

const good = (): Measurements => ({
  format: MEASUREMENTS_FORMAT,
  source: { file: "ref.mp4", durationSec: 8, width: 720, height: 1280, fps: 30 },
  tokens: [
    { path: "colors.accent", value: "#EE5C12", source: "measured", from: "frame at 0.3 s, pixel sample" },
    { path: "fonts.title", value: "Inter", source: "inferred", from: "looks like a geometric sans" },
    { path: "type_scale.title", value: 0.0375, source: "measured", from: "line pitch of the title" },
    { path: "aspect", value: "9:16", source: "measured", from: "video stream, 720x1280" },
  ],
  unknown: [{ question: "Which exact typeface?", howToConfirm: "Ask the creator." }],
});

describe("checkMeasurements", () => {
  it("a valid file passes", () => {
    expect(checkMeasurements(good())).toEqual([]);
  });

  it("rejects an unknown token group", () => {
    const m = good();
    m.tokens[0] = { ...(m.tokens[0] as object), path: "layout.x" } as never;
    expect(checkMeasurements(m)).toContain("measurements.tokens[0].path: unknown group layout");
  });

  it("a token needs a name after its group, except aspect", () => {
    const m = good();
    m.tokens[0] = { ...(m.tokens[0] as object), path: "colors" } as never;
    expect(checkMeasurements(m)).toContain(
      "measurements.tokens[0].path: needs a name after the group, like colors.accent",
    );
  });

  it("rejects a source of unknown and a missing origin", () => {
    const m = good();
    m.tokens[0] = { ...(m.tokens[0] as object), source: "unknown", from: "" } as never;
    const problems = checkMeasurements(m);
    expect(problems).toContain("measurements.tokens[0].source: must be one of measured, seen, inferred, chosen");
    expect(problems).toContain("measurements.tokens[0].from: required");
  });

  it("rejects a source file that is a path and an origin that holds one", () => {
    const m = good();
    m.source.file = "C:/v/ref.mp4";
    m.tokens[0] = { ...(m.tokens[0] as object), from: "C:/Users/<you>/ref.mp4 at 1 s" } as never;
    const problems = checkMeasurements(m);
    expect(problems).toContain("measurements.source.file: must be a file name, not a path");
    expect(problems).toContain("measurements.tokens[0].from: must not hold a file path");
  });

  it("rejects the wrong format and numbers that are not positive", () => {
    const m = good();
    m.format = "x" as never;
    m.source.fps = 0;
    const problems = checkMeasurements(m);
    expect(problems).toContain("format must be vn-design.measurements/1");
    expect(problems).toContain("measurements.source.fps: must be a positive number");
  });
});

/** An empty pack, as `pack init` leaves it: nothing to keep. */
const blankPack = () =>
  makePack({
    files: {
      "tokens/tokens.json": "{}",
      "style-card.md": null,
      "unrecovered.json": '{ "items": [] }',
      "source/source.json": "{}",
    },
  });

describe("writeDraft", () => {
  it("writes tokens, unrecovered, source and a card skeleton", async () => {
    const dir = await blankPack();
    const r = await writeDraft(dir, good(), { force: false });
    expect(r.skipped).toEqual([]);
    expect(r.written.sort()).toEqual(["source/source.json", "style-card.md", "tokens/tokens.json", "unrecovered.json"]);
    const tokens = JSON.parse(await readFile(path.join(dir, "tokens/tokens.json"), "utf8"));
    expect(tokens.colors.accent).toEqual({
      value: "#EE5C12",
      source: "measured",
      from: "frame at 0.3 s, pixel sample",
    });
    expect(tokens.fonts.title).toEqual({ family: "Inter", source: "inferred", from: "looks like a geometric sans" });
    expect(tokens.type_scale.title.value).toBe(0.0375);
    expect(tokens.aspect).toEqual({ value: "9:16", source: "measured", from: "video stream, 720x1280" });
    const unrecovered = JSON.parse(await readFile(path.join(dir, "unrecovered.json"), "utf8"));
    expect(unrecovered.items).toEqual([{ question: "Which exact typeface?", how_to_confirm: "Ask the creator." }]);
  });

  it("the draft passes the token, card and unrecovered rules", async () => {
    const dir = await blankPack();
    await writeDraft(dir, good(), { force: false });
    const r = await checkPack(dir, { public: false });
    const rules = ["tokens.file", "tokens.source", "tokens.card_mismatch", "unrecovered.invalid"];
    expect(r.problems.filter((p) => rules.includes(p.rule))).toEqual([]);
  });

  it("never writes the reference path into the pack", async () => {
    const dir = await blankPack();
    await writeDraft(dir, good(), { force: false });
    const source = JSON.parse(await readFile(path.join(dir, "source/source.json"), "utf8"));
    expect(source.original_file).toBe("ref.mp4");
    expect(source.rights).toContain("Reference only");
    for (const f of await listFiles(dir)) {
      const text = await readFile(f.abs, "utf8");
      expect(text).not.toContain(os.tmpdir());
      expect(text).not.toMatch(/[A-Za-z]:[\\/]/);
    }
  });

  it("refuses to replace a file that has content", async () => {
    const dir = await makePack({ files: { "style-card.md": null, "unrecovered.json": '{ "items": [] }' } });
    const before = await readFile(path.join(dir, "tokens/tokens.json"), "utf8");
    const r = await writeDraft(dir, good(), { force: false });
    expect(r.skipped).toContain("tokens/tokens.json");
    expect(await readFile(path.join(dir, "tokens/tokens.json"), "utf8")).toBe(before);
  });

  it("--force replaces it", async () => {
    const dir = await makePack({ files: { "style-card.md": null } });
    const r = await writeDraft(dir, good(), { force: true });
    expect(r.skipped).toEqual([]);
    const tokens = JSON.parse(await readFile(path.join(dir, "tokens/tokens.json"), "utf8"));
    expect(tokens.colors.accent.value).toBe("#EE5C12");
  });

  it("keeps a style card the author wrote", async () => {
    const dir = await makePack({ files: { "tokens/tokens.json": "{}" } });
    const card = await readFile(path.join(dir, "style-card.md"), "utf8");
    const r = await writeDraft(dir, good(), { force: false });
    expect(r.skipped).toContain("style-card.md");
    expect(await readFile(path.join(dir, "style-card.md"), "utf8")).toBe(card);
  });
});

describe("analyze draft", () => {
  async function measurementsFile(m: unknown): Promise<string> {
    const f = path.join(await mkdtemp(path.join(os.tmpdir(), "vnd-ms-")), "measurements.json");
    await writeFile(f, JSON.stringify(m));
    return f;
  }

  it("writes the draft and lists what it kept", async () => {
    const dir = await makePack({ files: { "style-card.md": null } });
    const io = memoryIo();
    expect(await main(["analyze", "draft", dir, "--measurements", await measurementsFile(good())], io)).toBe(0);
    const r = JSON.parse(io.out.join(""));
    expect(r.skipped).toContain("tokens/tokens.json");
    expect(r.written).toContain("unrecovered.json");
  });

  it("reports an invalid measurements file with exit 2", async () => {
    const dir = await blankPack();
    const io = memoryIo();
    const m = { ...good(), format: "x" };
    expect(await main(["analyze", "draft", dir, "--measurements", await measurementsFile(m)], io)).toBe(2);
    expect(io.err.join("")).toContain("format must be vn-design.measurements/1");
  });

  it("needs --measurements and a pack folder", async () => {
    const io = memoryIo();
    expect(await main(["analyze", "draft", path.join(os.tmpdir(), "vnd-no-pack")], io)).toBe(2);
    const dir = await blankPack();
    const b = memoryIo();
    expect(await main(["analyze", "draft", dir], b)).toBe(2);
    expect(b.err.join("")).toContain("--measurements");
  });
});
