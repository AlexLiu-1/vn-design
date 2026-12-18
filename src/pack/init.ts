import { constants } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { UsageError } from "../cli/errors.js";
import type { Io } from "../cli/io.js";
import { type MediaSpecs, probe } from "../media/ffprobe.js";
import { platformInfo } from "../platform/index.js";
import { exists } from "./files.js";
import { type Json, KNOWN_KINDS, type PackKind, SPEC_VERSION } from "./types.js";
import { DEFAULT_MIN_VERSION } from "./version.js";

const CORE_FOLDERS = ["00-style-board", "source", "tokens", "reusable", "example"];
const KIND_FOLDERS: Record<PackKind, string[]> = {
  "video-style": [
    "01-keyframes",
    "02-opening/frames",
    "03-ending/frames",
    "04-captions",
    "05-stickers-overlays",
    "06-transitions-fx",
    "07-audio",
    "08-voice",
    "09-camera-lighting",
  ],
  courseware: ["pages"],
  "clip-slicing": ["selection"],
  effects: ["builds"],
  cover: ["layouts"],
};
const CAWCUT_FOLDER = "cawcut";
const SOURCE_RIGHTS =
  "Third-party creator's work. Reference only: do not publish its picture, voice, text, handle or series name.";

export interface InitOptions {
  name: string;
  kinds: PackKind[];
  cawcut: boolean;
  source?: string;
  language: string;
  noCopy: boolean;
}

export interface InitResult {
  pack: string;
  kind: string[];
  cawcut: boolean;
  vnInboxCopy: string | null;
  specs: MediaSpecs | null;
  warnings: string[];
}

const readme = (name: string, kinds: string[], date: string) => `# Style pack ${name}

> One sentence on what this style is (to fill in). Kind: ${kinds.join(", ")}.

## Read first

| File | Content |
|---|---|
| [00-style-board/](00-style-board/) | one image that explains the style |
| [style-card.md](style-card.md) | style card: core plus the modules of the chosen kinds |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | asset index, cost and privacy declaration (\`vn\`), replaceable inputs (\`inputs\`) |
| [tokens/tokens.json](tokens/tokens.json) | design tokens: colors, fonts, type scale |

## Rules

1. Assets marked \`reference-only\` are for analysis and comparison only. They never appear in published output and never ship in a public pack.
2. Output uses only what is in \`reusable/\`: VN presets and your own media.
3. Resource order: VN presets, your own media, local tools, CawCut (only when enabled), other AI. Quote any credit-spending step and get consent first; after a refusal, do not suggest it again.
4. Steps that upload the user's media need the user's consent first and are listed in \`vn.uploads_user_media\`.
5. Account-private ids (workflow ids, asset ids, signed URLs) live only in a local \`local.json\`, never in a public pack.

## Build

The recipe is the \`build\` block of [manifest.json](manifest.json) (or one file in \`builds/\` for each style of a pack with variants), made of vn-design's blocks; [coverage.json](coverage.json) says what it makes of each unit of the reference.

1. \`vn-design plan <pack> --inputs example/inputs.json\`: the steps, checkpoints, credits and uploads.
2. \`vn-design build <pack> --stage setup --inputs example/inputs.json\`, then \`rough\`, \`style\` and \`export\` with \`--facts\`: the VN calls of each stage.
3. After a run in VN, add it to \`verification.json\`.

## Status

- Version 0.1, created ${date}, in analysis.
`;

function manifest(name: string, kinds: string[], cawcut: boolean, date: string): Json {
  const docs: Json = { style_card: "style-card.md", prompts: "prompts.md" };
  if (cawcut) docs.cawcut = `${CAWCUT_FOLDER}/README.md`;
  return {
    pack: name,
    version: "0.1",
    spec_version: SPEC_VERSION,
    kind: kinds,
    created: date,
    summary: "",
    docs,
    source: "source/source.json",
    vn: {
      min_version: DEFAULT_MIN_VERSION,
      verified_on: null,
      pro_required: [],
      credit_steps: [],
      uploads_user_media: [],
    },
    inputs: [],
    cawcut: { enabled: cawcut, references: [] },
    rights_legend: {
      "reference-only":
        "from the third-party reference; analysis and comparison only, never in published output, never shipped in a public pack",
      reusable: "ours; safe to use in output and to ship",
    },
    for_generation_legend:
      "true = recommended CawCut generation reference (1-3 per node, only when cawcut.enabled); false = analysis and acceptance check only",
    assets: [],
  };
}

