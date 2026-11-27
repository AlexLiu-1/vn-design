import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { checkPack } from "../src/pack/check/index.js";
import { memoryIo } from "./helpers/io.js";
import { makePack } from "./helpers/pack.js";

const rules = (list: { rule: string }[]) => list.map((p) => p.rule).sort();
const dataFiles = {
  "tokens/tokens.json": null,
  "tokens/.keep": "",
  "checklist.json": null,
  "feasibility.json": null,
  "unrecovered.json": null,
  "example/inputs.json": null,
};

describe("spec versions", () => {
  it("v2 pack passes with warnings for missing 2.1 files", async () => {
    const r = await checkPack(await makePack({ manifest: { spec_version: "2" }, files: dataFiles }), { public: false });
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
    expect(rules(r.warnings)).toEqual([
      "checklist.invalid",
      "example.invalid",
      "feasibility.invalid",
      "tokens.file",
      "unrecovered.invalid",
    ]);
  });

  it("v2 malformed data files are warnings", async () => {
    const checklist = JSON.stringify({ items: [{ id: "C1", text: "t" }] });
    const r = await checkPack(
      await makePack({ manifest: { spec_version: "2" }, files: { "checklist.json": checklist } }),
      {
        public: false,
      },
    );
    expect(r.ok).toBe(true);
    expect(rules(r.warnings)).toEqual(["checklist.invalid"]);
  });

  it("2.1 optional files missing are warnings", async () => {
    const { "checklist.json": _keep, ...optional } = dataFiles;
    const r = await checkPack(await makePack({ files: optional }), { public: false });
    expect(r.problems).toEqual([]);
    expect(rules(r.warnings)).toEqual(["example.invalid", "feasibility.invalid", "tokens.file", "unrecovered.invalid"]);
  });

  it("2.1 malformed optional file is a problem", async () => {
    const r = await checkPack(await makePack({ files: { "feasibility.json": "{broken" } }), { public: false });
    expect(rules(r.problems)).toEqual(["feasibility.invalid"]);
  });

  it("2.1 checklist missing is a problem", async () => {
    const r = await checkPack(await makePack({ files: { "checklist.json": null } }), { public: false });
    expect(r.problems).toEqual([{ rule: "checklist.invalid", message: "checklist.json: missing or not valid JSON" }]);
  });

  it("chosen is a valid token source", async () => {
    const tokens = JSON.stringify({
      colors: { accent: { value: "#FFCC00", source: "chosen", from: "pack design" } },
      fonts: { title: { family: "Inter", source: "seen", from: "x" } },
    });
    expect(
      (await checkPack(await makePack({ files: { "tokens/tokens.json": tokens } }), { public: false })).problems,
    ).toEqual([]);
  });

  it("v1 is rejected with the new message", async () => {
    const r = await checkPack(await makePack({ manifest: { spec_version: undefined } }), { public: false });
    expect(r.problems).toContainEqual({
      rule: "spec.unsupported_version",
      message: "unsupported spec_version: (missing) (supported: 2, 2.1)",
    });
  });

  it("rules.json is optional but checked when present", async () => {
    const ok = JSON.stringify({ items: [{ id: "R1", text: "Keep the grid seamless." }] });
    expect((await checkPack(await makePack({ files: { "rules.json": ok } }), { public: false })).problems).toEqual([]);
    const bad = JSON.stringify({
      items: [
        { id: "one", text: "x" },
        { id: "R2", text: "y".repeat(201) },
      ],
    });
    const r = await checkPack(await makePack({ files: { "rules.json": bad } }), { public: false });
    expect(r.problems.map((p) => p.message)).toEqual([
      "rules.json: items[0] needs an id like R1 and text of at most 200 characters",
      "rules.json: items[1] needs an id like R1 and text of at most 200 characters",
    ]);
  });

  it("text output lists warnings", async () => {
    const dir = await makePack({ manifest: { spec_version: "2" }, files: { "feasibility.json": null } });
    const io = memoryIo();
    expect(await main(["pack", "check", dir, "--format", "text"], io)).toBe(0);
    expect(io.out.join("")).toContain(
      "OK\nWARNINGS:\n- feasibility.json: missing or not valid JSON [feasibility.invalid]\n",
    );
  });
});
