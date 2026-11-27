import { execFileSync } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkSkill, parseFrontmatter } from "../src/guard/skills.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const doc = (front: string) => `---\n${front}\n---\n\n# Body\n`;
const good = doc(
  [
    "name: vn-design-produce",
    "description: Make a video from a style pack. Use vn-design-refine to change an existing project.",
    "vn:",
    "  kinds: [video-style]",
    "  tools: [create_project, add_overlay, preview_frames, get_job, search_resources]",
    "  may_spend_credits: false",
    "  may_upload_media: true",
    "  needs: [node]",
  ].join("\n"),
);

describe("parseFrontmatter", () => {
  it("reads scalars, nested maps, inline lists and booleans", () => {
    expect(parseFrontmatter(good)).toEqual({
      name: "vn-design-produce",
      description: "Make a video from a style pack. Use vn-design-refine to change an existing project.",
      vn: {
        kinds: ["video-style"],
        tools: ["create_project", "add_overlay", "preview_frames", "get_job", "search_resources"],
        may_spend_credits: false,
        may_upload_media: true,
        needs: ["node"],
      },
    });
  });

  it("returns null without a frontmatter block", () => {
    expect(parseFrontmatter("# No frontmatter\n")).toBeNull();
  });
});

describe("checkSkill", () => {
  it("accepts a valid skill", () => {
    expect(checkSkill("vn-design-produce", good)).toEqual([]);
  });

  it("reports each problem", () => {
    const bad = doc(
      [
        "name: other",
        "description: ",
        "vn:",
        "  kinds: [ads]",
        "  tools: [make_it_pop]",
        "  may_spend_credits: maybe",
        "  needs: [python]",
      ].join("\n"),
    );
    expect(checkSkill("vn-design-produce", bad)).toEqual([
      "name must equal the folder name vn-design-produce",
      "description must be 1-1024 characters",
      "vn.kinds: unknown kind ads",
      "vn.tools: make_it_pop is not a VN tool vn-design supports",
      "vn.may_spend_credits must be true or false",
      "vn.may_upload_media must be true or false",
      "vn.needs: unknown requirement python (known: node, ffmpeg)",
    ]);
  });

  it("lets a skill list the tools that only measure", () => {
    const text = [
      "---",
      "name: vn-design-pack-making",
      "description: Make a pack.",
      "vn:",
      "  kinds: [video-style]",
      "  tools: [extract_frame, detect_scenes, analyze_audio, transcribe_media]",
      "  may_spend_credits: true",
      "  may_upload_media: true",
      "  needs: [node, ffmpeg]",
      "---",
      "# x",
    ].join("\n");
    expect(checkSkill("vn-design-pack-making", text)).toEqual([]);
  });

  it("the repository's skills are valid", async () => {
    for (const name of ["vn-design", "vn-design-produce", "vn-design-refine", "vn-design-pack-making"]) {
      const text = await readFile(path.join(root, "skills", name, "SKILL.md"), "utf8");
      expect(checkSkill(name, text), name).toEqual([]);
    }
  });
});

describe("single-file bundle", () => {
  it("runs with plain node and reports the package version", async () => {
    const out = path.join(await mkdtemp(path.join(os.tmpdir(), "vnd-bundle-")), "vn-design.mjs");
    execFileSync(process.execPath, [path.join(root, "scripts", "bundle.mjs"), out], { cwd: root });
    const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
    const version = JSON.parse(execFileSync(process.execPath, [out, "--version"], { encoding: "utf8" }));
    expect(version).toEqual({ version: pkg.version });
  });
});
