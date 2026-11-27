import { describe, expect, it } from "vitest";
import { type GuardConfig, scanContent, scanPaths, scanVnFixture } from "../src/guard/hygiene.js";

// Sample violations are assembled at runtime so this file itself passes the guard.
const cfg: GuardConfig = {
  allowEmails: ["maintainers" + "@vn-design.dev"],
  cjkAllow: ["test/fixtures/i18n/**"],
  internalNames: ["acme-" + "private-repo"],
};
const rules = (findings: { rule: string }[]) => findings.map((f) => f.rule);
const scan = (text: string, file = "docs/a.md") => rules(scanContent(file, text, cfg));

describe("scanPaths", () => {
  it("flags internal folders and private files", () => {
    const hits = scanPaths([
      "docs/reference/prd.md",
      "docs/superpowers/specs/x.md",
      "plans/m1.md",
      "docs/vn-mcp/tools.md",
      "runs/2026/seq.json",
      "packs/demo/local.json",
      "metrics.jsonl",
      "config.local.json",
    ]);
    expect(hits.map((h) => h.file)).toEqual([
      "docs/reference/prd.md",
      "docs/superpowers/specs/x.md",
      "plans/m1.md",
      "docs/vn-mcp/tools.md",
      "runs/2026/seq.json",
      "packs/demo/local.json",
      "metrics.jsonl",
      "config.local.json",
    ]);
    expect(new Set(rules(hits))).toEqual(new Set(["path.internal"]));
  });

  it("flags env files", () => {
    expect(scanPaths([".env", "app/.env.production"]).map((h) => h.rule)).toEqual(["path.internal", "path.internal"]);
    expect(scanPaths([".env.example"])).toEqual([]);
  });

  it("leaves public paths alone", () => {
    expect(
      scanPaths(["skills/x/references/a.md", "docs/spec/style-pack.md", "src/pack/check/index.ts", "README.md"]),
    ).toEqual([]);
  });
});

describe("scanContent", () => {
  it("flags real user paths", () => {
    expect(scan("see C:" + "\\Users\\alice\\Videos")).toEqual(["content.user_path"]);
    expect(scan("see /Us" + "ers/alice/Movies")).toEqual(["content.user_path"]);
    expect(scan("see /ho" + "me/alice/packs")).toEqual(["content.user_path"]);
  });

  it("flags Windows user paths escaped in JSON and in any case", () => {
    expect(scan(JSON.stringify({ original_file: "C:" + "\\Users\\someone\\a.mp4" }))).toEqual(["content.user_path"]);
    expect(scan("c:" + "\\users\\someone\\a.mp4")).toEqual(["content.user_path"]);
    expect(scan("D:" + "/Us" + "ers/someone/a.mp4")).toEqual(["content.user_path"]);
  });

  it("accepts placeholder paths", () => {
    expect(scan("see /Us" + "ers/<you>/Movies and ~/Movies and /Us" + "ers/.../x and $HOME")).toEqual([]);
  });

  it("flags secrets", () => {
    expect(scan("Authorization: Bea" + "rer " + "a1B2".repeat(8))).toEqual(["content.secret"]);
    expect(scan("key sk" + "-" + "x".repeat(24))).toEqual(["content.secret"]);
    expect(scan("gh" + "p_" + "A".repeat(36))).toEqual(["content.secret"]);
    expect(scan("AK" + "IA" + "ABCDEFGHIJKLMNOP")).toEqual(["content.secret"]);
    expect(scan("-----BEGIN RSA " + "PRIVATE KEY-----")).toEqual(["content.secret"]);
  });

  it("does not flag ordinary words", () => {
    expect(scan("Bearer tokens are never stored; ask the user.")).toEqual([]);
  });

  it("flags e-mail addresses except allowed ones", () => {
    expect(scan("mail alice" + "@corp.io")).toEqual(["content.email"]);
    expect(scan("mail maintainers" + "@vn-design.dev or someone" + "@example.com")).toEqual([]);
    expect(scan('"@types/node": "^22"')).toEqual([]);
  });

  it("does not mistake asset names or git remotes for e-mail addresses", () => {
    expect(scan('"path": "reusable/logo@2x.png", "b": "icon@3x.webp"')).toEqual([]);
    expect(scan("clone git" + "@github.com:org/repo.git")).toEqual([]);
  });

  it("flags internal repository names", () => {
    expect(scan("moved to acme-" + "private-repo/plans")).toEqual(["content.internal_name"]);
  });

  it("flags CJK text outside allowed fixtures", () => {
    expect(scan("title \u4e2d\u6587")).toEqual(["content.cjk"]);
    expect(scan("kana \u30ab\u30ca")).toEqual(["content.cjk"]);
    expect(rules(scanContent("test/fixtures/i18n/captions.srt", "\u4e2d\u6587", cfg))).toEqual([]);
  });

  it("reports the line number", () => {
    const [f] = scanContent("docs/a.md", "ok\nmail alice" + "@corp.io\n", cfg);
    expect(f).toMatchObject({ rule: "content.email", file: "docs/a.md", line: 2 });
  });
});

describe("scanVnFixture", () => {
  const file = "test/fixtures/vn/get_project.json";

  it("flags unscrubbed ids, paths and names", () => {
    const hits = scanVnFixture(file, {
      projectId: "8f2a91c3d4",
      items: [{ mediaPath: "D:/clips/a.mp4", name: "ok" }],
      workspace: { userName: "alice" },
    });
    expect(hits.map((h) => h.message)).toEqual([
      "unscrubbed value at projectId: use a placeholder containing 'fixture'",
      "unscrubbed value at items[0].mediaPath: use a placeholder containing 'fixture'",
      "unscrubbed value at workspace.userName: use a placeholder containing 'fixture'",
    ]);
    expect(new Set(rules(hits))).toEqual(new Set(["fixture.unscrubbed"]));
  });

  it("accepts placeholders", () => {
    expect(
      scanVnFixture(file, { projectId: "fixture-project-1", path: "/fixture/a.mp4", outputPath: "FIXTURE_OUT" }),
    ).toEqual([]);
  });
});
