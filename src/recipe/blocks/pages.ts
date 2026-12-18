import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import { isObject } from "../../pack/types.js";
import type { PageFact } from "../../sequence/types.js";
import { estimateWidth } from "../../text/width.js";
import { wrapTitle } from "../../text/wrap.js";
import type { BlockSpec } from "../types.js";
import { VN_BLEND_MODES, VN_COLORS } from "../vn.js";
import { EDGE_ARGS, edgeOf } from "./edge.js";
import { keyframesBlock } from "./keyframes.js";
import { musicBlock, titleTextBlock } from "./output.js";
import {
  addOverlays,
  checkFrame,
  colorOf,
  given,
  inRange,
  MAX_CLIPS_PER_CALL,
  MAX_SECONDS,
  MIN_DURATION,
  pathList,
  round3,
  round5,
  TEXT_LOOK_ARGS,
} from "./shared.js";
import { voiceOverBlock } from "./voice.js";

/** The pages of the facts, each long enough for VN; a usage error naming the block otherwise. */
export function pagesOf(value: unknown, at: string): PageFact[] {
  const pages = value as PageFact[];
  if (pages.length === 0) throw new UsageError(`${at}: needs at least one page`);
  const short = pages.find((p) => p.durationSec < MIN_DURATION);
  if (short) throw new UsageError(`${at}: page ${short.id} is shorter than ${MIN_DURATION} s`);
  return pages;
}

/** The pages of an explainer video as clips on the main track: a picture for each page, or a colour card; 30 clips to a call. */
const pageClipsBlock: BlockSpec = {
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
const pageTitlesBlock: BlockSpec = {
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
    // with prefix, suffix and numbering: "Chapter " and "roman" give Chapter I, Chapter II, ...; "padded" gives 01, 02, ...;
    // "total" gives the number of pages, padded, on every page, for a "01 / 04" made of two texts; "none" gives no number,
    // so prefix and suffix are the whole text: the same small line on every page).
    field: { type: "string", enum: ["title", "text", "number"] },
    prefix: { type: "string" },
    suffix: { type: "string" },
    numbering: { type: "string", enum: ["digits", "roman", "padded", "total", "none"] },
    opacity: { type: "number", min: 0, max: 1 },
    // How the text mixes with what is under it (screen on a coloured layer, for a title split in colours).
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // The text starts this many seconds after its page and lasts to the end of the page.
    delay: { type: "number", min: 0, max: MAX_SECONDS },
    // Only the upper or the lower half of the wrapped lines, as one text of their own, with the cut between the halves
    // put at a line across the picture (a quote across the seam of two panels that shows in a colour on each). Needs
    // `wrap`, takes no `y`: { at_y, line_height (a fraction of the picture's height), part, overhang (how far the last
    // upper line reaches below the line, default 0, negative to stop short of it) }.
    split: { type: "object" },
    // With field text: a page without text is refused (instead of getting no text), for a video whose later stages need
    // one text for every page.
    require_text: { type: "boolean" },
    ...EDGE_ARGS,
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const {
      pages: raw,
      field,
      optional,
      prefix,
      suffix,
      numbering,
      delay,
      split: rawSplit,
      require_text: requireText,
      ...rest
    } = a;
    if (raw === undefined && optional === true) return;
    const at = `${ctx.where} page_titles`;
    for (const k of ["prefix", "suffix", "numbering"]) {
      if (a[k] !== undefined && field !== "number") throw new UsageError(`${at}.${k}: only with field number`);
    }
    if (requireText === true && field !== "text") throw new UsageError(`${at}.require_text: only with field text`);
    edgeOf(rest, at);
    const pages = pagesOf(raw, `${at}.pages`);
    const empty = requireText === true ? pages.find((p) => p.text.trim() === "") : undefined;
    if (empty) throw new UsageError(`${at}.require_text: page ${empty.id} has no text: give every page a text`);
    const shown = pages.filter((p) => field !== "text" || p.text.trim() !== "");
    if (shown.length === 0) {
      ctx.notes.push("page_titles: no page has text, so nothing is added.");
      return;
    }
    const pad = (n: number) => String(n).padStart(2, "0");
    const numeral = (i: number) =>
      numbering === "roman"
        ? roman(i + 1)
        : numbering === "padded"
          ? pad(i + 1)
          : numbering === "total"
            ? pad(pages.length)
            : numbering === "none"
              ? ""
              : i + 1;
    const numberLabel = (i: number) => `${prefix ?? ""}${numeral(i)}${suffix ?? ""}`;
    const split = rawSplit === undefined ? undefined : splitOf(rawSplit, rest, `${at}.split`);
    const wait = (delay as number | undefined) ?? 0;
    for (const [i, p] of shown.entries()) {
      if (p.durationSec - wait < MIN_DURATION) {
        throw new UsageError(`${at}.delay: ${wait} s leaves page ${p.id} shorter than ${MIN_DURATION} s`);
      }
      const content = field === "text" ? p.text.trim() : field === "number" ? numberLabel(i) : p.title;
      const place = { at: round3(p.startSec + wait), duration: round3(p.durationSec - wait) };
      if (!split) {
        titleTextBlock.run({ ...rest, content, ...place }, ctx);
        continue;
      }
      const part = linesOf(wrapTitle(content, rest.wrap as number), split, `${at}.split (page ${p.id})`);
      const { wrap: _wrap, ...look } = rest;
      titleTextBlock.run({ ...look, content: part.text, y: part.y, ...place }, ctx);
    }
  },
};

