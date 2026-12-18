import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { exists, isDir, readJson } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";
import { AGENT_IDS, type AgentInfo, pickAgents } from "./agents.js";
import { zipFolder } from "./zip.js";

export interface SetupOptions {
  /** Agent ids in a comma list, or "all" (see agents.ts): where the skill goes. Default claude-code. */
  agent?: string;
  /** Instead of agents: a skills folder of your own (the skill goes in <target>/vn-design). */
  target?: string;
  /** Where the zip for an agent that takes uploads is written (default: the working folder). */
  zipDir?: string;
  /** Where the packs go (default: the style packs folder of this platform). */
  packsRoot?: string;
  /** Pack names, "all" (default) or "none". */
  packs?: string;
  /** Replace what is already there. */
  force?: boolean;
  /** Say what would be done and change nothing. */
  dryRun?: boolean;
  /** The folder that holds skills/ and packs/ (found from this program's own place when not given). */
  root?: string;
}

export type Action = "installed" | "updated" | "skipped";
export interface SetupResult {
  dryRun: boolean;
  /** One entry for each folder (or zip) the skill goes to; agents that read the same folder share the entry. */
  skills: Array<{ agents: string[]; from: string; to: string; action: Action; zip?: boolean }>;
  packs: Array<{ name: string; from: string; to: string; action: Action }>;
  notes: string[];
}

/** The folder of the vn-design package: the nearest folder above this file that has a package.json named vn-design. */
async function packageRoot(): Promise<string | null> {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const pkg = await readJson(path.join(dir, "package.json"));
    if (pkg && typeof pkg === "object" && (pkg as { name?: unknown }).name === "vn-design") return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return null;
}

/** Every sample pack under packs/<kind>/<pack>: { name, dir }. */
async function samplePacks(packsDir: string): Promise<Array<{ name: string; dir: string }>> {
  const out: Array<{ name: string; dir: string }> = [];
  for (const kind of await readdir(packsDir, { withFileTypes: true }).catch(() => [])) {
    if (!kind.isDirectory()) continue;
    for (const pack of await readdir(path.join(packsDir, kind.name), { withFileTypes: true })) {
      const dir = path.join(packsDir, kind.name, pack.name);
      if (pack.isDirectory() && (await exists(path.join(dir, "manifest.json")))) out.push({ name: pack.name, dir });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

type Flags = { force: boolean; dryRun: boolean };

/** Copy a folder to its place, replacing it only with force; says what happened. */
async function place(from: string, to: string, flags: Flags, skip?: (rel: string) => boolean): Promise<Action> {
  const there = await exists(to);
  if (there && !flags.force) return "skipped";
  if (!flags.dryRun) {
    if (there) await rm(to, { recursive: true, force: true });
    await mkdir(path.dirname(to), { recursive: true });
    await cp(from, to, { recursive: true, filter: (src) => !skip?.(path.relative(from, src)) });
  }
  return there ? "updated" : "installed";
}

/** A pack's own tests (tests/) run against this repository's source: they stay out of the style packs folder. */
const isPackTest = (rel: string): boolean => rel.split(path.sep)[0] === "tests";

/** Write a zip of the skill, replacing an old one only with force. */
async function placeZip(from: string, to: string, flags: Flags): Promise<Action> {
  const there = await exists(to);
  if (there && !flags.force) return "skipped";
  if (!flags.dryRun) await zipFolder(from, "vn-design", to);
  return there ? "updated" : "installed";
}

/**
 * Put the skill into the skills folder of each agent asked for (or one folder given with target), a zip for an agent that
 * takes uploads, and the sample packs into the style packs folder, from the folder this program lives in (a clone with
 * `npm run bundle` done, or the installed package).
 */
export async function runSetup(opts: SetupOptions, io: Io): Promise<SetupResult> {
  if (opts.target && opts.agent) throw new UsageError("give --agent or --target, not both");
  const agents: AgentInfo[] = [];
  if (!opts.target) {
    const picked = pickAgents(opts.agent ?? "claude-code");
    if (picked.unknown.length > 0) {
      throw new UsageError(
        `unknown agent: ${picked.unknown.join(", ")} (known: ${AGENT_IDS.join(", ")}, or all); for another agent give --target <its skills folder>`,
      );
    }
    agents.push(...picked.agents);
  }

  const root = opts.root ?? (await packageRoot());
  const skillFrom = root ? path.join(root, "skills", "vn-design") : null;
  if (!root || !skillFrom || !(await exists(path.join(skillFrom, "SKILL.md")))) {
    throw new UsageError(
      "setup runs from the vn-design folder (a clone or the installed package): skills/vn-design not found",
    );
  }
  if (!(await exists(path.join(skillFrom, "scripts", "vn-design.mjs")))) {
    throw new UsageError(
      "the skill has no scripts/vn-design.mjs yet: run `npm run bundle` in the vn-design folder first",
    );
  }
  if (!(await exists(path.join(skillFrom, "scripts", "groups")))) {
    throw new UsageError(
      "the skill's scripts/ folder lacks its groups/ folder: copy the whole scripts/ folder, or run `npm run bundle` again",
    );
  }
  const packsRoot = opts.packsRoot ? path.resolve(io.cwd, opts.packsRoot) : platformInfo(io).packsRoot;
  const flags: Flags = { force: opts.force === true, dryRun: opts.dryRun === true };

  const available = (await isDir(path.join(root, "packs"))) ? await samplePacks(path.join(root, "packs")) : [];
  const want = opts.packs ?? "all";
  let chosen = available;
  if (want === "none") chosen = [];
  else if (want !== "all") {
    const names = want
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    const unknown = names.filter((n) => !available.some((p) => p.name === n));
    if (unknown.length > 0) {
      throw new UsageError(
        `unknown pack: ${unknown.join(", ")} (available: ${available.map((p) => p.name).join(", ")})`,
      );
    }
    chosen = available.filter((p) => names.includes(p.name));
  }

  const notes: string[] = [];
  const skills: SetupResult["skills"] = [];
  const addSkill = async (agent: string, to: string, zip: boolean) => {
    const same = skills.find((x) => x.to === to);
    if (same) {
      same.agents.push(agent);
      return;
    }
    const action = zip ? await placeZip(skillFrom, to, flags) : await place(skillFrom, to, flags);
    skills.push({ agents: [agent], from: skillFrom, to, action, ...(zip ? { zip: true } : {}) });
  };
  if (opts.target) await addSkill("target", path.join(path.resolve(io.cwd, opts.target), "vn-design"), false);
  for (const a of agents) {
    const dir = a.skillsDir(io);
    if (dir === null) await addSkill(a.id, path.join(path.resolve(io.cwd, opts.zipDir ?? "."), "vn-design.zip"), true);
    else await addSkill(a.id, path.join(dir, "vn-design"), false);
    if (a.note) notes.push(`${a.name}: ${a.note}`);
  }

  const packs: SetupResult["packs"] = [];
  for (const p of chosen) {
    const dest = path.join(packsRoot, p.name);
    packs.push({ name: p.name, from: p.dir, to: dest, action: await place(p.dir, dest, flags, isPackTest) });
  }
  if ([...skills.map((x) => x.action), ...packs.map((p) => p.action)].includes("skipped")) {
    notes.push("Some of it was already there and was left as it is: give --force to replace it.");
  }
  notes.push(
    "Next: turn on the MCP server in VN (Auto Edit -> MCP Server) and give your agent the configuration VN shows.",
  );
  return { dryRun: flags.dryRun, skills, packs, notes };
}