function validName(name: string): boolean {
  return name.trim() !== "" && name !== "." && name !== ".." && !/[\\/]/.test(name);
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** Create a spec 2.1 pack skeleton under the platform's packs root. */
export async function initPack(opts: InitOptions, io: Io): Promise<InitResult> {
  if (!validName(opts.name)) throw new UsageError(`pack name must be a single folder name: ${opts.name}`);
  const kinds = [...new Set(opts.kinds.length ? opts.kinds : (["video-style"] as PackKind[]))];
  for (const k of kinds) {
    if (!(KNOWN_KINDS as readonly string[]).includes(k))
      throw new UsageError(`unknown kind: ${k} (known: ${KNOWN_KINDS.join(", ")})`);
  }
  const platform = platformInfo(io);
  const pack = path.join(platform.packsRoot, opts.name);
  if (await exists(path.join(pack, "manifest.json"))) {
    throw new UsageError(`pack already exists: ${pack} (pick another name or edit it)`);
  }
  const src = opts.source ? path.resolve(io.cwd, opts.source) : null;
  if (src && !(await exists(src))) throw new UsageError(`reference not found: ${src}`);

  const folders = [...CORE_FOLDERS, ...kinds.flatMap((k) => KIND_FOLDERS[k]), ...(opts.cawcut ? [CAWCUT_FOLDER] : [])];
  for (const f of folders) await mkdir(path.join(pack, ...f.split("/")), { recursive: true });

  let inboxCopy: string | null = null;
  if (src && platform.vnInboxDir && !opts.noCopy) {
    inboxCopy = path.join(platform.vnInboxDir, `${opts.name}${path.extname(src).toLowerCase()}`);
    await mkdir(platform.vnInboxDir, { recursive: true });
    // COPYFILE_FICLONE makes an APFS clone when possible and falls back to a plain copy.
    if (!(await exists(inboxCopy))) await copyFile(src, inboxCopy, constants.COPYFILE_FICLONE);
  }

  const warnings: string[] = [];
  let specs: MediaSpecs | null = null;
  if (src) {
    specs = await probe(src, io);
    if (!specs)
      warnings.push(`ffprobe not found, reference specs not recorded. Install it: ${platform.ffmpegInstallHint}`);
  }

  const date = new Date().toISOString().slice(0, 10);
  await writeJson(path.join(pack, "source", "source.json"), {
    // The record names the reference by file name; its folder is nobody else's business.
    original_file: src ? path.basename(src) : null,
    vn_inbox_copy: inboxCopy,
    ...(specs ?? {}),
    language: opts.language,
    rights: SOURCE_RIGHTS,
  });
  await writeJson(path.join(pack, "manifest.json"), manifest(opts.name, kinds, opts.cawcut, date));
  await writeFile(path.join(pack, "README.md"), readme(opts.name, kinds, date));
  await writeJson(path.join(pack, "tokens", "tokens.json"), {});
  await writeJson(path.join(pack, "checklist.json"), { items: [] });
  await writeJson(path.join(pack, "feasibility.json"), { effects: [] });
  await writeJson(path.join(pack, "unrecovered.json"), { items: [] });
  await writeJson(path.join(pack, "coverage.json"), { unit: "scene", items: [] });
  await writeJson(path.join(pack, "example", "inputs.json"), {});

  return { pack, kind: kinds, cawcut: opts.cawcut, vnInboxCopy: inboxCopy, specs, warnings };
}
