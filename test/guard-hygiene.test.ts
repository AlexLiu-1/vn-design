import { describe, expect, it } from "vitest";
import { type GuardConfig, scanContent, scanPaths, scanVnFixture } from "../src/guard/hygiene.js";

// Sample violations are assembled at runtime so this file itself passes the guard.
const cfg: GuardConfig = {
  allowEmails: ["maintainers" + "@vn-design.dev"],
  englishOnly: ["src/**", "scripts/**"],
  internalNames: ["acme-" + "private-repo"],
};
const rules = (findings: { rule: string }[]) => findings.map((f) => f.rule);
const scan = (text: string, file = "src/a.ts") => rules(scanContent(file, text, cfg));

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
      scanPaths([
        "skills/x/references/a.md",
        "skills/vn-design/references/spec/style-pack.md",
        "src/pack/check/index.ts",
        "README.md",
      ]),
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

  it("flags CJK text in our code", () => {
    expect(scan("title \u4e2d\u6587")).toEqual(["content.cjk"]);
    expect(scan("kana \u30ab\u30ca")).toEqual(["content.cjk"]);
    expect(scan("title \u4e2d\u6587", "scripts/bundle.mjs")).toEqual(["content.cjk"]);
  });

  it("only our code must be in English: docs, packs and bundled skills may be in any language", () => {
    const zh = String.fromCodePoint(0x4e2d, 0x6587);
    for (const file of ["docs/a.md", "README.zh-CN.md", "packs/demo/README.md", "skills/vn-design/skills/x/SKILL.md"]) {
      expect(rules(scanContent(file, zh, cfg)), file).toEqual([]);
    }
  });

  it("outside our code any language passes, but the other rules still apply", () => {
    const word = String.fromCodePoint(0x41f, 0x440, 0x438, 0x432, 0x435, 0x442);
    expect(rules(scanContent("packs/demo/README.md", `${String.fromCodePoint(0x4e2d, 0x6587)} ${word}`, cfg))).toEqual(
      [],
    );
    expect(rules(scanContent("packs/demo/README.md", `mail bob${"@"}corp.io`, cfg))).toEqual(["content.email"]);
    expect(rules(scanContent("packs/demo/a.txt", `a${String.fromCodePoint(0x200b)}b`, cfg))).toEqual([
      "content.invisible",
    ]);
    expect(scan(String.fromCodePoint(0x4e2d, 0x6587), "src/a.ts")).toEqual(["content.cjk"]);
  });

  it("flags the less common CJK blocks: radicals, enclosed, compatibility ideographs, extension B, ideographic punctuation", () => {
    for (const code of [0x2e80, 0x2f00, 0x3002, 0x3220, 0x3300, 0xf900, 0xfe30, 0x20bb7]) {
      expect(scan(`a ${String.fromCodePoint(code)} b`), code.toString(16)).toEqual(["content.cjk"]);
    }
  });

  it("flags text in other scripts: Cyrillic, Greek, Arabic, Hebrew, Thai, Devanagari", () => {
    // Code points, so this file holds no text in those scripts itself.
    const words = [
      [0x41f, 0x440, 0x438, 0x432, 0x435, 0x442],
      [0x3b1, 0x3b2, 0x3b3],
      [0x645, 0x631, 0x62d, 0x628, 0x627],
      [0x5e9, 0x5dc, 0x5d5, 0x5dd],
      [0xe2a, 0xe27, 0xe31, 0xe2a, 0xe14, 0xe35],
      [0x928, 0x92e, 0x938, 0x94d, 0x924, 0x947],
    ].map((codes) => String.fromCodePoint(...codes));
    for (const word of words) {
      expect(scan(`a ${word} b`), word).toEqual(["content.script"]);
      expect(rules(scanContent("src/x.txt", word, cfg)), word).toEqual(["content.script"]);
    }
  });

  it("lets through accented Latin letters, symbols, emoji and drawing characters", () => {
    const text = String.fromCodePoint(
      0x63,
      0x61,
      0x66,
      0xe9,
      0x20,
      0x2192,
      0x20,
      0x2026,
      0x20,
      0xd7,
      0x20,
      0x2500,
      0x251c,
      0x20,
      0x1f600,
      0x20,
      0x2014,
    );
    expect(scan(text)).toEqual([]);
  });

  it("flags hidden characters: a byte order mark, zero-width and direction marks", () => {
    for (const code of [0xfeff, 0x200b, 0x200d, 0x202e, 0x2066, 0x2060, 0xad]) {
      const hidden = String.fromCodePoint(code);
      expect(scan(`text${hidden}more`), code.toString(16)).toEqual(["content.invisible"]);
    }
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
