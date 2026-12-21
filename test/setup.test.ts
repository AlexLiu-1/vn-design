import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { crc32, inflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { exists } from "../src/pack/files.js";
import { AGENT_IDS, AGENT_LIST, pickAgents } from "../src/setup/agents.js";
import { runSetup } from "../src/setup/setup.js";
import { memoryIo } from "./helpers/io.js";

let root: string;
let home: string;

/** A folder shaped like the vn-design package: a skill with its bundle and two packs of different kinds. */
async function fakeRoot(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-setup-root-"));
  await mkdir(path.join(dir, "skills", "vn-design", "scripts", "groups"), { recursive: true });
  await writeFile(path.join(dir, "skills", "vn-design", "SKILL.md"), "skill v1");
  await writeFile(path.join(dir, "skills", "vn-design", "scripts", "vn-design.mjs"), "// bundle");
  await writeFile(path.join(dir, "skills", "vn-design", "scripts", "groups", "pack.mjs"), "// group");
  for (const [kind, name] of [
    ["video-style", "alpha"],
    ["courseware", "beta"],
  ]) {
    await mkdir(path.join(dir, "packs", kind as string, name as string), { recursive: true });
    await writeFile(path.join(dir, "packs", kind as string, name as string, "manifest.json"), "{}");
  }
  // a folder with no manifest is not a pack
  await mkdir(path.join(dir, "packs", "video-style", "notes"), { recursive: true });
  return dir;
}

beforeEach(async () => {
  root = await fakeRoot();
  home = await mkdtemp(path.join(os.tmpdir(), "vnd-setup-home-"));
});

const io = (extra: Partial<Parameters<typeof memoryIo>[0]> = {}) =>
  memoryIo({ home, cwd: home, env: {}, platform: "linux", ...extra });

describe("setup", () => {
  it("puts the skill in the skills folder of Claude Code and every pack in the style packs folder", async () => {
    const r = await runSetup({ root, packsRoot: path.join(home, "packs") }, io());
    expect(r.skills).toHaveLength(1);
    expect(r.skills[0]).toMatchObject({
      agents: ["claude-code"],
      action: "installed",
      to: path.join(home, ".claude", "skills", "vn-design"),
    });
    expect(await readFile(path.join(home, ".claude", "skills", "vn-design", "SKILL.md"), "utf8")).toBe("skill v1");
    // each pack goes in by itself, not under its kind folder
    expect(r.packs.map((p) => [p.name, p.action])).toEqual([
      ["alpha", "installed"],
      ["beta", "installed"],
    ]);
    expect(await exists(path.join(home, "packs", "alpha", "manifest.json"))).toBe(true);
    expect(await exists(path.join(home, "packs", "notes"))).toBe(false);
  });

  it("leaves a pack's own tests behind: they run against this repository's source, not in the style packs folder", async () => {
    await mkdir(path.join(root, "packs", "video-style", "alpha", "tests"), { recursive: true });
    await writeFile(path.join(root, "packs", "video-style", "alpha", "tests", "alpha.test.ts"), "// test");
    await runSetup({ root, packsRoot: path.join(home, "packs") }, io());
    expect(await exists(path.join(home, "packs", "alpha", "manifest.json"))).toBe(true);
    expect(await exists(path.join(home, "packs", "alpha", "tests"))).toBe(false);
  });

  it("installs vn-design only: a skill bundled inside it goes with it, with no folder or zip of its own", async () => {
    await mkdir(path.join(root, "skills", "vn-design", "vendor", "some-skill", "references"), { recursive: true });
    await writeFile(path.join(root, "skills", "vn-design", "vendor", "some-skill", "SKILL.md"), "other skill");
    await writeFile(path.join(root, "skills", "vn-design", "vendor", "some-skill", "references", "a.md"), "a");
    // a skill folder next to vn-design in the repository is not installed either
    await mkdir(path.join(root, "skills", "loose-skill"), { recursive: true });
    await writeFile(path.join(root, "skills", "loose-skill", "SKILL.md"), "loose");
    const r = await runSetup({ root, packs: "none" }, io());
    expect(r.skills.map((s) => s.to)).toEqual([path.join(home, ".claude", "skills", "vn-design")]);
    const inside = path.join(home, ".claude", "skills", "vn-design", "vendor", "some-skill", "references", "a.md");
    expect(await readFile(inside, "utf8")).toBe("a");
    expect(await exists(path.join(home, ".claude", "skills", "some-skill"))).toBe(false);
    expect(await exists(path.join(home, ".claude", "skills", "loose-skill"))).toBe(false);
    const zipped = await runSetup({ root, agent: "claude-desktop", zipDir: home, packs: "none" }, io());
    expect(zipped.skills.map((s) => s.to)).toEqual([path.join(home, "vn-design.zip")]);
    expect(await exists(path.join(home, "some-skill.zip"))).toBe(false);
    // file names are stored as they are in a zip, so the nested path shows in its bytes
    expect((await readFile(path.join(home, "vn-design.zip"))).toString("latin1")).toContain(
      "vn-design/vendor/some-skill/references/a.md",
    );
  });

  it("takes any skills folder with --target, and some of the packs by name", async () => {
    const target = path.join(home, "other-agent", "skills");
    const r = await runSetup({ root, target, packs: "beta", packsRoot: path.join(home, "p") }, io());
    expect(r.skills[0]?.to).toBe(path.join(target, "vn-design"));
    expect(r.packs.map((p) => p.name)).toEqual(["beta"]);
    expect((await runSetup({ root, target, packs: "none", force: true }, io())).packs).toEqual([]);
  });

  it("leaves what is already there as it is, unless asked to replace it", async () => {
    const opts = { root, packsRoot: path.join(home, "packs") };
    await runSetup(opts, io());
    await writeFile(path.join(root, "skills", "vn-design", "SKILL.md"), "skill v2");
    const again = await runSetup(opts, io());
    expect([...again.skills.map((s) => s.action), ...again.packs.map((p) => p.action)]).toEqual([
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(again.notes.join(" ")).toContain("--force");
    expect(await readFile(path.join(home, ".claude", "skills", "vn-design", "SKILL.md"), "utf8")).toBe("skill v1");
    const forced = await runSetup({ ...opts, force: true }, io());
    expect(forced.skills[0]?.action).toBe("updated");
    expect(await readFile(path.join(home, ".claude", "skills", "vn-design", "SKILL.md"), "utf8")).toBe("skill v2");
  });

  it("changes nothing in a dry run", async () => {
    const r = await runSetup(
      { root, dryRun: true, agent: "all", zipDir: home, packsRoot: path.join(home, "packs") },
      io(),
    );
    expect(r.dryRun).toBe(true);
    expect(r.skills.every((s) => s.action === "installed")).toBe(true);
    expect(await exists(path.join(home, ".claude"))).toBe(false);
    expect(await exists(path.join(home, ".agents"))).toBe(false);
    expect(await exists(path.join(home, "vn-design.zip"))).toBe(false);
    expect(await exists(path.join(home, "packs"))).toBe(false);
  });

  it("refuses an unknown agent and an unknown pack, both agent and target, and a folder with no bundle", async () => {
    await expect(runSetup({ root, agent: "nope" }, io())).rejects.toThrow("--target");
    await expect(runSetup({ root, agent: "claude-code,nope" }, io())).rejects.toThrow("unknown agent: nope");
    await expect(runSetup({ root, agent: "codex", target: home }, io())).rejects.toThrow("not both");
    await expect(runSetup({ root, packs: "gamma" }, io())).rejects.toThrow("unknown pack: gamma");
    const bare = await mkdtemp(path.join(os.tmpdir(), "vnd-setup-bare-"));
    await mkdir(path.join(bare, "skills", "vn-design"), { recursive: true });
    await writeFile(path.join(bare, "skills", "vn-design", "SKILL.md"), "x");
    await expect(runSetup({ root: bare }, io())).rejects.toThrow("npm run bundle");
    await expect(runSetup({ root: path.join(bare, "missing") }, io())).rejects.toThrow("skills/vn-design not found");
  });

  it("is a command: an unknown agent is a usage error, before it looks for the bundle", async () => {
    const m = io();
    expect(await main(["setup", "--dry-run", "--agent", "nope"], m)).toBe(2);
    expect(m.err.join("")).toContain("unknown agent");
  });
});

describe("the agents", () => {
  it("are the 19 of the compatibility table, each with a folder of its own or a zip", () => {
    expect(AGENT_IDS).toEqual([
      "claude-code",
      "claude-desktop",
      "codex",
      "reasonix",
      "deepseek-harness",
      "raven",
      "cursor",
      "vscode-copilot",
      "copilot-cli",
      "opencode",
      "openclaw",
      "antigravity",
      "cline",
      "trae",
      "kimi",
      "kiro",
      "pi",
      "vibe",
      "hermes",
    ]);
    const e = io();
    for (const a of AGENT_LIST) {
      const dir = a.skillsDir(e);
      expect(dir === null ? a.zip === true : path.isAbsolute(dir), a.id).toBe(true);
    }
  });

  it("have the skills folders their documentation names", () => {
    const e = io();
    const of = (id: string) => AGENT_LIST.find((a) => a.id === id)?.skillsDir(e);
    const h = (...p: string[]) => path.join(home, ...p);
    expect(of("claude-code")).toBe(h(".claude", "skills"));
    expect(of("codex")).toBe(h(".agents", "skills"));
    expect(of("cursor")).toBe(h(".cursor", "skills"));
    expect(of("copilot-cli")).toBe(h(".copilot", "skills"));
    expect(of("opencode")).toBe(h(".config", "opencode", "skills"));
    expect(of("antigravity")).toBe(h(".gemini", "config", "skills"));
    expect(of("cline")).toBe(h(".cline", "skills"));
    expect(of("kiro")).toBe(h(".kiro", "skills"));
    expect(of("kimi")).toBe(h(".kimi", "skills"));
    expect(of("claude-desktop")).toBeNull();
  });

  it("follow the variables and the system folders that their documentation names", () => {
    const of = (id: string, e: ReturnType<typeof io>) => AGENT_LIST.find((a) => a.id === id)?.skillsDir(e);
    expect(of("vibe", io({ env: { VIBE_HOME: "/v" } }))).toBe(path.join("/v", "skills"));
    expect(of("deepseek-harness", io({ env: { DSH_HOME: "/d" } }))).toBe(path.join("/d", "skills"));
    expect(of("raven", io({ env: { RAVEN_HOME: "/r" } }))).toBe(path.join("/r", "workspace", "skills"));
    expect(of("reasonix", io({ platform: "win32", env: { APPDATA: "C:/Roam" } }))).toBe(
      path.join("C:/Roam", "reasonix", "skills"),
    );
    expect(of("reasonix", io())).toBe(path.join(home, ".reasonix", "skills"));
    expect(of("hermes", io({ platform: "win32", env: { LOCALAPPDATA: "C:/Loc" } }))).toBe(
      path.join("C:/Loc", "hermes", "skills"),
    );
    expect(of("hermes", io({ env: { HERMES_HOME: "/h" } }))).toBe(path.join("/h", "skills"));
  });

  it("are named in a list, by their usual short names, or all of them", () => {
    expect(pickAgents("claude,codex-cli,copilot").agents.map((a) => a.id)).toEqual([
      "claude-code",
      "codex",
      "copilot-cli",
    ]);
    expect(pickAgents("codex,codex").agents).toHaveLength(1);
    expect(pickAgents("all").agents).toHaveLength(19);
    expect(pickAgents("claude-code,zzz").unknown).toEqual(["zzz"]);
  });

  it("share one copy where they read the same folder, and one zip for Claude Desktop", async () => {
    const r = await runSetup({ root, agent: "all", zipDir: home, packs: "none" }, io());
    const shared = r.skills.find((s) => s.to === path.join(home, ".agents", "skills", "vn-design"));
    expect(shared?.agents).toEqual(["codex", "openclaw", "pi"]);
    const copilot = r.skills.find((s) => s.to === path.join(home, ".copilot", "skills", "vn-design"));
    expect(copilot?.agents).toEqual(["vscode-copilot", "copilot-cli"]);
    // 19 agents, 3 share .agents and 2 share .copilot: 14 folders and one zip
    expect(r.skills).toHaveLength(19 - 2 - 1);
    expect(r.skills.filter((s) => s.zip)).toHaveLength(1);
    for (const s of r.skills.filter((x) => !x.zip)) expect(await exists(path.join(s.to, "SKILL.md"))).toBe(true);
  });

  it("make a zip of the skill for Claude Desktop, with the folder name in front of every file", async () => {
    // a file that deflates well, so that both the stored and the deflated entry are read back
    await writeFile(path.join(root, "skills", "vn-design", "notes.md"), "repeat ".repeat(300));
    const r = await runSetup({ root, agent: "claude-desktop", zipDir: home, packs: "none" }, io());
    const zip = r.skills[0]?.to as string;
    expect(zip).toBe(path.join(home, "vn-design.zip"));
    const bytes = await readFile(zip);
    // the end of central directory: 4 files
    const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    expect(end).toBeGreaterThan(0);
    expect(bytes.readUInt16LE(end + 10)).toBe(4);
    // read it back the way an unzip program does: the central directory, then each entry, inflated and checked
    const entries = new Map<string, Buffer>();
    let at = bytes.readUInt32LE(end + 16);
    for (let i = 0; i < 4; i++) {
      expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
      const method = bytes.readUInt16LE(at + 10);
      const crc = bytes.readUInt32LE(at + 16);
      const packed = bytes.readUInt32LE(at + 20);
      const size = bytes.readUInt32LE(at + 24);
      const nameLen = bytes.readUInt16LE(at + 28);
      const local = bytes.readUInt32LE(at + 42);
      const name = bytes.subarray(at + 46, at + 46 + nameLen).toString("utf8");
      const dataAt = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const raw = bytes.subarray(dataAt, dataAt + packed);
      const data = method === 8 ? inflateRawSync(raw) : raw;
      expect(data.length).toBe(size);
      expect(crc32(data)).toBe(crc);
      entries.set(name, data);
      at += 46 + nameLen;
    }
    expect(entries.get("vn-design/SKILL.md")?.toString()).toBe("skill v1");
    expect(entries.get("vn-design/scripts/vn-design.mjs")?.toString()).toBe("// bundle");
    expect(entries.get("vn-design/notes.md")?.toString()).toBe("repeat ".repeat(300));
    expect(r.notes.join(" ")).toContain("Customize");
  });

  it("is listed by setup --list, each with its folder", async () => {
    const m = io();
    expect(await main(["setup", "--list", "--format", "json"], m)).toBe(0);
    const out = JSON.parse(m.out.join("")) as { agents: Array<{ id: string; skills_dir: string }> };
    expect(out.agents).toHaveLength(19);
    expect(out.agents.find((a) => a.id === "claude-code")?.skills_dir).toBe(path.join(home, ".claude", "skills"));
    expect(out.agents.find((a) => a.id === "claude-desktop")?.skills_dir).toContain("zip");
  });
});
