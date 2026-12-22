import { readFileSync } from "node:fs";
import path from "node:path";
import { makePack, samplePackDir } from "./pack.js";

/** The city-grid-beat sample pack: its folder and its manifest, so tests use what the pack ships. */
export const gridSampleDir = samplePackDir("montage", "city-grid-beat");
export const gridSampleManifest = JSON.parse(readFileSync(path.join(gridSampleDir, "manifest.json"), "utf8"));
const sampleRecipe = gridSampleManifest.build as Record<string, unknown>;

export const gridParams = {
  rows: 3,
  cols: 3,
  aspect: "9:16",
  duration_sec: 12,
  intro_sec: 1,
  title_y: 0.45,
  title_size: 48,
  min_gap_sec: 0.4,
  fallback_interval_sec: 0.5,
  background: "black",
  reveal_order: "row-major",
  export_resolution: 1080,
};

export const gridInputs = [
  { id: "main_image", role: "main image", type: "image", count: 1 },
  { id: "title", role: "title", type: "text", count: 1, constraints: { maxChars: 20 } },
  { id: "music", role: "own music", type: "audio", count: 1, optional: true },
];

export function presets(ids: { music?: string | null; cellIn?: string | null; font?: string | null } = {}) {
  const cellIn = ids.cellIn === undefined ? "anim_zoom_in" : ids.cellIn;
  return JSON.stringify({
    catalogVersion: null,
    presets: {
      music: { kind: "music", id: ids.music === undefined ? "music_1" : ids.music, pro: false },
      cell_in: {
        kind: "clip_animation",
        id: cellIn === null ? null : `in/${cellIn}`,
        tool_value: cellIn,
        pro: false,
      },
      title_font: { kind: "font", id: ids.font === undefined ? null : ids.font, pro: false },
    },
  });
}

/** A valid pack with a grid-beat build block, VN presets and a 1080x1920 example image entry. */
export function makeGridPack(
  opts: { presets?: string; params?: Record<string, unknown>; inputs?: Record<string, unknown>[] } = {},
): Promise<string> {
  return makePack({
    manifest: {
      inputs: opts.inputs ?? gridInputs,
      build: { ...sampleRecipe, params: { ...gridParams, ...opts.params } },
    },
    files: {
      "reusable/vn-presets.json": opts.presets ?? presets(),
      "example/inputs.json": JSON.stringify({ main_image: "city.png", title: "Night city" }),
    },
  });
}
