import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { PageFact } from "../../sequence/types.js";
import type { BlockSpec } from "../types.js";
import { VN_COLORS } from "../vn.js";
import { EDGE_ARGS, edgeOf } from "./edge.js";
import { musicBlock, titleTextBlock } from "./output.js";
import {
  addOverlays,
  checkFrame,
  colorOf,
  given,
  MAX_CLIPS_PER_CALL,
  MIN_DURATION,
  pathList,
  round3,
  TEXT_LOOK_ARGS,
} from "./shared.js";
import { voiceOverBlock } from "./voice.js";

/** The pages of the facts, each long enough for VN; a usage error naming the block otherwise. */
function pagesOf(value: unknown, at: string): PageFact[] {
  const pages = value as PageFact[];
  if (pages.length === 0) throw new UsageError(`${at}: needs at least one page`);
  const short = pages.find((p) => p.durationSec < MIN_DURATION);
  if (short) throw new UsageError(`${at}: page ${short.id} is shorter than ${MIN_DURATION} s`);
  return pages;
}

/** The pages of an explainer video as clips on the main track: a picture for each page, or a colour card; 30 clips to a call. */
export const pageClipsBlock: BlockSpec = {
  name: "page_clips",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", required: true, ownLimit: true },
    // One picture per page, in order (a list input); a page without one is a colour card.
    media: { type: "any", fromInput: true },
    color: { type: "string", required: true },
    scale: { type: "string", enum: ["fill", "fit"] },
    // true: the one picture given is the backdrop of every page (cards that share a background).
    repeat_media: { type: "boolean" },
  },
  run(a, ctx) {
    const at = `${ctx.where} page_clips`;
    const pages = pagesOf(a.pages, `${at}.pages`);
    const colour = a.color as string;
    colorOf(colour, `${at}.color`, { names: VN_COLORS });
    let media = a.media === undefined || a.media === null ? [] : pathList(a.media, `${at}.media`);
    if (a.repeat_media === true && media.length > 0) {
      if (media.length !== 1) throw new UsageError(`${at}.repeat_media: needs one file, got ${media.length}`);
      media = pages.map(() => media[0] as string);
    }
    if (media.length > pages.length)
      throw new UsageError(`${at}.media: ${media.length} files for ${pages.length} pages`);
    ctx.notes.push(
      "page_clips: each page is a clip on the main track as long as the page; VN has no page tool; set the transitions between the pages in the style stage with transitions, when the ids of the clips are known.",
    );
    // A page without a picture is a colour card.
    const clips = pages.map((p, i) => {
      const path = media[i];
      return path === undefined ? { color: colour, durationSec: p.durationSec } : { path, durationSec: p.durationSec };
    });
    for (let i = 0; i < clips.length; i += MAX_CLIPS_PER_CALL) {
      ctx.steps.add(
        "add_clips",
        { projectId: PROJECT, clips: clips.slice(i, i + MAX_CLIPS_PER_CALL), ...given(a, { scale: "scaleMode" }) },
        { saveAs: ctx.as ?? null, rebase: "bound" },
      );
    }
  },
};

/** A whole number as Roman numerals (1 to 3999). */
function roman(n: number): string {
  const table: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let rest = n;
  let out = "";
  for (const [value, letters] of table) {
    while (rest >= value) {
      out += letters;
      rest -= value;
    }
  }
  return out;
}

/** The title of each page as a text over the page: it starts with the page and lasts as long as it. */
export const pageTitlesBlock: BlockSpec = {
  name: "page_titles",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    // true: a list the facts may not have (one kind of callout) is skipped when it is not there.
    optional: { type: "boolean" },
    // Break a long title into lines of this width (VN does not wrap a title).
    wrap: { type: "number", min: 2 },
    // What each page shows: its title (default), its text (a page without text shows nothing), or its number (1, 2, ...;
    // with prefix, suffix and numbering: "Chapter " and "roman" give Chapter I, Chapter II, ...).
    field: { type: "string", enum: ["title", "text", "number"] },
    prefix: { type: "string" },
    suffix: { type: "string" },
    numbering: { type: "string", enum: ["digits", "roman"] },
    opacity: { type: "number", min: 0, max: 1 },
    ...EDGE_ARGS,
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const { pages: raw, field, optional, prefix, suffix, numbering, ...rest } = a;
    if (raw === undefined && optional === true) return;
    const at = `${ctx.where} page_titles`;
    for (const k of ["prefix", "suffix", "numbering"]) {
      if (a[k] !== undefined && field !== "number") throw new UsageError(`${at}.${k}: only with field number`);
    }
    edgeOf(rest, at);
    const pages = pagesOf(raw, `${at}.pages`);
    const shown = pages.filter((p) => field !== "text" || p.text.trim() !== "");
    if (shown.length === 0) {
      ctx.notes.push("page_titles: no page has text, so nothing is added.");
      return;
    }
    const numberLabel = (i: number) => `${prefix ?? ""}${numbering === "roman" ? roman(i + 1) : i + 1}${suffix ?? ""}`;
    for (const [i, p] of shown.entries()) {
      const content = field === "text" ? p.text.trim() : field === "number" ? numberLabel(i) : p.title;
      titleTextBlock.run({ ...rest, content, at: p.startSec, duration: p.durationSec }, ctx);
    }
  },
};