type Split = { at_y: number; line_height: number; part: "above" | "below"; overhang: number };

/** The split of a page_titles block, checked. */
function splitOf(value: unknown, rest: Record<string, unknown>, at: string): Split {
  if (!isObject(value)) throw new UsageError(`${at}: must be { "at_y", "line_height", "part" }`);
  for (const k of Object.keys(value)) {
    if (!["at_y", "line_height", "part", "overhang"].includes(k)) throw new UsageError(`${at}.${k}: unknown field`);
  }
  if (!inRange(value.at_y, 0, 1)) throw new UsageError(`${at}.at_y: must be a number from 0 to 1`);
  if (!inRange(value.line_height, 0.001, 1))
    throw new UsageError(`${at}.line_height: must be a number from 0.001 to 1`);
  if (value.overhang !== undefined && !inRange(value.overhang, -1, 1)) {
    throw new UsageError(`${at}.overhang: must be a number from -1 to 1`);
  }
  if (value.part !== "above" && value.part !== "below") throw new UsageError(`${at}.part: must be above or below`);
  if (rest.y !== undefined) throw new UsageError(`${at}: y is not used with split (the place comes from at_y)`);
  if (typeof rest.wrap !== "number") throw new UsageError(`${at}: needs wrap`);
  return { ...(value as Omit<Split, "overhang">), overhang: (value.overhang as number | undefined) ?? 0 };
}

/**
 * Half of the wrapped lines (the first half when they are odd) go above the line at_y and the rest below it: the text is
 * put so that the cut falls between two lines, the last line above reaching `overhang` below the line. Returns the lines of
 * one part as one text and the middle of those lines.
 */
function linesOf(wrapped: string, split: Split, where: string): { text: string; y: number } {
  const lines = wrapped.split("\n");
  if (lines.length < 2)
    throw new UsageError(`${where}: a text of one line cannot be split: it needs at least two lines`);
  const cut = Math.ceil(lines.length / 2);
  const top = split.at_y + split.overhang - cut * split.line_height;
  const [from, to] = split.part === "above" ? [0, cut] : [cut, lines.length];
  const middle = top + ((from + to) / 2) * split.line_height;
  return { text: lines.slice(from, to).join("\n"), y: Math.round(middle * 1e5) / 1e5 };
}

/**
 * The titles of all the pages in a row on every page, right-aligned, the one of the page lit and the others dim: the
 * breadcrumb of a promo of sections. It adds one text for each title on each page, page by page.
 */
const pageNavBlock: BlockSpec = {
  name: "page_nav",
  kind: "output",
  needsAs: true,
  args: {
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    // Where the row ends (0 to 1, a fraction of the picture's width) and the space between two titles (same unit).
    right: { type: "number", required: true, min: 0, max: 1 },
    gap: { type: "number", required: true, min: 0, max: 1 },
    // The colour of the title of the page and of the others; their opacity.
    active_color: { type: "string", required: true },
    active_opacity: { type: "number", min: 0, max: 1 },
    dim_opacity: { type: "number", min: 0, max: 1 },
    em: { type: "number", positive: true },
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const { pages: raw, optional, right, gap, active_color, active_opacity, dim_opacity, em, ...look } = a;
    if (raw === undefined && optional === true) return;
    const at = `${ctx.where} page_nav`;
    if (typeof look.font_size !== "number") {
      throw new UsageError(`${at}.font_size: needed, to estimate the width of each title`);
    }
    const pages = pagesOf(raw, `${at}.pages`);
    colorOf(active_color, `${at}.active_color`, { alpha: true });
    // The right edge of each title: the last ends at `right`, each other a gap before the one after it starts.
    const width = (s: string) =>
      estimateWidth(s, {
        size: Math.round(look.font_size as number),
        em: em as number | undefined,
        font: typeof look.font === "string" ? look.font : undefined,
        letterSpacing: look.letter_spacing as number | undefined,
        textCase: look.text_case as string | undefined,
      });
    const edges: number[] = [];
    let edge = right as number;
    for (const p of [...pages].reverse()) {
      edges.unshift(edge);
      edge -= width(p.title) + (gap as number);
    }
    for (const [i, p] of pages.entries()) {
      for (const [j, q] of pages.entries()) {
        titleTextBlock.run(
          {
            ...look,
            em,
            content: q.title,
            right: edges[j],
            at: p.startSec,
            duration: p.durationSec,
            ...(i === j ? { color: active_color, opacity: active_opacity ?? 1 } : { opacity: dim_opacity ?? 0.35 }),
          },
          ctx,
        );
      }
    }
  },
};

