import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { listFiles, readText } from "../src/pack/files.js";
import { bundleToTemp } from "./helpers/bundle.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every file under a folder: its path from the folder and its text with LF line ends. */
async function snapshot(dir: string): Promise<Map<string, string>> {
  const files = await listFiles(dir);
  const texts = await Promise.all(files.map(async (f) => ((await readText(f.abs)) ?? "").replace(/\r\n/g, "\n")));
  return new Map(files.map((f, i) => [f.rel, texts[i] as string]));
}

describe("the bundled command line", () => {
  it("is the committed skills/vn-design/scripts that a fresh bundle of src/ gives (run npm run bundle)", async () => {
    const fresh = await bundleToTemp();
    try {
      const committed = await snapshot(path.join(root, "skills", "vn-design", "scripts"));
      const built = await snapshot(fresh.dir);
      expect([...committed.keys()]).toEqual([...built.keys()]);
      for (const [file, text] of built) expect(committed.get(file) === text, file).toBe(true);
    } finally {
      await fresh.remove();
    }
  });
});
