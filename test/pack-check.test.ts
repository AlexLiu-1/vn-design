import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkPack } from "../src/pack/check/index.js";
import { baseManifest, type MakePackOptions, makePack } from "./helpers/pack.js";

const vn = (patch: Record<string, unknown>) => ({ ...(baseManifest().vn as object), ...patch });
const asset = (patch: Record<string, unknown>) => ({
  path: "reusable/logo.png",
  rights: "reusable",
  for_generation: false,
  origin: "made by the team",
  license: "CC0-1.0",
  ...patch,
});

interface Case {
  rule: string;
  message: string;
  pack: MakePackOptions;
  public?: boolean;
}

const cases: Case[] = [
  { rule: "manifest.missing", message: "missing doc: manifest.json", pack: { files: { "manifest.json": null } } },
  {
    rule: "manifest.not_object",
    message: "manifest.json must contain a JSON object",
    pack: { files: { "manifest.json": "[]" } },
  },
  { rule: "docs.missing", message: "missing doc: style-card.md", pack: { files: { "style-card.md": null } } },
  { rule: "docs.missing", message: "missing doc: source/source.json", pack: { files: { "source/source.json": null } } },
  { rule: "assets.not_list", message: "assets must be a list of objects", pack: { manifest: { assets: ["x"] } } },
  {
    rule: "spec.unsupported_version",
    message: "unsupported spec_version: 3 (supported: 2.1)",
    pack: { manifest: { spec_version: "3" } },
  },
  {
    rule: "spec.unsupported_version",
    message: "unsupported spec_version: (missing) (supported: 2.1)",
    pack: { manifest: { spec_version: undefined } },
  },
  {
    rule: "asset.no_path",
    message: "asset without a path",
    pack: { manifest: { assets: [asset({ path: undefined })] } },
  },
  {
    rule: "asset.missing_file",
    message: "missing file: reusable/none.png",
    pack: { manifest: { assets: [asset({ path: "reusable/none.png" })] } },
  },
  {
    rule: "asset.rights_unset",
    message: "rights not set: reusable/logo.png",
    pack: { manifest: { assets: [asset({ rights: "mine" })] } },
  },
  {
    rule: "asset.reference_only_in_reusable",
    message: "reference-only asset inside reusable/: reusable/logo.png",
    pack: { manifest: { assets: [asset({ rights: "reference-only" })] } },
  },
  {
    rule: "asset.module_unknown",
    message: "unknown module on asset reusable/logo.png: ads",
    pack: { manifest: { assets: [asset({ module: "ads" })] } },
  },
  {
    rule: "generation.count",
    message: "for_generation should be 1-3 assets, found 0",
    pack: { manifest: { cawcut: { enabled: true, references: [] } } },
  },
  {
    rule: "generation.disabled",
    message: "the CawCut layer is disabled but 1 assets are marked for_generation (expected 0)",
    pack: { manifest: { assets: [asset({ for_generation: true })] } },
  },
  { rule: "kind.invalid", message: "kind must be a non-empty list", pack: { manifest: { kind: [] } } },
  {
    rule: "kind.unknown",
    message: "unknown kind: ads (known: video-style, courseware, clip-slicing, effects, cover)",
    pack: { manifest: { kind: ["ads"] } },
  },
  {
    rule: "kind.folder_missing",
    message: "missing folder: pages/ (needed by kind courseware)",
    pack: { manifest: { kind: ["courseware"] } },
  },
  { rule: "vn.missing", message: "vn block missing", pack: { manifest: { vn: undefined } } },
  {
    rule: "vn.min_version",
    message: "vn.min_version must be filled in",
    pack: { manifest: { vn: vn({ min_version: {} }) } },
  },
  {
    rule: "vn.min_version",
    message: "vn.min_version.macos must be filled in",
    pack: { manifest: { vn: vn({ min_version: { windows: "0.6.4.282", macos: " " } }) } },
  },
  {
    rule: "vn.min_version",
    message: "vn.min_version has an unknown platform: linux (known: windows, macos)",
    pack: { manifest: { vn: vn({ min_version: { windows: "0.6.4.282", linux: "1.0" } }) } },
  },
  {
    rule: "vn.verified_on",
    message: "vn.verified_on missing (use null while untested)",
    pack: { manifest: { vn: vn({ verified_on: undefined }) } },
  },
  {
    rule: "vn.list",
    message: "vn.credit_steps must be a list (empty if none)",
    pack: { manifest: { vn: vn({ credit_steps: "none" }) } },
  },
  {
    rule: "inputs.not_list",
    message: "inputs must be a list (empty if the pack has no replaceable inputs)",
    pack: { manifest: { inputs: {} } },
  },
  {
    rule: "inputs.item",
    message: "inputs[0] needs id, role and type",
    pack: { manifest: { inputs: [{ id: "title" }] } },
  },
  { rule: "cawcut.enabled", message: "cawcut.enabled must be true or false", pack: { manifest: { cawcut: {} } } },
  {
    rule: "cawcut.references",
    message: "cawcut.references must be a list",
    pack: { manifest: { cawcut: { enabled: false, references: {} } } },
  },
  {
    rule: "tokens.folder_missing",
    message: "missing folder: tokens/ (design tokens)",
    pack: { files: { "tokens/tokens.json": null } },
  },
  {
    rule: "public.reference_only",
    message: "reference-only asset in a public pack: source/frame.png",
    public: true,
    pack: {
      manifest: { assets: [asset({}), asset({ path: "source/frame.png", rights: "reference-only" })] },
      files: { "source/frame.png": "x" },
    },
  },
  {
    rule: "public.manifest_private_ids",
    message: "private ids in manifest: cawcut_workflows (move to local.json, name published apps instead)",
    public: true,
    pack: { manifest: { cawcut_workflows: { a: "wf_1" } } },
  },
  {
    rule: "public.asset_private_id",
    message: "private id on asset: cawcut_asset_id in reusable/logo.png",
    public: true,
    pack: { manifest: { assets: [asset({ cawcut_asset_id: "a_1" })] } },
  },
  {
    rule: "public.cawcut_ref_private_id",
    message: "private id in cawcut.references: Grid App",
    public: true,
    pack: {
      manifest: { cawcut: { enabled: false, references: [{ published_name: "Grid App", workflow_id: "wf_1" }] } },
    },
  },
  {
    rule: "public.local_json",
    message: "local.json present: it holds private ids, remove it before publishing",
    public: true,
    pack: { files: { "local.json": "{}" } },
  },
  {
    rule: "public.signed_url",
    message: "possible signed URL in notes.md",
    public: true,
    pack: { files: { "notes.md": "see https://cdn.example.com/a.png?X-Amz-Signature=abc" } },
  },
];