/**
 * The narration of the video: the user's own recording (free, nothing uploaded) when there is one, else the text read
 * by VN's voice (one per project; it spends credits and sends the text to VN's server, so it is quoted first).
 */
const narrationAudioBlock: BlockSpec = {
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
const pageBlocksBlock: BlockSpec = {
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
    // A block that starts later than its page, without a length of its own, ends with the page (not after it).
    const delay = a.from === "end" ? 0 : Math.max(0, offset);
    for (const p of pages) {
      if (a.duration === undefined && p.durationSec - delay < MIN_DURATION) {
        throw new UsageError(`${at}.offset: ${offset} s leaves page ${p.id} shorter than ${MIN_DURATION} s`);
      }
    }
    const overlays = pages.map((p) => ({
      color: a.color,
      atSec: round3(Math.max(0, (a.from === "end" ? p.endSec : p.startSec) + offset)),
      durationSec: round3((a.duration as number | undefined) ?? p.durationSec - delay),
      frame: a.frame,
      ...given(a, { opacity: "opacity" }),
    }));
    addOverlays(ctx, overlays);
  },
};

/** Smallest step between the keyframes of a burst: VN wants keyframes of one call more than 0.05 s apart. */
const GLITCH_MIN_STEP = 0.06;

/**
 * A glitch: at some moments of each page its text jumps about its place in a few quick shakes and comes back. One set of
 * keyframes for each page's text (x and y), in the style stage: a burst is a keyframe at rest, a keyframe for each shake
 * 0.06 s or more apart, and a keyframe at rest again.
 */
const glitchKeyframesBlock: BlockSpec = {
  name: "glitch_keyframes",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    pages: { type: "array", requiredUnlessOptional: true, ownLimit: true },
    optional: { type: "boolean" },
    // The place of the text at rest (its middle, fractions of the picture) and, for each shake, how far it is from there.
    x: { type: "number", required: true, min: 0, max: 1 },
    y: { type: "number", required: true, min: 0, max: 1 },
    shakes: { type: "array", required: true },
    // When each burst starts, in seconds from the start of the page, and the time between two shakes.
    at: { type: "number[]", required: true },
    step_sec: { type: "number", min: GLITCH_MIN_STEP },
  },
  run(a, ctx) {
    const at = `${ctx.where} glitch_keyframes`;
    if (a.pages === undefined && a.optional === true) return;
    const pages = pagesOf(a.pages, `${at}.pages`);
    const shakes = a.shakes as unknown[];
    if (shakes.length === 0) throw new UsageError(`${at}.shakes: needs at least one shake`);
    const moves = shakes.map((raw, i) => {
      const here = `${at}.shakes[${i}]`;
      if (!isObject(raw)) throw new UsageError(`${here}: must be { "dx", "dy" }`);
      for (const k of Object.keys(raw))
        if (k !== "dx" && k !== "dy") throw new UsageError(`${here}.${k}: unknown field`);
      for (const k of ["dx", "dy"] as const) {
        if (!inRange(raw[k], -1, 1)) throw new UsageError(`${here}.${k}: must be a number from -1 to 1`);
      }
      return { dx: raw.dx as number, dy: raw.dy as number };
    });
    const bursts = a.at as number[];
    if (bursts.length === 0) throw new UsageError(`${at}.at: needs at least one time`);
    const step = (a.step_sec as number | undefined) ?? GLITCH_MIN_STEP;
    const length = (moves.length + 1) * step;
    for (const [i, t] of bursts.entries()) {
      const later = bursts[i + 1];
      if (later !== undefined && later - t < length + GLITCH_MIN_STEP) {
        throw new UsageError(
          `${at}.at[${i + 1}]: a burst is ${round3(length)} s long, so the next one starts at least ${round3(length + GLITCH_MIN_STEP)} s later`,
        );
      }
    }
    const [x, y] = [a.x as number, a.y as number];
    for (const [i, p] of pages.entries()) {
      const frames: Array<Record<string, number>> = [{ at: round3(p.startSec), x, y }];
      for (const t of bursts) {
        if (t < 0 || t + length >= p.durationSec) {
          throw new UsageError(
            `${at}.at: the burst at ${t} s does not end before page ${p.id} ends (${p.durationSec} s)`,
          );
        }
        const from = p.startSec + t;
        if (t > 0) frames.push({ at: round3(from), x, y });
        for (const [k, m] of moves.entries()) {
          frames.push({ at: round3(from + (k + 1) * step), x: round5(x + m.dx), y: round5(y + m.dy) });
        }
        frames.push({ at: round3(from + length), x, y });
      }
      keyframesBlock.run({ ref: a.ref, index: i, frames }, ctx);
    }
  },
};

export const PAGE_BLOCKS: BlockSpec[] = [
  pageClipsBlock,
  pageTitlesBlock,
  pageNavBlock,
  narrationAudioBlock,
  pageBlocksBlock,
  glitchKeyframesBlock,
];
