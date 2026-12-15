import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Boundary } from "../src/video/boundaries.js";
import { applyCorrections, readCorrections } from "../src/video/corrections.js";
import { withAdvice } from "../src/video/report.js";

const at = (startSec: number, extra: Partial<Boundary> = {}): Boundary => ({
  kind: "dissolve",
  startFrame: Math.round(startSec * 30),
  endFrame: Math.round(startSec * 30) + 6,
  startSec,
  endSec: startSec + 0.2,
  durationSec: 0.2,
  strength: 0.3,
  fit: 0.9,
  ...extra,
});

describe("applyCorrections", () => {
  it("replaces the reading of the boundary near the time, and keeps where it is", () => {
    const [b] = applyCorrections([at(1.3)], [{ at: 1.35, kind: "wipe", direction: "left", note: "it is a wipe" }]);
    expect(b).toMatchObject({ kind: "wipe", direction: "left", startSec: 1.3, corrected: true, note: "it is a wipe" });
    expect(b?.fit).toBeUndefined();
  });

  it("removes a boundary the user calls nothing, and adds a cut where the user says there is one", () => {
    const out = applyCorrections(
      [at(1), at(5)],
      [
        { at: 1, kind: "none" },
        { at: 3, kind: "cut" },
      ],
    );
    expect(out.map((b) => [b.startSec, b.kind])).toEqual([
      [3, "cut"],
      [5, "dissolve"],
    ]);
  });

  it("leaves the boundaries alone when nothing is said, and a correction counts as measured by nobody", () => {
    expect(applyCorrections([at(1)], [])).toEqual([at(1)]);
    const [row] = withAdvice(applyCorrections([at(1, { kind: "uncertain" })], [{ at: 1, kind: "cut" }]));
    expect(row).toMatchObject({ confidence: "high", source: "user" });
  });
});

describe("readCorrections", () => {
  it("reads the list from the analysis folder, nothing when there is no file, and says what is wrong in a bad one", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-corr-"));
    expect(await readCorrections(path.join(dir, "none.json"))).toEqual([]);
    await writeFile(path.join(dir, "c.json"), JSON.stringify([{ at: 1, kind: "cut" }]));
    expect(await readCorrections(path.join(dir, "c.json"))).toEqual([{ at: 1, kind: "cut" }]);
    await writeFile(path.join(dir, "bad.json"), JSON.stringify([{ kind: "cut" }]));
    await expect(readCorrections(path.join(dir, "bad.json"))).rejects.toThrow(/every correction needs/);
  });
});
