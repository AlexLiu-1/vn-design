import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkPack } from "../../../../src/pack/check/index.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = async (rel: string) => JSON.parse(await readFile(path.join(dir, rel), "utf8"));

describe("the sample pack cover-Higgsfield", () => {
  it("pack check --public passes", async () => {
    expect((await checkPack(dir, { public: true })).problems).toEqual([]);
  });

  it("is a cover pack that takes a photo and a headline and declares its credit and upload steps", async () => {
    const manifest = await json("manifest.json");
    expect(manifest.kind).toEqual(["cover"]);
    expect(manifest.inputs.filter((i: { optional?: boolean }) => !i.optional).map((i: { id: string }) => i.id)).toEqual(
      ["base_photo", "headline"],
    );
    const vn = manifest.vn as { credit_steps: string[]; uploads_user_media: string[] };
    expect(vn.credit_steps).toHaveLength(1);
    expect(vn.uploads_user_media).toHaveLength(1);
  });

  it("has the six layouts, each described by ratios of the frame", async () => {
    const layouts = await json("layouts/layouts.json");
    expect(Object.keys(layouts.archetypes).filter((k) => !k.startsWith("_"))).toEqual([
      "A_split_transformation",
      "B_sunlit_editorial",
      "C_white_studio_proof",
      "D_cinematic_spectacle",
      "E_documentary_quote",
      "F_host_reaction",
    ]);
  });

  it("keeps the headline's accent colour and the safe corner in its tokens", async () => {
    const tokens = await json("tokens/tokens.json");
    expect(tokens.colors.accent.value).toBe("#D2FD02");
    expect(tokens.spacing.safe_zone_width.value).toBe(0.18);
    expect(tokens.spacing.safe_zone_height.value).toBe(0.14);
  });
});
