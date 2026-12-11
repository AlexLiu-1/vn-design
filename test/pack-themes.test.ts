import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack, withTheme } from "../src/pack/load.js";
import { memoryIo } from "./helpers/io.js";
import { baseManifest, makePack } from "./helpers/pack.js";

const tokens = { colors: { accent: { value: "#FFCC00", source: "measured", from: "x" } } };
const ocean = JSON.stringify({ colors: { accent: { value: "#3366FF" } } });

/** A pack whose recipe paints its one clip with the accent colour token. */
const themedPack = (files: Record<string, string | null> = {}) =>
  makePack({
    manifest: {
      ...baseManifest(),
      build: {
        name: "demo",
        params: { aspect: "9:16" },
        stages: {
          setup: {
            requires: [],
            record: ["projectId"],
            blocks: [{ block: "create_project", title: { $input: "title" } }],
          },
          rough: {
            requires: ["projectId"],
            record: ["items.main"],
            blocks: [
              { block: "color_clip", as: "main", color: { $token: "colors.accent.value" }, duration: 2 },
              { block: "preview", times: [1], checkpoint: "rough_cut" },
            ],
          },
        },
      },
    },
    files: { "tokens/themes/ocean.json": ocean, ...files },
  });

describe("colour themes", () => {
  it("gives the roles a theme names their new values and keeps every other token", () => {
    const merged = withTheme({ ...tokens, fonts: { title: { family: "Inter" } } }, JSON.parse(ocean), "ocean");
    expect(merged).toMatchObject({ colors: { accent: { value: "#3366FF", source: "measured" } }, fonts: {} });
  });

  it("refuses a theme that names a role the tokens do not have", () => {
    expect(() => withTheme(tokens, { colors: { brand: { value: "#000000" } } }, "x")).toThrow(/no colour role brand/);
  });

  it("builds with the theme's colours when --theme is given", async () => {
    const dir = await themedPack();
    const pack = await loadPack(dir, undefined, "ocean");
    expect(pack.theme).toBe("ocean");
    const io = memoryIo();
    const inputs = `${dir}/inputs.json`;
    await import("node:fs/promises").then((fs) => fs.writeFile(inputs, JSON.stringify({ title: "T" })));
    const facts = `${dir}/facts.json`;
    await import("node:fs/promises").then((fs) => fs.writeFile(facts, JSON.stringify({ projectId: "p" })));
    const args = ["build", dir, "--stage", "rough", "--inputs", inputs, "--facts", facts, "--format", "json"];
    const code = await main([...args, "--theme", "ocean"], io);
    expect(io.err.join("")).toBe("");
    expect(code).toBe(0);
    expect(io.out.join("")).toContain("#3366FF");
    const plain = memoryIo();
    expect(await main(args, plain)).toBe(0);
    expect(plain.out.join("")).toContain("#FFCC00");
  });

  it("names the themes the pack has when the one asked for is missing", async () => {
    await expect(loadPack(await themedPack(), undefined, "forest")).rejects.toThrow(/no theme forest/);
  });

  it("pack check refuses a theme with an unknown role or a colour that is not #RRGGBB", async () => {
    const bad = JSON.stringify({ colors: { brand: { value: "#000000" }, accent: { value: "blue" } } });
    const r = await checkPack(await themedPack({ "tokens/themes/bad.json": bad }), { public: false });
    expect(r.problems.filter((p) => p.rule === "tokens.theme").map((p) => p.message)).toEqual([
      "tokens/themes/bad.json: tokens.json has no colour role brand",
      "tokens/themes/bad.json: colors.accent.value must be #RRGGBB or #RRGGBBAA",
    ]);
  });
});
