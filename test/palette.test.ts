import { writeFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import "../src/commands.js";
import { main } from "../src/cli/main.js";
import { checkPack } from "../src/pack/check/index.js";
import { loadPack } from "../src/pack/load.js";
import { contrast } from "../src/palette/colour.js";
import { derive, SLOT_NAMES } from "../src/palette/derive.js";
import { parseThemeMap, themeFromMap } from "../src/palette/map.js";
import { presets, resolvePalette } from "../src/palette/registry.js";
import { memoryIo } from "./helpers/io.js";
import { baseManifest, makePack } from "./helpers/pack.js";

const tokens = {
  colors: {
    ground: { value: "#101010", source: "chosen", from: "x" },
    ink: { value: "#FFFFFF", source: "chosen", from: "x" },
    accent: { value: "#FFCC00", source: "chosen", from: "x" },
    glow: { value: "#FFCC0080", source: "chosen", from: "x" },
    skin: { value: "#E0B090", source: "chosen", from: "x" },
  },
};

const map = {
  schema: "vn-design.theme-map/1",
  mode: "roles",
  roles: { ground: "bg", ink: "text", accent: "accent", glow: { slot: "accent" } },
  fixed: ["skin"],
  contrast: [{ fg: "ink", bg: "ground", min: 4.5 }],
};

const recipe = {
  name: "demo",
  params: { aspect: "9:16" },
  stages: {
    setup: { requires: [], record: ["projectId"], blocks: [{ block: "create_project", title: { $input: "title" } }] },
    rough: {
      requires: ["projectId"],
      record: ["items.main"],
      blocks: [
        { block: "color_clip", as: "main", color: { $token: "colors.ground.value" }, duration: 2 },
        { block: "preview", times: [1], checkpoint: "rough_cut" },
      ],
    },
  },
};

const palettePack = (themeMap: unknown = map, extra: Record<string, string> = {}) =>
  makePack({
    manifest: { ...baseManifest(), build: recipe },
    files: {
      "tokens/tokens.json": JSON.stringify(tokens),
      "tokens/theme-map.json": JSON.stringify(themeMap),
      ...extra,
    },
  });

describe("the preset palettes", () => {
  it("has the 24 presets, 15 dark and 9 light, with stable ids", () => {
    const all = presets();
    expect(all).toHaveLength(24);
    const modes = all.map((p) => resolvePalette(p.id).mode);
    expect(modes.filter((m) => m === "dark")).toHaveLength(15);
    expect(modes.filter((m) => m === "light")).toHaveLength(9);
    expect(new Set(all.map((p) => p.id)).size).toBe(24);
  });

  it("derives every slot as #RRGGBB, with readable text, for every preset", () => {
    for (const p of presets()) {
      const d = resolvePalette(p.id);
      for (const slot of SLOT_NAMES) expect(d.slots[slot], `${p.id} ${slot}`).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrast(d.slots.text, d.slots.bg), p.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(d.slots.muted, d.slots.bg), p.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(d.slots.accent_on, d.slots.accent), p.id).toBeGreaterThanOrEqual(3);
    }
  });

  it("finds a palette by id, by number or as custom:<bg>:<accent>, and refuses anything else", () => {
    expect(resolvePalette("plum-lavender").slots.accent).toBe("#D5B8F5");
    expect(resolvePalette("12").id).toBe("plum-lavender");
    expect(resolvePalette("custom:101211:d1fa65").slots).toMatchObject({ bg: "#101211", accent: "#D1FA65" });
    expect(() => resolvePalette("nope")).toThrow(/no palette nope/);
    expect(() => resolvePalette("custom:12:34")).toThrow(/no palette/);
  });

  it("lets a palette hand-pick a slot", () => {
    const d = derive({ id: "x", name: "x", bg: "#101010", accent: "#FFCC00", overrides: { secondary: "#22CC88" } });
    expect(d.slots.secondary).toBe("#22CC88");
  });

  it("keeps the supporting colours near the accent's hue", () => {
    const d = resolvePalette("charcoal-turquoise");
    // the second and third colours are shades of the accent, not another hue
    expect(contrast(d.slots.secondary, d.slots.accent)).toBeLessThan(2);
  });
});

describe("theme maps", () => {
  it("reads a map and refuses a wrong one", () => {
    expect(parseThemeMap(map).problems).toEqual([]);
    expect(parseThemeMap({ ...map, roles: { ground: "nope" } }).problems[0]).toMatch(/not a palette slot/);
    expect(parseThemeMap({ ...map, schema: "x" }).problems[0]).toMatch(/schema/);
    expect(parseThemeMap({ ...map, mode: "engine" }).problems[0]).toMatch(/engine.arg/);
  });

  it("gives each role its slot's colour and keeps an alpha byte", () => {
    const parsed = parseThemeMap(map).map;
    if (!parsed) throw new Error("map did not parse");
    const theme = themeFromMap(parsed, resolvePalette("plum-lavender"), tokens);
    expect(theme).toMatchObject({
      colors: { ground: { value: "#39243F" }, accent: { value: "#D5B8F5" }, glow: { value: "#D5B8F580" } },
    });
    expect(Object.keys(theme.colors as object)).not.toContain("skin");
  });
});

