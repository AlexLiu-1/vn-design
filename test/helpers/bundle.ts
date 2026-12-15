import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** A fresh bundle of src/ in a temp folder (`vn-design.mjs`, `groups/`, `chunks/`), and the way to remove it. */
export async function bundleToTemp(): Promise<{ dir: string; remove: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-bundle-"));
  execFileSync(process.execPath, [path.join(root, "scripts", "bundle.mjs"), dir], { cwd: root });
  return { dir, remove: () => rm(dir, { recursive: true, force: true }) };
}
