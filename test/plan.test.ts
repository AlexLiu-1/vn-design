import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { loadPack } from "../src/pack/load.js";
import { planProduction, planText } from "../src/plan/plan.js";
import { gridInputs, makeGridPack, presets } from "./helpers/grid-pack.js";
import { memoryIo } from "./helpers/io.js";

async function withImage(opts: Parameters<typeof makeGridPack>[0] = {}) {
  const dir = await makeGridPack(opts);
  const image = path.join(path.dirname(dir), "city.png");
  await writeFile(image, "png");
  return { pack: await loadPack(dir), dir, image };
}

describe("planProduction", () => {
  it("refuses file paths VN on Windows refuses: network, device and stream paths", async () => {
    const { pack } = await withImage();
    const problems = async (p: string) =>
      (await planProduction({ pack, inputs: { main_image: p, title: "t" } })).inputProblems.join("\n");
    expect(await problems("\\\\server\\share\\city.png")).toContain("main_image: network or device path");
    expect(await problems("//server/share/city.png")).toContain("main_image: network or device path");
    expect(await problems("\\\\?\\UNC\\server\\share\\city.png")).toContain("main_image: network or device path");
    expect(await problems("\\\\.\\C:\\city.png")).toContain("main_image: network or device path");
    expect(await problems("C:\\media\\city.png:hidden")).toContain("main_image: alternate data stream");
    expect(await problems("\\\\?\\C:\\media\\city.png:hidden")).toContain("main_image: alternate data stream");
    expect(await problems("C:city.png:hidden")).toContain("main_image: alternate data stream");
    // a network path gets that one problem only: the plan does not touch it to see whether it exists
    const unc = (await planProduction({ pack, inputs: { main_image: "\\\\server\\share\\city.png", title: "t" } }))
      .inputProblems;
    expect(unc).toHaveLength(1);
    expect(unc[0]).not.toContain("file not found");
    // ordinary paths, and the \\?\ form of a drive path, are not refused for their shape
    for (const ok of ["C:\\media\\city.png", "C:/media/city.png", "\\\\?\\C:\\media\\city.png"]) {
      expect(await problems(ok)).not.toContain("network or device path");
      expect(await problems(ok)).not.toContain("alternate data stream");
    }
  });

  it("counts steps per stage", async () => {
    const { pack, image } = await withImage();
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "Night city" } });
    expect(plan.stages.map((s) => [s.stage, s.steps])).toEqual([
      ["setup", 4],
      ["rough", 2],
      ["style", 11],
      ["export", 2],
    ]);
    expect(plan.totalSteps).toEqual({ min: 19, max: 21 });
    // one inspect_media for the photo, one get_project_changes per stop, get_workspace and the export check
    expect(plan.readCalls).toBe(1 + 3 + 2);
    expect(planText(plan)).toContain("about 6 more calls to read and check");
    expect(plan.checkpoints).toEqual(["rough_cut", "styled", "pre_export"]);
    expect(plan.projects.min).toBe(1);
    expect(plan.quoteSteps).toEqual([]);
    expect(plan.uploadSteps).toEqual([]);
    expect(plan.ok).toBe(true);
  });

  it("flags missing input", async () => {
    const { pack } = await withImage();
    const plan = await planProduction({ pack, inputs: { title: "Night city" } });
    expect(plan.inputProblems).toEqual(["main_image: required"]);
    expect(plan.ok).toBe(false);
  });

  it("flags a missing file and too long title", async () => {
    const { pack } = await withImage();
    const plan = await planProduction({
      pack,
      inputs: { main_image: path.resolve("/fixture/none.png"), title: "x".repeat(21) },
    });
    expect(plan.inputProblems).toEqual([
      `main_image: file not found: ${path.resolve("/fixture/none.png")}`,
      "title: 21 characters, at most 20",
    ]);
  });

  it("checks every word of a list of words against its own limit (maxCharsEach) or the input's (maxChars)", async () => {
    const { pack } = await withImage();
    const words = {
      id: "words",
      role: "the words of a scene",
      type: "text",
      count: 2,
      constraints: { minCount: 2, maxCount: 2, maxCharsEach: [3, 10] },
    };
    const own = { ...pack, inputs: [...pack.inputs, words] };
    const plan = await planProduction({
      pack: own,
      inputs: { main_image: path.resolve("/fixture/none.png"), title: "t", words: ["four", "longer one"] },
    });
    expect(plan.inputProblems).toContain("words[0]: 4 characters, at most 3");
    expect(plan.inputProblems).not.toContain("words[1]: 10 characters, at most 10");
  });

  it("lists media checks for the agent", async () => {
    const inputs = gridInputs.map((i) =>
      i.id === "main_image" ? { ...i, constraints: { aspect: "9:16", minPixels: 1080, formats: ["png", "jpg"] } } : i,
    );
    const { pack, image } = await withImage({ inputs });
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(plan.agentChecks).toEqual([
      "main_image: run inspect_media and check aspect 9:16, minPixels 1080, rotation 0 (a turned phone photo cannot be cropped: ask for an upright copy)",
    ]);
    const bad = await planProduction({ pack, inputs: { main_image: image.replace(".png", ".gif"), title: "t" } });
    expect(bad.inputProblems).toContain("main_image: format gif is not one of png, jpg");
  });

  it("own music means detect_beats may upload it", async () => {
    const { pack, image } = await withImage({ presets: presets({ music: null }) });
    const song = path.join(path.dirname(image), "song.mp3");
    await writeFile(song, "mp3");
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t", music: song } });
    expect(plan.uploadSteps).toEqual(["setup: detect_beats uploads the user's music (only if VN has no beats for it)"]);
  });

  it("own music is listed as an upload even when the pack has a library track: the user's song wins", async () => {
    const { pack, image } = await withImage({ presets: presets({ music: "music_1" }) });
    const song = path.join(path.dirname(image), "song.mp3");
    await writeFile(song, "mp3");
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t", music: song } });
    expect(plan.uploadSteps).toEqual(["setup: detect_beats uploads the user's music (only if VN has no beats for it)"]);
    // Without the user's song the library track is used and nothing is uploaded.
    const lib = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(lib.uploadSteps).toEqual([]);
  });

  it("the plan text says that approving the plan approves the uploads it lists", async () => {
    const { pack, image } = await withImage({ presets: presets({ music: null }) });
    const song = path.join(path.dirname(image), "song.mp3");
    await writeFile(song, "mp3");
    const withSong = planText(await planProduction({ pack, inputs: { main_image: image, title: "t", music: song } }));
    expect(withSong).toContain(
      "uploads (approving this plan approves these; credit steps are still priced one by one): setup: detect_beats",
    );
    const without = planText(await planProduction({ pack, inputs: { main_image: image, title: "t" } }));
    expect(without).toContain("\nuploads: none\n");
  });

  it("plan lists permissions", async () => {
    const { pack, image } = await withImage();
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(plan.permissions).toEqual({
      tools: [
        "add_audio",
        "add_clips",
        "add_overlay",
        "add_text",
        "analyze_music",
        "create_project",
        "export_project",
        "preview_frames",
        "set_animation",
      ],
      uploads: false,
      credits: false,
      plugins: [],
      complete: true,
    });
  });

  it("warns that capability check is skipped", async () => {
    const { pack, image } = await withImage();
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(plan.warnings).toEqual([
      "VN capability check skipped: no capability list for this VN version is bundled; run doctor and compare with get_workspace.",
    ]);
  });
});

