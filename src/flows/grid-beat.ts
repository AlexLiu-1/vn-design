import { UsageError } from "../cli/errors.js";
import type { LoadedPack } from "../pack/load.js";
import { isObject, type Json } from "../pack/types.js";
import { PREVIEW_MAX_SIZE } from "../sequence/invariants.js";
import type { Facts, Stage } from "../sequence/types.js";
import { pickBeats } from "./beats.js";
import { gridCells, type RevealOrder, revealOrder } from "./geometry.js";
import { PROJECT, StepList } from "./steps.js";

export interface GridBeatParams {
  rows: number;
  cols: number;
  aspect: string;
  duration_sec: number;
  intro_sec: number;
  min_gap_sec: number;
  fallback_interval_sec: number;
  background: string;
  reveal_order: RevealOrder;
  export_resolution: number;
}

export interface FlowInput {
  pack: LoadedPack;
  inputs: Record<string, string>;
  facts: Facts;
  stage: Stage;
}

export interface StageResult {
  steps: StepList;
  needsFacts: string[];
  notes: string[];
}

const ANIMATION_SEC = 0.3;
const PREVIEW_OFFSET_SEC = 0.2;
const END_MARGIN_SEC = 0.5;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const cell = (index: number) => ({ $ref: "grid", index });

function presetId(pack: LoadedPack, role: string): string | null {
  const id = pack.presets[role]?.id;
  return typeof id === "string" && id ? id : null;
}

/**
 * The value a tool takes for a preset. search_resources gives clip animations an id of "<slot>/<tool_value>";
 * set_animation wants the tool_value.
 */
function presetToolValue(pack: LoadedPack, role: string): string | null {
  const p = pack.presets[role];
  if (typeof p?.tool_value === "string" && p.tool_value) return p.tool_value;
  const id = presetId(pack, role);
  return id ? (id.split("/").pop() ?? null) : null;
}

/** Every stage ends with the agent recording its latest revision, so later pauses can find the user's edits. */
const withRevision = (facts: string[]) => [...facts, "revision"];

function token(pack: LoadedPack, group: string, name: string, field: string): string | undefined {
  const g = pack.tokens[group];
  const leaf = isObject(g) ? (g as Json)[name] : undefined;
  const v = isObject(leaf) ? leaf[field] : undefined;
  return typeof v === "string" && v ? v : undefined;
}

function requireInput(inputs: Record<string, string>, id: string, stage: Stage): string {
  const v = inputs[id];
  if (!v) throw new UsageError(`inputs.${id} is required for stage ${stage}`);
  return v;
}

function requireProject(f: Facts, stage: Stage): void {
  if (!f.projectId) throw new UsageError(`facts.projectId is required for stage ${stage}`);
}

function requireImage(f: Facts, stage: Stage): NonNullable<Facts["image"]> {
  const img = f.image;
  if (!img?.path || !(img.width > 0) || !(img.height > 0)) {
    throw new UsageError(`facts.image (path, width, height) is required for stage ${stage}`);
  }
  return img;
}

function requireGrid(f: Facts, count: number, stage: Stage): void {
  if ((f.items?.grid?.length ?? 0) !== count) {
    throw new UsageError(`facts.items.grid with ${count} ids is required for stage ${stage}`);
  }
}

function setup(p: GridBeatParams, { pack, inputs }: FlowInput): StageResult {
  const s = new StepList();
  const musicId = presetId(pack, "music");
  const ownMusic = inputs.music;
  if (!musicId && !ownMusic)
    throw new UsageError("stage setup needs a music preset id in vn-presets.json or inputs.music");
  s.add(
    "create_project",
    { title: inputs.title || pack.name, aspectRatio: p.aspect },
    { saveAs: "project", rebase: "bound" },
  );
  s.add(
    "add_clips",
    { projectId: PROJECT, clips: [{ color: p.background, durationSec: p.duration_sec }] },
    { saveAs: "background", rebase: "bound" },
  );
  // The user's own music wins; the pack's library track is the default when they bring none.
  const source = ownMusic ? { path: ownMusic } : { musicId };
  s.add(
    "add_audio",
    { projectId: PROJECT, atSec: 0, durationSec: p.duration_sec, kind: "music", ...source },
    { saveAs: "music", rebase: "bound" },
  );
  s.add("analyze_music", { projectId: PROJECT, itemId: { $ref: "music", index: 0 } });
  const detect = !ownMusic
    ? "If analyze_music returns no beats, run detect_beats (free; VN identifies library music by id and uploads nothing), then analyze_music again."
    : "If analyze_music returns no beats: detect_beats uploads the user's music to VN's server, so ask first; if they decline, record music.beatSource as interval.";
  return {
    steps: s,
    needsFacts: withRevision([
      "projectId",
      "items.background",
      "items.music",
      "music.beatsSec",
      "music.beatSource",
      "image",
    ]),
    notes: [detect],
  };
}

