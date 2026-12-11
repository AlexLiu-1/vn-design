import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { makeGridPack } from "./helpers/grid-pack.js";
import { memoryIo } from "./helpers/io.js";

async function setupFiles() {
  const dir = await makeGridPack();
  const work = path.dirname(dir);
  const inputs = path.join(work, "inputs.json");
  await writeFile(inputs, JSON.stringify({ main_image: "photos/city.png", title: "Night city" }));
  const facts = path.join(work, "facts.json");
  await writeFile(
    facts,
    JSON.stringify({
      projectId: "fixture-p",
      music: { beatSource: "interval" },
      image: { path: path.join(work, "photos", "city.png"), width: 1080, height: 1920 },
    }),
  );
  return { dir, work, inputs, facts };
}

describe("readInputs", () => {
  it("resolves every path in a list", async () => {
    const { readInputs } = await import("../src/flows/commands.js");
    const { loadPack } = await import("../src/pack/load.js");
    const dir = await makeGridPack({
      inputs: [{ id: "photos", role: "photos", type: "image", count: 12 }],
    });
    const file = path.join(path.dirname(dir), "in.json");
    await writeFile(file, JSON.stringify({ photos: ["a.png", "sub/b.png"] }));
    expect(await readInputs(file, await loadPack(dir))).toEqual({
      photos: [path.join(path.dirname(dir), "a.png"), path.join(path.dirname(dir), "sub", "b.png")],
    });
  });
});

describe("build command", () => {
  it("prints the stage sequence and resolves media inputs against the inputs file", async () => {
    const { dir, work, inputs, facts } = await setupFiles();
    const io = memoryIo();
    expect(await main(["build", dir, "--stage", "rough", "--inputs", inputs, "--facts", facts], io)).toBe(0);
    const seq = JSON.parse(io.out.join(""));
    expect(seq.format).toBe("vn-design.sequence/1");
    expect(seq.steps[0].args.overlays[0].path).toBe(path.join(work, "photos", "city.png"));
  });

  it("writes to --out and prints a summary", async () => {
    const { dir, work, inputs } = await setupFiles();
    const out = path.join(work, "sequence.setup.json");
    const io = memoryIo();
    expect(await main(["build", dir, "--stage", "setup", "--inputs", inputs, "--out", out], io)).toBe(0);
    expect(JSON.parse(io.out.join(""))).toMatchObject({ out, stage: "setup", steps: 4 });
    expect(JSON.parse(await readFile(out, "utf8")).steps).toHaveLength(4);
  });

  it("text format lists steps and notes", async () => {
    const { dir, inputs } = await setupFiles();
    const io = memoryIo();
    await main(["build", dir, "--stage", "setup", "--inputs", inputs, "--format", "text"], io);
    const text = io.out.join("");
    expect(text).toMatch(/^stage setup \(4 steps\)\ns01 create_project -> project\n/);
    expect(text).toContain("note: If analyze_music returns no beats");
  });

  it("usage errors exit 2", async () => {
    const { dir, inputs } = await setupFiles();
    expect(await main(["build", dir, "--stage", "nope", "--inputs", inputs], memoryIo())).toBe(2);
    expect(await main(["build", dir, "--stage", "rough", "--inputs", inputs], memoryIo())).toBe(2);
    expect(await main(["build", dir, "--stage", "setup"], memoryIo())).toBe(2);
  });
});
