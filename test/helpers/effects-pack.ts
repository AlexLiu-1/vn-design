import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotProblems } from "../../src/flows/snapshot.js";
import { checkPack } from "../../src/pack/check/index.js";
import { loadPack } from "../../src/pack/load.js";
import { planProduction } from "../../src/plan/plan.js";

/**
 * The tests every effects pack made of one SVG-and-recipe variant per effect shares: it passes `pack check --public`, lists
 * exactly its variants (each with a feasibility entry and a passing verification run), spends and uploads nothing with its
 * example sequences in step with its builds, and draws its words as VN texts, never inside an SVG.
 */
export function describeEffectsPack(dir: string, variants: string[]): void {
  const name = path.basename(dir);
  const json = async (rel: string) => JSON.parse(await readFile(path.join(dir, rel), "utf8"));

  describe(`the effects pack ${name}`, () => {
    it("passes pack check --public", async () => {
      expect((await checkPack(dir, { public: true })).problems).toEqual([]);
    });

    it("has its variants, each with a recipe, a feasibility entry and a verification run", async () => {
      const manifest = await json("manifest.json");
      expect(manifest.variants.map((v: { id: string }) => v.id)).toEqual(variants);
      const f = (await json("feasibility.json")) as { effects: { id: string; status: string }[] };
      expect(f.effects.map((e) => e.id)).toEqual(variants);
      for (const e of f.effects) expect(["supported", "approximate"], e.id).toContain(e.status);
      const v = (await json("verification.json")) as { runs: { inputs: string; result: string }[] };
      for (const id of variants) {
        expect(
          v.runs.some((r) => r.inputs.startsWith(id) && r.result === "pass"),
          id,
        ).toBe(true);
      }
    });

    it("spends no credits, uploads nothing and keeps its example sequences in step with the builds", async () => {
      for (const v of variants) {
        const pack = await loadPack(dir, v);
        const plan = await planProduction({ pack, inputs: {} });
        expect(plan.quoteSteps, v).toEqual([]);
        expect(plan.uploadSteps, v).toEqual([]);
        expect(await snapshotProblems(pack), v).toEqual([]);
      }
    });

    it("draws every word as a VN text, never inside an SVG", async () => {
      const manifest = await json("manifest.json");
      for (const a of (manifest.assets as { path: string }[]).filter((x) => x.path.endsWith(".svg"))) {
        const svg = await readFile(path.join(dir, a.path), "utf8");
        expect(svg, a.path).not.toMatch(/<text[\s>]/);
        expect(svg, a.path).toMatch(/data-vn-reason="(undrawable|steps|per-frame|group)"/);
      }
    });
  });
}
