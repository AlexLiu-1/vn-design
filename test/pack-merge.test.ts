import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/cli/errors.js";
import { mergeAssets } from "../src/pack/merge.js";
import { makePack } from "./helpers/pack.js";

async function assets(dir: string): Promise<Record<string, unknown>[]> {
  return JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8")).assets;
}

describe("mergeAssets", () => {
  it("merge inserts with defaults", async () => {
    const dir = await makePack();
    expect(await mergeAssets(dir, [{ path: "01-keyframes/a.jpg", shows: "title card" }])).toBe(2);
    expect((await assets(dir))[1]).toEqual({
      rights: "reference-only",
      for_generation: false,
      use: ["visual reference"],
      path: "01-keyframes/a.jpg",
      shows: "title card",
    });
  });

  it("merge omits cawcut_asset_id when cawcut disabled", async () => {
    const dir = await makePack();
    await mergeAssets(dir, [{ path: "a.jpg" }]);
    expect((await assets(dir))[1]).not.toHaveProperty("cawcut_asset_id");
  });

  it("merge adds an empty cawcut_asset_id when cawcut enabled", async () => {
    const dir = await makePack({ manifest: { cawcut: { enabled: true, references: [] } } });
    await mergeAssets(dir, [{ path: "a.jpg" }]);
    expect((await assets(dir))[1]).toHaveProperty("cawcut_asset_id", null);
  });

  it("merge keeps existing cawcut_asset_id", async () => {
    const dir = await makePack({
      manifest: {
        cawcut: { enabled: true, references: [] },
        assets: [{ path: "a.jpg", rights: "reusable", cawcut_asset_id: "id_1" }],
      },
    });
    await mergeAssets(dir, [{ path: "a.jpg", shows: "updated" }]);
    expect((await assets(dir))[0]).toMatchObject({
      path: "a.jpg",
      cawcut_asset_id: "id_1",
      shows: "updated",
      rights: "reusable",
    });
  });

  it("merge replaces by path and keeps order", async () => {
    const dir = await makePack();
    await mergeAssets(dir, [{ path: "b.jpg" }, { path: "reusable/logo.png", shows: "logo" }]);
    const list = await assets(dir);
    expect(list.map((a) => a.path)).toEqual(["reusable/logo.png", "b.jpg"]);
    expect(list[0]).toMatchObject({ rights: "reusable", shows: "logo" });
  });

  it("rejects entries without a path", async () => {
    const dir = await makePack();
    await expect(mergeAssets(dir, [{ shows: "x" }])).rejects.toBeInstanceOf(UsageError);
  });

  it("rejects a pack without a usable manifest", async () => {
    const dir = await makePack({ files: { "manifest.json": null } });
    await expect(mergeAssets(dir, [{ path: "a.jpg" }])).rejects.toBeInstanceOf(UsageError);
  });
});
