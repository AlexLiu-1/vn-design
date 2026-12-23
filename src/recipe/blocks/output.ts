import { UsageError } from "../../cli/errors.js";
import type { Cell } from "../../flows/geometry.js";
import { PROJECT } from "../../flows/steps.js";
import { PREVIEW_MAX_SIZE } from "../../sequence/invariants.js";
import type { PageFact } from "../../sequence/types.js";
import { estimateWidth } from "../../text/width.js";
import { wrapTitle } from "../../text/wrap.js";
import { spanOf, startsOf } from "../../util/spans.js";
import type { BlockContext, BlockSpec } from "../types.js";
import {
  textStyleTakesNoContent,
  VN_BLEND_MODES,
  VN_CANVAS_RATIOS,
  VN_CAPTION_STYLES,
  VN_COLORS,
  VN_TEXT_STYLES,
} from "../vn.js";
import { EDGE_ARGS, EDGE_KEYS, edgeOf, placeByEdge } from "./edge.js";
import {
  addOverlays,
  checkTextLength,
  checkTrim,
  colorOf,
  cropOf,
  given,
  item,
  MAX_CLIPS_PER_CALL,
  MIN_CROP,
  MIN_DURATION,
  nonEmpty,
  pathList,
  requireItems,
  round3,
  TEXT_EFFECT_ARGS,
  TEXT_LOOK_ARGS,
  textEffects,
  textLook,
} from "./shared.js";

/** The longest project title VN takes. */
const MAX_TITLE = 200;

/**
 * A new project with a title and the pack's canvas. Without `aspect` the canvas follows the first clip (VN's own default,
 * "original"). The project stays closed: opening it in the editor is the user's call, never a recipe's.
 */
const createProjectBlock: BlockSpec = {
  name: "create_project",
  kind: "output",
  args: {
    title: { type: "string" },
    aspect: { type: "string", enum: VN_CANVAS_RATIOS },
  },
  run(a, ctx) {
    const title = (a.title as string | undefined) || ctx.pack.name;
    // VN counts characters by code point and refuses a title of only spaces.
    if ([...title].length > MAX_TITLE) {
      throw new UsageError(`${ctx.where} create_project.title: must be 1 to ${MAX_TITLE} characters`);
    }
    if (title.trim() === "") {
      throw new UsageError(`${ctx.where} create_project.title: must not be empty or only spaces`);
    }
    ctx.steps.add(
      "create_project",
      { title, ...(a.aspect !== undefined ? { aspectRatio: a.aspect } : {}) },
      { saveAs: "project", rebase: "bound" },
    );
  },
};

