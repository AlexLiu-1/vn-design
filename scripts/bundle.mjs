// Bundle the CLI into one dependency-free file that runs with `node <file>`, for skills copied without npm.
// Usage: node scripts/bundle.mjs [outFile]   (default: skills/vn-design/scripts/vn-design.mjs)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const outfile = path.resolve(process.argv[2] ?? path.join(root, "skills", "vn-design", "scripts", "vn-design.mjs"));

await build({
  entryPoints: [path.join(root, "src", "cli.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  define: { __VN_DESIGN_VERSION__: JSON.stringify(pkg.version) },
  logLevel: "warning",
});
