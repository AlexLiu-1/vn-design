import { describe, expect, it } from "vitest";
import { auditProject, projectAuditText } from "../src/project/audit.js";

const svg = (reason?: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${reason ? ` data-vn-reason="${reason}"` : ""}>` +
  `<circle cx="50" cy="50" r="10"><animate attributeName="r" values="10;20" dur="1s"/></circle></svg>`;
const files: Record<string, string> = { "C:/a.svg": svg("undrawable"), "C:/b.svg": svg() };
const read = async (file: string) => files[file];

const block = (atSec: number, durationSec: number) => ({
  type: "color" as const,
  color: "#000000",
  frame: { x: 0.1, y: 0.1, width: 0.2, height: 0.01 },
  atSec,
  durationSec,
});
const dump = {
  format: "vn-design.project-dump/1",
  durationSec: 4,
  main: [
    { type: "color", startSec: 0, endSec: 2, color: "#111111" },
    { type: "color", startSec: 2, endSec: 4, color: "#222222" },
  ],
  overlays: [
    { type: "svg", source: "a", atSec: 0, durationSec: 2 },
    { type: "svg", source: "b", atSec: 2, durationSec: 2 },
    ...[0, 1, 2, 3].map(() => block(2, 2)),
  ],
  texts: [{ content: "Hi", atSec: 2.5, durationSec: 1 }],
  assets: { a: "C:/a.svg", b: "C:/b.svg" },
};

describe("project audit", () => {
  it("names a scene that shows only SVG overlays and an SVG file without a reason", async () => {
    const a = await auditProject(dump, read);
    expect(a.scenes.map((s) => s.svgOnly)).toEqual([true, false]);
    expect(a.svgs.map((s) => [s.source, s.reason])).toEqual([
      ["a", "undrawable"],
      ["b", null],
    ]);
    expect(a.ok).toBe(false);
    expect(a.problems[0]).toContain("scene 1 (0-2 s) shows only SVG overlays");
    expect(a.problems.some((p) => p.startsWith("SVG b") && p.includes("svg.reason_missing"))).toBe(true);
  });

  it("counts the layers on screen at once and suggests merging a group of still colour blocks", async () => {
    const a = await auditProject(dump, read);
    expect(a.peakLayers).toEqual({ count: 6, atSec: 2.5 });
    expect(a.mergeable).toEqual([{ atSec: 2, durationSec: 2, overlays: [2, 3, 4, 5] }]);
    expect(projectAuditText(a)).toContain("most layers at once: 6 at 2.5 s");
  });

  it("passes a project of VN items with SVG only where it has a reason", async () => {
    const a = await auditProject({ ...dump, overlays: dump.overlays.slice(0, 1), texts: [] }, read);
    expect(a.scenes[0]?.svgOnly).toBe(true);
    const fine = await auditProject({ ...dump, overlays: [dump.overlays[0], block(0, 1)], texts: [] }, read);
    expect(fine.ok).toBe(true);
  });
});