/** A color block on the main track (overlays must start inside the main track). */
const colorClipBlock: BlockSpec = {
  name: "color_clip",
  kind: "output",
  needsAs: true,
  args: {
    color: { type: "string", required: true },
    duration: { type: "number", required: true, min: MIN_DURATION },
  },
  run(a, ctx) {
    const color = a.color as string;
    colorOf(color, `${ctx.where} color_clip.color`, { names: VN_COLORS });
    ctx.steps.add(
      "add_clips",
      { projectId: PROJECT, clips: [{ color: a.color, durationSec: a.duration }] },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

/** Several parts of one file as clips: each part is a {startSec, endSec} range, and every clip gets the same look. */
function segmentClips(
  a: Record<string, unknown>,
  paths: string[],
  look: Record<string, unknown>,
  at: string,
): Array<Record<string, unknown>> {
  if (paths.length !== 1) throw new UsageError(`${at}: needs exactly one file in paths`);
  if (a.duration !== undefined || a.trim_start !== undefined || a.trim_end !== undefined) {
    throw new UsageError(`${at}: not with duration, trim_start or trim_end`);
  }
  const parts = a.segments as unknown[];
  if (parts.length === 0) throw new UsageError(`${at}: needs at least one part`);
  return parts.map((p, i) => {
    const span = spanOf(p, `${at}[${i}]`);
    return { path: paths[0], trimStartSec: span.startSec, trimEndSec: span.endSec, ...look };
  });
}

/** The user's videos and pictures on the main track, in order (VN copies the files into the project). */
const mediaClipsBlock: BlockSpec = {
  name: "media_clips",
  kind: "output",
  needsAs: true,
  args: {
    paths: { type: "any", required: true, fromInput: true },
    duration: { type: "number", min: MIN_DURATION },
    trim_start: { type: "number", min: 0 },
    trim_end: { type: "number", positive: true },
    scale: { type: "string", enum: ["fill", "fit"] },
    insert_at: { type: "integer", min: 0 },
    // Show only a part of each picture (x, y, width, height as fractions, origin top left).
    crop: { type: "object" },
    // Several parts of ONE file, each {startSec, endSec}, in one call (a slicing pack in single-project mode).
    segments: { type: "array" },
  },
  run(a, ctx) {
    const paths = pathList(a.paths, `${ctx.where} media_clips.paths`);
    if (paths.length === 0) throw new UsageError(`${ctx.where} media_clips.paths: needs at least one file`);
    checkTrim(ctx, "media_clips", a);
    if (paths.length > 1) {
      for (const k of ["trim_start", "trim_end"]) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} media_clips.${k}: only for one file`);
      }
    }
    const how = given(a, { duration: "durationSec", trim_start: "trimStartSec", trim_end: "trimEndSec" });
    const look = a.crop === undefined ? {} : { crop: cropOf(a.crop, `${ctx.where} media_clips.crop`, MIN_CROP) };
    const clips =
      a.segments === undefined
        ? paths.map((path) => ({ path, ...how, ...look }))
        : segmentClips(a, paths, look, `${ctx.where} media_clips.segments`);
    if (a.insert_at !== undefined) {
      ctx.notes.push(
        "media_clips insert_at puts the clips before the one at that position: later clips move back, so use it before blocks that use timeline times. A list of more than 30 files goes in several calls, each placed after the last on the assumption that every file imports.",
      );
    }
    for (let i = 0; i < clips.length; i += MAX_CLIPS_PER_CALL) {
      ctx.steps.add(
        "add_clips",
        {
          projectId: PROJECT,
          clips: clips.slice(i, i + MAX_CLIPS_PER_CALL),
          ...(a.scale ? { scaleMode: a.scale } : {}),
          // The next call goes after the clips this one put in.
          ...(a.insert_at !== undefined ? { insertAt: (a.insert_at as number) + i } : {}),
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
    at: { type: "number", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    // false: a plain background track, no beat analysis and no upload question.
    analyze: { type: "boolean" },
    // true: music is a choice of the user: nothing is added without a file or a preset.
    optional: { type: "boolean" },
  },
  run(a, ctx) {
    const own = a.own_path as string | undefined;
    const library = a.library_id as string | null | undefined;
    if (!own && !library) {
      if (a.optional !== true) {
        throw new UsageError(`stage ${ctx.stage} needs a music preset id in vn-presets.json or inputs.music`);
      }
      ctx.notes.push("music: no file and no preset, so the video has no music.");
      return;
    }
    // The user's own music wins; the pack's library track is the default when they bring none.
    const source = own ? { path: own } : { musicId: library };
    const as = ctx.as as string;
    ctx.steps.add(
      "add_audio",
      {
        projectId: PROJECT,
        atSec: (a.at as number | undefined) ?? 0,
        durationSec: a.duration,
        kind: "music",
        ...source,
        ...given(a, { volume: "volume" }),
      },
      { saveAs: as, rebase: "bound" },
    );
    if (a.analyze === false) return;
    ctx.steps.add("analyze_music", { projectId: PROJECT, itemId: item(as, 0) });
    ctx.notes.push(
      own
        ? "If analyze_music returns no beats: detect_beats uploads the user's music to VN's server. If the plan you showed lists this upload, the user's go-ahead on it covers it: run it, follow the job with get_job and record its beatsSec (no second analyze_music). If the plan did not list it, ask first. If the user said no to the upload, record music.beatSource as interval."
        : "If analyze_music returns no beats, run detect_beats (free; VN identifies library music by id and uploads nothing), follow the job with get_job and record its beatsSec (no second analyze_music).",
    );
  },
};

/** One picture placed as grid cells: each cell an overlay with its frame, crop and start time, all to the end. */
const overlayCellsBlock: BlockSpec = {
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
    addOverlays(ctx, overlays);
  },
};

/** An entrance or an exit of VN lasts half of its item at most: the items of each page are as long as the page. */
function checkFitsItems(a: Record<string, unknown>, count: number, ctx: BlockContext): void {
  if (a.pages === undefined) return;
  const at = `${ctx.where} animate_items`;
  const pages = a.pages as PageFact[];
  const per = (a.per_page as number | undefined) ?? 1;
  if (pages.length * per !== count) {
    throw new UsageError(`${at}.pages: ${pages.length} pages with ${per} item(s) each, but count is ${count}`);
  }
  for (const [name, length] of [
    ["duration", a.duration],
    ["out_duration", a.out_duration],
  ] as const) {
    if (typeof length !== "number") continue;
    const short = pages.find((p) => length > p.durationSec / 2 + 1e-9);
    if (short) {
      throw new UsageError(
        `${at}.${name}: ${length} s is more than half of ${short.id} (${short.durationSec} s): VN allows an entrance or an exit of half the item at most`,
      );
    }
  }
  // A text animation (typing, ...) takes at most the length of its text, and the text lasts as long as its page.
  if (typeof a.text_duration === "number") {
    const length = a.text_duration;
    const short = pages.find((p) => length > p.durationSec + 1e-9);
    if (short) {
      throw new UsageError(
        `${at}.text_duration: ${length} s is longer than ${short.id} (${short.durationSec} s): VN allows a text animation up to the length of its text`,
      );
    }
  }
}

/** VN refuses a text animation together with a non-none entrance, exit or loop, and a length for `none`. */
function checkTextAnimation(a: Record<string, unknown>, ctx: BlockContext): void {
  const text = a.text_animation;
  if (text === "none" && a.text_duration !== undefined) {
    throw new UsageError(`${ctx.where} animate_items.text_duration: not with text_animation none`);
  }
  if (!text || text === "none") return;
  if ([a.animation, a.out_animation, a.loop_animation].some((o) => o && o !== "none")) {
    throw new UsageError(
      `${ctx.where} animate_items.text_animation: not with animation, out_animation or loop_animation`,
    );
  }
  ctx.notes.push(
    "animate_items text_animation is for texts only; only some animations take a length (typewriter-cursor, shake, zoom, line-by-line, ...): the others follow the text's length and refuse text_duration.",
  );
}

/** The same entrance animation on every item saved under `ref`. */
const animateItemsBlock: BlockSpec = {
  name: "animate_items",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    // 0: nothing to animate (a kind of callout the video does not have), so the block does nothing.
    count: { type: "integer", required: true, min: 0 },
    // The entrance; null skips it until the preset is chosen.
    // VN: an entrance or an exit lasts 0.1 s up to half of the item (the upper bound is checked by VN when the call runs).
    animation: { type: "string", nullable: true },
    duration: { type: "number", min: 0.1 },
    out_animation: { type: "string", nullable: true },
    out_duration: { type: "number", min: 0.1 },
    loop_animation: { type: "string", nullable: true },
    loop_duration: { type: "number", positive: true },
    // A text's own reveal (typewriter-cursor, word-by-word, ...): texts only, instead of an entrance, an exit or a loop.
    text_animation: { type: "string", nullable: true },
    // VN: a tunable text animation takes 0.1 s up to the length of the text.
    text_duration: { type: "number", min: 0.1 },
    // The pages (or callouts) the items belong to, one page for each `per_page` items in a row (default 1), in order: an
    // entrance or an exit longer than half of its page is refused here, as VN would refuse it when the call runs.
    pages: { type: "array", ownLimit: true },
    per_page: { type: "integer", min: 1 },
  },
  run(a, ctx) {
    const ref = a.ref as string;
    const count = a.count as number;
    if (count === 0) return;
    requireItems(ctx, ref, count);
    checkFitsItems(a, count, ctx);
    for (const [animation, length] of [
      ["animation", "duration"],
      ["out_animation", "out_duration"],
      ["loop_animation", "loop_duration"],
      ["text_animation", "text_duration"],
    ] as const) {
      if (a[length] !== undefined && a[animation] === undefined) {
        throw new UsageError(`${ctx.where} animate_items.${length}: needs ${animation}`);
      }
    }
    const page = (id: unknown, length: unknown) =>
      id ? { id, ...(length !== undefined ? { durationSec: length } : {}) } : undefined;
    const looks = {
      in: page(a.animation, a.duration),
      out: page(a.out_animation, a.out_duration),
      combo: page(a.loop_animation, a.loop_duration),
      textAnimation: page(a.text_animation, a.text_duration),
    };
    checkTextAnimation(a, ctx);
    const given = Object.entries(looks).filter(([, v]) => v !== undefined);
    if (given.length === 0) {
      ctx.notes.push("No animation preset: animations skipped.");
      return;
    }
    for (let k = 0; k < count; k++) {
      ctx.steps.add(
        "set_animation",
        { projectId: PROJECT, itemId: item(ref, k), ...Object.fromEntries(given) },
        { targets: [item(ref, k)] },
      );
    }
  },
};

/** Which edge of the picture a text set by its middle runs past by its estimated width (more than 1% of the width), if any. */
function textRoom(content: string, a: Record<string, unknown>): "left" | "right" | undefined {
  const width = estimateWidth(content, {
    size: a.font_size as number,
    em: a.em as number | undefined,
    font: typeof a.font === "string" ? a.font : undefined,
    letterSpacing: a.letter_spacing as number | undefined,
    monospaced: a.monospaced === true,
    textCase: a.text_case as string | undefined,
  });
  const middle = typeof a.x === "number" ? a.x : 0.5;
  return middle - width / 2 < -0.01 ? "left" : middle + width / 2 > 1.01 ? "right" : undefined;
}

/** A title on VN's text track (never a caption type: captions go through import_srt). */
export const titleTextBlock: BlockSpec = {
  name: "title_text",
  kind: "output",
  needsAs: true,
  args: {
    content: { type: "string" },
    // Break the content into lines of this width (a wide character counts 1, another 0.55); VN does not wrap a title.
    wrap: { type: "number", min: 2 },
    at: { type: "number", required: true, min: 0 },
    duration: { type: "number", required: true },
    // A text template of VN's Text panel (an id from search_resources): it brings its own words and look.
    template_id: { type: "string", nullable: true },
    // One of VN's 14 default text styles (search_resources kind text_style): it brings its own look; content is optional (a placeholder).
    text_style_id: { type: "string", nullable: true, enum: VN_TEXT_STYLES },
    // VN's default text type: title, subtitle or caption (caption only picks the font; captions are still import_srt).
    type: { type: "string", enum: ["title", "subtitle", "caption"] },
    opacity: { type: "number", min: 0, max: 1 },
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // text: VN's text track, above every overlay (default); overlay: among the overlays, on a layer (higher layers cover it)
    track: { type: "string", enum: ["text", "overlay"] },
    layer: { type: "integer", min: 0, max: 1000 },
    // VN's defaults put a title small at the bottom: give y and font_size.
    ...TEXT_LOOK_ARGS,
    // A glow and a curve of the letters (a plain text only).
    ...TEXT_EFFECT_ARGS,
    // Hold the left or right edge of the text at a place instead of its middle (see edge.ts).
    ...EDGE_ARGS,
  },
  run(raw, ctx) {
    if (raw.layer !== undefined && raw.track !== "overlay")
      throw new UsageError(`${ctx.where} title_text.layer: goes with track "overlay" only`);
    // VN stores whole font sizes (a size of 3.5 comes back as 4): use the size VN will draw, for the look and the width.
    const size = raw.font_size;
    const a = typeof size === "number" && !Number.isInteger(size) ? { ...raw, font_size: Math.round(size) } : raw;
    if (a !== raw) {
      ctx.notes.push(
        `title_text: VN takes whole font sizes, so a size of ${String(size)} is set as ${String(a.font_size)}.`,
      );
    }
    const template = nonEmpty(a, "template_id");
    const style = nonEmpty(a, "text_style_id");
    if (template && style) {
      throw new UsageError(`${ctx.where} title_text.text_style_id: not with template_id (give one of them)`);
    }
    // A style that takes no content (the date and time ones show the shooting date; title-subtitle is several texts) takes no words and
    // no wrapping or edge, which depend on the words.
    const wordless = style !== undefined && textStyleTakesNoContent(style);
    const banned = template
      ? {
          keys: ["content", "wrap", ...Object.keys(TEXT_LOOK_ARGS), ...Object.keys(TEXT_EFFECT_ARGS), ...EDGE_KEYS],
          why: "template_id",
        }
      : wordless
        ? { keys: ["content", "wrap", ...EDGE_KEYS], why: `the ${style} style, which takes no content` }
        : undefined;
    for (const k of banned?.keys ?? []) {
      if (a[k] !== undefined && a[k] !== null) {
        throw new UsageError(`${ctx.where} title_text.${k}: not used with ${banned?.why}`);
      }
    }
    if (!template && a.content === undefined && !style) {
      throw new UsageError(`${ctx.where} title_text.content: required unless template_id or text_style_id is given`);
    }
    if (style && a.content === undefined && !wordless) {
      ctx.notes.push(`title_text: no content with the ${style} style: VN shows the style's placeholder text.`);
    }
    if (style) {
      ctx.notes.push(
        "title_text text_style_id: the style brings its own look, and the look fields given are sent on top of it. update_text cannot change the style of a text yet.",
      );
    }
    const content = typeof a.content === "string" ? wrapTitle(a.content, a.wrap as number | undefined) : a.content;
    checkTextLength(content, `${ctx.where} title_text.content`);
    const look = template ? {} : textLook(a, ctx.where, "title_text");
    for (const k of Object.keys(TEXT_EFFECT_ARGS)) {
      if (style && a[k] !== undefined && a[k] !== null) {
        throw new UsageError(`${ctx.where} title_text.${k}: not used with the ${style} style`);
      }
    }
    const effects = template || style ? {} : textEffects(a, ctx.where, "title_text");
    const edge = template ? undefined : edgeOf(a, `${ctx.where} title_text`);
    if (edge !== undefined && content === undefined) {
      throw new UsageError(
        `${ctx.where} title_text.${edge}: holding an edge needs content (its width is estimated from the words)`,
      );
    }
    // A text placed by its middle runs past the picture when its estimated width is wider than the room on either side (a little
    // over is the estimate's error, not a text cut off).
    const room =
      edge === undefined &&
      !template &&
      !style &&
      a.duration !== 0 &&
      typeof content === "string" &&
      typeof a.font_size === "number"
        ? textRoom(content, a)
        : undefined;
    const { past, ...place } = edge === undefined ? { past: room } : placeByEdge(a, edge, content as string);
    if (past) {
      const shown = String(content).split("\n")[0];
      ctx.notes.push(
        `title_text: "${shown}" runs past the ${past} edge of the picture by the estimated width: shorten it, make it smaller or wrap it.`,
      );
    }
    const duration = a.duration as number;
    if (duration < 0 || (duration > 0 && duration < MIN_DURATION)) {
      throw new UsageError(`${ctx.where} title_text.duration: must be 0 (no title) or at least ${MIN_DURATION}`);
    }
    if (duration === 0) {
      ctx.notes.push("No title: its duration is 0.");
      return;
    }
    if (!template && !style && !a.font) ctx.notes.push("No title font preset: VN's default font is used.");
    ctx.steps.add(
      "add_text",
      {
        projectId: PROJECT,
        ...(template ? { templateId: template } : {}),
        ...(content === undefined ? {} : { content }),
        ...(style ? { textStyleId: style } : {}),
        atSec: a.at,
        durationSec: a.duration,
        ...given(a, { type: "type", opacity: "opacity", blend_mode: "blendMode", track: "track", layer: "layer" }),
        ...look,
        ...effects,
        ...place,
      },
      { saveAs: ctx.as ?? null },
    );
  },
};

/** Captions from the user's SRT files, on VN's subtitle track (never add_text). */
const captionsSrtBlock: BlockSpec = {
  name: "captions_srt",
  kind: "output",
  needsAs: true,
  args: {
    // One file (a single file input) or a list of files (a list input).
    srt_paths: { type: "any", fromInput: true },
    // Do nothing when there is no file (the project already has voiced captions from text to speech).
    optional: { type: "boolean" },
    at: { type: "number", min: 0 },
    caption_style: { type: "string", enum: VN_CAPTION_STYLES },
    replace_existing: { type: "boolean" },
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const raw = a.srt_paths;
    if (raw === undefined) {
      if (a.optional !== true) throw new UsageError(`${ctx.where} captions_srt.srt_paths: needs at least one file`);
      ctx.notes.push(
        "captions_srt: no subtitle file given, so no captions are imported (the voiced captions of text to speech stay).",
      );
      return;
    }
    const paths = pathList(raw, `${ctx.where} captions_srt.srt_paths`);
    if (paths.length === 0) throw new UsageError(`${ctx.where} captions_srt.srt_paths: needs at least one file`);
    ctx.steps.add(
      "import_srt",
      {
        projectId: PROJECT,
        srtPaths: paths,
        ...(a.at !== undefined ? { atSec: a.at } : {}),
        ...(a.caption_style ? { captionStyle: a.caption_style } : {}),
        ...(a.replace_existing !== undefined ? { replaceExisting: a.replace_existing } : {}),
        ...textLook(a, ctx.where, "captions_srt", { existingText: Boolean(a.caption_style) }),
      },
      { saveAs: ctx.as ?? null },
    );
  },
};

/** One of VN's caption styles on every caption of the project (run after the captions exist). */
const captionStyleBlock: BlockSpec = {
  name: "caption_style",
  kind: "output",
  args: { style: { type: "string", required: true, enum: VN_CAPTION_STYLES } },
  run(a, ctx) {
    ctx.steps.add("set_caption_style", { projectId: PROJECT, styleId: a.style });
  },
};

/** Small preview frames, optionally a checkpoint where the agent stops for the user. */
const previewBlock: BlockSpec = {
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

/** VN's export panel values: the short edge in pixels (1520 is 2.7K, 2160 is 4K) and the frame rates. */
const EXPORT_RESOLUTIONS = [480, 720, 1080, 1520, 2160];
const EXPORT_FPS = [24, 25, 30, 50, 60, 120];

/**
 * Export the project as a video, or only its sound (an .m4a). What is not given is VN's automatic choice for the project's
 * clips. The file goes to VN's outbox, under the project's title; where it goes is not a recipe's to say.
 */
const exportVideoBlock: BlockSpec = {
  name: "export_video",
  kind: "output",
  args: {
    resolution: { type: "integer", enum: EXPORT_RESOLUTIONS },
    fps: { type: "integer", enum: EXPORT_FPS },
    bitrate_kbps: { type: "integer", min: 1000, max: 300000 },
    audio_only: { type: "boolean" },
  },
  run(a, ctx) {
    if (a.audio_only === true) {
      for (const k of ["resolution", "fps", "bitrate_kbps"]) {
        if (a[k] !== undefined) throw new UsageError(`${ctx.where} export_video.${k}: not used with audio_only`);
      }
      ctx.notes.push(
        "export_video audio_only writes an .m4a: for verify-export leave width, height and fps out of spec.json.",
      );
    }
    ctx.notes.push(
      "export_video waits for the file; a long export returns status running with a jobId: follow it with get_job and never start the export again. While it runs every edit of the project is project_busy.",
    );
    ctx.steps.add("export_project", {
      projectId: PROJECT,
      ...given(a, { resolution: "resolution", fps: "fps", bitrate_kbps: "bitrateKbps", audio_only: "audioOnly" }),
    });
  },
};

/** Swap the picture of every grid cell and recompute its crop for the new picture. */
const replaceCellsBlock: BlockSpec = {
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

/**
 * After one export of a project that holds several clips one after another: cut the exported file into one file per clip
 * with trim_media (local and free). The exported file is named by the export step result, so its path is a $fact the
 * agent fills in; the piece of each clip starts where the clip starts on the joined timeline.
 */
const splitExportedBlock: BlockSpec = {
  name: "split_exported",
  kind: "output",
  args: {
    clips: { type: "array", required: true },
    output_dir: { type: "string", fromInput: true },
  },
  run(a, ctx) {
    const at = `${ctx.where} split_exported.clips`;
    const list = a.clips as unknown[];
    if (list.length === 0) throw new UsageError(`${at}: needs at least one clip`);
    const clips = list.map((c, i) => ({ id: String((c as { id?: unknown } | null)?.id), ...spanOf(c, `${at}[${i}]`) }));
    const lengths = clips.map((c) => c.endSec - c.startSec);
    const starts = startsOf(lengths);
    clips.forEach((_, i) => {
      ctx.steps.add("trim_media", {
        inputPath: { $fact: "export.outputPath" },
        startSec: starts[i],
        endSec: round3((starts[i] as number) + (lengths[i] as number)),
        ...(a.output_dir !== undefined ? { outputDir: a.output_dir } : {}),
      });
    });
    const ids = clips.map((c) => c.id);
    ctx.notes.push(
      `split_exported: replace {"$fact": "export.outputPath"} with the outputPath of the export step result (record it as facts.export.outputPath). The pieces are, in order, the clips ${ids.join(", ")}; each trim_media runs as a job (follow it with get_job) and writes <name>_trim.mp4: a piece durationSec must equal its clip length. Nothing is deleted: the full export stays.`,
    );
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
  splitExportedBlock,
];
