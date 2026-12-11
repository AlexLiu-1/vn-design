import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("the bundled command line", () => {
  it("is the committed skills/vn-design/scripts/vn-design.mjs that a fresh bundle of src/ gives (run npm run bundle)", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-bundle-"));
    try {
      const fresh = path.join(dir, "vn-design.mjs");
      execFileSync(process.execPath, [path.join(root, "scripts", "bundle.mjs"), fresh], { cwd: root });
      const committed = path.join(root, "skills", "vn-design", "scripts", "vn-design.mjs");
      const text = async (file: string) => (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
      expect(await text(committed)).toBe(await text(fresh));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
