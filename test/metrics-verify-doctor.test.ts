import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runDoctor } from "../src/doctor/doctor.js";
import { addMetric, type MetricRecord, summarize } from "../src/metrics/metrics.js";
import type { LoadedPack } from "../src/pack/load.js";
import { expectations } from "../src/verify/commands.js";
import { verifyExport } from "../src/verify/export.js";
import { memoryIo } from "./helpers/io.js";

const tmp = () => mkdtemp(path.join(os.tmpdir(), "vnd-m-"));

function record(patch: Partial<MetricRecord> = {}): MetricRecord {
  return {
    time: "2026-12-01T10:00:00Z",
    pack: "city-grid-beat",
    packVersion: "0.1",
    kind: "video-style",
    platform: "windows",
    vnVersion: "0.6.4.278",
    steps: 20,
    tokens: null,
    minutes: 12,
    creditsLocal: 0,
    creditsCloud: 0,
    interventions: 1,
    cawcut: false,
    status: "done",
    checklist: { passed: ["C1", "C2"], failed: [] },
    withVnDesign: true,
    ...patch,
  };
}

describe("metrics", () => {
  it("appends records and summarizes by group", async () => {
    const file = path.join(await tmp(), "runs", "metrics.jsonl");
    await addMetric(file, record());
    await addMetric(file, record({ steps: 30, creditsCloud: 4, checklist: { passed: ["C1"], failed: ["C2"] } }));
    await addMetric(file, record({ withVnDesign: false, steps: 50, interventions: 3 }));
    expect((await readFile(file, "utf8")).trim().split("\n")).toHaveLength(3);
    const s = await summarize(file);
    expect(s.groups.withVnDesign).toEqual({
      runs: 2,
      avgSteps: 25,
      creditsLocal: 0,
      creditsCloud: 4,
      avgInterventions: 1,
      firstTimeUsable: 0.5,
      avgTokens: null,
      tokenRuns: 0,
      avgMinutes: 12,
    });
    expect(s.groups.withoutVnDesign?.avgSteps).toBe(50);
    expect(s.badLines).toBe(0);
  });

  it("skips corrupt lines and filters by date", async () => {
    const file = path.join(await tmp(), "metrics.jsonl");
    await addMetric(file, record({ time: "2026-11-01T00:00:00Z" }));
    await writeFile(file, `${await readFile(file, "utf8")}{broken\n`);
    await addMetric(file, record({ time: "2026-12-02T00:00:00Z" }));
    const s = await summarize(file, "2026-12-01");
    expect(s.badLines).toBe(1);
    expect(s.groups.withVnDesign?.runs).toBe(1);
  });

  it("rejects an invalid record", async () => {
    const file = path.join(await tmp(), "m.jsonl");
    await expect(addMetric(file, { ...record(), steps: -1 })).rejects.toThrow("steps must be a non-negative number");
  });
});

describe("verifyExport", () => {
  const expectations = { durationSec: 12, aspect: "9:16", resolution: 1080, checklistIds: ["C1", "C2"] };

  it("passes a matching export and leaves the checklist to people", () => {
    const r = verifyExport({
      spec: { durationSec: 12.05, width: 1080, height: 1920, fps: 30, hasAudio: true },
      expect: expectations,
    });
    expect(r.status).toBe("pass");
    expect(r.checks.every((c) => c.ok)).toBe(true);
    expect(r.remainingChecks).toEqual(["C1", "C2"]);
  });

  it("reports each mismatch", () => {
    const r = verifyExport({
      spec: { durationSec: 9, width: 1920, height: 1080, fps: 30, hasAudio: false },
      expect: expectations,
    });
    expect(r.status).toBe("fail");
    expect(r.checks.filter((c) => !c.ok).map((c) => c.id)).toEqual(["duration", "aspect", "audio"]);
  });
});

