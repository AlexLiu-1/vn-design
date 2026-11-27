import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCommandArgs } from "../cli/args.js";
import { UsageError } from "../cli/errors.js";
import { type Command, registerCommand } from "../cli/main.js";
import { readJson } from "../pack/files.js";
import { platformInfo } from "../platform/index.js";
import { McpClient, textOf } from "./mcp.js";
import { type Capabilities, capabilitiesOf, diffCapabilities, latestCapabilityFile } from "./snapshot.js";

/** Write JSON; wherever the token appears in it (a server may echo it) it becomes <token>. */
async function writeJson(file: string, value: unknown, token: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`.split(token).join("<token>"));
}

/** Maintainer command: record VN's tool list, and optionally the public capability list, from a running VN MCP server. */
const snapshotTools: Command = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      out: { type: "string" },
      "capabilities-dir": { type: "string" },
      platform: { type: "string" },
      "timeout-ms": { type: "string" },
    },
    0,
  );
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the snapshot");
  const url = io.env.VN_MCP_URL;
  const token = io.env.VN_MCP_TOKEN;
  if (!url) throw new UsageError("set VN_MCP_URL to the address of VN's MCP server");
  if (!token)
    throw new UsageError("set VN_MCP_TOKEN to the server's access token (it is read from the environment only)");
  if (values.platform !== undefined && values.platform !== "windows" && values.platform !== "macos") {
    throw new UsageError("--platform must be windows or macos");
  }
  const timeout = values["timeout-ms"] === undefined ? undefined : Number(values["timeout-ms"]);
  if (timeout !== undefined && !(Number.isInteger(timeout) && timeout > 0)) {
    throw new UsageError("--timeout-ms must be a positive whole number");
  }

  const client = new McpClient(url, token, timeout);
  const out = path.resolve(io.cwd, values.out);
  const server = await client.initialize();
  const tools = await client.listTools();
  const guide = await client.callTool("get_guide");
  const workspace = textOf(await client.callTool("get_workspace"));
  await writeJson(path.join(out, "server.json"), server, token);
  await writeJson(path.join(out, "tools.json"), { tools }, token);
  await writeJson(path.join(out, "guides", "index.json"), guide, token);

  const platform =
    (values.platform as string | undefined) ??
    /\bon (windows|macos)\b/i.exec(workspace)?.[1]?.toLowerCase() ??
    platformInfo(io).os;
  const vnVersion = /\bVN (\d+(?:\.\d+)+)/.exec(workspace)?.[1] ?? "unknown";
  const result: Record<string, unknown> = { out, tools: tools.length, platform, vnVersion };
  const lines = [`wrote the snapshot of ${tools.length} tools to ${out}`];

  if (typeof values["capabilities-dir"] === "string") {
    const dir = path.resolve(io.cwd, values["capabilities-dir"]);
    const name = `${platform}-${vnVersion}.json`;
    const caps = capabilitiesOf(tools, platform, vnVersion);
    const previous = await latestCapabilityFile(dir, platform, name);
    await writeJson(path.join(dir, name), caps, token);
    result.capabilities = path.join(dir, name);
    lines.push(`wrote ${result.capabilities}`);
    if (previous) {
      const before = (await readJson(path.join(dir, previous))) as Capabilities | undefined;
      if (before?.tools) {
        const diff = diffCapabilities(before, caps);
        result.diff = { against: previous, ...diff };
        lines.push(
          `against ${previous}: ${diff.added.length} added, ${diff.removed.length} removed, ${diff.changed.length} changed`,
        );
      }
    }
  }
  return { exit: 0, result, text: lines.join("\n") };
};

registerCommand("dev snapshot-tools", snapshotTools);
