import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { listFiles } from "../src/pack/files.js";
import { capabilitiesOf, diffCapabilities } from "../src/vn/snapshot.js";
import { memoryIo } from "./helpers/io.js";

const TOKEN = "secret-token-1234567890";
const TOOLS = [
  {
    name: "add_text",
    description: "Adds a title. A long description that must not reach the capability list.",
    inputSchema: { properties: { projectId: {}, atSec: {}, expectedRevision: {} }, required: ["projectId"] },
  },
  { name: "set_transition", inputSchema: { properties: { itemId: {}, type: {}, maxCredits: {} } } },
  { name: "get_workspace", inputSchema: { properties: {} } },
];

type Body = { id?: number; method?: string; params?: { name?: string } };
type Reply = { status?: number; json?: unknown; raw?: string } | "hang";

const closers: (() => void)[] = [];
afterEach(() => {
  while (closers.length) (closers.pop() as () => void)();
});

/** A fake MCP server over HTTP; `override` can replace any answer. */
async function serve(override: (b: Body) => Reply | undefined = () => undefined): Promise<string> {
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
    });
    req.on("end", () => {
      const send = (status: number, body?: unknown, headers: Record<string, string> = {}) => {
        res.writeHead(status, { "content-type": "application/json", ...headers });
        res.end(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body));
      };
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: "unauthorized" });
      const body = JSON.parse(raw || "{}") as Body;
      const custom = override(body);
      if (custom === "hang") return;
      if (custom) return send(custom.status ?? 200, custom.raw ?? custom.json);
      const rpc = (result: unknown) => ({ jsonrpc: "2.0", id: body.id, result });
      const text = (t: string) => rpc({ content: [{ type: "text", text: t }] });
      switch (body.method) {
        case "initialize":
          return send(
            200,
            rpc({
              protocolVersion: "2025-06-18",
              serverInfo: { name: "VN", version: "x" },
              capabilities: {},
              instructions: "hi",
            }),
            { "mcp-session-id": "s1" },
          );
        case "notifications/initialized":
          return send(202);
        case "tools/list":
          return send(200, rpc({ tools: TOOLS }));
        case "tools/call":
          if (body.params?.name === "get_guide") return send(200, text("guide index"));
          return send(200, text("VN 0.6.4.282 on windows, file access unrestricted."));
        default:
          return send(404, { error: "no such method" });
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closers.push(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
}

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-snap-"));
async function snapshot(url: string | undefined, token: string | undefined, extra: string[] = []) {
  const out = await tmp();
  const env: Record<string, string> = {};
  if (url) env.VN_MCP_URL = url;
  if (token) env.VN_MCP_TOKEN = token;
  const io = memoryIo({ env });
  const code = await main(["dev", "snapshot-tools", "--out", out, ...extra], io);
  return { code, out, stdout: io.out.join(""), stderr: io.err.join("") };
}

describe("capabilitiesOf and diffCapabilities", () => {
  it("keeps parameter names only", () => {
    const c = capabilitiesOf(TOOLS, "windows", "0.6.4.282");
    expect(c.tools).toEqual([
      { name: "add_text", params: ["atSec", "expectedRevision", "projectId"], revision: true, maxCredits: false },
      { name: "get_workspace", params: [], revision: false, maxCredits: false },
      { name: "set_transition", params: ["itemId", "maxCredits", "type"], revision: false, maxCredits: true },
    ]);
    expect(JSON.stringify(c)).not.toContain("long description");
  });

  it("reports added, removed and changed tools", () => {
    const before = capabilitiesOf(TOOLS, "windows", "1");
    const after = capabilitiesOf(
      [
        { name: "add_text", inputSchema: { properties: { projectId: {}, atSec: {}, fontSize: {} } } },
        { name: "get_workspace", inputSchema: { properties: {} } },
        { name: "undo", inputSchema: { properties: {} } },
      ],
      "windows",
      "2",
    );
    expect(diffCapabilities(before, after)).toEqual({
      added: ["undo"],
      removed: ["set_transition"],
      changed: [{ tool: "add_text", addedParams: ["fontSize"], removedParams: ["expectedRevision"] }],
    });
  });
});

describe("dev snapshot-tools", () => {
  it("writes the snapshot files from a server", async () => {
    const r = await snapshot(await serve(), TOKEN);
    expect(r.code).toBe(0);
    expect(JSON.parse(await readFile(path.join(r.out, "server.json"), "utf8")).serverInfo.name).toBe("VN");
    expect(JSON.parse(await readFile(path.join(r.out, "tools.json"), "utf8")).tools).toHaveLength(3);
    expect(await readFile(path.join(r.out, "guides", "index.json"), "utf8")).toContain("guide index");
  });

  it("needs the URL and the token in the environment", async () => {
    const noUrl = await snapshot(undefined, TOKEN);
    expect(noUrl.code).toBe(2);
    expect(noUrl.stderr).toContain("VN_MCP_URL");
    const noToken = await snapshot("http://127.0.0.1:1/mcp", undefined);
    expect(noToken.code).toBe(2);
    expect(noToken.stderr).toContain("VN_MCP_TOKEN");
  });

  it("never prints the token", async () => {
    const wrong = await snapshot(await serve(), "wrong-token-abcdef");
    expect(wrong.code).toBe(2);
    const echo = await snapshot(await serve(() => ({ status: 500, raw: `internal error for ${TOKEN}` })), TOKEN);
    expect(echo.code).toBe(2);
    for (const r of [wrong, echo]) {
      expect(r.stdout + r.stderr).not.toContain(TOKEN);
      expect(r.stdout + r.stderr).not.toContain("wrong-token-abcdef");
    }
    expect(echo.stderr).toContain("<token>");
  });

  it("does not write the token to any file", async () => {
    const caps = await tmp();
    const r = await snapshot(await serve(), TOKEN, ["--capabilities-dir", caps]);
    for (const dir of [r.out, caps]) {
      for (const f of await listFiles(dir)) expect(await readFile(f.abs, "utf8")).not.toContain(TOKEN);
    }
  });

  it("writes capabilities only when asked", async () => {
    const without = await snapshot(await serve(), TOKEN);
    expect((await listFiles(without.out)).map((f) => f.rel).sort()).toEqual([
      "guides/index.json",
      "server.json",
      "tools.json",
    ]);
    const caps = await tmp();
    const r = await snapshot(await serve(), TOKEN, ["--capabilities-dir", caps]);
    expect(r.code).toBe(0);
    const written = JSON.parse(await readFile(path.join(caps, "windows-0.6.4.282.json"), "utf8"));
    expect(written).toMatchObject({ platform: "windows", vnVersion: "0.6.4.282" });
    expect(written.tools).toHaveLength(3);
  });

  it("compares with the latest earlier file of the same platform", async () => {
    const caps = await tmp();
    await mkdir(caps, { recursive: true });
    const old = capabilitiesOf(
      [
        { name: "add_text", inputSchema: { properties: { projectId: {} } } },
        { name: "gone", inputSchema: {} },
      ],
      "windows",
      "0.6.3",
    );
    await writeFile(path.join(caps, "windows-0.6.3.json"), JSON.stringify(old));
    await writeFile(path.join(caps, "macos-9.9.9.json"), JSON.stringify(old));
    const r = await snapshot(await serve(), TOKEN, ["--capabilities-dir", caps]);
    const diff = JSON.parse(r.stdout).diff;
    expect(diff.against).toBe("windows-0.6.3.json");
    expect(diff.added).toEqual(["get_workspace", "set_transition"]);
    expect(diff.removed).toEqual(["gone"]);
    expect(diff.changed).toEqual([{ tool: "add_text", addedParams: ["atSec", "expectedRevision"], removedParams: [] }]);
  });

  it("a server that does not answer exits 2 within the timeout", async () => {
    const r = await snapshot(await serve(() => "hang"), TOKEN, ["--timeout-ms", "300"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("did not answer");
  });

  it("a server that is not there exits 2", async () => {
    const r = await snapshot("http://127.0.0.1:1/mcp", TOKEN, ["--timeout-ms", "500"]);
    expect(r.code).toBe(2);
    expect(r.stderr).not.toContain(TOKEN);
  });
});
