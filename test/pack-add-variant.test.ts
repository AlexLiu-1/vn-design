import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { addVariant } from "../src/pack/add-variant.js";
import { stripBom } from "../src/pack/files.js";
import { memoryIo } from "./helpers/io.js";

const source = path.resolve("packs/effects/captions");
const copy = async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "add-variant-"));
  await cp(source, dir, { recursive: true });
  return dir;
};
const json = async (dir: string, rel: string) => JSON.parse(stripBom(await readFile(path.join(dir, rel), "utf8")));

const bundle = (id: string) => ({
  variant: { id, use: "words that glow in turn", build: "builds/underline.json" },
  assets: [
    {
      path: "reusable/svg/stamp-frame.svg",
      module: "core",
      rights: "reusable",
      for_generation: false,
      use: ["a frame"],
      shows: "a rounded frame",
      origin: "written by the pack authors",
      license: "CC0-1.0",
    },
  ],
  inputs: [{ id: "glow", role: "the glow colour", type: "colour", count: 1, optional: true }],
  tokens: { colors: { [`${id}-glow`]: { value: "#29C7E6", source: "chosen", from: "the glow" } } },
  checklist: ["The glow follows the word being spoken.", "The glow is gone between captions."],
  feasibility: {
    id,
    name: "A glow follows the spoken word",
    status: "approximate",
    vn: { tool: "add_text", args: "a blurred copy" },
    deviation: "ours",
  },
  verification: {
    date: "2026-12-21",
    platform: "windows",
    vn_version: "0.7.0.300",
    inputs: `${id} with its defaults`,
    checked: ["built in VN and looked at"],
    not_checked: ["macOS"],
    result: "pass",
  },
  readme_row: `| \`${id}\` | a glow that follows the spoken word |`,
  style_card_line: `- \`${id}\`: a #29C7E6 glow behind the spoken word.`,
});

