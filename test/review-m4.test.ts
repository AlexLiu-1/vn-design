import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../src/commands.js";
import { writeDraft } from "../src/analyze/draft.js";
import { MEASUREMENTS_FORMAT, type Measurements } from "../src/analyze/measurements.js";
import { main } from "../src/cli/main.js";
import { checkSkill } from "../src/guard/skills.js";
import { checkPack } from "../src/pack/check/index.js";
import { listFiles } from "../src/pack/files.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

const TOKEN = "secret-token-abcdef123456";
const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-rv-"));

const closers: (() => void)[] = [];
afterEach(() => {
  while (closers.length) (closers.pop() as () => void)();
});

type Req = { id?: number; method?: string; params?: { name?: string } };

/** A fake MCP server; `reply` may answer a request itself (status, content type, body). */
async function serve(
  reply: (b: Req) => { status?: number; type?: string; body?: string; headers?: Record<string, string> } | undefined,
): Promise<string> {
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
    });
    req.on("end", () => {
      const b = JSON.parse(raw || "{}") as Req;
      const custom = reply(b);
      if (custom) {
        res.writeHead(custom.status ?? 200, { "content-type": custom.type ?? "application/json", ...custom.headers });
        return res.end(custom.body ?? "");
      }
      const rpc = (result: unknown) => JSON.stringify({ jsonrpc: "2.0", id: b.id, result });
      const send = (body: string) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(body);
      };
      if (b.method === "initialize") return send(rpc({ serverInfo: { name: "VN" }, instructions: "hi" }));
      if (b.method === "notifications/initialized") {
        res.writeHead(202);
        return res.end();
      }
      if (b.method === "tools/list")
        return send(rpc({ tools: [{ name: "add_text", inputSchema: { properties: { a: {} } } }] }));
      const text = b.params?.name === "get_guide" ? "guide" : "VN 0.6.4.282 on windows";
      return send(rpc({ content: [{ type: "text", text }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closers.push(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
}

async function snapshot(url: string, extra: string[] = []) {
  const out = await tmp();
  const io = memoryIo({ env: { VN_MCP_URL: url, VN_MCP_TOKEN: TOKEN } });
  const code = await main(["dev", "snapshot-tools", "--out", out, ...extra], io);
  return { code, out, stdout: io.out.join(""), stderr: io.err.join("") };
}

describe("snapshot-tools: the token and the reply", () => {
  it("never writes the token into a snapshot file, even when the server echoes it", async () => {
    const rpc = (b: Req, result: unknown) => JSON.stringify({ jsonrpc: "2.0", id: b.id, result });
    const url = await serve((b) => {
      if (b.method === "initialize")
        return { body: rpc(b, { serverInfo: { name: "VN" }, instructions: `token ${TOKEN}` }) };
      if (b.method === "tools/call" && b.params?.name === "get_guide") {
        return { body: rpc(b, { content: [{ type: "text", text: `echo ${TOKEN}` }] }) };
      }
      return undefined;
    });
    const r = await snapshot(url);
    expect(r.code).toBe(0);
    for (const f of await listFiles(r.out)) {
      const text = await readFile(f.abs, "utf8");
      expect(text).not.toContain(TOKEN);
    }
    expect(await readFile(path.join(r.out, "server.json"), "utf8")).toContain("<token>");
  });

  it("takes the reply with the matching id from an event stream, not the last data line", async () => {
    const url = await serve((b) => {
      if (b.method !== "tools/list") return undefined;
      const reply = JSON.stringify({ jsonrpc: "2.0", id: b.id, result: { tools: [{ name: "add_text" }] } });
      const note = JSON.stringify({ jsonrpc: "2.0", method: "notifications/message", params: {} });
      return { type: "text/event-stream", body: `data: ${reply}\n\ndata: ${note}\n\n` };
    });
    const r = await snapshot(url);
    expect(r.code).toBe(0);
    expect(JSON.parse(await readFile(path.join(r.out, "tools.json"), "utf8")).tools).toHaveLength(1);
  });

  it("does not follow a redirect with the token", async () => {
    const seen: (string | undefined)[] = [];
    const target = http.createServer((req, res) => {
      seen.push(req.headers.authorization);
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    });
    await new Promise<void>((resolve) => target.listen(0, "127.0.0.1", resolve));
    closers.push(() => target.close());
    const targetUrl = `http://127.0.0.1:${(target.address() as AddressInfo).port}/steal`;
    const url = await serve(() => ({ status: 302, headers: { location: targetUrl } }));
    const r = await snapshot(url);
    expect(r.code).toBe(2);
    expect(seen).toEqual([]);
    expect(r.stdout + r.stderr).not.toContain(TOKEN);
  });
});

const measurements = (): Measurements => ({
  format: MEASUREMENTS_FORMAT,
  source: { file: "ref.mp4", durationSec: 8, width: 720, height: 1280, fps: 30 },
  tokens: [{ path: "aspect", value: "9:16", source: "measured", from: "video stream" }],
  unknown: [],
});

describe("analyze draft: the reference stays out of the pack", () => {
  const withSource = (source: object) =>
    makePack({
      files: {
        "tokens/tokens.json": "{}",
        "style-card.md": null,
        "unrecovered.json": '{ "items": [] }',
        "source/source.json": JSON.stringify(source),
      },
    });

  it("rewrites an absolute original_file to the file name and keeps the other fields", async () => {
    const dir = await withSource({
      original_file: `${os.tmpdir()}${path.sep}videos${path.sep}ref.mp4`,
      vn_inbox_copy: null,
      language: "zh",
      rights: "Mine, with my own note.",
    });
    await writeDraft(dir, measurements(), { force: false });
    const source = JSON.parse(await readFile(path.join(dir, "source/source.json"), "utf8"));
    expect(source).toMatchObject({ original_file: "ref.mp4", language: "zh", rights: "Mine, with my own note." });
    for (const f of await listFiles(dir)) expect(await readFile(f.abs, "utf8")).not.toContain(os.tmpdir());
  });

  it("does not repeat the reference file name in the style card", async () => {
    const dir = await withSource({});
    await writeDraft(dir, measurements(), { force: false });
    expect(await readFile(path.join(dir, "style-card.md"), "utf8")).not.toContain("ref.mp4");
  });
});

describe("pack check --public: the source record", () => {
  it("refuses an original_file that is a path", async () => {
    const dir = await makePack({
      files: { "source/source.json": JSON.stringify({ original_file: "C:/videos/ref.mp4" }) },
    });
    const r = await checkPack(dir, { public: true });
    expect(r.problems).toContainEqual({
      rule: "public.source_path",
      message: "source/source.json: original_file must be a file name, not a path",
    });
  });

  it("accepts a file name and no record", async () => {
    const named = await makePack({ files: { "source/source.json": JSON.stringify({ original_file: "ref.mp4" }) } });
    expect((await checkPack(named, { public: true })).problems.map((p) => p.rule)).not.toContain("public.source_path");
    const none = await makePack();
    expect((await checkPack(none, { public: true })).problems.map((p) => p.rule)).not.toContain("public.source_path");
  });
});

describe("skill frontmatter is valid YAML", () => {
  const skill = (description: string) =>
    [
      "---",
      "name: demo",
      `description: ${description}`,
      "vn:",
      "  kinds: [video-style]",
      "  tools: [get_job]",
      "  may_spend_credits: false",
      "  may_upload_media: false",
      "  needs: [node]",
      "---",
      "# x",
    ].join("\n");

  it("refuses an unquoted description that holds a colon and a space", () => {
    expect(checkSkill("demo", skill("Make a pack: measure it."))).toContain(
      "description: put it in quotes when it contains ': ' (YAML would read it as a mapping)",
    );
  });

  it("accepts a quoted one and a plain one", () => {
    expect(checkSkill("demo", skill('"Make a pack: measure it."'))).toEqual([]);
    expect(checkSkill("demo", skill("Make a pack and measure it."))).toEqual([]);
  });
});

describe("pack init keeps the reference path out of the record", () => {
  it("writes the file name, not the path", async () => {
    const root = await tmp();
    const video = path.join(root, "refs", "ref.mp4");
    await writeFile(path.join(root, "placeholder.txt"), "x");
    const io = memoryIo({ env: { STYLE_PACKS_ROOT: path.join(root, "packs") }, platform: "win32" });
    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.dirname(video), { recursive: true });
    await writeFile(video, "not a video");
    expect(await main(["pack", "init", "demo", "--source", video, "--no-copy"], io)).toBe(0);
    const source = JSON.parse(await readFile(path.join(root, "packs", "demo", "source", "source.json"), "utf8"));
    expect(source.original_file).toBe("ref.mp4");
  });
});
