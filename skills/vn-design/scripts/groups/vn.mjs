import {
  checkPlatformFlag,
  compareVersions,
  readWorkspaceLine
} from "../chunks/chunk-RCITEZEV.mjs";
import "../chunks/chunk-3KI3ZWQ5.mjs";
import {
  readJson,
  writeFileEnsured
} from "../chunks/chunk-DYUKX4XQ.mjs";
import {
  platformInfo
} from "../chunks/chunk-7AK6HYRQ.mjs";
import {
  parseCommandArgs
} from "../chunks/chunk-TANB5NLP.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/chunk-5XCWF63A.mjs";

// src/vn/commands.ts
import path from "node:path";

// src/vn/mcp.ts
var McpError = class extends UsageError {
  name = "McpError";
};
function textOf(result) {
  const content = result?.content;
  if (!Array.isArray(content)) return "";
  return content.filter((b) => typeof b?.text === "string").map((b) => b.text).join("\n");
}
var McpClient = class {
  constructor(url, token, timeoutMs = 3e4) {
    this.url = url;
    this.token = token;
    this.timeoutMs = timeoutMs;
  }
  url;
  token;
  timeoutMs;
  session;
  nextId = 1;
  /** Text that is safe to show: the token is replaced wherever it appears. */
  redact(text) {
    return text.split(this.token).join("<token>");
  }
  async post(body, wantAnswer, id) {
    let res;
    try {
      res = await fetch(this.url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...this.session ? { "mcp-session-id": this.session } : {}
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
        // A redirect would send the token to another address: refuse it.
        redirect: "error"
      });
    } catch (e) {
      const name = e.name;
      if (name === "TimeoutError" || name === "AbortError") {
        throw new McpError(`the server did not answer within ${this.timeoutMs} ms`);
      }
      const code = e.cause?.code ?? "no connection";
      throw new McpError(this.redact(`cannot reach the server (${code})`));
    }
    const session = res.headers.get("mcp-session-id");
    if (session) this.session = session;
    let text;
    try {
      text = await res.text();
    } catch {
      throw new McpError(`the server did not answer within ${this.timeoutMs} ms`);
    }
    if (!res.ok) {
      throw new McpError(this.redact(`the server answered HTTP ${res.status}: ${text.trim().slice(0, 200)}`));
    }
    if (!wantAnswer || text.trim() === "") return void 0;
    return this.parse(text, res.headers.get("content-type") ?? "", id);
  }
  /** The reply to request `id`: the JSON body, or the event of a stream (or batch) that carries that id. */
  parse(text, contentType, id) {
    const messages = [];
    try {
      if (contentType.includes("text/event-stream")) {
        for (const line of text.split(/\r?\n/)) {
          if (line.startsWith("data:") && line.slice(5).trim() !== "") messages.push(JSON.parse(line.slice(5)));
        }
      } else {
        const body = JSON.parse(text);
        messages.push(...Array.isArray(body) ? body : [body]);
      }
    } catch {
      throw new McpError("the server answered something that is not JSON");
    }
    if (id === void 0) return messages[0];
    const reply = messages.find((m) => m?.id === id);
    if (reply === void 0) throw new McpError(`the server sent no reply to request ${id}`);
    return reply;
  }
  async request(method, params) {
    const id = this.nextId++;
    const reply = await this.post({ jsonrpc: "2.0", id, method, ...params ? { params } : {} }, true, id);
    if (reply?.error)
      throw new McpError(this.redact(`the server refused ${method}: ${reply.error.message ?? "no reason"}`));
    return reply?.result;
  }
  /** Start a session; the result holds the server info and its instructions. */
  async initialize() {
    const result = await this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "vn-design-snapshot", version: "0" }
    });
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" }, false);
    return result;
  }
  async listTools() {
    const result = await this.request("tools/list");
    return result?.tools ?? [];
  }
  async callTool(name, args = {}) {
    return this.request("tools/call", { name, arguments: args });
  }
};

// src/vn/snapshot.ts
import { readdir } from "node:fs/promises";
function capabilitiesOf(tools, platform, vnVersion) {
  return {
    platform,
    vnVersion,
    tools: tools.map((t) => {
      const params = Object.keys(t.inputSchema?.properties ?? {}).sort();
      return {
        name: t.name,
        params,
        revision: params.includes("expectedRevision"),
        maxCredits: params.includes("maxCredits")
      };
    }).sort((a, b) => a.name.localeCompare(b.name))
  };
}
function diffCapabilities(before, after) {
  const was = new Map(before.tools.map((t) => [t.name, t.params]));
  const now = new Map(after.tools.map((t) => [t.name, t.params]));
  const changed = [];
  for (const [tool, params] of now) {
    const old = was.get(tool);
    if (!old) continue;
    const addedParams = params.filter((p) => !old.includes(p));
    const removedParams = old.filter((p) => !params.includes(p));
    if (addedParams.length || removedParams.length) changed.push({ tool, addedParams, removedParams });
  }
  return {
    added: [...now.keys()].filter((n) => !was.has(n)).sort(),
    removed: [...was.keys()].filter((n) => !now.has(n)).sort(),
    changed
  };
}
async function latestCapabilityFile(dir, platform, exclude) {
  const names = (await readdir(dir).catch(() => [])).filter(
    (n) => n.startsWith(`${platform}-`) && n.endsWith(".json") && n !== exclude
  );
  const version = (n) => n.slice(platform.length + 1, -".json".length);
  names.sort((a, b) => compareVersions(version(b), version(a)));
  return names[0] ?? null;
}

// src/vn/commands.ts
async function writeJson(file, value, token) {
  await writeFileEnsured(file, `${JSON.stringify(value, null, 2)}
`.split(token).join("<token>"));
}
var snapshotTools = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      out: { type: "string" },
      "capabilities-dir": { type: "string" },
      platform: { type: "string" },
      "timeout-ms": { type: "string" }
    },
    0
  );
  if (typeof values.out !== "string") throw new UsageError("give --out <folder> for the snapshot");
  const url = io.env.VN_MCP_URL;
  const token = io.env.VN_MCP_TOKEN;
  if (!url) throw new UsageError("set VN_MCP_URL to the address of VN's MCP server");
  if (!token)
    throw new UsageError("set VN_MCP_TOKEN to the server's access token (it is read from the environment only)");
  const platformFlag = checkPlatformFlag(typeof values.platform === "string" ? values.platform : void 0);
  const timeout = values["timeout-ms"] === void 0 ? void 0 : Number(values["timeout-ms"]);
  if (timeout !== void 0 && !(Number.isInteger(timeout) && timeout > 0)) {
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
  const line = readWorkspaceLine(workspace);
  const platform = platformFlag ?? line.platform ?? platformInfo(io).os;
  const vnVersion = line.version ?? "unknown";
  const result = { out, tools: tools.length, platform, vnVersion };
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
      const before = await readJson(path.join(dir, previous));
      if (before?.tools) {
        const diff = diffCapabilities(before, caps);
        result.diff = { against: previous, ...diff };
        lines.push(
          `against ${previous}: ${diff.added.length} added, ${diff.removed.length} removed, ${diff.changed.length} changed`
        );
      }
    }
  }
  return { exit: 0, result, text: lines.join("\n") };
};
registerCommand("dev snapshot-tools", snapshotTools);
