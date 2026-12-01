import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { makeGridPack } from "./helpers/grid-pack.js";
import { memoryIo } from "./helpers/io.js";

const out = (io: ReturnType<typeof memoryIo>) => JSON.parse(io.out.join(""));

describe("session commands", () => {
  it("classify prints the action", async () => {
    const io = memoryIo();
    expect(
      await main(
        ["session", "classify", "--tool", "add_overlay", "--code", "invalid_edit", "--reason", "pro_required"],
        io,
      ),
    ).toBe(0);
    expect(out(io).action).toBe("ask_user");
  });

  it("overlap reads the sequence and facts files", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-s-"));
    const seq = path.join(dir, "seq.json");
    const facts = path.join(dir, "facts.json");
    await writeFile(
      seq,
      JSON.stringify({
        format: "vn-design.sequence/1",
        stage: "style",
        steps: [
          { id: "s01", tool: "set_animation", args: {}, targets: [{ $ref: "grid", index: 0 }], rebase: "safe" },
          { id: "s02", tool: "add_text", args: {}, targets: [], rebase: "safe" },
        ],
      }),
    );
    await writeFile(facts, JSON.stringify({ projectId: "p", items: { grid: ["c0"] } }));
    const io = memoryIo();
    expect(
      await main(["session", "overlap", "--sequence", seq, "--facts", facts, "--from", "s01", "--changed", "c0"], io),
    ).toBe(0);
    expect(out(io)).toEqual({ proceed: ["s02"], skip: [{ stepId: "s01", itemIds: ["c0"] }], replan: false });
  });
});

describe("metrics commands", () => {
  it("add then summary", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-m-"));
    const file = path.join(dir, "metrics.jsonl");
    const rec = path.join(dir, "rec.json");
    await writeFile(
      rec,
      JSON.stringify({
        time: "2026-12-01T10:00:00Z",
        pack: "p",
        packVersion: "0.1",
        kind: "video-style",
        platform: "windows",
        vnVersion: "0.6.4.278",
        steps: 20,
        tokens: null,
        minutes: 10,
        creditsLocal: 0,
        creditsCloud: 0,
        interventions: 3,
        cawcut: false,
        status: "done",
        checklist: { passed: [], failed: [] },
        withVnDesign: true,
      }),
    );
    expect(await main(["metrics", "add", rec, "--file", file], memoryIo())).toBe(0);
    const io = memoryIo();
    expect(await main(["metrics", "summary", "--file", file], io)).toBe(0);
    expect(out(io).groups.withVnDesign.runs).toBe(1);
  });
});

describe("verify-export and doctor", () => {
  it("verify-export takes expectations from the pack", async () => {
    const pack = await makeGridPack();
    const spec = path.join(path.dirname(pack), "spec.json");
    await writeFile(spec, JSON.stringify({ durationSec: 12, width: 1080, height: 1920, fps: 30, hasAudio: true }));
    const io = memoryIo();
    expect(await main(["verify-export", "--spec", spec, "--pack", pack], io)).toBe(0);
    expect(out(io).remainingChecks).toHaveLength(8);
    await writeFile(spec, JSON.stringify({ durationSec: 5, width: 1080, height: 1920, fps: 30, hasAudio: true }));
    expect(await main(["verify-export", "--spec", spec, "--pack", pack], memoryIo())).toBe(1);
    await writeFile(spec, JSON.stringify({ durationSec: 12, width: 1080, height: 1920, fps: 30 }));
    const bad = memoryIo();
    expect(await main(["verify-export", "--spec", spec, "--pack", pack], bad)).toBe(2);
    expect(JSON.parse(bad.err.join("")).error.message).toBe(
      "spec needs durationSec (a number) and hasAudio (true or false); width, height and fps (numbers) all together for a video, none for a sound-only file",
    );
  });

  it("doctor reports checks", async () => {
    const io = memoryIo({ home: await mkdtemp(path.join(os.tmpdir(), "vnd-d-")), env: { PATH: "" } });
    expect(await main(["doctor", "--path", "make", "--format", "json"], io)).toBe(0);
    expect(out(io).checks.map((c: { id: string }) => c.id)).toEqual([
      "node",
      "packs_root",
      "skills",
      "vnd",
      "ffmpeg",
      "vn",
    ]);
    expect(await main(["doctor", "--path", "other"], memoryIo())).toBe(2);
  });

  it("doctor prints text unless --format json is given", async () => {
    const home = await mkdtemp(path.join(os.tmpdir(), "vnd-d-"));
    const byDefault = memoryIo({ home, env: { PATH: "" } });
    expect(await main(["doctor"], byDefault)).toBe(0);
    const text = byDefault.out.join("");
    expect(text).toMatch(/^ok\s+node: /);
    expect(() => JSON.parse(text)).toThrow();

    const asJson = memoryIo({ home, env: { PATH: "" } });
    expect(await main(["doctor", "--format=json"], asJson)).toBe(0);
    expect(out(asJson).checks[0].id).toBe("node");

    const asText = memoryIo({ home, env: { PATH: "" } });
    expect(await main(["doctor", "--format", "text"], asText)).toBe(0);
    expect(asText.out.join("")).toBe(text);
  });
});
