import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { commandModules, registeredCommands } from "../src/cli/main.js";
import { bundleToTemp } from "./helpers/bundle.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = promisify(execFile);

/** The modules a file imports, as `./x/commands.js`-style paths. */
const modulesOf = async (file: string): Promise<string[]> =>
  [...(await readFile(path.join(root, "src", file), "utf8")).matchAll(/["'](\.\/[\w-]+\/\w+\.js)["']/g)]
    .map((m) => m[1] as string)
    .sort();

describe("the command modules loaded on demand", () => {
  it("have an entry for every registered command", () => {
    for (const command of registeredCommands())
      expect(commandModules(command.split(" ")).length, command).toBeGreaterThan(0);
  });

  it("list the modules that src/commands.ts lists, and no others", async () => {
    const lazy = [...new Set(await modulesOf("command-groups.ts"))];
    expect(lazy).toEqual([...new Set(await modulesOf("commands.ts"))]);
  });

  it("let the split bundle find every command from its own files", async () => {
    const bundle = await bundleToTemp();
    try {
      expect((await readdir(path.join(bundle.dir, "chunks"))).length).toBeGreaterThan(5);
      await Promise.all(
        registeredCommands().map(async (command) => {
          // a command with no arguments may fail, but never as an unknown command
          const r = await run(process.execPath, [path.join(bundle.dir, "vn-design.mjs"), ...command.split(" ")]).then(
            (ok) => `${ok.stdout}${ok.stderr}`,
            (e: { stdout?: string; stderr?: string }) => `${e.stdout ?? ""}${e.stderr ?? ""}`,
          );
          expect(r, command).not.toContain("unknown command");
        }),
      );
    } finally {
      await bundle.remove();
    }
  }, 120_000);
});