describe("checkPack baseline", () => {
  it("accepts min_version as an object with a version for each platform", async () => {
    const r = await checkPack(
      await makePack({ manifest: { vn: vn({ min_version: { windows: "0.6.4.282", macos: "1.7.0 (917)" } }) } }),
      { public: true },
    );
    expect(r.problems).toEqual([]);
  });

  it("an effects pack passes without a kind folder, also with --public", async () => {
    const dir = await makePack({ manifest: { kind: ["effects"] } });
    for (const pub of [false, true]) {
      const r = await checkPack(dir, { public: pub });
      expect(r.problems).toEqual([]);
      expect(r.summary?.kind).toEqual(["effects"]);
    }
  });

  it("a cover pack passes without a kind folder, also with --public", async () => {
    const dir = await makePack({ manifest: { kind: ["cover"] } });
    for (const pub of [false, true]) {
      const r = await checkPack(dir, { public: pub });
      expect(r.problems).toEqual([]);
      expect(r.summary?.kind).toEqual(["cover"]);
    }
  });

  it("valid pack passes, also with --public", async () => {
    const dir = await makePack();
    for (const pub of [false, true]) {
      const r = await checkPack(dir, { public: pub });
      expect(r.problems).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.specVersion).toBe("2.1");
    }
  });

  it("summary describes the pack", async () => {
    const r = await checkPack(await makePack(), { public: false });
    expect(r.summary).toEqual({ kind: ["video-style"], assets: 1, forGeneration: [], reusableFiles: 1 });
  });

  it("invalid JSON reports the parse error and stops", async () => {
    const r = await checkPack(await makePack({ files: { "manifest.json": "{nope" } }), { public: false });
    expect(r.problems.map((p) => p.rule)).toEqual(["manifest.invalid_json"]);
    expect(r.problems[0]?.message).toMatch(/^manifest\.json is not valid JSON: /);
    expect(r.summary).toBeNull();
  });
});

describe.each(cases)("rule $rule", (c) => {
  it(`reports: ${c.message}`, async () => {
    const r = await checkPack(await makePack(c.pack), { public: c.public ?? false });
    expect(r.ok).toBe(false);
    expect(r.problems).toContainEqual({ rule: c.rule, message: c.message });
  });

  it("is quiet on a valid pack", async () => {
    const r = await checkPack(await makePack(), { public: c.public ?? false });
    expect(r.problems.filter((p) => p.rule === c.rule)).toEqual([]);
  });
});

