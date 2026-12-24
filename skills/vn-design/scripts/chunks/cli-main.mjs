// src/cli/errors.ts
var UsageError = class extends Error {
  name = "UsageError";
};

// src/cli/output.ts
function findingLines(problems, warnings) {
  const line = (f) => `- ${f.message} [${f.rule}]`;
  const lines = problems.length ? ["PROBLEMS:", ...problems.map(line)] : ["OK"];
  if (warnings.length) lines.push("WARNINGS:", ...warnings.map(line));
  return lines;
}
function emit(io, r, format) {
  if (format === "text" && r.text !== void 0) {
    io.stdout(r.text.endsWith("\n") ? r.text : `${r.text}
`);
    return;
  }
  io.stdout(`${JSON.stringify(r.result, null, 2)}
`);
}
function emitError(io, code, message) {
  io.stderr(`${JSON.stringify({ error: { code, message } }, null, 2)}
`);
}

// src/cli/main.ts
import { readFileSync } from "node:fs";

// src/command-groups.ts
var COMMAND_MODULES = {
  analyze: [() => import("../groups/analyze.mjs")],
  "analyze video": [() => import("../groups/video.mjs")],
  "analyze range": [() => import("../groups/video.mjs")],
  build: [() => import("../groups/flows.mjs")],
  captions: [() => import("../groups/captions.mjs")],
  compare: [() => import("../groups/compare.mjs")],
  "compare video": [() => import("../groups/video.mjs")],
  "dev eval-report": [() => import("../groups/evals.mjs")],
  "dev sequences": [() => import("../groups/flows.mjs")],
  showreel: [() => import("../groups/flows.mjs")],
  "dev snapshot-tools": [() => import("../groups/vn.mjs")],
  doctor: [() => import("../groups/verify.mjs")],
  explain: [() => import("../groups/explain.mjs")],
  guard: [() => import("../groups/guard.mjs")],
  metrics: [() => import("../groups/metrics.mjs")],
  pack: [() => import("../groups/pack.mjs")],
  palette: [() => import("../groups/palette.mjs")],
  plan: [() => import("../groups/plan.mjs")],
  project: [() => import("../groups/project.mjs")],
  recolor: [() => import("../groups/project.mjs")],
  session: [() => import("../groups/session.mjs")],
  setup: [() => import("../groups/setup.mjs")],
  slice: [() => import("../groups/slice.mjs")],
  svg: [() => import("../groups/svg.mjs")],
  "verify-export": [() => import("../groups/verify.mjs")]
};

// src/cli/main.ts
var commands = /* @__PURE__ */ new Map();
function registerCommand(path, cmd, opts = {}) {
  commands.set(path, { cmd, defaultFormat: opts.defaultFormat ?? "json" });
}
function commandModules(words) {
  for (const n of [2, 1]) {
    const key = words.slice(0, n).join(" ");
    if (words.length >= n && Object.hasOwn(COMMAND_MODULES, key)) return COMMAND_MODULES[key] ?? [];
  }
  return [];
}
async function loadCommands(words) {
  await Promise.all(commandModules(words).map((load) => load()));
}
function packageVersion() {
  if (true) return "0.1.4";
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  return pkg.version;
}
function takeFormat(argv) {
  const rest = [];
  let format = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    let value;
    if (arg === "--format") value = argv[++i];
    else if (arg.startsWith("--format=")) value = arg.slice("--format=".length);
    else {
      rest.push(arg);
      continue;
    }
    if (value !== "json" && value !== "text")
      throw new UsageError(`--format must be json or text, got: ${value ?? ""}`);
    format = value;
  }
  return { format, rest };
}
function resolve(rest) {
  for (const words of [2, 1]) {
    const path = rest.slice(0, words).join(" ");
    const found = rest.length >= words ? commands.get(path) : void 0;
    if (found) return { ...found, args: rest.slice(words) };
  }
  return null;
}
async function main(argv, io) {
  try {
    if (argv.includes("--version")) {
      emit(io, { exit: 0, result: { version: packageVersion() } }, "json");
      return 0;
    }
    const { format, rest } = takeFormat(argv);
    await loadCommands(rest);
    const found = resolve(rest);
    if (!found) throw new UsageError(`unknown command: ${rest.join(" ")}`);
    const r = await found.cmd(found.args, io);
    emit(io, r, format ?? found.defaultFormat);
    return r.exit;
  } catch (e) {
    if (e instanceof UsageError) emitError(io, "usage", e.message);
    else emitError(io, "internal", e instanceof Error ? e.message : String(e));
    return 2;
  }
}

export {
  UsageError,
  findingLines,
  registerCommand,
  main
};
