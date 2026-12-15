import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { registeredCommands } from "../src/cli/main.js";
import { COMMAND_MODULES } from "../src/command-groups.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("the command modules loaded on demand", () => {
  it("name every first word a command is registered under, and only those", () => {
    const words = new Set(registeredCommands().map((p) => p.split(" ")[0]));
    expect(Object.keys(COMMAND_MODULES).sort()).toEqual([...words].sort());
  });

  it("let the split bundle find every command from its own chunks", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-split-"));
    try {
      execFileSync(process.execPath, [path.join(root, "scripts", "bundle.mjs"), dir], { cwd: root });
      expect((await readdir(path.join(dir, "chunks"))).length).toBeGreaterThan(5);
      for (const command of registeredCommands()) {
        // a command with no arguments may fail, but never as an unknown command
        let text = "";
        try {
          text = execFileSync(process.execPath, [path.join(dir, "vn-design.mjs"), ...command.split(" ")], {
            encoding: "utf8",
            stdio: "pipe",
          });
        } catch (e) {
          const err = e as { stdout?: string; stderr?: string };
          text = `${err.stdout ?? ""}${err.stderr ?? ""}`;
        }
        expect(text, command).not.toContain("unknown command");
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
