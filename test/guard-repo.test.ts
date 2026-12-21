import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { keptAsIsFolders, runGuard } from "../src/guard/index.js";
import { makeGridPack } from "./helpers/grid-pack.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function repo(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "vnd-guard-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  await writeFile(
    path.join(root, "guard.config.json"),
    JSON.stringify({ allowEmails: [], englishOnly: ["src/**"], internalNames: [] }),
  );
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await writeFile(path.join(root, rel), text);
  }
  return root;
}

/** A vendored row for the some-skill folder the vendor tests build. */
function row(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: "some-skill",
    tier: "vendored",
    license: "MIT",
    commit: "abc1234",
    entry: "references/a.md",
    usedBy: ["references/use.md"],
    take: "the recipes",
    skip: "all code",
    ...extra,
  };
}

describe("runGuard", () => {
  it("clean repository passes", async () => {
    const r = await runGuard(await repo({ "README.md": "# hello\n", "src/a.ts": "export const a = 1;\n" }), memoryIo());
    expect(r).toEqual({ ok: true, findings: [] });
  });

  it("without englishOnly in the config every file is checked, and the old languageAllow key is reported", async () => {
    const root = await repo({ "docs/a.md": `${String.fromCodePoint(0x4e2d, 0x6587)}\n` });
    await writeFile(path.join(root, "guard.config.json"), JSON.stringify({ languageAllow: ["packs/**"] }));
    const r = await runGuard(root, memoryIo());
    expect(r.findings.map((f) => [f.rule, f.file])).toEqual([
      ["config.language_allow", "guard.config.json"],
      ["content.cjk", "docs/a.md"],
    ]);
  });

  it("flags an internal doc even when untracked", async () => {
    const r = await runGuard(await repo({ "docs/superpowers/specs/x.md": "# x\n" }), memoryIo());
    expect(r.ok).toBe(false);
    expect(r.findings.map((f) => f.rule)).toEqual(["path.internal"]);
  });

  it("ignores files excluded by .gitignore", async () => {
    const r = await runGuard(await repo({ ".gitignore": "runs/\n", "runs/a.json": "{}" }), memoryIo());
    expect(r.ok).toBe(true);
  });

  it("checks sample packs with the public rules", async () => {
    const root = await repo({});
    const pack = await makePack({ files: { "local.json": "{}" } });
    execFileSync("git", ["-C", root, "status"]);
    const dest = path.join(root, "packs", "demo");
    await mkdir(path.dirname(dest), { recursive: true });
    await import("node:fs/promises").then((fs) => fs.cp(pack, dest, { recursive: true }));
    const r = await runGuard(root, memoryIo());
    expect(r.findings).toContainEqual(expect.objectContaining({ rule: "pack.public.local_json", file: "packs/demo" }));
  });

  it("a source vendored in skills/vn-design/vendor/<name> is kept as it is: it needs its licence and a SOURCE.md", async () => {
    const dir = "skills/vn-design/vendor/some-skill";
    const nl = String.fromCharCode(10);
    const zh = String.fromCodePoint(0x4e2d, 0x6587);
    const source = ["Source: https://example.com/x", "License: MIT", "Commit: abc1234", "Changes: none", ""].join(nl);
    // the index is checked in its own test below: these cases look at provenance only
    const provenance = (r: { findings: Array<{ rule: string; file: string; message: string }> }) =>
      r.findings.filter((f) => f.rule === "thirdparty.provenance");
    const noLicence = await runGuard(
      await repo({ [`${dir}/notes.md`]: `# a skill${nl}`, [`${dir}/SOURCE.md`]: source }),
      memoryIo(),
    );
    expect(provenance(noLicence).map((f) => [f.rule, f.file, f.message])).toEqual([
      ["thirdparty.provenance", dir, "no licence file (LICENSE, LICENCE or COPYING): a vendored source keeps its own"],
    ]);
    const without = await runGuard(
      await repo({ [`${dir}/notes.md`]: `# a skill${nl}`, [`${dir}/LICENSE`]: `MIT${nl}` }),
      memoryIo(),
    );
    expect(provenance(without).map((f) => [f.rule, f.file])).toEqual([["thirdparty.provenance", dir]]);
    const thin = await runGuard(
      await repo({
        [`${dir}/notes.md`]: `# a skill${nl}`,
        [`${dir}/LICENSE`]: `MIT${nl}`,
        // an empty value does not borrow the next line
        [`${dir}/SOURCE.md`]: ["Source: x", "Commit:", "License:   ", ""].join(nl),
      }),
      memoryIo(),
    );
    expect(provenance(thin).map((f) => f.message)).toEqual([
      "SOURCE.md has no License: line",
      "SOURCE.md has no Commit: line",
      "SOURCE.md has no Changes: line",
    ]);
    const full = await runGuard(
      await repo({
        [`${dir}/notes.md`]: ["---", "name: other", "---", `# ${zh}`, ""].join(nl),
        [`${dir}/references/a.md`]: `${zh}${nl}`,
        [`${dir}/LICENSE`]: `MIT${nl}`,
        [`${dir}/SOURCE.md`]: source,
        "skills/vn-design/vendor/index.json": JSON.stringify({ sources: [row()] }),
        "skills/vn-design/references/use.md": "read vendor/some-skill/references/a.md\n",
      }),
      memoryIo(),
    );
    // any language, and its frontmatter is its own
    expect(full).toEqual({ ok: true, findings: [] });
  });

  describe("vendor/index.json routes the third-party sources", () => {
    const nl = String.fromCharCode(10);
    const base = "skills/vn-design/vendor";
    const vendored = {
      [`${base}/some-skill/notes.md`]: `# a skill${nl}`,
      [`${base}/some-skill/LICENSE`]: `MIT${nl}`,
      [`${base}/some-skill/SOURCE.md`]: [
        "Source: https://example.com/x",
        "License: MIT",
        "Commit: abc1234",
        "Changes: none",
        "",
      ].join(nl),
      [`${base}/some-skill/references/a.md`]: `a${nl}`,
      "skills/vn-design/references/use.md": `read vendor/some-skill/references/a.md${nl}`,
    };
    const messages = async (files: Record<string, string>, index?: unknown) => {
      const r = await runGuard(
        await repo({
          ...vendored,
          ...files,
          ...(index === undefined ? {} : { [`${base}/index.json`]: JSON.stringify(index) }),
        }),
        memoryIo(),
      );
      return r.findings.filter((f) => f.rule === "vendor.index").map((f) => `${f.file}: ${f.message}`);
    };

    it("a vendored folder needs an index.json with a row for it", async () => {
      expect(await messages({})).toEqual([
        `${base}: no index.json: list each source kept in vendor/ (see references/vendor.md)`,
      ]);
      expect(await messages({}, { sources: [] })).toEqual([
        `${base}/some-skill: vendor/some-skill/ has no row in index.json`,
      ]);
      expect(await messages({ [`${base}/index.json`]: "{" })).toEqual([`${base}/index.json: not valid JSON`]);
      expect(await messages({}, { rows: [] })).toEqual([`${base}/index.json: needs a "sources" list`]);
    });

    it("a row is checked against its folder, its SOURCE.md and the reference that uses it", async () => {
      expect(await messages({}, { sources: [row()] })).toEqual([]);
      expect(await messages({}, { sources: [row({ license: "GPL-3.0" })] })).toEqual([
        `${base}/index.json: some-skill.license: GPL-3.0 is not in the license line of its SOURCE.md`,
      ]);
      expect(await messages({}, { sources: [row({ commit: "ffff" })] })).toEqual([
        `${base}/index.json: some-skill.commit: ffff is not in the commit line of its SOURCE.md`,
      ]);
      expect(await messages({}, { sources: [row({ entry: "references/none.md" })] })).toEqual([
        `${base}/index.json: some-skill.entry: references/none.md is not a file in ${base}/some-skill`,
      ]);
      expect(await messages({}, { sources: [row({ usedBy: ["references/none.md"] })] })).toEqual([
        `${base}/index.json: some-skill.usedBy: references/none.md is not a file of the skill`,
      ]);
      expect(await messages({ "skills/vn-design/references/use.md": `nothing${nl}` }, { sources: [row()] })).toEqual([
        `${base}/index.json: some-skill.usedBy: references/use.md does not mention vendor/some-skill/`,
      ]);
      expect(await messages({}, { sources: [row({ usedBy: [] })] })).toEqual([
        `${base}/index.json: some-skill.usedBy: name the reference files that use it`,
      ]);
      expect(await messages({}, { sources: [row({ take: "", skip: " " })] })).toEqual([
        `${base}/index.json: some-skill.take: missing`,
        `${base}/index.json: some-skill.skip: missing`,
      ]);
    });

    it("rows are named once, with a known tier, and a vendored row needs its folder", async () => {
      expect(await messages({}, { sources: [row(), row()] })).toEqual([`${base}/index.json: some-skill: listed twice`]);
      expect(await messages({}, { sources: [row({ tier: "copied" }), row({ name: "Bad Name" })] })).toEqual([
        `${base}/index.json: some-skill.tier: vendored or link`,
        `${base}/index.json: sources[1].name: lower-case letters, digits and hyphens`,
      ]);
      expect(await messages({}, { sources: [row(), row({ name: "gone", commit: "x" })] })).toEqual([
        `${base}/index.json: gone: tier is vendored, but vendor/gone/ is missing`,
      ]);
    });

    it("the licence and the commit are compared as whole words, not as part of the line", async () => {
      expect(await messages({}, { sources: [row({ commit: "abc123" })] })).toEqual([
        `${base}/index.json: some-skill.commit: abc123 is not in the commit line of its SOURCE.md`,
      ]);
      expect(await messages({}, { sources: [row({ license: "MI" })] })).toEqual([
        `${base}/index.json: some-skill.license: MI is not in the license line of its SOURCE.md`,
      ]);
    });

    it("a duplicate row is reported once and not checked again", async () => {
      expect(await messages({}, { sources: [row(), row({ entry: "references/none.md" })] })).toEqual([
        `${base}/index.json: some-skill: listed twice`,
      ]);
    });

    it("a vendored folder has no SKILL.md: it is reference material, not a skill", async () => {
      expect(await messages({ [`${base}/some-skill/SKILL.md`]: `# a skill${nl}` }, { sources: [row()] })).toEqual([
        `${base}/some-skill/SKILL.md: some-skill: vendor/some-skill/ has a SKILL.md: it is reference material, not a skill`,
      ]);
    });

    it("a link row has no files, only an https source", async () => {
      const link = (extra: Record<string, unknown> = {}) => ({
        name: "elsewhere",
        tier: "link",
        license: "unclear",
        source: "https://example.com/elsewhere",
        take: "the recipes",
        skip: "all code",
        ...extra,
      });
      expect(await messages({}, { sources: [row(), link()] })).toEqual([]);
      expect(await messages({}, { sources: [row(), link({ source: "ftp://x" })] })).toEqual([
        `${base}/index.json: elsewhere.source: a link source needs an https URL`,
      ]);
      expect(
        await messages({}, { sources: [row({ name: "some-skill", tier: "link", source: "https://x.io/a" })] }),
      ).toEqual([`${base}/index.json: some-skill: tier is link, but vendor/some-skill/ has files`]);
    });
  });

  it("a licence file anywhere else does not make a folder somebody else's work", async () => {
    const nl = String.fromCharCode(10);
    const source = ["Source: https://example.com/x", "License: MIT", "Commit: abc1234", "Changes: none", ""].join(nl);
    const r = await runGuard(
      await repo({
        "src/foo/LICENSE": `MIT${nl}`,
        "src/foo/SOURCE.md": source,
        "src/foo/a.md": `${String.fromCodePoint(0x4e2d, 0x6587)}${nl}`,
        // a font shipped with its licence next to it needs no SOURCE.md
        "docs/fonts/LICENSE.txt": `OFL${nl}`,
      }),
      memoryIo(),
    );
    expect(r.findings.map((f) => [f.rule, f.file])).toEqual([["content.cjk", "src/foo/a.md"]]);
  });

  it("the vendored source folders are the folders under skills/<skill>/vendor/", () => {
    expect(
      keptAsIsFolders([
        "LICENSE",
        "skills/vn-design/SKILL.md",
        "skills/vn-design/vendor/a/LICENSE",
        "skills/vn-design/vendor/a/references/license.md",
        "skills/vn-design/vendor/b/SKILL.md",
        "skills/vn-design/vendor/loose.md",
        "c/LICENSE.txt",
      ]),
    ).toEqual(["skills/vn-design/vendor/a", "skills/vn-design/vendor/b"]);
  });

  it("finds sample packs in a folder for their kind, packs/<kind>/<pack>", async () => {
    const root = await repo({});
    const pack = await makePack({ files: { "local.json": "{}" } });
    const dest = path.join(root, "packs", "video-style", "demo");
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(pack, dest, { recursive: true });
    const r = await runGuard(root, memoryIo());
    expect(r.findings).toContainEqual(
      expect.objectContaining({ rule: "pack.public.local_json", file: "packs/video-style/demo" }),
    );
  });

  it("reports a pack of a kind folder that has no manifest on the pack, not on the folders inside it", async () => {
    const root = await repo({
      "packs/video-style/broken/README.md": "# broken\n",
      "packs/video-style/broken/example/a.txt": "a\n",
    });
    const r = await runGuard(root, memoryIo());
    const files = r.findings.filter((f) => f.rule.startsWith("pack.")).map((f) => f.file);
    expect(files).toContain("packs/video-style/broken");
    expect(files.some((f) => f.startsWith("packs/video-style/broken/"))).toBe(false);
  });

  it("reports a flat pack that has no manifest on the pack", async () => {
    const r = await runGuard(await repo({ "packs/flat/README.md": "# flat\n" }), memoryIo());
    expect(r.findings.filter((f) => f.rule.startsWith("pack.")).map((f) => f.file)).toContain("packs/flat");
  });

  it("flags sample packs whose sequence snapshots are missing or stale", async () => {
    const root = await repo({});
    const pack = await makeGridPack();
    const dest = path.join(root, "packs", "grid");
    await mkdir(path.dirname(dest), { recursive: true });
    await cp(pack, dest, { recursive: true });
    const r = await runGuard(root, memoryIo());
    expect(r.findings).toContainEqual({
      rule: "pack.sequence_snapshot",
      file: "packs/grid",
      message: "example/sequence.setup.json is missing",
    });
  });

  it("checks skill frontmatter", async () => {
    const r = await runGuard(await repo({ "skills/demo/SKILL.md": "# no frontmatter\n" }), memoryIo());
    expect(r.findings).toEqual([
      { rule: "skill.frontmatter", file: "skills/demo/SKILL.md", message: "SKILL.md has no frontmatter block" },
    ]);
  });

  it("checks the tools a skill's reference files use against its frontmatter", async () => {
    const skill = [
      "---",
      "name: demo",
      "description: Demo.",
      "vn:",
      "  kinds: [video-style]",
      "  tools: [get_project]",
      "  may_spend_credits: false",
      "  may_upload_media: false",
      "  needs: [node]",
      "---",
      "# Demo",
      "See references/a.md.",
    ].join("\n");
    const r = await runGuard(
      await repo({ "skills/demo/SKILL.md": skill, "skills/demo/references/a.md": "Call `set_animation`.\n" }),
      memoryIo(),
    );
    expect(r.findings).toEqual([
      {
        rule: "skill.frontmatter",
        file: "skills/demo/SKILL.md",
        message: "vn.tools: set_animation is used in references/a.md but not listed",
      },
    ]);
  });

  it("flags a reference file the skill never mentions, and ignores nested folders", async () => {
    const skill = [
      "---",
      "name: demo",
      "description: Demo.",
      "vn:",
      "  kinds: [video-style]",
      "  tools: [get_project]",
      "  may_spend_credits: false",
      "  may_upload_media: false",
      "  needs: [node]",
      "---",
      "# Demo",
    ].join("\n");
    const r = await runGuard(
      await repo({
        "skills/demo/SKILL.md": skill,
        "skills/demo/references/lonely.md": "Nothing.\n",
        "skills/demo/references/sub/deep.md": "Call `set_animation`.\n",
      }),
      memoryIo(),
    );
    expect(r.findings).toEqual([
      {
        rule: "skill.frontmatter",
        file: "skills/demo/SKILL.md",
        message: "references/lonely.md is not mentioned in SKILL.md",
      },
    ]);
  });

  it("checks the evals file", async () => {
    const r = await runGuard(await repo({ "evals/evals.json": '{"format":"x","evals":[]}' }), memoryIo());
    expect(r.findings.map((f) => [f.rule, f.file, f.message])).toEqual([
      ["evals.invalid", "evals/evals.json", "format must be vn-design.evals/1"],
      ["evals.invalid", "evals/evals.json", "evals must be a non-empty list"],
    ]);
  });

  it("flags an eval input file that does not exist", async () => {
    const evals = {
      format: "vn-design.evals/1",
      evals: [
        {
          id: "E1",
          title: "t",
          pack: "p",
          promptWithout: "a",
          promptWith: "b",
          inputs: { photo: "media/missing.png" },
          expected: ["ok"],
        },
      ],
    };
    const r = await runGuard(await repo({ "evals/evals.json": JSON.stringify(evals) }), memoryIo());
    expect(r.findings.map((f) => [f.rule, f.message])).toEqual([
      ["evals.invalid", "evals[0].inputs.photo: file not found: media/missing.png"],
    ]);
  });

  it("scans every text file, not only known suffixes", async () => {
    const r = await runGuard(
      await repo({
        ".npmrc": "//registry.npmjs.org/:_authToken=npm_" + "A".repeat(36) + "\nkey=sk" + "-" + "x".repeat(24) + "\n",
        "tools/tool.py": "SRC = '/Us" + "ers/alice/clip.mp4'\n",
        "logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]).toString("latin1") + "/Us" + "ers/alice",
      }),
      memoryIo(),
    );
    expect(r.findings.map((f) => `${f.file}:${f.rule}`)).toEqual([
      ".npmrc:content.secret",
      "tools/tool.py:content.user_path",
    ]);
  });

  it("guard command checks the whole repository from a subfolder", async () => {
    const root = await repo({ "plans/x.md": "x", "sub/a.md": "a" });
    const io = memoryIo({ cwd: path.join(root, "sub") });
    expect(await main(["guard"], io)).toBe(1);
    expect(JSON.parse(io.out.join("")).findings).toEqual([
      { rule: "path.internal", file: "plans/x.md", message: "internal material must not be committed" },
    ]);
  });

  it("repo itself passes guard", async () => {
    const r = await runGuard(repoRoot, memoryIo());
    expect(r.findings).toEqual([]);
    expect(r.ok).toBe(true);
    // every sample pack is checked and its snapshots rebuilt: a minute is room under a loaded machine
  }, 60000);

  it("guard command exits 1 with findings and 0 when clean", async () => {
    const dirty = memoryIo({ cwd: await repo({ "plans/x.md": "x" }) });
    expect(await main(["guard", "--format", "text"], dirty)).toBe(1);
    expect(dirty.out.join("")).toBe("plans/x.md: [path.internal] internal material must not be committed\n");
    const clean = memoryIo({ cwd: await repo({ "a.md": "a" }) });
    expect(await main(["guard"], clean)).toBe(0);
  });
});
