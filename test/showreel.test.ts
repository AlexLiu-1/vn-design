import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildShowreel, renamed } from "../src/flows/showreel.js";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { loadPack } from "../src/pack/load.js";
import { memoryIo } from "./helpers/io.js";

const dir = path.resolve("packs/effects/graphic-looks");
const load = (...variants: string[]) => Promise.all(variants.map((v) => loadPack(dir, v)));

describe("a showreel: several variants of a pack in one project", () => {
  it("makes one project: a first step, one main track, then each variant's items after the one before", async () => {
    const reel = await buildShowreel({ packs: await load("line-boil", "riso-print"), title: "Reel" });
    expect(reel.steps[0]).toMatchObject({ tool: "create_project", saveAs: "project", args: { title: "Reel" } });
    expect(reel.steps.filter((s) => s.tool === "create_project")).toHaveLength(1);
    const clips = reel.steps.filter((s) => s.tool === "add_clips");
    expect(clips).toHaveLength(1);
    expect(clips[0]?.args.clips).toHaveLength(2);
    expect(reel.scenes.map((s) => s.variant)).toEqual(["line-boil", "riso-print"]);
    const [a, b] = reel.scenes;
    expect(a?.startSec).toBe(0);
    expect(b?.startSec).toBeCloseTo(a?.lengthSec ?? 0, 5);
    expect(reel.totalSec).toBeCloseTo((a?.lengthSec ?? 0) + (b?.lengthSec ?? 0), 5);
  });

  it("starts the second variant's overlays, texts and keyframes at its own scene time", async () => {
    const reel = await buildShowreel({ packs: await load("line-boil", "riso-print"), title: "Reel" });
    const second = reel.scenes[1]?.startSec ?? 0;
    const starts = reel.steps
      .filter((s) => s.scene === "riso-print" && s.tool === "add_overlay")
      .flatMap((s) => (s.args.overlays as { atSec: number }[]).map((o) => o.atSec));
    expect(starts.length).toBeGreaterThan(0);
    for (const t of starts) expect(t).toBeGreaterThanOrEqual(second - 1e-6);
    const frames = reel.steps
      .filter((s) => s.scene === "riso-print" && s.tool === "set_keyframes")
      .flatMap((s) => (s.args.keyframes as { atSec: number }[]).map((k) => k.atSec));
    for (const t of frames) expect(t).toBeGreaterThanOrEqual(second - 1e-6);
  });

  it("leaves out the previews and the export, keeps every reference to an item resolvable, and numbers the steps", async () => {
    const reel = await buildShowreel({ packs: await load("line-boil", "riso-print"), title: "Reel" });
    expect(reel.steps.some((s) => s.tool === "preview_frames" || s.tool === "export_project")).toBe(false);
    const saved = new Set(reel.steps.map((s) => s.saveAs).filter(Boolean));
    const refs = [...JSON.stringify(reel.steps).matchAll(/"\$ref":"([^"]+)"/g)].map((m) => m[1] as string);
    for (const r of refs) if (r !== "project") expect(saved.has(r), r).toBe(true);
    expect(reel.steps.map((s) => s.id)).toEqual(reel.steps.map((_, i) => `s${String(i + 1).padStart(2, "0")}`));
    // a name saved by two variants stays two names
    expect([...saved].filter((n) => String(n).startsWith("line-boil:")).length).toBeGreaterThan(0);
    expect([...saved].filter((n) => String(n).startsWith("riso-print:")).length).toBeGreaterThan(0);
  });

  it("refuses an empty list of variants", async () => {
    await expect(buildShowreel({ packs: [], title: "Reel" })).rejects.toThrow("at least one");
  });
});

describe("the showreel command", () => {
  it("lists the scenes of the variants asked for, in that order", async () => {
    const io = memoryIo();
    expect(await main(["showreel", dir, "--variants", "riso-print,line-boil"], io)).toBe(0);
    const text = io.out.join("");
    expect(text.indexOf("riso-print")).toBeGreaterThan(-1);
    expect(text.indexOf("riso-print")).toBeLessThan(text.indexOf("line-boil"));
  });

  it("names a variant the pack does not have", async () => {
    const io = memoryIo();
    expect(await main(["showreel", dir, "--variants", "nope"], io)).not.toBe(0);
    expect(io.err.join("")).toContain("unknown variant nope");
  });

  it("takes every variant of the pack when none is named", async () => {
    const io = memoryIo();
    expect(await main(["showreel", dir, "--format", "json"], io)).toBe(0);
    const reel = JSON.parse(io.out.join("")) as { scenes: { variant: string }[] };
    expect(reel.scenes.map((s) => s.variant)).toEqual((await loadPack(dir, "line-boil")).variants.map((v) => v.id));
  });
});

describe("references inside a reel", () => {
  it("a reference to the cards of a variant points into the reel's one list of cards", () => {
    const cards = new Map([["pages", 2]]);
    expect(renamed({ $ref: "pages", index: 1 }, "b", "/p", cards)).toEqual({ $ref: "pages", index: 3 });
    expect(renamed({ $ref: "pages" }, "b", "/p", cards)).toEqual({ $ref: "pages", index: 2 });
    expect(renamed({ $ref: "label", index: 0 }, "b", "/p", cards)).toEqual({ $ref: "b:label", index: 0 });
    expect(renamed({ $ref: "project" }, "b", "/p", cards)).toEqual({ $ref: "project" });
    expect(renamed("<pack>/reusable/a.svg", "b", "C:\\packs\\x", cards)).toBe("C:/packs/x/reusable/a.svg");
  });

  it("refuses a variant twice", async () => {
    await expect(buildShowreel({ packs: await load("line-boil", "line-boil"), title: "Reel" })).rejects.toThrow(
      "line-boil is listed twice",
    );
  });
});
