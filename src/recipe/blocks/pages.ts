import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { PageFact } from "../../sequence/types.js";
import type { BlockSpec } from "../types.js";
import { VN_COLORS } from "../vn.js";
import { musicBlock, titleTextBlock } from "./output.js";
import { colorOf, given, MAX_CLIPS_PER_CALL, MIN_DURATION, pathList, TEXT_LOOK_ARGS } from "./shared.js";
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
  },
  run(a, ctx) {
    const at = `${ctx.where} page_clips`;
    const pages = pagesOf(a.pages, `${at}.pages`);
    const colour = a.color as string;
    colorOf(colour, `${at}.color`, { names: VN_COLORS });
    const media = a.media === undefined || a.media === null ? [] : pathList(a.media, `${at}.media`);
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

/** The title of each page as a text over the page: it starts with the page and lasts as long as it. */
export const pageTitlesBlock: BlockSpec = {
  name: "page_titles",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", required: true, ownLimit: true },
    // Break a long title into lines of this width (VN does not wrap a title).
    wrap: { type: "number", min: 2 },
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const { pages: raw, ...rest } = a;
    for (const p of pagesOf(raw, `${ctx.where} page_titles.pages`)) {
      titleTextBlock.run({ ...rest, content: p.title, at: p.startSec, duration: p.durationSec }, ctx);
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
  },
  run(a, ctx) {
    const own = a.own_path as string | undefined;
    const text = a.tts_text as string | undefined;
    if (!own && !text) throw new UsageError(`${ctx.where} narration_audio: give own_path or tts_text`);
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

export const PAGE_BLOCKS: BlockSpec[] = [pageClipsBlock, pageTitlesBlock, narrationAudioBlock];
