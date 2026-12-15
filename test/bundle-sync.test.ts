import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every file under a folder, as folder-relative paths with / and the text with LF line ends. */
async function snapshot(dir: string, sub = ""): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const entry of await readdir(path.join(dir, sub), { withFileTypes: true })) {
    const rel = sub ? `${sub}/${entry.name}` : entry.name;
    if (entry.isDirectory()) for (const [k, v] of await snapshot(dir, rel)) out.set(k, v);
    else out.set(rel, (await readFile(path.join(dir, rel), "utf8")).replace(/\r\n/g, "\n"));
  }
  return out;
}

describe("the bundled command line", () => {
  it("is the committed skills/vn-design/scripts that a fresh bundle of src/ gives (run npm run bundle)", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-bundle-"));
    try {
      execFileSync(process.execPath, [path.join(root, "scripts", "bundle.mjs"), dir], { cwd: root });
      const committed = await snapshot(path.join(root, "skills", "vn-design", "scripts"));
      const fresh = await snapshot(dir);
      expect([...committed.keys()].sort()).toEqual([...fresh.keys()].sort());
      for (const [file, text] of fresh) expect(committed.get(file) === text, file).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
