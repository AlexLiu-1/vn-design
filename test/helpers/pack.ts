import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

type Json = Record<string, unknown>;

/** The folder of a sample pack of this repository: packs/<category>/<name>. */
export function samplePackDir(category: string, name: string): string {
  return path.resolve(import.meta.dirname, "..", "..", "packs", category, name);
}

export function baseManifest(): Json {
  return {
    pack: "demo",
    version: "0.1",
    spec_version: "2.1",
    kind: ["video-style"],
    created: "2026-11-27",
    summary: "A minimal valid pack used by tests.",
    docs: { style_card: "style-card.md", prompts: "prompts.md" },
    source: "source/source.json",
    vn: {
      min_version: { windows: "0.6.4.282", macos: "1.7.0" },
      verified_on: null,
      pro_required: [],
      credit_steps: [],
      uploads_user_media: [],
    },
    inputs: [{ id: "title", role: "title", type: "text", count: 1 }],
    cawcut: { enabled: false, references: [] },
    assets: [
      {
        path: "reusable/logo.png",
        rights: "reusable",
        for_generation: false,
        origin: "made by the team",
        license: "CC0-1.0",
      },
    ],
  };
}

function checklist(n: number): Json {
  return { items: Array.from({ length: n }, (_, i) => ({ id: `C${i + 1}`, text: `Check number ${i + 1}` })) };
}

function baseFiles(): Record<string, string | Buffer> {
  return {
    "README.md": "# demo\n",
    "style-card.md": "# Style card\n\nAccent colour #FFCC00, titles in Inter.\n",
    "prompts.md": "# Prompts\n",
    "source/source.json": "{}\n",
    "reusable/logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    "tokens/tokens.json": JSON.stringify({
      colors: { accent: { value: "#FFCC00", source: "measured", from: "reference.mp4@00:01" } },
      fonts: { title: { family: "Inter", source: "seen", from: "reference.mp4@00:02" } },
    }),
    "checklist.json": JSON.stringify(checklist(8)),
    "feasibility.json": JSON.stringify({
      effects: [
        {
          id: "E1",
          name: "grid",
          status: "supported",
          vn: { tool: "add_overlay" },
          alternative: "",
          ref: "00:00-00:02",
          deviation: "",
        },
      ],
    }),
    "unrecovered.json": JSON.stringify({ items: [] }),
    "coverage.json": JSON.stringify({
      unit: "scene",
      items: [{ ref: "00:00-00:02", what: "the grid", status: "aligned", how: "rough: grid_cells" }],
    }),
    "verification.json": JSON.stringify({
      runs: [
        {
          date: "2026-12-10",
          platform: "windows",
          vn_version: "0.5.2.230",
          inputs: "example/inputs.json",
          checked: ["sequence ran"],
          not_checked: ["macOS"],
          result: "partial",
        },
      ],
    }),
    "example/inputs.json": JSON.stringify({ title: "Hello" }),
  };
}

export interface MakePackOptions {
  /** Shallow overrides of the manifest; a value of undefined removes the key. */
  manifest?: Json;
  /** Extra or replacement files; null removes a base file. */
  files?: Record<string, string | Buffer | null>;
  /** Folder name of the pack inside the temporary directory. */
  name?: string;
}

/** Write a pack that passes every check, then apply the overrides. Returns the pack folder. */
export async function makePack(opts: MakePackOptions = {}): Promise<string> {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "vnd-pack-"));
  const dir = path.join(tmp, opts.name ?? "demo");
  const manifest: Json = { ...baseManifest() };
  for (const [k, v] of Object.entries(opts.manifest ?? {})) {
    if (v === undefined) delete manifest[k];
    else manifest[k] = v;
  }
  const files: Record<string, string | Buffer | null> = {
    ...baseFiles(),
    "manifest.json": JSON.stringify(manifest, null, 2),
    ...opts.files,
  };
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue;
    const file = path.join(dir, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  return dir;
}
