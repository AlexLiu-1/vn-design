import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { LICENSE_FILE } from "../src/guard/index.js";
import { checkSkill, parseFrontmatter } from "../src/guard/skills.js";
import { bundleToTemp } from "./helpers/bundle.js";
import { memoryIo } from "./helpers/io.js";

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

  it("tools the references use must be listed too, and every reference must be linked", () => {
    const refs = [
      { name: "produce.md", text: "Call `set_animation` for each cell." },
      { name: "extra.md", text: "Nothing to see." },
    ];
    const skill = good.replace("# Body", "# Body\n\nSee references/produce.md.");
    expect(checkSkill("vn-design-produce", skill, refs)).toEqual([
      "vn.tools: set_animation is used in references/produce.md but not listed",
      "references/extra.md is not mentioned in SKILL.md",
    ]);
    // Without the tool call in the first file, and without the unlinked one, nothing is left to report.
    expect(checkSkill("vn-design-produce", skill, [{ name: "produce.md", text: "No tools here." }])).toEqual([]);
  });

  it("the repository has one skill, with a reference file for each mode and other people's work vendored inside it", async () => {
    expect((await readdir(path.join(root, "skills"))).sort()).toEqual(["vn-design"]);
    const dir = path.join(root, "skills", "vn-design");
    // a vendored source is kept as it is, with its licence and a note of where it comes from
    const vendored = (await readdir(path.join(dir, "vendor"), { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    expect(vendored).toEqual(["huashu-art-motion"]);
    for (const name of vendored) {
      const files = await readdir(path.join(dir, "vendor", name));
      // only the files we chose: no SKILL.md of its own, so no agent can take it for a skill
      expect(files, name).not.toContain("SKILL.md");
      expect(files, name).toContain("SOURCE.md");
      expect(
        files.some((f) => LICENSE_FILE.test(f)),
        name,
      ).toBe(true);
    }
    const text = await readFile(path.join(dir, "SKILL.md"), "utf8");
    const names = (await readdir(path.join(dir, "references"))).filter((n) => n.endsWith(".md")).sort();
    expect(names).toEqual([
      "craft.md",
      "create.md",
      "effects-packs.md",
      "explain.md",
      "make-pack.md",
      "produce.md",
      "recreate.md",
      "refine.md",
      "slice.md",
      "vendor.md",
      "vn-constraints.md",
      "vn-native.md",
      "vn-svg.md",
      "work.md",
    ]);
    const refs = await Promise.all(
      names.map(async (name) => ({ name, text: await readFile(path.join(dir, "references", name), "utf8") })),
    );
    expect(checkSkill("vn-design", text, refs)).toEqual([]);
    // One description covers the three things a user asks for.
    const description = String(parseFrontmatter(text)?.description);
    for (const phrase of [
      "style pack",
      "an idea",
      "a script or an outline",
      "existing project",
      "reference video",
      "one-to-one remake",
      "long video",
    ]) {
      expect(description).toContain(phrase);
    }
    // The repository's own frontmatter reader gives the description back as written, with no escapes in it.
    expect(description).not.toContain("\\");
  });

  it("offers a style pack once the video is done, except when the video was made from a style pack", async () => {
    const offered = async (name: string) =>
      (await readFile(path.join(root, "skills", "vn-design", "references", name), "utf8")).includes("make-pack.md");
    for (const name of ["create.md", "slice.md", "explain.md"]) expect(await offered(name), name).toBe(true);
    expect(await offered("produce.md")).toBe(false);
  });
});

describe("the slicing reference", () => {
  const read = (rel: string) => readFile(path.join(root, "skills", "vn-design", rel), "utf8");

  it("is routed from SKILL.md and names the three slice commands and both modes", async () => {
    const skill = await read("SKILL.md");
    expect(skill).toContain("references/slice.md");
    const slice = await read("references/slice.md");
    for (const word of [
      "slice candidates",
      "slice check",
      "slice captions",
      "--mode single-project",
      "project_limit_reached",
      "trim_media",
      "rules.json",
    ]) {
      expect(slice).toContain(word);
    }
  });

  it("the commands it names exist", async () => {
    for (const c of ["candidates", "check", "captions"]) {
      const io = memoryIo();
      expect(await main(["slice", c], io)).toBe(2);
      expect(io.err.join("")).not.toContain("unknown command");
    }
  });

  it("never tells the agent to delete a project to make room", async () => {
    const slice = await read("references/slice.md");
    expect(slice).toMatch(/never (delete|trash)/i);
    expect(slice).not.toContain("trash_project");
  });
});

describe("the explainer reference", () => {
  const read = (rel: string) => readFile(path.join(root, "skills", "vn-design", rel), "utf8");

  it("is routed from SKILL.md and names the commands and the quote", async () => {
    expect(await read("SKILL.md")).toContain("references/explain.md");
    const explain = await read("references/explain.md");
    for (const word of [
      "explain sentences",
      "explain pages",
      "explain captions",
      "analyze timing",
      "generate_tts",
      "quote",
      "seq.tts_twice",
      "transition",
    ]) {
      expect(explain).toContain(word);
    }
  });

  it("never calls the product courseware in the description", async () => {
    const description = String(parseFrontmatter(await read("SKILL.md"))?.description);
    expect(description.toLowerCase()).not.toContain("courseware");
  });

  it("the commands it names exist", async () => {
    for (const c of ["sentences", "pages", "captions"]) {
      const io = memoryIo();
      expect(await main(["explain", c], io)).toBe(2);
      expect(io.err.join("")).not.toContain("unknown command");
    }
  });

  it("does not promise what VN cannot do", async () => {
    const explain = (await read("references/explain.md")).toLowerCase();
    for (const limit of ["no chart", "one narration", "pdf"]) expect(explain).toContain(limit);
  });
});

describe("bundled command line", () => {
  it("runs with plain node and reports the package version", async () => {
    const bundle = await bundleToTemp();
    const out = path.join(bundle.dir, "vn-design.mjs");
    const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
    const version = JSON.parse(execFileSync(process.execPath, [out, "--version"], { encoding: "utf8" }));
    expect(version).toEqual({ version: pkg.version });
  });
});