describe("multi-file inputs", () => {
  const photosInput = {
    id: "photos",
    role: "photos",
    type: "image",
    count: "12 or more",
    constraints: { minCount: 12 },
  };
  const inputs = [...gridInputs, photosInput];

  it("warns that the estimate assumes a file count when a list input has no files yet", async () => {
    const { pack, image } = await withImage({ inputs });
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(plan.warnings).toContain("photos: no files given yet, step counts assume 12 files");
  });

  it("counts an inspect_media call for a photo that is not given yet", async () => {
    const { pack } = await withImage();
    const plan = await planProduction({ pack, inputs: { title: "t" } });
    expect(plan.readCalls).toBe(1 + 3 + 2);
  });

  it("calls the values of a text list values, not files", async () => {
    const tags = { id: "tags", role: "tags", type: "text", count: "3 or more" };
    const { pack, image } = await withImage({ inputs: [...gridInputs, tags] });
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(plan.warnings).toContain("tags: no values given yet, step counts assume 2 values");
  });

  it("plan checks list counts", async () => {
    const { pack, image } = await withImage({ inputs });
    const plan = await planProduction({
      pack,
      inputs: { main_image: image, title: "t", photos: [image, image, image] },
    });
    expect(plan.inputProblems).toContain("photos: 3 files, at least 12");
  });

  it("plan checks each listed file exists", async () => {
    const { pack, image } = await withImage({ inputs });
    const missing = path.resolve("/fixture/none.png");
    const photos = [...Array(11).fill(image), missing];
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t", photos } });
    expect(plan.inputProblems).toEqual([`photos: file not found: ${missing}`]);
  });

  it("rejects list for single input and single value for list input", async () => {
    const { pack, image } = await withImage({ inputs });
    const plan = await planProduction({ pack, inputs: { main_image: [image, image], title: "t", photos: image } });
    expect(plan.inputProblems).toEqual(["main_image: expected one value, got a list", "photos: expected a list"]);
  });
});

describe("plan command", () => {
  it("exits 1 when inputs have problems and 0 otherwise", async () => {
    const { dir, image } = await withImage();
    const ok = path.join(path.dirname(dir), "ok.json");
    await writeFile(ok, JSON.stringify({ main_image: path.basename(image), title: "Night city" }));
    expect(await main(["plan", dir, "--inputs", ok], memoryIo())).toBe(0);
    const bad = path.join(path.dirname(dir), "bad.json");
    await writeFile(bad, JSON.stringify({ title: "Night city" }));
    const io = memoryIo();
    expect(await main(["plan", dir, "--inputs", bad, "--format", "text"], io)).toBe(1);
    expect(io.out.join("")).toContain("input problems:\n- main_image: required");
  });

  it("the VN tools line says when a stage could not be planned", async () => {
    const { pack, image } = await withImage();
    const plan = await planProduction({ pack, inputs: { main_image: image, title: "t" } });
    expect(planText(plan)).toContain("\nVN tools: add_audio");
    expect(planText(plan)).not.toContain("incomplete");
    const partial = { ...plan, permissions: { ...plan.permissions, complete: false } };
    expect(planText(partial)).toContain("(incomplete: fix the input problems and plan again)");
  });

  it("the text output lists the VN tools, with no warning when the plan is complete", async () => {
    const { dir, image } = await withImage();
    const ok = path.join(path.dirname(dir), "ok2.json");
    await writeFile(ok, JSON.stringify({ main_image: path.basename(image), title: "Night city" }));
    const io = memoryIo();
    expect(await main(["plan", dir, "--inputs", ok, "--format", "text"], io)).toBe(0);
    expect(io.out.join("")).toContain(
      "\nVN tools: add_audio, add_clips, add_overlay, add_text, analyze_music, create_project, export_project, preview_frames, set_animation\n",
    );
  });
});