/**
 * The narration of the video: the user's own recording (free, nothing uploaded) when there is one, else the text read
 * by VN's voice (one per project; it spends credits and sends the text to VN's server, so it is quoted first).
 */
export const narrationAudioBlock: BlockSpec = {
  name: "narration_audio",
  kind: "output",
  needsAs: true,
  args: {
    own_path: { type: "string", fromInput: true },
    tts_text: { type: "string" },
    voice_id: { type: "string", nullable: true },
    // The length of the recording (facts.narration.durationSec).
    duration: { type: "number", min: MIN_DURATION },
    at: { type: "number", min: 0 },
    volume: { type: "number", min: 0, max: 1 },
    speed: { type: "number", min: 0.5, max: 2 },
    // true: a video that may have no voice (cards timed in seconds): nothing is added without a recording or a text.
    optional: { type: "boolean" },
  },
  run(a, ctx) {
    const own = a.own_path as string | undefined;
    const text = a.tts_text as string | undefined;
    if (!own && !text) {
      if (a.optional !== true) throw new UsageError(`${ctx.where} narration_audio: give own_path or tts_text`);
      ctx.notes.push("narration_audio: no recording and no text, so the video has no voice.");
      return;
    }
    if (!own) {
      if (!a.voice_id) {
        throw new UsageError(
          `${ctx.where} narration_audio.voice_id: no voice chosen: search VN's voices (kind tts_voice), pick one with the user and record its id in the pack's vn-presets.json (narrator)`,
        );
      }
      voiceOverBlock.run({ text, voice_id: a.voice_id, ...given(a, { at: "at", speed: "speed" }) }, ctx);
      return;
    }
    if (a.duration === undefined) {
      throw new UsageError(`${ctx.where} narration_audio.duration: needed with own_path (facts.narration.durationSec)`);
    }
    ctx.notes.push(
      "narration_audio: VN has no narration kind for an audio file, so the recording goes in as a music item (kind music, no beat analysis); it is the user's own file: nothing is uploaded and no credits are spent.",
    );
    musicBlock.run(
      { own_path: own, duration: a.duration, analyze: false, ...given(a, { at: "at", volume: "volume" }) },
      ctx,
    );
  },
};

/**
 * A colour block over the time of each page or callout, in one place of the picture: the panel behind a callout, a
 * bar beside it, or (from its end, with an offset and a length) a wipe across a cut. 30 overlays to a call.
 */
export const pageBlocksBlock: BlockSpec = {
  name: "page_blocks",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    color: { type: "string", required: true },
    frame: { type: "object", required: true },
    opacity: { type: "number", min: 0, max: 1 },
    // Where each block starts: at the start (default) or at the end of its page, moved by offset (seconds, may be
    // negative); it lasts duration, or as long as the page when duration is not given.
    from: { type: "string", enum: ["start", "end"] },
    offset: { type: "number" },
    duration: { type: "number", min: MIN_DURATION },
  },
  run(a, ctx) {
    const at = `${ctx.where} page_blocks`;
    if (a.pages === undefined) return;
    const pages = pagesOf(a.pages, `${at}.pages`);
    colorOf(a.color, `${at}.color`, { names: VN_COLORS });
    checkFrame(a.frame, at);
    const offset = (a.offset as number | undefined) ?? 0;
    const overlays = pages.map((p) => ({
      color: a.color,
      atSec: round3(Math.max(0, (a.from === "end" ? p.endSec : p.startSec) + offset)),
      durationSec: round3((a.duration as number | undefined) ?? p.durationSec),
      frame: a.frame,
      ...given(a, { opacity: "opacity" }),
    }));
    addOverlays(ctx, overlays);
  },
};

export const PAGE_BLOCKS: BlockSpec[] = [pageClipsBlock, pageTitlesBlock, narrationAudioBlock, pageBlocksBlock];
