import { describe, expect, it } from "vitest";
import { readTranscript } from "../src/evals/transcript.js";

const at = (min: number) => new Date(Date.UTC(2026, 10, 27, 10, min)).toISOString();
const text = (...objs: unknown[]) => objs.map((o) => JSON.stringify(o)).join("\n");
const usage = (output: number, input = 1, cacheCreation = 0, cacheRead = 0) => ({
  input_tokens: input,
  cache_creation_input_tokens: cacheCreation,
  cache_read_input_tokens: cacheRead,
  output_tokens: output,
});
const tool = (id: string, name: string) => ({ type: "tool_use", id, name, input: {} });
const assistant = (id: string, content: unknown[], opts: { min?: number; side?: boolean; usage?: unknown } = {}) => ({
  type: "assistant",
  timestamp: at(opts.min ?? 0),
  isSidechain: opts.side ?? false,
  message: { id, usage: opts.usage ?? usage(10), content },
});
const user = (content: unknown, min = 0) => ({
  type: "user",
  timestamp: at(min),
  message: { role: "user", content },
});
const result = (id: string, isError = false) => ({
  type: "tool_result",
  tool_use_id: id,
  is_error: isError,
  content: "x",
});

describe("readTranscript", () => {
  it("counts the usage of a message once", () => {
    const t = text(
      assistant("m1", [], { usage: usage(5, 1, 100, 1000) }),
      assistant("m1", [], { usage: usage(8, 1, 100, 1000) }),
      assistant("m1", [], { usage: usage(30, 1, 100, 1000) }),
    );
    const s = readTranscript(t);
    expect(s.assistantMessages).toBe(1);
    expect(s.tokens).toEqual({ input: 1, cacheCreation: 100, cacheRead: 1000, output: 30 });
  });

  it("counts VN calls by tool", () => {
    const t = text(
      assistant("m1", [tool("t1", "mcp__VN__add_overlay"), tool("t2", "mcp__VN__add_overlay")]),
      assistant("m2", [tool("t3", "mcp__VN__preview_frames"), tool("t4", "mcp__ccd_turn__update_plan")]),
    );
    const s = readTranscript(t);
    expect(s.vnCalls).toBe(3);
    expect(s.vnCallsByTool).toEqual({ add_overlay: 2, preview_frames: 1 });
  });

  it("counts a repeated tool call once", () => {
    const t = text(
      assistant("m1", [tool("t1", "mcp__VN__add_text")]),
      assistant("m1", [tool("t1", "mcp__VN__add_text")]),
    );
    expect(readTranscript(t).vnCalls).toBe(1);
  });

  it("counts failed VN calls", () => {
    const t = text(
      assistant("m1", [tool("t1", "mcp__VN__add_overlay"), tool("t2", "Bash")]),
      user([result("t1", true), result("t2", true)]),
    );
    expect(readTranscript(t).vnErrors).toBe(1);
  });

  it("reports sidechain calls apart", () => {
    const t = text(
      assistant("m1", [tool("t1", "mcp__VN__add_text")]),
      assistant("m2", [tool("t2", "mcp__VN__add_text")], { side: true }),
    );
    const s = readTranscript(t);
    expect(s.vnCalls).toBe(1);
    expect(s.sidechainVnCalls).toBe(1);
  });

  it("counts only what the user typed", () => {
    const t = text(
      user("make a video"),
      user([{ type: "tool_result", tool_use_id: "t1", content: "x" }]),
      user([{ type: "text", text: "go on" }]),
    );
    expect(readTranscript(t).userMessages).toBe(2);
  });

  it("skips damaged lines and counts them", () => {
    const good = JSON.stringify(assistant("m1", [tool("t1", "mcp__VN__add_text")]));
    const raw = `${String.fromCharCode(0xfeff)}${good}\r\n\r\n{"type": "assis\r\nnot json\r\n${good.replace('"m1"', '"m2"')}\r\n`;
    const s = readTranscript(raw);
    expect(s.skippedLines).toBe(2);
    expect(s.assistantMessages).toBe(2);
  });

  it("leaves long idle gaps out of the minutes", () => {
    const t = text(user("a", 0), user("b", 1), user("c", 2), user("d", 62), user("e", 63));
    expect(readTranscript(t, { idleGapMinutes: 5 }).minutes).toBe(3);
    expect(readTranscript(t).minutes).toBe(3);
  });

  it("limits to a time window", () => {
    const t = text(
      assistant("m1", [tool("t1", "mcp__VN__add_text")], { min: 0 }),
      assistant("m2", [tool("t2", "mcp__VN__add_text")], { min: 10 }),
      assistant("m3", [tool("t3", "mcp__VN__add_text")], { min: 20 }),
    );
    const s = readTranscript(t, { since: at(5), until: at(15) });
    expect(s.vnCalls).toBe(1);
    expect(s.firstAt).toBe(at(10));
  });

  it("an empty transcript gives zeros and null times", () => {
    const s = readTranscript("");
    expect(s).toMatchObject({ assistantMessages: 0, vnCalls: 0, minutes: 0, firstAt: null, lastAt: null });
    expect(s.tokens).toEqual({ input: 0, cacheCreation: 0, cacheRead: 0, output: 0 });
  });
});

