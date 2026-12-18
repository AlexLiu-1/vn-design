import {
  exists,
  isDir,
  listFiles,
  readJson
} from "../chunks/pack-files.mjs";
import {
  platformInfo
} from "../chunks/platform.mjs";
import {
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/setup/agents.ts
import path from "node:path";
var home = (io, ...parts) => path.join(io.home, ...parts);
var moved = (io, variable, fallback) => io.env[variable] || fallback;
var agentsDir = (io) => home(io, ".agents", "skills");
var AGENT_LIST = [
  {
    id: "claude-code",
    name: "Claude Code",
    skillsDir: (io) => home(io, ".claude", "skills"),
    confirmed: "confirmed"
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    skillsDir: () => null,
    zip: true,
    confirmed: "confirmed",
    note: "Claude Desktop takes a skill as an uploaded zip (Customize, Skills): setup writes vn-design.zip for you to upload."
  },
  { id: "codex", name: "Codex CLI", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "reasonix",
    name: "DeepSeek Reasonix",
    skillsDir: (io) => io.platform === "win32" ? path.join(
      moved(io, "REASONIX_HOME", path.join(io.env.APPDATA || home(io, "AppData", "Roaming"), "reasonix")),
      "skills"
    ) : path.join(moved(io, "REASONIX_HOME", home(io, ".reasonix")), "skills"),
    confirmed: "confirmed"
  },
  {
    id: "deepseek-harness",
    name: "DeepSeek Harness",
    skillsDir: (io) => path.join(moved(io, "DSH_HOME", home(io, ".dsh")), "skills"),
    confirmed: "confirmed"
  },
  {
    id: "raven",
    name: "Raven",
    skillsDir: (io) => path.join(moved(io, "RAVEN_HOME", home(io, ".raven")), "workspace", "skills"),
    confirmed: "inferred",
    note: "The default home of Raven on Windows was not found in its documentation: set RAVEN_HOME if yours is elsewhere."
  },
  {
    id: "cursor",
    name: "Cursor",
    skillsDir: (io) => home(io, ".cursor", "skills"),
    confirmed: "inferred",
    note: "Cursor's own documentation could not be read; check Customize, Skills in the app."
  },
  {
    id: "vscode-copilot",
    name: "VS Code + GitHub Copilot",
    skillsDir: (io) => home(io, ".copilot", "skills"),
    confirmed: "confirmed"
  },
  {
    id: "copilot-cli",
    name: "GitHub Copilot CLI",
    skillsDir: (io) => home(io, ".copilot", "skills"),
    confirmed: "confirmed"
  },
  {
    id: "opencode",
    name: "OpenCode",
    skillsDir: (io) => home(io, ".config", "opencode", "skills"),
    confirmed: "confirmed"
  },
  { id: "openclaw", name: "OpenClaw", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "antigravity",
    name: "Antigravity",
    skillsDir: (io) => home(io, ".gemini", "config", "skills"),
    confirmed: "confirmed"
  },
  { id: "cline", name: "Cline", skillsDir: (io) => home(io, ".cline", "skills"), confirmed: "confirmed" },
  {
    id: "trae",
    name: "Trae",
    skillsDir: (io) => home(io, ".trae", "skills"),
    confirmed: "inferred",
    note: "Trae's documentation names the project folder, not the global one: look in the Global tab of its Skills panel."
  },
  { id: "kimi", name: "Kimi CLI", skillsDir: (io) => home(io, ".kimi", "skills"), confirmed: "confirmed" },
  { id: "kiro", name: "Kiro", skillsDir: (io) => home(io, ".kiro", "skills"), confirmed: "confirmed" },
  { id: "pi", name: "Pi Agent", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "vibe",
    name: "Mistral Vibe CLI",
    skillsDir: (io) => path.join(moved(io, "VIBE_HOME", home(io, ".vibe")), "skills"),
    confirmed: "confirmed"
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    skillsDir: (io) => path.join(
      moved(
        io,
        "HERMES_HOME",
        io.platform === "win32" ? path.join(io.env.LOCALAPPDATA || home(io, "AppData", "Local"), "hermes") : home(io, ".hermes")
      ),
      "skills"
    ),
    confirmed: "confirmed"
  }
];
var AGENT_IDS = AGENT_LIST.map((a) => a.id);
var ALIASES = {
  claude: "claude-code",
  "codex-cli": "codex",
  copilot: "copilot-cli",
  "vs-code": "vscode-copilot",
  vscode: "vscode-copilot",
  "kimi-cli": "kimi",
  "mistral-vibe": "vibe",
  "pi-agent": "pi"
};
function pickAgents(list) {
  if (list.trim() === "all") return { agents: AGENT_LIST, unknown: [] };
  const names = list.split(",").map((n) => n.trim().toLowerCase()).filter(Boolean);
  const agents = [];
  const unknown = [];
  for (const n of names) {
    const found = AGENT_LIST.find((a) => a.id === (ALIASES[n] ?? n));
    if (!found) unknown.push(n);
    else if (!agents.includes(found)) agents.push(found);
  }
  return { agents, unknown };
}

// src/setup/setup.ts
import { cp, mkdir as mkdir2, readdir, rm } from "node:fs/promises";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// src/setup/zip.ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path2 from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
var DOS_TIME = 0;
var DOS_DATE = 2026 - 1980 << 9 | 1 << 5 | 1;
function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}
async function zipFolder(dir, prefix, out) {
  const files = await listFiles(dir);
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const data = await readFile(f.abs);
    const packed = deflateRawSync(data);
    const deflated = packed.length < data.length;
    const body = deflated ? packed : data;
    const name = Buffer.from(`${prefix}/${f.rel}`, "utf8");
    const crc = crc32(data);
    const flags = 2048;
    const method = deflated ? 8 : 0;
    const local = Buffer.concat([
      u32(67324752),
      u16(20),
      u16(flags),
      u16(method),
      u16(DOS_TIME),
      u16(DOS_DATE),
      u32(crc),
      u32(body.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      name
    ]);
    parts.push(local, body);
    central.push(
      Buffer.concat([
        u32(33639248),
        u16(20),
        u16(20),
        u16(flags),
        u16(method),
        u16(DOS_TIME),
        u16(DOS_DATE),
        u32(crc),
        u32(body.length),
        u32(data.length),
        u16(name.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        name
      ])
    );
    offset += local.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.concat([
    u32(101010256),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralBuf.length),
    u32(offset),
    u16(0)
  ]);
  const all = Buffer.concat([...parts, centralBuf, end]);
  await mkdir(path2.dirname(out), { recursive: true });
  await writeFile(out, all);
  return { files: files.length, bytes: all.length };
}

// src/setup/setup.ts
async function packageRoot() {
  let dir = path3.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const pkg = await readJson(path3.join(dir, "package.json"));
    if (pkg && typeof pkg === "object" && pkg.name === "vn-design") return dir;
    const up = path3.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return null;
}
async function samplePacks(packsDir) {
  const out = [];
  for (const kind of await readdir(packsDir, { withFileTypes: true }).catch(() => [])) {
    if (!kind.isDirectory()) continue;
    for (const pack of await readdir(path3.join(packsDir, kind.name), { withFileTypes: true })) {
      const dir = path3.join(packsDir, kind.name, pack.name);
      if (pack.isDirectory() && await exists(path3.join(dir, "manifest.json"))) out.push({ name: pack.name, dir });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
async function place(from, to, flags, skip) {
  const there = await exists(to);
  if (there && !flags.force) return "skipped";
  if (!flags.dryRun) {
    if (there) await rm(to, { recursive: true, force: true });
    await mkdir2(path3.dirname(to), { recursive: true });
    await cp(from, to, { recursive: true, filter: (src) => !skip?.(path3.relative(from, src)) });
  }
  return there ? "updated" : "installed";
}
var isPackTest = (rel) => rel.split(path3.sep)[0] === "tests";
async function placeZip(from, to, flags) {
  const there = await exists(to);
  if (there && !flags.force) return "skipped";
  if (!flags.dryRun) await zipFolder(from, "vn-design", to);
  return there ? "updated" : "installed";
}
async function runSetup(opts, io) {
  if (opts.target && opts.agent) throw new UsageError("give --agent or --target, not both");
  const agents = [];
  if (!opts.target) {
    const picked = pickAgents(opts.agent ?? "claude-code");
    if (picked.unknown.length > 0) {
      throw new UsageError(
        `unknown agent: ${picked.unknown.join(", ")} (known: ${AGENT_IDS.join(", ")}, or all); for another agent give --target <its skills folder>`
      );
    }
    agents.push(...picked.agents);
  }
  const root = opts.root ?? await packageRoot();
  const skillFrom = root ? path3.join(root, "skills", "vn-design") : null;
  if (!root || !skillFrom || !await exists(path3.join(skillFrom, "SKILL.md"))) {
    throw new UsageError(
      "setup runs from the vn-design folder (a clone or the installed package): skills/vn-design not found"
    );
  }
  if (!await exists(path3.join(skillFrom, "scripts", "vn-design.mjs"))) {
    throw new UsageError(
      "the skill has no scripts/vn-design.mjs yet: run `npm run bundle` in the vn-design folder first"
    );
  }
  if (!await exists(path3.join(skillFrom, "scripts", "groups"))) {
    throw new UsageError(
      "the skill's scripts/ folder lacks its groups/ folder: copy the whole scripts/ folder, or run `npm run bundle` again"
    );
  }
  const packsRoot = opts.packsRoot ? path3.resolve(io.cwd, opts.packsRoot) : platformInfo(io).packsRoot;
  const flags = { force: opts.force === true, dryRun: opts.dryRun === true };
  const available = await isDir(path3.join(root, "packs")) ? await samplePacks(path3.join(root, "packs")) : [];
  const want = opts.packs ?? "all";
  let chosen = available;
  if (want === "none") chosen = [];
  else if (want !== "all") {
    const names = want.split(",").map((n) => n.trim()).filter(Boolean);
    const unknown = names.filter((n) => !available.some((p) => p.name === n));
    if (unknown.length > 0) {
      throw new UsageError(
        `unknown pack: ${unknown.join(", ")} (available: ${available.map((p) => p.name).join(", ")})`
      );
    }
    chosen = available.filter((p) => names.includes(p.name));
  }
  const notes = [];
  const skills = [];
  const addSkill = async (agent, to, zip) => {
    const same = skills.find((x) => x.to === to);
    if (same) {
      same.agents.push(agent);
      return;
    }
    const action = zip ? await placeZip(skillFrom, to, flags) : await place(skillFrom, to, flags);
    skills.push({ agents: [agent], from: skillFrom, to, action, ...zip ? { zip: true } : {} });
  };
  if (opts.target) await addSkill("target", path3.join(path3.resolve(io.cwd, opts.target), "vn-design"), false);
  for (const a of agents) {
    const dir = a.skillsDir(io);
    if (dir === null) await addSkill(a.id, path3.join(path3.resolve(io.cwd, opts.zipDir ?? "."), "vn-design.zip"), true);
    else await addSkill(a.id, path3.join(dir, "vn-design"), false);
    if (a.note) notes.push(`${a.name}: ${a.note}`);
  }
  const packs = [];
  for (const p of chosen) {
    const dest = path3.join(packsRoot, p.name);
    packs.push({ name: p.name, from: p.dir, to: dest, action: await place(p.dir, dest, flags, isPackTest) });
  }
  if ([...skills.map((x) => x.action), ...packs.map((p) => p.action)].includes("skipped")) {
    notes.push("Some of it was already there and was left as it is: give --force to replace it.");
  }
  notes.push(
    "Next: turn on the MCP server in VN (Auto Edit -> MCP Server) and give your agent the configuration VN shows."
  );
  return { dryRun: flags.dryRun, skills, packs, notes };
}

// src/setup/commands.ts
registerCommand(
  "setup",
  async (args, io) => {
    const { values } = parseCommandArgs(
      args,
      {
        agent: { type: "string" },
        target: { type: "string" },
        "zip-dir": { type: "string" },
        "packs-root": { type: "string" },
        packs: { type: "string" },
        force: { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
        list: { type: "boolean", default: false }
      },
      0
    );
    if (values.list === true) {
      const agents = AGENT_LIST.map((a) => ({
        id: a.id,
        name: a.name,
        skills_dir: a.skillsDir(io) ?? "(an uploaded zip)",
        confirmed: a.confirmed
      }));
      return {
        exit: 0,
        result: { agents },
        text: agents.map((a) => `${a.id.padEnd(17)} ${a.name.padEnd(26)} ${a.skills_dir}`).join("\n")
      };
    }
    const r = await runSetup(
      {
        agent: values.agent,
        target: values.target,
        zipDir: values["zip-dir"],
        packsRoot: values["packs-root"],
        packs: values.packs,
        force: values.force === true,
        dryRun: values["dry-run"] === true
      },
      io
    );
    const verb = (a) => r.dryRun ? `would be ${a}` : a;
    const text = [
      ...r.skills.map((s) => `skill ${verb(s.action)} for ${s.agents.join(", ")}: ${s.to}`),
      ...r.packs.map((p) => `pack ${p.name} ${verb(p.action)}: ${p.to}`),
      ...r.notes
    ].join("\n");
    return { exit: 0, result: r, text };
  },
  { defaultFormat: "text" }
);