function rough(p: GridBeatParams, { inputs, facts }: FlowInput): StageResult {
  requireProject(facts, "rough");
  const image = requireImage(facts, "rough");
  const path = requireInput(inputs, "main_image", "rough");
  const cells = gridCells({ rows: p.rows, cols: p.cols, image, aspect: p.aspect });
  const order = revealOrder(p.rows, p.cols, p.reveal_order);
  const forcedInterval = facts.music?.beatSource === "interval";
  if (!forcedInterval && !facts.music?.beatsSec) {
    throw new UsageError("facts.music.beatsSec (or music.beatSource interval) is required for stage rough");
  }
  const beats = forcedInterval ? undefined : facts.music?.beatsSec;
  const pick = pickBeats({
    beatsSec: beats,
    count: cells.length,
    startSec: p.intro_sec,
    endSec: p.duration_sec - END_MARGIN_SEC,
    minGapSec: p.min_gap_sec,
    fallbackIntervalSec: p.fallback_interval_sec,
  });
  const overlays = order.map((cellIndex, k) => {
    const c = cells[cellIndex] as (typeof cells)[number];
    const atSec = pick.times[k] as number;
    return { path, atSec, durationSec: round3(p.duration_sec - atSec), fit: "fill", frame: c.frame, crop: c.crop };
  });
  const s = new StepList();
  s.add("add_overlay", { projectId: PROJECT, overlays }, { saveAs: "grid", rebase: "bound" });
  const t = pick.times;
  const at = (i: number) => round3((t[i] as number) + PREVIEW_OFFSET_SEC);
  s.add(
    "preview_frames",
    {
      projectId: PROJECT,
      timesSec: [at(0), at(Math.floor((t.length - 1) / 2)), at(t.length - 1)],
      maxSize: PREVIEW_MAX_SIZE,
    },
    { checkpoint: "rough_cut" },
  );
  const note =
    pick.source === "beats"
      ? "Cells appear on the music's beats."
      : forcedInterval
        ? `No beats used: cells appear every ${p.fallback_interval_sec} s.`
        : `Not enough usable beats: cells appear every ${p.fallback_interval_sec} s.`;
  return { steps: s, needsFacts: withRevision(["items.grid"]), notes: [note] };
}

function style(p: GridBeatParams, { pack, inputs, facts }: FlowInput): StageResult {
  requireProject(facts, "style");
  const count = p.rows * p.cols;
  requireGrid(facts, count, "style");
  const s = new StepList();
  const notes: string[] = [];
  const cellIn = presetToolValue(pack, "cell_in");
  if (cellIn) {
    const durationSec = Math.min(ANIMATION_SEC, p.min_gap_sec);
    for (let k = 0; k < count; k++) {
      s.add(
        "set_animation",
        { projectId: PROJECT, itemId: cell(k), in: { id: cellIn, durationSec } },
        { targets: [cell(k)] },
      );
    }
  } else {
    notes.push("No cell_in animation preset id: cell animations skipped.");
  }
  const needs = ["items.title"];
  if (p.intro_sec > 0) {
    const font = presetToolValue(pack, "title_font") ?? token(pack, "fonts", "title", "vn_font_id");
    if (!font) notes.push("No title_font preset: the title uses VN's default font.");
    const color = token(pack, "colors", "accent", "value");
    s.add(
      "add_text",
      {
        projectId: PROJECT,
        content: requireInput(inputs, "title", "style"),
        atSec: 0,
        durationSec: p.intro_sec,
        ...(font ? { font } : {}),
        ...(color ? { color } : {}),
      },
      { saveAs: "title" },
    );
  } else {
    needs.pop();
    notes.push("intro_sec is 0: no title, so it cannot cover the first cell.");
  }
  s.add(
    "preview_frames",
    {
      projectId: PROJECT,
      timesSec: [round3(p.intro_sec / 2), round3(p.duration_sec - END_MARGIN_SEC)],
      maxSize: PREVIEW_MAX_SIZE,
    },
    { checkpoint: "styled" },
  );
  return { steps: s, needsFacts: withRevision(needs), notes };
}

function exportStage(p: GridBeatParams, { facts }: FlowInput): StageResult {
  requireProject(facts, "export");
  const s = new StepList();
  s.add(
    "preview_frames",
    {
      projectId: PROJECT,
      timesSec: [END_MARGIN_SEC, round3(p.duration_sec / 2), round3(p.duration_sec - END_MARGIN_SEC)],
      maxSize: PREVIEW_MAX_SIZE,
    },
    { checkpoint: "pre_export" },
  );
  s.add("export_project", { projectId: PROJECT, resolution: p.export_resolution });
  return { steps: s, needsFacts: ["export.outputPath"], notes: [] };
}

function replace(p: GridBeatParams, { inputs, facts }: FlowInput): StageResult {
  requireProject(facts, "replace");
  const image = requireImage(facts, "replace");
  requireGrid(facts, p.rows * p.cols, "replace");
  const path = requireInput(inputs, "main_image", "replace");
  if (image.path !== path) {
    throw new UsageError(
      "facts.image.path must be the new inputs.main_image for stage replace (inspect_media the new photo)",
    );
  }
  const cells = gridCells({ rows: p.rows, cols: p.cols, image, aspect: p.aspect });
  const order = revealOrder(p.rows, p.cols, p.reveal_order);
  const s = new StepList();
  order.forEach((cellIndex, k) => {
    const c = cells[cellIndex] as (typeof cells)[number];
    s.add("replace_media", { projectId: PROJECT, itemId: cell(k), path }, { targets: [cell(k)] });
    s.add(
      "update_overlay",
      { projectId: PROJECT, itemId: cell(k), frame: c.frame, crop: c.crop },
      { targets: [cell(k)] },
    );
  });
  return {
    steps: s,
    needsFacts: withRevision([]),
    notes: ["Each cell is replaced separately: VN has no one-shot replace of shared media."],
  };
}

/** "One picture cut into a grid, cells appear on the beat": the first flow vn-design builds. */
export function gridBeat(input: FlowInput): StageResult {
  const p = input.pack.build?.params as unknown as GridBeatParams;
  switch (input.stage) {
    case "setup":
      return setup(p, input);
    case "rough":
      return rough(p, input);
    case "style":
      return style(p, input);
    case "export":
      return exportStage(p, input);
    case "replace":
      return replace(p, input);
  }
}
