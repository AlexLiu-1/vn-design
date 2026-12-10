import { describe, expect, it } from "vitest";
import { checkPack } from "../src/pack/check/index.js";
import { makePack } from "./helpers/pack.js";

const rules = (list: { rule: string }[]) => list.map((p) => p.rule).sort();
const item = (status: string) => ({ ref: "00:00-00:02", what: "a scene", status, how: "rough" });

describe("pack check: coverage, verification and reusable SVGs", () => {
  it("warns when coverage.json or verification.json is missing, coverage only for a pack made from a reference", async () => {
    const reference = JSON.stringify({ original_file: "reference.mp4" });
    const r = await checkPack(
      await makePack({
        files: { "coverage.json": null, "verification.json": null, "source/source.json": reference },
      }),
      { public: true },
    );
    expect(r.problems).toEqual([]);
    expect(rules(r.warnings)).toEqual(["coverage.missing", "verification.missing"]);
    const own = await checkPack(await makePack({ files: { "coverage.json": null, "verification.json": null } }), {
      public: true,
    });
    expect(rules(own.warnings)).toEqual(["verification.missing"]);
  });

  it("refuses a coverage.json of the wrong shape and warns about a skeleton recipe", async () => {
    const check = async (coverage: unknown) =>
      checkPack(await makePack({ files: { "coverage.json": JSON.stringify(coverage) } }), { public: false });
    expect(rules((await check({ unit: "shot", items: [] })).problems)).toEqual(["coverage.invalid"]);
    expect(rules((await check({ unit: "scene", items: [{ ref: "a" }] })).problems)).toEqual(["coverage.invalid"]);
    const skeleton = await check({ unit: "page", items: [item("missing"), item("missing"), item("aligned")] });
    expect(rules(skeleton.warnings)).toEqual(["coverage.gaps"]);
    expect((await check({ unit: "page", items: [item("missing"), item("aligned")] })).warnings).toEqual([]);
  });

  it("audits reusable SVGs: a warning for a pack kept for oneself, a problem for a public one", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>Hi</text></svg>';
    const dir = await makePack({ files: { "reusable/title.svg": svg } });
    const own = await checkPack(dir, { public: false });
    expect(own.problems).toEqual([]);
    expect(rules(own.warnings)).toEqual(["svg.audit", "svg.audit"]);
    const shared = await checkPack(dir, { public: true });
    expect(rules(shared.problems).filter((r) => r === "svg.audit")).toEqual(["svg.audit", "svg.audit"]);
  });
});
