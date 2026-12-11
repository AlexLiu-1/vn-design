import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cornersSvg, shadowSvg } from "../src/recipe/blocks/svg.js";
import { auditSvg } from "../src/svg/audit.js";
import { runCli } from "./helpers/cli.js";

const svg = (inner: string, root = 'data-vn-reason="undrawable"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" ${root}>${inner}</svg>`;
const rules = (s: string) => auditSvg(s).problems.map((p) => p.rule);

describe("svg audit", () => {
  it("passes one animated element with a reason", () => {
    const a = auditSvg(svg('<circle cx="5" cy="5" r="4"><animate attributeName="r" values="4;8" dur="1s"/></circle>'));
    expect(a).toMatchObject({ reason: "undrawable", problems: [], warnings: [] });
  });

  it("asks for a known reason on the root", () => {
    expect(rules(svg("<path d='M0 0L9 9'/><circle r='3'/>", ""))).toEqual(["svg.reason_missing"]);
    expect(rules(svg("<path d='M0 0L9 9'/><circle r='3'/>", 'data-vn-reason="nice"'))).toEqual(["svg.reason_unknown"]);
    expect(rules("<g/>")).toEqual(["svg.no_root"]);
  });

  it("refuses text unless it changes every frame", () => {
    expect(rules(svg("<text x='1' y='2'>Hello</text><circle r='3'/>"))).toEqual(["svg.text"]);
    expect(rules(svg("<text x='1' y='2'>12</text><circle r='3'/>", 'data-vn-reason="per-frame"'))).toEqual([]);
  });

  it("refuses a background that fills the canvas, but not one in defs or a transparent one", () => {
    expect(rules(svg('<rect width="1080" height="1920" fill="#F24D1F"/><circle r="3"/>'))).toEqual(["svg.background"]);
    expect(rules(svg('<rect width="100%" height="100%" style="fill:#000"/><circle r="3"/>'))).toEqual([
      "svg.background",
    ]);
    expect(rules(svg('<rect width="1080" height="1920" fill="none" stroke="#000"/><circle r="3"/>'))).toEqual([]);
    expect(
      rules(svg('<defs><mask id="m"><rect width="1080" height="1920" fill="#fff"/></mask></defs><circle r="3"/>')),
    ).toEqual([]);
  });

  it("passes the SVGs that recipe blocks draw", () => {
    const frame = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
    const canvas = { width: 1920, height: 1080 };
    const shadow = { dy: 20, blur: 40, opacity: 0.3, color: "#000000" };
    expect(auditSvg(shadowSvg(frame, canvas, 8, shadow).svg).problems).toEqual([]);
    expect(auditSvg(cornersSvg(frame, canvas, 8, "#ffffff").svg).problems).toEqual([]);
  });

  it("warns about one shape that does not move", () => {
    const a = auditSvg(svg('<circle cx="5" cy="5" r="4" fill="#f00"/>'));
    expect(a.warnings.map((w) => w.rule)).toEqual(["svg.single_static_shape"]);
  });

  it("reports a folder and fails with exit 1 on a problem", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "vnd-svg-"));
    await writeFile(
      path.join(dir, "ok.svg"),
      svg('<circle r="3"><animate attributeName="r" values="3;6" dur="1s"/></circle>'),
    );
    await writeFile(path.join(dir, "bad.svg"), svg("<text>Title</text><circle r='2'/>", ""));
    const r = await runCli(["svg", "audit", dir]);
    expect(r.code).toBe(1);
    const out = JSON.parse(r.out);
    expect(out.summary).toEqual({ files: 2, problems: 2, warnings: 0 });
  });
});
