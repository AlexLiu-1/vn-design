import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { exampleSequences, snapshotProblems, writeSnapshots } from "../src/flows/snapshot.js";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { makeGridPack } from "./helpers/grid-pack.js";

const samplePack = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "packs",
  "video-style",
  "city-grid-beat",
);

async function gridPackWithFacts() {
  const dir = await makeGridPack();
  const facts = {
    projectId: "fixture-project",
    image: { path: "<pack>/example/city.png", width: 1080, height: 1920 },
    music: { beatsSec: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], beatSource: "vn" },
    items: {
      background: ["fixture-bg"],
      music: ["fixture-music"],
      grid: Array.from({ length: 9 }, (_, i) => `fixture-${i}`),
    },
  };
  for (const stage of ["rough", "style", "export", "replace"]) {
    await writeFile(path.join(dir, "example", `facts.${stage}.json`), JSON.stringify(facts));
  }
  return dir;
}

describe("example sequence snapshots", () => {
  it("media inputs are written relative to the pack, so snapshots are machine independent", async () => {
    const seqs = await exampleSequences(await loadPack(await gridPackWithFacts()));
    expect(Object.keys(seqs)).toEqual(["setup", "rough", "style", "export", "replace"]);
    const overlays = seqs.rough?.steps[0]?.args.overlays as { path: string }[];
    expect(overlays[0]?.path).toBe("<pack>/example/city.png");
  });

  it("detects missing and stale snapshots, and writes them", async () => {
    const dir = await gridPackWithFacts();
    const pack = await loadPack(dir);
    expect(await snapshotProblems(pack)).toEqual([
      "example/sequence.setup.json is missing",
      "example/sequence.rough.json is missing",
      "example/sequence.style.json is missing",
      "example/sequence.export.json is missing",
      "example/sequence.replace.json is missing",
    ]);
    await writeSnapshots(pack);
    expect(await snapshotProblems(pack)).toEqual([]);
    const file = path.join(dir, "example", "sequence.rough.json");
    await writeFile(file, (await readFile(file, "utf8")).replace('"atSec": 1,', '"atSec": 9,'));
    expect(await snapshotProblems(pack)).toEqual(["example/sequence.rough.json differs from what build generates"]);
  });

  it("a recipe without a replace stage needs no replace snapshot", async () => {
    const pack = await loadPack(await gridPackWithFacts());
    if (pack.build) delete pack.build.stages.replace;
    expect(Object.keys(await exampleSequences(pack))).toEqual(["setup", "rough", "style", "export"]);
    expect((await snapshotProblems(pack)).join(" ")).not.toContain("replace");
  });

  it("the sample pack passes the public check and its snapshots are current", async () => {
    expect((await checkPack(samplePack, { public: true })).problems).toEqual([]);
    expect(await snapshotProblems(await loadPack(samplePack))).toEqual([]);
  });
});