describe("--palette", () => {
  it("builds with the palette's colours", async () => {
    const dir = await palettePack();
    const pack = await loadPack(dir, undefined, "palette:plum-lavender");
    expect(pack.theme).toBe("palette:plum-lavender");
    expect(pack.palette).toMatchObject({ id: "plum-lavender", mode: "dark", bg: "#39243F" });
    const io = memoryIo();
    await writeFile(`${dir}/inputs.json`, JSON.stringify({ title: "T" }));
    await writeFile(`${dir}/facts.json`, JSON.stringify({ projectId: "p" }));
    const args = [
      "build",
      dir,
      "--stage",
      "rough",
      "--inputs",
      `${dir}/inputs.json`,
      "--facts",
      `${dir}/facts.json`,
      "--format",
      "json",
    ];
    expect(await main([...args, "--palette", "plum-lavender"], io)).toBe(0);
    expect(io.out.join("")).toContain("#39243F");
  });

  it("refuses --theme together with --palette, and a pack without a theme map", async () => {
    const dir = await palettePack();
    const io = memoryIo();
    await writeFile(`${dir}/inputs.json`, JSON.stringify({ title: "T" }));
    const args = ["plan", dir, "--inputs", `${dir}/inputs.json`];
    expect(await main([...args, "--theme", "a", "--palette", "b"], io)).toBe(2);
    expect(io.err.join("")).toMatch(/not both/);
    const bare = await makePack({ manifest: { ...baseManifest(), build: recipe } });
    await expect(loadPack(bare, undefined, "palette:plum-lavender")).rejects.toThrow(/no tokens\/theme-map.json/);
  });

  it("hands a pack that draws with its own script the colours as an argument and keeps its tokens", async () => {
    const dir = await palettePack({
      schema: "vn-design.theme-map/1",
      mode: "engine",
      engine: { arg: "custom:{bg}:{accent}" },
    });
    const pack = await loadPack(dir, undefined, "palette:plum-lavender");
    expect(pack.palette?.engineArg).toBe("custom:39243F:D5B8F5");
    expect((pack.tokens.colors as Record<string, { value: string }>).ground?.value).toBe("#101010");
  });

  it("shows plan lines for the palette", async () => {
    const dir = await palettePack();
    await writeFile(`${dir}/inputs.json`, JSON.stringify({ title: "T" }));
    const io = memoryIo();
    // the demo pack has a logo asset that plan may flag: only the palette lines matter here
    await main(["plan", dir, "--inputs", `${dir}/inputs.json`, "--palette", "17", "--format", "text"], io);
    expect(io.out.join("")).toContain("palette pearl-white-cobalt-blue (Pearl White & Cobalt Blue, light background)");
  });
});

describe("pack check and the palette commands", () => {
  it("accepts a good map and names unmapped roles", async () => {
    const ok = await checkPack(await palettePack(), { public: false });
    expect(ok.problems.filter((p) => p.rule === "tokens.palette")).toEqual([]);
    const bad = await checkPack(await palettePack({ ...map, roles: { ground: "bg" }, fixed: [] }), { public: false });
    expect(bad.problems.find((p) => p.rule === "tokens.palette")?.message).toMatch(
      /no mapping and not fixed: ink, accent, glow, skin/,
    );
  });

  it("warns where the pack's contrast pairs fall short with a preset", async () => {
    const r = await checkPack(await palettePack({ ...map, contrast: [{ fg: "accent", bg: "ground", min: 12 }] }), {
      public: false,
    });
    expect(r.warnings.find((w) => w.rule === "tokens.palette")?.message).toMatch(/contrast falls short/);
  });

  it("lists and shows palettes", async () => {
    const list = memoryIo();
    expect(await main(["palette", "list", "--format", "text"], list)).toBe(0);
    expect(list.out.join("")).toContain("24 palettes");
    const table = memoryIo();
    expect(await main(["palette", "table", "--format", "text"], table)).toBe(0);
    expect(table.out.join("")).toContain("| 12 | Plum & Lavender | #39243F | #D5B8F5 | dark |");
    expect(table.out.join("")).toContain("keep");
    const show = memoryIo();
    expect(await main(["palette", "show", "custom:101211:D1FA65", "--format", "text"], show)).toBe(0);
    expect(show.out.join("")).toContain("accent_on");
  });
});