describe("runDoctor", () => {
  it("produce path needs Node 22 and does not ask for ffmpeg", async () => {
    const home = await tmp();
    const r = await runDoctor(
      { path: "produce", nodeVersion: "22.3.0" },
      memoryIo({ home, platform: "win32", env: { PATH: "" } }),
    );
    expect(r.checks.map((c) => [c.id, c.status])).toEqual([
      ["node", "ok"],
      ["packs_root", "warn"],
      ["skills", "warn"],
      ["vnd", "info"],
      ["vn", "info"],
    ]);
    expect(r.ok).toBe(true);
  });

  it("vnd on PATH: ours is ok, another program is a warning, none is only information", async () => {
    const home = await tmp();
    const bin = await tmp();
    const run = async (env: Record<string, string>) =>
      (
        await runDoctor({ path: "produce", nodeVersion: "22.3.0" }, memoryIo({ home, platform: "win32", env }))
      ).checks.find((c) => c.id === "vnd");
    expect(await run({ PATH: bin })).toMatchObject({ status: "info" });
    await writeFile(path.join(bin, "vnd.cmd"), '@node "%~dp0\\node_modules\\vn-design\\dist\\cli.js" %*');
    expect(await run({ PATH: bin })).toMatchObject({ status: "ok", detail: path.join(bin, "vnd.cmd") });
    await writeFile(path.join(bin, "vnd.cmd"), "@echo some other tool");
    expect(await run({ PATH: bin })).toMatchObject({ status: "warn" });
  });

  it("vnd that is a link into an installed vn-design package is ours, even when its text never says so", async () => {
    const home = await tmp();
    const pkg = path.join(await tmp(), "lib", "node_modules", "vn-design");
    await mkdir(path.join(pkg, "dist"), { recursive: true });
    await writeFile(path.join(pkg, "package.json"), JSON.stringify({ name: "vn-design" }));
    await writeFile(path.join(pkg, "dist", "cli.js"), 'import { main } from "./cli/main.js";\nmain();\n');
    const bin = await tmp();
    try {
      await symlink(path.join(pkg, "dist", "cli.js"), path.join(bin, "vnd"));
    } catch {
      return; // a link needs a privilege on some systems: nothing to check there
    }
    const r = await runDoctor(
      { path: "produce", nodeVersion: "22.3.0" },
      memoryIo({ home, platform: process.platform, env: { PATH: bin } }),
    );
    expect(r.checks.find((c) => c.id === "vnd")).toMatchObject({ status: "ok" });
  });

  it("a vnd that cannot be read is not called another program", async () => {
    const home = await tmp();
    const bin = await tmp();
    await mkdir(path.join(bin, "vnd.d"));
    // A folder named like a shim is not a file: findTool skips it, so this is the "none" case.
    const r = await runDoctor(
      { path: "produce", nodeVersion: "22.3.0" },
      memoryIo({ home, platform: process.platform, env: { PATH: bin } }),
    );
    expect(r.checks.find((c) => c.id === "vnd")).toMatchObject({ status: "info" });
  });

  it("old Node fails, make path warns about ffmpeg", async () => {
    const home = await tmp();
    await mkdir(path.join(home, "Videos", "StylePacks"), { recursive: true });
    await mkdir(path.join(home, ".claude", "skills", "vn-design"), { recursive: true });
    await writeFile(path.join(home, ".claude", "skills", "vn-design", "SKILL.md"), "x");
    const r = await runDoctor(
      { path: "make", nodeVersion: "20.11.0" },
      memoryIo({ home, platform: "win32", env: { PATH: "" } }),
    );
    expect(r.ok).toBe(false);
    expect(Object.fromEntries(r.checks.map((c) => [c.id, c.status]))).toEqual({
      node: "fail",
      packs_root: "ok",
      skills: "ok",
      vnd: "info",
      ffmpeg: "warn",
      vn: "info",
    });
    expect(r.checks.find((c) => c.id === "ffmpeg")?.detail).toBe(
      "not found; install it yourself: winget install Gyan.FFmpeg",
    );
  });
});

describe("verifyExport when VN chooses the canvas and the resolution", () => {
  const spec = { durationSec: 12, width: 1080, height: 1920, fps: 30, hasAudio: true };

  it("does not check what the pack leaves to VN", () => {
    for (const expect_ of [
      { durationSec: 12, checklistIds: [] },
      { durationSec: 12, aspect: "original", checklistIds: [] },
    ]) {
      const r = verifyExport({ spec, expect: expect_ });
      expect(r.status).toBe("pass");
      expect(r.checks.find((c) => c.id === "aspect")?.detail).toBe("not checked: VN's automatic choice");
      expect(r.checks.find((c) => c.id === "resolution")?.detail).toBe("not checked: VN's automatic choice");
    }
  });

  it("still checks what the pack states", () => {
    const r = verifyExport({ spec, expect: { durationSec: 12, resolution: 720, checklistIds: [] } });
    expect(r.checks.filter((c) => !c.ok).map((c) => c.id)).toEqual(["resolution"]);
  });
});

describe("build.expect", () => {
  const packWith = (expect_: Record<string, unknown>) =>
    ({
      name: "demo",
      build: { name: "d", params: {}, expect: expect_, stages: {} },
      tokens: {},
      presets: {},
      checklist: [],
    }) as unknown as LoadedPack;

  it("states only what it checks: every field is optional", () => {
    expect(expectations(packWith({ duration_sec: 12 }))).toMatchObject({ durationSec: 12 });
    expect(expectations(packWith({ duration_sec: 12, aspect: "original", resolution: 1080 }))).toMatchObject({
      aspect: "original",
      resolution: 1080,
    });
  });

  it("says what is wrong", () => {
    expect(() => expectations(packWith({ duration_sec: "12" }))).toThrow("build.expect.duration_sec: must be a number");
    expect(() => expectations(packWith({ duration_sec: 12, aspect: "0:0" }))).toThrow(
      "build.expect.aspect: must be original or a ratio like 9:16",
    );
    expect(() => expectations(packWith({ duration_sec: 12, aspect: "tall" }))).toThrow(
      "build.expect.aspect: must be original or a ratio like 9:16",
    );
    expect(() => expectations(packWith({ duration_sec: 12, resolution: "1080" }))).toThrow(
      "build.expect.resolution: must be a number",
    );
  });
});
