import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkPack } from "../src/pack/check/index.js";

const samplePack = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "packs", "city-grid-beat");
const readJson = async (name: string) => JSON.parse(await readFile(path.join(samplePack, name), "utf8"));

describe("the sample pack's record of real runs", () => {
  it("has a run, and vn.verified_on names the VN version of the latest one", async () => {
    const { runs } = await readJson("verification.json");
    expect(runs.length).toBeGreaterThan(0);
    const manifest = await readJson("manifest.json");
    expect(manifest.vn.verified_on).toBe(runs[runs.length - 1].vn_version);
  });

  it("says what it did not check, and only claims a pass for what was looked at", async () => {
    const { runs } = await readJson("verification.json");
    for (const run of runs) {
      expect(run.checked.length).toBeGreaterThan(0);
      // A run whose acceptance items nobody has looked at yet is partial, never a pass.
      if (run.not_checked.some((item: string) => /checklist/i.test(item))) expect(run.result).toBe("partial");
    }
  });

  it("passes the public check and keeps private paths out of the record", async () => {
    expect((await checkPack(samplePack, { public: true })).problems).toEqual([]);
    const text = await readFile(path.join(samplePack, "verification.json"), "utf8");
    expect(text).not.toMatch(/[A-Za-z]:[\\/]|\/Users\/|\/home\//);
  });
});