describe("readTranscript: what counts as typed", () => {
  it("leaves out notes the system wrote into user lines", () => {
    const human = { kind: "human" };
    const t = text(
      { ...user("make the video", 0), origin: human },
      { ...user("This session is being continued from a previous conversation", 1), isCompactSummary: true },
      { ...user("<command-name>/model</command-name>", 2) },
      { ...user("<system-reminder>note</system-reminder>", 3), origin: human },
      { ...user("<task-notification>done</task-notification>", 4), origin: { kind: "task-notification" } },
      { ...user("Base directory for this skill", 5), isMeta: true },
      { ...user("a sub-agent prompt", 6), isSidechain: true },
      { ...user("go on", 7), origin: human },
    );
    expect(readTranscript(t).userMessages).toBe(2);
  });
});

describe("readTranscript: sub-agents", () => {
  it("counts sub-agent files apart, with their tokens", () => {
    const main = text(assistant("m1", [tool("t1", "mcp__VN__add_text")], { usage: usage(10) }));
    const sub = text(assistant("m1", [tool("t9", "mcp__VN__add_overlay")], { usage: usage(7), min: 5 }));
    const s = readTranscript(main, { subagentTexts: [sub] });
    expect(s.vnCalls).toBe(1);
    expect(s.sidechainVnCalls).toBe(1);
    expect(s.tokens.output).toBe(10);
    expect(s.sidechainTokens.output).toBe(7);
    expect(s.assistantMessages).toBe(1);
    // the sub-agent's later time does not stretch the main conversation
    expect(s.lastAt).toBe(at(0));
  });

  it("keeps sidechain lines inside the main file apart too", () => {
    const t = text(assistant("m1", [], { usage: usage(10) }), assistant("m2", [], { usage: usage(7), side: true }));
    const s = readTranscript(t);
    expect(s.tokens.output).toBe(10);
    expect(s.sidechainTokens.output).toBe(7);
  });
});

describe("readTranscript: time window", () => {
  const t = text(assistant("m1", [tool("t1", "mcp__VN__add_text")], { min: 10 }));
  const exact = new Date(Date.UTC(2026, 10, 27, 10, 10)).toISOString().replace(".000Z", "Z");

  it("compares times, not text", () => {
    expect(readTranscript(t, { since: "2026-11-27T18:05:00+08:00" }).vnCalls).toBe(1);
    expect(readTranscript(t, { since: exact }).vnCalls).toBe(1);
    expect(readTranscript(t, { until: exact }).vnCalls).toBe(1);
    expect(readTranscript(t, { since: "2026-11-27T18:15:00+08:00" }).vnCalls).toBe(0);
  });

  it("rejects a time that does not parse", () => {
    expect(() => readTranscript(t, { since: "yesterday" })).toThrow("--since is not a time: yesterday");
    expect(() => readTranscript(t, { until: "later" })).toThrow("--until is not a time: later");
  });
});

describe("readTranscript: lines without a message id", () => {
  it("counts the copies of one request once", () => {
    const line = (output: number) => ({
      type: "assistant",
      timestamp: at(0),
      requestId: "req-1",
      message: { usage: usage(output), content: [] },
    });
    const s = readTranscript(text(line(5), line(30)));
    expect(s.assistantMessages).toBe(1);
    expect(s.tokens.output).toBe(30);
  });
});
