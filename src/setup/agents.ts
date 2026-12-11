import path from "node:path";
import type { Io } from "../cli/io.js";

/**
 * The coding agents setup can install the skill for, with the folder each one reads user-level skills from (a skill is a
 * folder with a SKILL.md). The folders come from each agent's own documentation (read on 2026-12-02); `confirmed` says
 * whether the path is stated there for this agent (`inferred`: only the Windows form, or only a search extract, was found).
 */
export interface AgentInfo {
  id: string;
  name: string;
  /** The skills folder, or null when the agent reads no skills from disk (see `zip`). */
  skillsDir(io: Pick<Io, "env" | "home" | "platform">): string | null;
  /** The agent takes skills as an uploaded zip, not from a folder. */
  zip?: boolean;
  confirmed: "confirmed" | "inferred";
  /** What to know about it. */
  note?: string;
}

const home = (io: Pick<Io, "home">, ...parts: string[]) => path.join(io.home, ...parts);
/** A folder that an environment variable moves, with a default. */
const moved = (io: Pick<Io, "env">, variable: string, fallback: string) => io.env[variable] || fallback;

/** The open folder several agents read: ~/.agents/skills. */
const agentsDir = (io: Pick<Io, "home">) => home(io, ".agents", "skills");

export const AGENT_LIST: AgentInfo[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    skillsDir: (io) => home(io, ".claude", "skills"),
    confirmed: "confirmed",
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    skillsDir: () => null,
    zip: true,
    confirmed: "confirmed",
    note: "Claude Desktop takes a skill as an uploaded zip (Customize, Skills): setup writes vn-design.zip for you to upload.",
  },
  { id: "codex", name: "Codex CLI", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "reasonix",
    name: "DeepSeek Reasonix",
    skillsDir: (io) =>
      io.platform === "win32"
        ? path.join(
            moved(io, "REASONIX_HOME", path.join(io.env.APPDATA || home(io, "AppData", "Roaming"), "reasonix")),
            "skills",
          )
        : path.join(moved(io, "REASONIX_HOME", home(io, ".reasonix")), "skills"),
    confirmed: "confirmed",
  },
  {
    id: "deepseek-harness",
    name: "DeepSeek Harness",
    skillsDir: (io) => path.join(moved(io, "DSH_HOME", home(io, ".dsh")), "skills"),
    confirmed: "confirmed",
  },
  {
    id: "raven",
    name: "Raven",
    skillsDir: (io) => path.join(moved(io, "RAVEN_HOME", home(io, ".raven")), "workspace", "skills"),
    confirmed: "inferred",
    note: "The default home of Raven on Windows was not found in its documentation: set RAVEN_HOME if yours is elsewhere.",
  },
  {
    id: "cursor",
    name: "Cursor",
    skillsDir: (io) => home(io, ".cursor", "skills"),
    confirmed: "inferred",
    note: "Cursor's own documentation could not be read; check Customize, Skills in the app.",
  },
  {
    id: "vscode-copilot",
    name: "VS Code + GitHub Copilot",
    skillsDir: (io) => home(io, ".copilot", "skills"),
    confirmed: "confirmed",
  },
  {
    id: "copilot-cli",
    name: "GitHub Copilot CLI",
    skillsDir: (io) => home(io, ".copilot", "skills"),
    confirmed: "confirmed",
  },
  {
    id: "opencode",
    name: "OpenCode",
    skillsDir: (io) => home(io, ".config", "opencode", "skills"),
    confirmed: "confirmed",
  },
  { id: "openclaw", name: "OpenClaw", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "antigravity",
    name: "Antigravity",
    skillsDir: (io) => home(io, ".gemini", "config", "skills"),
    confirmed: "confirmed",
  },
  { id: "cline", name: "Cline", skillsDir: (io) => home(io, ".cline", "skills"), confirmed: "confirmed" },
  {
    id: "trae",
    name: "Trae",
    skillsDir: (io) => home(io, ".trae", "skills"),
    confirmed: "inferred",
    note: "Trae's documentation names the project folder, not the global one: look in the Global tab of its Skills panel.",
  },
  { id: "kimi", name: "Kimi CLI", skillsDir: (io) => home(io, ".kimi", "skills"), confirmed: "confirmed" },
  { id: "kiro", name: "Kiro", skillsDir: (io) => home(io, ".kiro", "skills"), confirmed: "confirmed" },
  { id: "pi", name: "Pi Agent", skillsDir: agentsDir, confirmed: "confirmed" },
  {
    id: "vibe",
    name: "Mistral Vibe CLI",
    skillsDir: (io) => path.join(moved(io, "VIBE_HOME", home(io, ".vibe")), "skills"),
    confirmed: "confirmed",
  },
  {
    id: "hermes",
    name: "Hermes Agent",
    skillsDir: (io) =>
      path.join(
        moved(
          io,
          "HERMES_HOME",
          io.platform === "win32"
            ? path.join(io.env.LOCALAPPDATA || home(io, "AppData", "Local"), "hermes")
            : home(io, ".hermes"),
        ),
        "skills",
      ),
    confirmed: "confirmed",
  },
];

export const AGENT_IDS = AGENT_LIST.map((a) => a.id);

/** Common short names people type for an agent. */
const ALIASES: Record<string, string> = {
  claude: "claude-code",
  "codex-cli": "codex",
  copilot: "copilot-cli",
  "vs-code": "vscode-copilot",
  vscode: "vscode-copilot",
  "kimi-cli": "kimi",
  "mistral-vibe": "vibe",
  "pi-agent": "pi",
};

/** The agents named in a comma list, or all of them for "all"; an unknown name is undefined in the second part. */
export function pickAgents(list: string): { agents: AgentInfo[]; unknown: string[] } {
  if (list.trim() === "all") return { agents: AGENT_LIST, unknown: [] };
  const names = list
    .split(",")
    .map((n) => n.trim().toLowerCase())
    .filter(Boolean);
  const agents: AgentInfo[] = [];
  const unknown: string[] = [];
  for (const n of names) {
    const found = AGENT_LIST.find((a) => a.id === (ALIASES[n] ?? n));
    if (!found) unknown.push(n);
    else if (!agents.includes(found)) agents.push(found);
  }
  return { agents, unknown };
}
