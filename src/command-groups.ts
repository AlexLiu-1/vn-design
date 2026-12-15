/**
 * The modules that register the commands of each first word (`analyze`, `pack check`, ...). They are loaded when that word is
 * run, so the bundled command line reads only the chunks the command needs instead of everything. A module that registers
 * commands under a new first word needs its entry here (test/command-groups.test.ts checks the table against the registry).
 */
export const COMMAND_MODULES: Record<string, (() => Promise<unknown>)[]> = {
  analyze: [() => import("./analyze/commands.js"), () => import("./video/commands.js")],
  build: [() => import("./flows/commands.js")],
  captions: [() => import("./captions/commands.js")],
  compare: [() => import("./compare/commands.js"), () => import("./video/commands.js")],
  dev: [() => import("./evals/commands.js"), () => import("./flows/commands.js"), () => import("./vn/commands.js")],
  doctor: [() => import("./verify/commands.js")],
  explain: [() => import("./explain/commands.js")],
  guard: [() => import("./guard/index.js")],
  metrics: [() => import("./metrics/commands.js")],
  pack: [() => import("./pack/commands.js")],
  plan: [() => import("./plan/commands.js")],
  project: [() => import("./project/commands.js")],
  recolor: [() => import("./project/commands.js")],
  session: [() => import("./session/commands.js")],
  setup: [() => import("./setup/commands.js")],
  slice: [() => import("./slice/commands.js")],
  svg: [() => import("./svg/commands.js")],
  "verify-export": [() => import("./verify/commands.js")],
};
