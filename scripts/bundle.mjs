// Bundle the CLI into a small entry file, one file per group of commands (groups/) and shared chunks (chunks/), all dependency-free, to run with `node <dir>/vn-design.mjs`
// for skills copied without npm. A command loads only the chunks it needs. The folder must be copied whole.
// Usage: node scripts/bundle.mjs [outDir]   (default: skills/vn-design/scripts, which gets vn-design.mjs, groups/ and chunks/)
import { existsSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const outdir = path.resolve(process.argv[2] ?? path.join(root, "skills", "vn-design", "scripts"));

// each module that registers commands is an entry of its own, named after its folder (groups/pack.mjs), so that the files tell
// which command group they hold; code shared between them goes to chunks/
const groups = [...readFileSync(path.join(root, "src", "command-groups.ts"), "utf8").matchAll(/import\("\.\/([\w-]+)\/(\w+)\.js"\)/g)]
  .map((m) => m[1])
  .filter((name, i, all) => all.indexOf(name) === i);
const entryPoints = { "vn-design": path.join(root, "src", "cli.ts") };
for (const group of groups) {
  const file = ["commands.ts", "index.ts"].find((f) => existsSync(path.join(root, "src", group, f)));
  entryPoints[`groups/${group}`] = path.join(root, "src", group, file);
}

// files of an earlier bundle have other names: drop them so that only this bundle's are left
for (const dir of ["chunks", "groups"]) await rm(path.join(outdir, dir), { recursive: true, force: true });
await build({
  entryPoints,
  outdir,
  outExtension: { ".js": ".mjs" },
  chunkNames: "chunks/[name]-[hash]",
  bundle: true,
  splitting: true,
  platform: "node",
  format: "esm",
  target: "node22",
  define: { __VN_DESIGN_VERSION__: JSON.stringify(pkg.version) },
  logLevel: "warning",
});
