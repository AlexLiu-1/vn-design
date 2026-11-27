import { describe, expect, it } from "vitest";
import { packBrief } from "../src/pack/brief.js";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { type MakePackOptions, makePack } from "./helpers/pack.js";

const gridBuild = {
  flow: "grid-beat",
  params: {
    rows: 3,
    cols: 3,
    aspect: "9:16",
    duration_sec: 12,
    intro_sec: 1,
    min_gap_sec: 0.4,
    fallback_interval_sec: 0.5,
    background: "black",
    reveal_order: "row-major",
    export_resolution: 1080,
  },
};

describe("loadPack", () => {
  it("loads a valid pack", async () => {
    const p = await loadPack(await makePack({ manifest: { build: gridBuild } }));
    expect(p.name).toBe("demo");
    expect(p.version).toBe("0.1");
    expect(p.kinds).toEqual(["video-style"]);
    expect(p.inputs.map((i) => i.id)).toEqual(["title"]);
    expect(p.checklist.map((c) => c.id)).toEqual(["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8"]);
    expect(p.build).toEqual(gridBuild);
    expect(p.presets).toEqual({});
    expect(p.warnings).toEqual([]);
  });

  it("missing data files become warnings", async () => {
    const p = await loadPack(await makePack({ files: { "checklist.json": null, "tokens/tokens.json": null } }));
    expect(p.checklist).toEqual([]);
    expect(p.tokens).toEqual({});
    expect(p.warnings).toEqual(["tokens/tokens.json missing or invalid", "checklist.json missing or invalid"]);
  });

  it("reads VN presets", async () => {
    const presets = { catalogVersion: null, presets: { music: { kind: "music", id: "m_1", pro: false } } };
    const p = await loadPack(await makePack({ files: { "reusable/vn-presets.json": JSON.stringify(presets) } }));
    expect(p.presets).toEqual({ music: { kind: "music", id: "m_1", pro: false } });
  });
});

interface BuildCase {
  message: string;
  pack: MakePackOptions;
}

const withParams = (patch: Record<string, unknown>) => ({
  manifest: { build: { flow: "grid-beat", params: { ...gridBuild.params, ...patch } } },
});

const buildCases: BuildCase[] = [
  {
    message: "build.flow: unknown flow slideshow (known: grid-beat)",
    pack: { manifest: { build: { flow: "slideshow" } } },
  },
  { message: "build.params.rows: must be an integer from 1 to 6", pack: withParams({ rows: 7 }) },
  { message: "build.params.aspect: must be a VN aspect ratio name", pack: withParams({ aspect: "10:16" }) },
  { message: "build.params.duration_sec: must be a number from 3 to 60", pack: withParams({ duration_sec: 2 }) },
  {
    message: "build.params.intro_sec: must be at least 0 and less than duration_sec",
    pack: withParams({ intro_sec: 12 }),
  },
  { message: "build.params.min_gap_sec: must be a number of at least 0.1", pack: withParams({ min_gap_sec: 0.05 }) },
  {
    message: "build.params.fallback_interval_sec: must be a positive number",
    pack: withParams({ fallback_interval_sec: 0 }),
  },
  {
    message: "build.params.rows: rows x cols must be at most 30 (one add_overlay call)",
    pack: withParams({ rows: 6, cols: 6 }),
  },
  {
    message:
      "build.params.fallback_interval_sec: the last cell would start after the end: intro_sec + (cells - 1) x fallback_interval_sec must be at most duration_sec - 0.5",
    pack: withParams({ duration_sec: 6, fallback_interval_sec: 0.8 }),
  },
  { message: "build.params.background: must be a VN color name or #RRGGBB", pack: withParams({ background: "pink" }) },
  {
    message: "build.params.reveal_order: must be one of row-major, column-major, spiral",
    pack: withParams({ reveal_order: "random" }),
  },
  { message: "build.params.export_resolution: must be 720 or 1080", pack: withParams({ export_resolution: 480 }) },
];

describe("build block check", () => {
  it("accepts a valid build block", async () => {
    expect((await checkPack(await makePack({ manifest: { build: gridBuild } }), { public: false })).problems).toEqual(
      [],
    );
  });

  it.each(buildCases)("reports: $message", async (c) => {
    const r = await checkPack(await makePack(c.pack), { public: false });
    expect(r.problems).toContainEqual({ rule: "build.invalid", message: c.message });
  });
});

describe("packBrief", () => {
  it("brief is deterministic", async () => {
    const dir = await makePack({ manifest: { build: gridBuild } });
    expect(packBrief(await loadPack(dir))).toBe(packBrief(await loadPack(dir)));
  });

  it("brief lists sections, tokens, inputs and acceptance ids", async () => {
    const brief = packBrief(await loadPack(await makePack({ manifest: { build: gridBuild } })));
    expect(brief.split("\n")[0]).toBe("# Pack demo 0.1 (video-style)");
    for (const heading of [
      "## Tokens",
      "## Inputs",
      "## How VN makes it",
      "## Cost and privacy",
      "## Acceptance",
      "## Build",
    ]) {
      expect(brief).toContain(heading);
    }
    expect(brief).toContain("- colors.accent: #FFCC00 (measured)");
    expect(brief).toContain("- title (text): title");
    expect(brief).toContain("- C8: Check number 8");
    expect(brief).toContain("- flow: grid-beat");
    expect(brief).toContain("- CawCut: off");
  });

  it("brief stays under 8000 characters", async () => {
    const brief = packBrief(await loadPack(await makePack({ manifest: { build: gridBuild } })));
    expect(brief.length).toBeLessThan(8000);
  });
});