describe("executable files", () => {
  it("public pack with a script passes", async () => {
    const dir = await makePack({ files: { "tools/x.py": "print(1)", "a.PS1": "Write-Host 1" } });
    const r = await checkPack(dir, { public: true });
    expect(r.problems).toEqual([]);
  });

  it("private pack with a script passes", async () => {
    const dir = await makePack({ files: { "tools/x.py": "print(1)" } });
    expect((await checkPack(dir, { public: false })).problems).toEqual([]);
  });
});

describe("public rules only run with --public", () => {
  it("local.json is fine without --public", async () => {
    const r = await checkPack(await makePack({ files: { "local.json": "{}" } }), { public: false });
    expect(r.ok).toBe(true);
  });
});

describe("cawcut layer", () => {
  it("accepts 1-3 for_generation assets when enabled", async () => {
    const dir = await makePack({
      manifest: { cawcut: { enabled: true, references: [] }, assets: [asset({ for_generation: true })] },
    });
    expect((await checkPack(dir, { public: false })).ok).toBe(true);
  });

  it("rejects 4 for_generation assets when enabled", async () => {
    const assets = [1, 2, 3, 4].map((i) => asset({ path: `reusable/${i}.png`, for_generation: true }));
    const files = Object.fromEntries([1, 2, 3, 4].map((i) => [`reusable/${i}.png`, "x"]));
    const dir = await makePack({ manifest: { cawcut: { enabled: true, references: [] }, assets }, files });
    const r = await checkPack(dir, { public: false });
    expect(r.problems).toContainEqual({
      rule: "generation.count",
      message: "for_generation should be 1-3 assets, found 4",
    });
  });
});

describe("review focus", () => {
  it("reads manifest with UTF-8 BOM", async () => {
    const m = JSON.stringify(baseManifest());
    const r = await checkPack(await makePack({ files: { "manifest.json": `\uFEFF${m}` } }), { public: false });
    expect(r.problems).toEqual([]);
  });

  it("normalizes backslash asset paths", async () => {
    const ok = await makePack({ manifest: { assets: [asset({ path: "reusable\\logo.png" })] } });
    expect((await checkPack(ok, { public: false })).problems).toEqual([]);
    const bad = await makePack({
      manifest: { assets: [asset({ path: "reusable\\logo.png", rights: "reference-only" })] },
    });
    expect((await checkPack(bad, { public: false })).problems.map((p) => p.rule)).toContain(
      "asset.reference_only_in_reusable",
    );
  });

  it("rejects asset path outside pack", async () => {
    for (const p of ["../x.png", "reusable/../../x.png", path.resolve("/abs/x.png"), "C:/x.png"]) {
      const r = await checkPack(await makePack({ manifest: { assets: [asset({ path: p })] } }), { public: false });
      expect(r.problems).toContainEqual({ rule: "asset.outside_pack", message: `asset path outside the pack: ${p}` });
      expect(r.problems.map((x) => x.rule)).not.toContain("asset.missing_file");
    }
  });

  it("signed-url scan skips large and binary files", async () => {
    const big = `X-Amz-Signature ${"a".repeat(2_000_001)}`;
    const quiet = await makePack({ files: { "big.md": big, "frame.png": "X-Amz-Signature=1" } });
    expect((await checkPack(quiet, { public: true })).problems).toEqual([]);
    const loud = await makePack({ files: { "notes.md": "https://x.example.com/a?token=abc" } });
    expect((await checkPack(loud, { public: true })).problems.map((p) => p.rule)).toEqual(["public.signed_url"]);
  });

  it("reports empty folders without failing", async () => {
    const dir = await makePack();
    await mkdir(path.join(dir, "07-audio"), { recursive: true });
    const r = await checkPack(dir, { public: false });
    expect(r.ok).toBe(true);
    expect(r.emptyFolders).toEqual(["07-audio"]);
  });

  it("signed-url scan reports nested paths with forward slashes", async () => {
    const dir = await makePack();
    await mkdir(path.join(dir, "docs"), { recursive: true });
    await writeFile(path.join(dir, "docs", "n.md"), "a?Expires=1");
    const r = await checkPack(dir, { public: true });
    expect(r.problems).toContainEqual({ rule: "public.signed_url", message: "possible signed URL in docs/n.md" });
  });
});