describe("pack add-variant: one variant's files go into the shared files of the pack", () => {
  it("adds the variant, its assets, inputs, colours, checklist, feasibility, run and the two lines of text", async () => {
    const dir = await copy();
    const out = await addVariant(dir, bundle("glow"));
    expect(out.variant).toBe("glow");
    const manifest = await json(dir, "manifest.json");
    expect(manifest.variants.map((v: { id: string }) => v.id)).toContain("glow");
    expect(manifest.inputs.map((i: { id: string }) => i.id)).toContain("glow");
    expect((await json(dir, "tokens/tokens.json")).colors["glow-glow"].value).toBe("#29C7E6");
    const checklist = (await json(dir, "checklist.json")).items as { id: string; text: string; variant?: string }[];
    expect(checklist.filter((i) => i.variant === "glow").map((i) => i.text)).toEqual(bundle("glow").checklist);
    // the ids of the checklist stay C1, C2, ... in order, with no gap and no repeat
    expect(checklist.map((i) => i.id)).toEqual(checklist.map((_, n) => `C${n + 1}`));
    expect((await json(dir, "feasibility.json")).effects.some((e: { id: string }) => e.id === "glow")).toBe(true);
    expect((await json(dir, "verification.json")).runs.at(-1)).toMatchObject({
      variant: "glow",
      inputs: "glow with its defaults",
    });
    expect(await readFile(path.join(dir, "README.md"), "utf8")).toContain(
      "| `glow` | a glow that follows the spoken word |",
    );
    expect(await readFile(path.join(dir, "style-card.md"), "utf8")).toContain(
      "- `glow`: a #29C7E6 glow behind the spoken word.",
    );
  });

  it("run again, it replaces what it put in: one variant, one row, one line, one checklist", async () => {
    const dir = await copy();
    await addVariant(dir, bundle("glow"));
    const again = bundle("glow");
    again.variant.use = "words that glow, version two";
    again.checklist = ["Only one line now."];
    again.readme_row = "| `glow` | version two |";
    again.style_card_line = "- `glow`: version two.";
    await addVariant(dir, again);
    const manifest = await json(dir, "manifest.json");
    expect(manifest.variants.filter((v: { id: string }) => v.id === "glow")).toHaveLength(1);
    expect(manifest.variants.find((v: { id: string }) => v.id === "glow").use).toBe("words that glow, version two");
    const items = (await json(dir, "checklist.json")).items as { variant?: string }[];
    expect(items.filter((i) => i.variant === "glow")).toHaveLength(1);
    const readme = await readFile(path.join(dir, "README.md"), "utf8");
    expect(readme.match(/\| `glow` \|/g)).toHaveLength(1);
    expect(readme).toContain("| `glow` | version two |");
    const card = await readFile(path.join(dir, "style-card.md"), "utf8");
    expect(card.match(/- `glow`:/g)).toHaveLength(1);
    expect((await json(dir, "feasibility.json")).effects.filter((e: { id: string }) => e.id === "glow")).toHaveLength(
      1,
    );
  });

  it("changes nothing when the bundle is wrong", async () => {
    const dir = await copy();
    const before = await readFile(path.join(dir, "manifest.json"), "utf8");
    await expect(addVariant(dir, { ...bundle("glow"), variant: { id: "Glow Up" } })).rejects.toThrow("variant.id");
    await expect(addVariant(dir, { ...bundle("glow"), checklist: "one" })).rejects.toThrow("checklist");
    expect(await readFile(path.join(dir, "manifest.json"), "utf8")).toBe(before);
  });

  it("is a command: pack add-variant <pack> <bundle.json>", async () => {
    const dir = await copy();
    const file = path.join(dir, "bundle.json");
    await writeFile(file, JSON.stringify(bundle("glow")));
    const io = memoryIo();
    expect(await main(["pack", "add-variant", dir, file], io)).toBe(0);
    expect(io.out.join("")).toContain("glow");
  });

  it("refuses what would break the pack, and writes nothing", async () => {
    const dir = await copy();
    const before = await readFile(path.join(dir, "manifest.json"), "utf8");
    const bad = (patch: Record<string, unknown>) => addVariant(dir, { ...bundle("glow"), ...patch });
    await expect(bad({ assets: [{ path: "../../evil.svg" }] })).rejects.toThrow("assets[0].path");
    await expect(bad({ assets: [{ path: "C:/evil.svg" }] })).rejects.toThrow("assets[0].path");
    await expect(bad({ assets: [{ path: "/evil.svg" }] })).rejects.toThrow("assets[0].path");
    await expect(bad({ inputs: [{ id: "x" }] })).rejects.toThrow("inputs[0]");
    await expect(bad({ verification: {} })).rejects.toThrow("verification");
    const run = bundle("glow").verification;
    await expect(bad({ verification: { ...run, result: "partial", not_checked: [] } })).rejects.toThrow(
      "is partial: list what it did not check",
    );
    await expect(bad({ verification: { ...run, date: "yesterday" } })).rejects.toThrow("needs date (YYYY-MM-DD)");
    await expect(bad({ feasibility: { id: "glow" } })).rejects.toThrow("feasibility.name");
    await expect(bad({ readme_row: "| `glow` | a |\n# injected" })).rejects.toThrow("readme_row");
    await expect(bad({ style_card_line: "- `glow`: a\n# injected" })).rejects.toThrow("style_card_line");
    await expect(bad({ checklist: ["two\nlines"] })).rejects.toThrow("checklist");
    expect(await readFile(path.join(dir, "manifest.json"), "utf8")).toBe(before);
  });

  it("does not overwrite a shared file that is not what it should be", async () => {
    const dir = await copy();
    await writeFile(path.join(dir, "checklist.json"), "[]");
    await expect(addVariant(dir, bundle("glow"))).rejects.toThrow("checklist.json must hold a JSON object");
    expect(await readFile(path.join(dir, "checklist.json"), "utf8")).toBe("[]");
  });

  it("makes the tokens folder when the pack has none, and keeps CRLF files CRLF", async () => {
    const dir = await copy();
    await rm(path.join(dir, "tokens"), { recursive: true, force: true });
    const readme = (await readFile(path.join(dir, "README.md"), "utf8")).replace(/\r?\n/g, "\r\n");
    await writeFile(path.join(dir, "README.md"), readme);
    await addVariant(dir, bundle("glow"));
    expect((await json(dir, "tokens/tokens.json")).colors["glow-glow"].value).toBe("#29C7E6");
    const after = await readFile(path.join(dir, "README.md"), "utf8");
    expect(after.replace(/\r\n/g, "")).not.toContain("\n");
    expect(after).toContain("| `glow` | a glow that follows the spoken word |");
  });
});
