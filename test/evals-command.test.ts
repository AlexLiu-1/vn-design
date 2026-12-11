import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { memoryIo } from "./helpers/io.js";

const at = (min: number) => new Date(Date.UTC(2026, 10, 27, 10, min)).toISOString();
const usage = { input_tokens: 3, cache_creation_input_tokens: 100, cache_read_input_tokens: 5000, output_tokens: 40 };
const lines = [
  { type: "user", timestamp: at(0), message: { role: "user", content: "make the video" } },
  {
    type: "assistant",
    timestamp: at(1),
    isSidechain: false,
    message: {
      id: "m1",
      usage,
      content: [
        { type: "tool_use", id: "t1", name: "mcp__VN__create_project", input: {} },
        { type: "tool_use", id: "t2", name: "mcp__VN__add_overlay", input: {} },
      ],
    },
  },
  {
    type: "user",
    timestamp: at(2),
    message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t2", is_error: true }] },
  },
  { type: "user", timestamp: at(3), message: { role: "user", content: "go on" } },
  { type: "user", timestamp: at(4), message: { role: "user", content: "looks good" } },
];

async function session(): Promise<{ dir: string; file: string }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-eval-"));
  const file = path.join(dir, "session.jsonl");
  await writeFile(file, lines.map((l) => JSON.stringify(l)).join("\n"));
  return { dir, file };
}

const flags = ["--pack", "city-grid-beat", "--pack-version", "0.2", "--vn-version", "0.6.4.282", "--status", "done"];

describe("dev eval-report", () => {
  it("prints the stats of a session file", async () => {
    const { file } = await session();
    const io = memoryIo();
    expect(await main(["dev", "eval-report", file], io)).toBe(0);
    const { stats } = JSON.parse(io.out.join(""));
    expect(stats).toMatchObject({ vnCalls: 2, vnErrors: 1, userMessages: 3, minutes: 4 });
    expect(stats.tokens.output).toBe(40);
  });

  it("writes a record that metrics add accepts", async () => {
    const { dir, file } = await session();
    const record = path.join(dir, "run.json");
    const io = memoryIo();
    const args = ["dev", "eval-report", file, "--record", record, "--with-vn-design", "false", ...flags];
    expect(await main([...args, "--passed", "C1,C2", "--failed", "C3"], io)).toBe(0);
    const r = JSON.parse(await readFile(record, "utf8"));
    expect(r).toMatchObject({
      pack: "city-grid-beat",
      packVersion: "0.2",
      kind: "video-style",
      vnVersion: "0.6.4.282",
      steps: 2,
      tokens: 3 + 100 + 40,
      minutes: 4,
      withVnDesign: false,
      status: "done",
      checklist: { passed: ["C1", "C2"], failed: ["C3"] },
      time: at(4),
    });
    const out = path.join(dir, "metrics.jsonl");
    expect(await main(["metrics", "add", record, "--file", out], memoryIo())).toBe(0);
    expect((await readFile(out, "utf8")).trim().split("\n")).toHaveLength(1);
  });

  it("does not count the task message as an intervention", async () => {
    const { dir, file } = await session();
    const record = path.join(dir, "run.json");
    await main(["dev", "eval-report", file, "--record", record, "--with-vn-design", "true", ...flags], memoryIo());
    expect(JSON.parse(await readFile(record, "utf8")).interventions).toBe(2);
  });

  it("needs the record flags together", async () => {
    const { dir, file } = await session();
    const io = memoryIo();
    expect(await main(["dev", "eval-report", file, "--record", path.join(dir, "r.json")], io)).toBe(2);
    expect(io.err.join("")).toContain("--pack");
  });

  it("reads the sub-agent files next to the session file", async () => {
    const { dir, file } = await session();
    const sub = path.join(dir, "session", "subagents");
    await mkdir(sub, { recursive: true });
    const subLine = {
      type: "assistant",
      timestamp: at(2),
      isSidechain: true,
      message: { id: "s1", usage, content: [{ type: "tool_use", id: "x1", name: "mcp__VN__add_text", input: {} }] },
    };
    await writeFile(path.join(sub, "agent-1.jsonl"), JSON.stringify(subLine));
    const record = path.join(dir, "run.json");
    const io = memoryIo();
    expect(await main(["dev", "eval-report", file, "--record", record, "--with-vn-design", "true", ...flags], io)).toBe(
      0,
    );
    const r = JSON.parse(await readFile(record, "utf8"));
    expect(r.steps).toBe(3);
    expect(r.tokens).toBe(2 * (3 + 100 + 40));
  });

  it("refuses to write a record when the session or window has no assistant messages", async () => {
    const { dir, file } = await session();
    const io = memoryIo();
    const args = [
      "dev",
      "eval-report",
      file,
      "--since",
      "2030-01-01T00:00:00Z",
      "--record",
      path.join(dir, "r.json"),
      "--with-vn-design",
      "true",
      ...flags,
    ];
    expect(await main(args, io)).toBe(2);
    expect(io.err.join("")).toContain("no assistant messages");
  });

  it("rejects a bad idle gap and a bad time", async () => {
    const { file } = await session();
    const a = memoryIo();
    expect(await main(["dev", "eval-report", file, "--idle-gap-minutes", "x"], a)).toBe(2);
    expect(a.err.join("")).toContain("--idle-gap-minutes must be a positive number");
    const b = memoryIo();
    expect(await main(["dev", "eval-report", file, "--since", "yesterday"], b)).toBe(2);
  });

  it("does not overwrite an existing record unless forced", async () => {
    const { dir, file } = await session();
    const record = path.join(dir, "run.json");
    const args = ["dev", "eval-report", file, "--record", record, "--with-vn-design", "true", ...flags];
    expect(await main(args, memoryIo())).toBe(0);
    const io = memoryIo();
    expect(await main(args, io)).toBe(2);
    expect(io.err.join("")).toContain("already exists");
    expect(await main([...args, "--force"], memoryIo())).toBe(0);
  });

  it("a missing session file exits 2", async () => {
    const io = memoryIo();
    expect(await main(["dev", "eval-report", path.join(os.tmpdir(), "vnd-none.jsonl")], io)).toBe(2);
    expect(io.err.join("")).toContain("session file not found");
  });

  it("rejects a non-boolean --with-vn-design", async () => {
    const { dir, file } = await session();
    const io = memoryIo();
    const args = [
      "dev",
      "eval-report",
      file,
      "--record",
      path.join(dir, "r.json"),
      "--with-vn-design",
      "maybe",
      ...flags,
    ];
    expect(await main(args, io)).toBe(2);
    expect(io.err.join("")).toContain("--with-vn-design must be true or false");
  });
});
