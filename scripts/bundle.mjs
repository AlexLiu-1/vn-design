// Bundle the CLI into a small entry file, one file per group of commands (groups/) and shared chunks (chunks/), all dependency-free, to run with `node <dir>/vn-design.mjs`
// for skills copied without npm. A command loads only the chunks it needs. The folder must be copied whole.
// Usage: node scripts/bundle.mjs [outDir]   (default: skills/vn-design/scripts, which gets vn-design.mjs, groups/ and chunks/)
import { existsSync, readFileSync } from "node:fs";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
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
if (groups.length < 10) throw new Error("no command modules found in src/command-groups.ts");
const entryPoints = { "vn-design": path.join(root, "src", "cli.ts") };
for (const group of groups) {
  const file = ["commands.ts", "index.ts"].find((f) => existsSync(path.join(root, "src", group, f)));
  entryPoints[`groups/${group}`] = path.join(root, "src", group, file);
}

// files of an earlier bundle have other names: drop them so that only this bundle's are left
for (const dir of ["chunks", "groups"]) await rm(path.join(outdir, dir), { recursive: true, force: true });
const result = await build({
  entryPoints,
  metafile: true,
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

// esbuild names a shared chunk chunk-<hash>, which says nothing: name each one after the source file that makes up most of it,
// with its folder in front (chunks/recipe-output.mjs, chunks/video-presets.mjs); the biggest chunk of a name keeps it and the rest
// are numbered
/** The name of a source file for a chunk: `src/recipe/blocks/output.ts` is `recipe-output`, a package of node_modules its name. */
function nameOf(input) {
  const parts = input.replace(/\.[cm]?[jt]sx?$/, "").split("/");
  if (parts[0] === "node_modules") return parts[1];
  const rest = parts[0] === "src" ? parts.slice(1) : parts;
  const file = rest.at(-1) === "index" || rest.at(-1) === "commands" ? rest.at(-2) : rest.at(-1);
  return rest.length > 1 && file !== rest[0] ? `${rest[0]}-${file}` : (file ?? "core");
}
const chunks = Object.entries(result.metafile.outputs)
  .filter(([file]) => /[\\/]chunks[\\/]chunk-/.test(file))
  .map(([file, out]) => {
    const [biggest] = Object.entries(out.inputs).sort((x, y) => y[1].bytesInOutput - x[1].bytesInOutput || x[0].localeCompare(y[0]));
    return { from: path.basename(file), name: biggest ? nameOf(biggest[0]) : "core", bytes: out.bytes };
  })
  .sort((x, y) => y.bytes - x.bytes || x.from.localeCompare(y.from));
const used = new Map();
const names = new Map();
for (const c of chunks) {
  const n = (used.get(c.name) ?? 0) + 1;
  used.set(c.name, n);
  names.set(c.from, n === 1 ? `${c.name}.mjs` : `${c.name}-${n}.mjs`);
}
const written = Object.keys(result.metafile.outputs).map((f) => path.resolve(root, f));
for (const file of written) {
  let text = await readFile(file, "utf8");
  for (const [from, to] of names) text = text.replaceAll(from, to);
  // a chunk name left in a file would import a file that is renamed away
  if (/chunk-[A-Z0-9]{8}\.mjs/.test(text)) throw new Error(`${path.relative(root, file)} still names a chunk by its hash`);
  await writeFile(file, text);
}
for (const [from, to] of names) await rename(path.join(outdir, "chunks", from), path.join(outdir, "chunks", to));
