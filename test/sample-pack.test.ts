import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const samplePack = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "packs",
  "video-style",
  "city-grid-beat",
);
const readText = (name: string) => readFile(path.join(samplePack, name), "utf8");
const readJson = async (name: string) => JSON.parse(await readText(name));

describe("the sample pack's record of real runs", () => {
  it("has a run, and vn.verified_on names the VN version of the last entry", async () => {
    const { runs } = await readJson("verification.json");
    expect(runs.length).toBeGreaterThan(0);
    const manifest = await readJson("manifest.json");
    expect(manifest.vn.verified_on).toBe(runs[runs.length - 1].vn_version);
  });

  it("is not a pass while an acceptance item was not looked at", async () => {
    const { runs } = await readJson("verification.json");
    for (const run of runs) {
      expect(run.checked.length).toBeGreaterThan(0);
      if (run.not_checked.some((item: string) => /acceptance|checklist/i.test(item))) {
        expect(run.result).not.toBe("pass");
      }
    }
  });

  it("a question the record says was checked is no longer open", async () => {
    const { runs } = await readJson("verification.json");
    const { items } = await readJson("unrecovered.json");
    const checked: string[] = runs.flatMap((run: { checked: string[] }) => run.checked);
    if (checked.some((item) => /reopened/i.test(item))) {
      expect(items.map((i: { question: string }) => i.question).join("\n")).not.toMatch(/reopened/i);
    }
  });

  it("the pack's README does not say it has no runs, and names the manifest's version", async () => {
    const readme = await readText("README.md");
    expect(readme).not.toMatch(/no runs|not yet verified/i);
    const manifest = await readJson("manifest.json");
    expect(readme).toContain(`Version ${manifest.version}`);
  });
});
