import { UsageError } from "../../cli/errors.js";
import type { Cell } from "../../flows/geometry.js";
import { PROJECT } from "../../flows/steps.js";
import { PREVIEW_MAX_SIZE } from "../../sequence/invariants.js";
import type { ArgSpec, BlockSpec } from "../types.js";
import { VN_ASPECT_RATIOS, VN_CAPTION_STYLES, VN_COLORS } from "../vn.js";

/** add_overlay takes at most this many overlays per call. */
const MAX_OVERLAYS_PER_CALL = 30;
/** add_clips takes at most this many files per call. */
const MAX_CLIPS_PER_CALL = 30;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Shortest item VN accepts (durationSec in add_clips, add_overlay, add_text). */
const MIN_DURATION = 0.05;
const item = (ref: string, index: number) => ({ $ref: ref, index });

/** Look of VN text (titles, imported captions): where it sits, how big, aligned, outlined. */
const TEXT_LOOK_ARGS = {
  font: { type: "string", nullable: true },
  color: { type: "string", nullable: true },
  x: { type: "number", min: 0, max: 1 },
  y: { type: "number", min: 0, max: 1 },
  font_size: { type: "number", min: 1, max: 400 },
  alignment: { type: "string", enum: ["left", "center", "right"] },
  stroke_color: { type: "string" },
  stroke_width: { type: "number", min: 0, max: 20 },
} as const satisfies Record<string, ArgSpec>;

/** The text look arguments the block was given, as VN's field names. */
function textLook(a: Record<string, unknown>, where: string, block: string): Record<string, unknown> {
  if (a.stroke_width !== undefined && !a.stroke_color) {
    throw new UsageError(`${where} ${block}.stroke_width: needs stroke_color`);
  }
  return {
    ...(a.font ? { font: a.font } : {}),
    ...(a.color ? { color: a.color } : {}),
    ...(a.x !== undefined ? { x: a.x } : {}),
    ...(a.y !== undefined ? { y: a.y } : {}),
    ...(a.font_size !== undefined ? { fontSize: a.font_size } : {}),
    ...(a.alignment ? { alignment: a.alignment } : {}),
    ...(a.stroke_color ? { strokeColor: a.stroke_color } : {}),
    ...(a.stroke_width !== undefined ? { strokeWidth: a.stroke_width } : {}),
  };
}

/** A new project with the pack's canvas. */
export const createProjectBlock: BlockSpec = {
  name: "create_project",
  kind: "output",
  args: {
    title: { type: "string" },
    aspect: { type: "string", required: true, enum: VN_ASPECT_RATIOS },
  },
  run(a, ctx) {
    const title = (a.title as string | undefined) || ctx.pack.name;
    ctx.steps.add("create_project", { title, aspectRatio: a.aspect }, { saveAs: "project", rebase: "bound" });
  },
};

