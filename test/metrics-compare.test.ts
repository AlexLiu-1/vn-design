import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { addMetric, compareGroups, type GroupSummary, type MetricRecord, summarize } from "../src/metrics/metrics.js";
import { memoryIo } from "./helpers/io.js";

const record = (over: Partial<MetricRecord> = {}): MetricRecord => ({
  time: "2026-11-27T10:00:00Z",
  pack: "city-grid-beat",
  packVersion: "0.2",
  kind: "video-style",
  platform: "windows",
  vnVersion: "0.6.4",
  steps: 30,
  tokens: null,
  minutes: 10,
  creditsLocal: 0,
  creditsCloud: 0,
  interventions: 3,
  cawcut: false,
  status: "done",
  checklist: { passed: ["C1"], failed: [] },
  withVnDesign: false,
  ...over,
});

async function metricsFile(records: MetricRecord[]): Promise<string> {
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), "vnd-cmp-")), "metrics.jsonl");
  for (const r of records) await addMetric(file, r);
  return file;
}

const group = (over: Partial<GroupSummary> = {}): GroupSummary => ({
  runs: 3,
  avgSteps: 30,
  creditsLocal: 0,
  creditsCloud: 0,
  avgInterventions: 3,
  firstTimeUsable: 0.5,
  avgTokens: null,
  tokenRuns: 0,
  avgMinutes: 10,
  ...over,
});

describe("summary of a group", () => {
  it("averages tokens over the runs that have them", async () => {
    const file = await metricsFile([record({ tokens: 1000 }), record({ tokens: null })]);
    const g = (await summarize(file)).groups.withoutVnDesign;
    expect(g?.avgTokens).toBe(1000);
    expect(g?.tokenRuns).toBe(1);
  });

  it("has no token average when no run has tokens", async () => {
    const g = (await summarize(await metricsFile([record(), record()]))).groups.withoutVnDesign;
    expect(g?.avgTokens).toBeNull();
    expect(g?.tokenRuns).toBe(0);
  });

  it("averages minutes", async () => {
    const g = (await summarize(await metricsFile([record({ minutes: 10 }), record({ minutes: 20 })]))).groups
      .withoutVnDesign;
    expect(g?.avgMinutes).toBe(15);
  });
});

describe("compareGroups", () => {
  it("compares B against A", () => {
    const c = compareGroups(
      group({ avgSteps: 20, firstTimeUsable: 1, avgInterventions: 2, avgMinutes: 8 }),
      group({ avgSteps: 30, firstTimeUsable: 0.5 }),
    );
    expect(c).toEqual({
      stepsDelta: -10,
      firstTimeUsableDelta: 0.5,
      interventionsDelta: -1,
      minutesDelta: -2,
      tokensDelta: null,
      better: true,
    });
  });

  it("gives a token difference only when both groups have tokens", () => {
    const c = compareGroups(group({ avgTokens: 400, tokenRuns: 2 }), group({ avgTokens: 1000, tokenRuns: 3 }));
    expect(c?.tokensDelta).toBe(-600);
  });

  it("is not better when it needs more steps", () => {
    expect(compareGroups(group({ avgSteps: 35, firstTimeUsable: 1 }), group())?.better).toBe(false);
  });

  it("is not better when it is less usable", () => {
    expect(compareGroups(group({ avgSteps: 10, firstTimeUsable: 0.3 }), group())?.better).toBe(false);
  });

  it("is null while a group has no runs", () => {
    expect(compareGroups(null, group())).toBeNull();
    expect(compareGroups(group(), null)).toBeNull();
  });
});

describe("metrics summary", () => {
  it("includes the comparison", async () => {
    const file = await metricsFile([
      record({ withVnDesign: false, steps: 30 }),
      record({ withVnDesign: true, steps: 20 }),
    ]);
    const io = memoryIo();
    expect(await main(["metrics", "summary", "--file", file], io)).toBe(0);
    expect(JSON.parse(io.out.join("")).comparison.stepsDelta).toBe(-10);
  });

  it("text output has both groups and a verdict line", async () => {
    const file = await metricsFile([
      record({ withVnDesign: false, steps: 30, tokens: 1000 }),
      record({ withVnDesign: true, steps: 20, tokens: 600 }),
    ]);
    const io = memoryIo();
    expect(await main(["metrics", "summary", "--file", file, "--format", "text"], io)).toBe(0);
    const out = io.out.join("");
    expect(out).toContain("without vn-design");
    expect(out).toContain("with vn-design");
    expect(out).toMatch(/verdict: .*better/);
  });

  it("text output says so while a group has no runs", async () => {
    const io = memoryIo();
    await main(["metrics", "summary", "--file", await metricsFile([record()]), "--format", "text"], io);
    expect(io.out.join("")).toContain("verdict: no comparison yet");
  });
});

describe("metrics summary --since", () => {
  it("compares times, not text", async () => {
    const file = await metricsFile([record({ time: "2026-11-27T10:30:00Z" })]);
    const kept = await summarize(file, "2026-11-27T18:00:00+08:00");
    expect(kept.groups.withoutVnDesign?.runs).toBe(1);
    const dropped = await summarize(file, "2026-11-27T19:00:00+08:00");
    expect(dropped.groups.withoutVnDesign).toBeNull();
  });

  it("rejects a date that does not parse", async () => {
    await expect(summarize(await metricsFile([record()]), "yesterday")).rejects.toThrow(
      "--since is not a time: yesterday",
    );
  });
});