/** A color block on the main track (overlays must start inside the main track). */
export const colorClipBlock: BlockSpec = {
  name: "color_clip",
  kind: "output",
  needsAs: true,
  args: {
    color: { type: "string", required: true },
    duration: { type: "number", required: true, min: MIN_DURATION },
  },
  run(a, ctx) {
    const color = a.color as string;
    if (!(VN_COLORS.includes(color) || /^#[0-9A-Fa-f]{6}$/.test(color))) {
      throw new UsageError(`${ctx.where} color_clip.color: must be a VN color name or #RRGGBB`);
    }
    ctx.steps.add(
      "add_clips",
      { projectId: PROJECT, clips: [{ color: a.color, durationSec: a.duration }] },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

/** The user's videos and pictures on the main track, in order (VN copies the files into the project). */
export const mediaClipsBlock: BlockSpec = {
  name: "media_clips",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "string[]", required: true, fromInput: true },
    duration: { type: "number", min: MIN_DURATION },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    scale: { type: "string", enum: ["fill", "fit"] },
  },
  run(a, ctx) {
    const paths = a.paths as string[];
    if (paths.length === 0) throw new UsageError(`${ctx.where} media_clips.paths: needs at least one file`);
    const { duration, trim_start: from, trim_end: to } = a as Record<string, number | undefined>;
    const trimmed = from !== undefined || to !== undefined;
    if (duration !== undefined && trimmed) {
      throw new UsageError(`${ctx.where} media_clips: use duration or trim_start/trim_end, not both`);
    }
    if (trimmed && paths.length > 1) {
      throw new UsageError(
        `${ctx.where} media_clips.${from !== undefined ? "trim_start" : "trim_end"}: only for one file`,
      );
    }
    if (to !== undefined && to <= (from ?? 0)) {
      throw new UsageError(`${ctx.where} media_clips.trim_end: must be after trim_start`);
    }
    const clips = paths.map((path) => ({
      path,
      ...(duration !== undefined ? { durationSec: duration } : {}),
      ...(from !== undefined ? { trimStartSec: from } : {}),
      ...(to !== undefined ? { trimEndSec: to } : {}),
    }));
    for (let i = 0; i < clips.length; i += MAX_CLIPS_PER_CALL) {
      ctx.steps.add(
        "add_clips",
        {
          projectId: PROJECT,
          clips: clips.slice(i, i + MAX_CLIPS_PER_CALL),
          ...(a.scale ? { scaleMode: a.scale } : {}),
        },
        { saveAs: ctx.as ?? null, rebase: "bound" },
      );
    }
  },
};

/** The user's own music, or else the pack's VN library track; then read its beats. */
export const musicBlock: BlockSpec = {
  name: "music",
  kind: "output",
  needsAs: true,
  args: {
    library_id: { type: "string", nullable: true },
    own_path: { type: "string", fromInput: true },
    duration: { type: "number", required: true, min: MIN_DURATION },
  },
  run(a, ctx) {
    const own = a.own_path as string | undefined;
    const library = a.library_id as string | null | undefined;
    if (!own && !library) {
      throw new UsageError(`stage ${ctx.stage} needs a music preset id in vn-presets.json or inputs.music`);
    }
    // The user's own music wins; the pack's library track is the default when they bring none.
    const source = own ? { path: own } : { musicId: library };
    const as = ctx.as as string;
    ctx.steps.add(
      "add_audio",
      { projectId: PROJECT, atSec: 0, durationSec: a.duration, kind: "music", ...source },
      { saveAs: as, rebase: "bound" },
    );
    ctx.steps.add("analyze_music", { projectId: PROJECT, itemId: item(as, 0) });
    ctx.notes.push(
      own
        ? "If analyze_music returns no beats: detect_beats uploads the user's music to VN's server, so ask first; if they agree, follow the job with get_job and record its beatsSec (no second analyze_music); if they decline, record music.beatSource as interval."
        : "If analyze_music returns no beats, run detect_beats (free; VN identifies library music by id and uploads nothing), follow the job with get_job and record its beatsSec (no second analyze_music).",
    );
  },
};

/** One picture placed as grid cells: each cell an overlay with its frame, crop and start time, all to the end. */
export const overlayCellsBlock: BlockSpec = {
  name: "overlay_cells",
  kind: "output",
  needsAs: true,
  args: {
    path: { type: "string", required: true, fromInput: true },
    cells: { type: "array", required: true },
    order: { type: "number[]", required: true },
    times: { type: "number[]", required: true },
    end: { type: "number", required: true, positive: true },
    fit: { type: "string", enum: ["fill", "fit"] },
  },
  run(a, ctx) {
    const cells = a.cells as Cell[];
    const order = a.order as number[];
    const times = a.times as number[];
    if (times.length < order.length) {
      throw new UsageError(`${ctx.where} overlay_cells.times: needs ${order.length} times, got ${times.length}`);
    }
    const overlays = order.map((cellIndex, k) => {
      const c = cells[cellIndex];
      if (!c) throw new UsageError(`${ctx.where} overlay_cells.order: no cell ${cellIndex}`);
      const atSec = times[k] as number;
      if (round3((a.end as number) - atSec) < MIN_DURATION) {
        throw new UsageError(
          `${ctx.where} overlay_cells.end: every item must last at least ${MIN_DURATION} s (an item starts at ${atSec} s)`,
        );
      }
      return {
        path: a.path,
        atSec,
        durationSec: round3((a.end as number) - atSec),
        fit: (a.fit as string | undefined) ?? "fill",
        frame: c.frame,
        crop: c.crop,
      };
    });
    for (let i = 0; i < overlays.length; i += MAX_OVERLAYS_PER_CALL) {
      ctx.steps.add(
        "add_overlay",
        { projectId: PROJECT, overlays: overlays.slice(i, i + MAX_OVERLAYS_PER_CALL) },
        { saveAs: ctx.as ?? null, rebase: "bound" },
      );
    }
  },
};

/** The same entrance animation on every item saved under `ref`. */
export const animateItemsBlock: BlockSpec = {
  name: "animate_items",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    animation: { type: "string", nullable: true },
    duration: { type: "number", required: true, positive: true },
  },
  run(a, ctx) {
    const ref = a.ref as string;
    const count = a.count as number;
    if ((ctx.facts.items?.[ref]?.length ?? 0) !== count) {
      throw new UsageError(`facts.items.${ref} with ${count} ids is required for stage ${ctx.stage}`);
    }
    if (!a.animation) {
      ctx.notes.push("No animation preset: animations skipped.");
      return;
    }
    for (let k = 0; k < count; k++) {
      ctx.steps.add(
        "set_animation",
        { projectId: PROJECT, itemId: item(ref, k), in: { id: a.animation, durationSec: a.duration } },
        { targets: [item(ref, k)] },
      );
    }
  },
};

/** A title on VN's text track (never a caption type: captions go through import_srt). */
export const titleTextBlock: BlockSpec = {
  name: "title_text",
  kind: "output",
  needsAs: true,
  args: {
    content: { type: "string", required: true },
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", required: true },
    // VN's defaults put a title small at the bottom: give y and font_size.
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const look = textLook(a, ctx.where, "title_text");
    const duration = a.duration as number;
    if (duration < 0 || (duration > 0 && duration < MIN_DURATION)) {
      throw new UsageError(`${ctx.where} title_text.duration: must be 0 (no title) or at least ${MIN_DURATION}`);
    }
    if (duration === 0) {
      ctx.notes.push("No title: its duration is 0.");
      return;
    }
    if (!a.font) ctx.notes.push("No title font preset: VN's default font is used.");
    ctx.steps.add(
      "add_text",
      {
        projectId: PROJECT,
        content: a.content,
        atSec: a.at,
        durationSec: a.duration,
        ...look,
      },
      { saveAs: ctx.as ?? null },
    );
  },
};

/** Captions from the user's SRT files, on VN's subtitle track (never add_text). */
export const captionsSrtBlock: BlockSpec = {
  name: "captions_srt",
  kind: "output",
  needsAs: true,
  args: {
    srt_paths: { type: "string[]", required: true, fromInput: true },
    at: { type: "number", min: 0 },
    caption_style: { type: "string", enum: VN_CAPTION_STYLES },
    replace_existing: { type: "boolean" },
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const paths = a.srt_paths as string[];
    if (paths.length === 0) throw new UsageError(`${ctx.where} captions_srt.srt_paths: needs at least one file`);
    ctx.steps.add(
      "import_srt",
      {
        projectId: PROJECT,
        srtPaths: paths,
        ...(a.at !== undefined ? { atSec: a.at } : {}),
        ...(a.caption_style ? { captionStyle: a.caption_style } : {}),
        ...(a.replace_existing !== undefined ? { replaceExisting: a.replace_existing } : {}),
        ...textLook(a, ctx.where, "captions_srt"),
      },
      { saveAs: ctx.as ?? null },
    );
  },
};

/** One of VN's caption styles on every caption of the project (run after the captions exist). */
export const captionStyleBlock: BlockSpec = {
  name: "caption_style",
  kind: "output",
  args: { style: { type: "string", required: true, enum: VN_CAPTION_STYLES } },
  run(a, ctx) {
    ctx.steps.add("set_caption_style", { projectId: PROJECT, styleId: a.style });
  },
};

/** Small preview frames, optionally a checkpoint where the agent stops for the user. */
export const previewBlock: BlockSpec = {
  name: "preview",
  kind: "output",
  args: {
    times: { type: "number[]", required: true },
    checkpoint: { type: "string", enum: ["rough_cut", "styled", "pre_export"] },
  },
  run(a, ctx) {
    ctx.steps.add(
      "preview_frames",
      { projectId: PROJECT, timesSec: a.times, maxSize: PREVIEW_MAX_SIZE },
      { checkpoint: (a.checkpoint as "rough_cut" | "styled" | "pre_export" | undefined) ?? null },
    );
  },
};

/** Export the project. */
export const exportVideoBlock: BlockSpec = {
  name: "export_video",
  kind: "output",
  args: { resolution: { type: "integer", required: true, enum: [720, 1080] } },
  run(a, ctx) {
    ctx.steps.add("export_project", { projectId: PROJECT, resolution: a.resolution });
  },
};

/** Swap the picture of every grid cell and recompute its crop for the new picture. */
export const replaceCellsBlock: BlockSpec = {
  name: "replace_cells",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    path: { type: "string", required: true, fromInput: true },
    cells: { type: "array", required: true },
    order: { type: "number[]", required: true },
  },
  run(a, ctx) {
    if (ctx.facts.image?.path !== a.path) {
      throw new UsageError(
        `facts.image.path must be the new inputs.main_image for stage ${ctx.stage} (inspect_media the new photo)`,
      );
    }
    const ref = a.ref as string;
    const cells = a.cells as Cell[];
    (a.order as number[]).forEach((cellIndex, k) => {
      const c = cells[cellIndex];
      if (!c) throw new UsageError(`${ctx.where} replace_cells.order: no cell ${cellIndex}`);
      ctx.steps.add(
        "replace_media",
        { projectId: PROJECT, itemId: item(ref, k), path: a.path },
        { targets: [item(ref, k)] },
      );
      ctx.steps.add(
        "update_overlay",
        { projectId: PROJECT, itemId: item(ref, k), frame: c.frame, crop: c.crop },
        { targets: [item(ref, k)] },
      );
    });
  },
};

export const OUTPUT_BLOCKS: BlockSpec[] = [
  createProjectBlock,
  colorClipBlock,
  mediaClipsBlock,
  musicBlock,
  overlayCellsBlock,
  animateItemsBlock,
  titleTextBlock,
  captionsSrtBlock,
  captionStyleBlock,
  previewBlock,
  exportVideoBlock,
  replaceCellsBlock,
];
