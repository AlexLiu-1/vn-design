import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { BlockSpec } from "../types.js";
import { VN_BLEND_MODES } from "../vn.js";
import {
  checkTextLength,
  colorOf,
  eachItem,
  given,
  itemRefs,
  needAtLeastOne,
  oneItem,
  TEXT_EFFECT_ARGS,
  TEXT_LOOK_ARGS,
  textEffects,
  textLook,
} from "./shared.js";

/** remove_items takes at most this many items per call. */
const MAX_REMOVED = 100;
/** duplicate_items takes at most this many items per call. */
const MAX_DUPLICATED = 30;

/** Split one saved item (a clip, overlay, text or audio item) in two at a timeline time; the two halves are saved under `as`. */
const splitClipBlock: BlockSpec = {
  name: "split_clip",
  kind: "output",
  needsAs: true,
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    at: { type: "number", required: true, min: 0 },
  },
  run(a, ctx) {
    const ref = a.ref as string;
    if (ctx.as === ref) {
      throw new UsageError(
        `${ctx.where} split_clip.as: must differ from ref (the original id is gone after the split)`,
      );
    }
    const { target } = oneItem(ctx, a);
    ctx.steps.add(
      "split_item",
      { projectId: PROJECT, itemId: target, atSec: a.at },
      { saveAs: ctx.as ?? null, targets: [target], rebase: "bound" },
    );
  },
};

/** Move a main-track clip to a position of the track (0 is first); the clips in between shift. */
const moveClipBlock: BlockSpec = {
  name: "move_clip",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    to_index: { type: "integer", required: true, min: 0 },
  },
  run(a, ctx) {
    const { target } = oneItem(ctx, a);
    ctx.steps.add(
      "move_clip",
      { projectId: PROJECT, itemId: target, toIndex: a.to_index },
      { targets: [target], rebase: "bound" },
    );
  },
};

/** Delete the listed items in one call. Destructive: only what the user asked to remove. */
const removeItemsBlock: BlockSpec = {
  name: "remove_items",
  kind: "output",
  args: { items: { type: "array", required: true } },
  run(a, ctx) {
    const refs = itemRefs(ctx, "remove_items", a.items, MAX_REMOVED);
    ctx.notes.push("remove_items removes items for good (one undo step): only what the user asked to delete.");
    ctx.steps.add("remove_items", { projectId: PROJECT, itemIds: refs }, { targets: refs, rebase: "bound" });
  },
};

/** Copy the listed items in one call; the copies are saved under `as`, in the order of the list. */
const duplicateClipsBlock: BlockSpec = {
  name: "duplicate_clips",
  kind: "output",
  needsAs: true,
  args: { items: { type: "array", required: true } },
  run(a, ctx) {
    const refs = itemRefs(ctx, "duplicate_clips", a.items, MAX_DUPLICATED);
    if (refs.some((r) => r.$ref === ctx.as)) {
      throw new UsageError(`${ctx.where} duplicate_clips.as: must differ from the refs in items`);
    }
    ctx.steps.add(
      "duplicate_items",
      { projectId: PROJECT, itemIds: refs },
      { saveAs: ctx.as ?? null, targets: refs, rebase: "bound" },
    );
  },
};

const TEXT_EDIT_FIELDS = [
  "content",
  "at",
  "duration",
  "opacity",
  "blend_mode",
  "active_word_color",
  "font",
  "color",
  "x",
  "y",
  "font_size",
  "alignment",
  "stroke_color",
  "stroke_width",
  "letter_spacing",
  "line_spacing",
  "text_case",
  "shadow_color",
  "shadow_blur",
  "background_color",
  "glow",
  "curve",
];

/** Change a text item saved earlier: its words, time, opacity and look. */
const textEditBlock: BlockSpec = {
  name: "text_edit",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    index: { type: "integer", min: 0 },
    text_index: { type: "integer", min: 0, max: 50 },
    content: { type: "string" },
    at: { type: "number", min: 0 },
    duration: { type: "number", min: 0.05 },
    opacity: { type: "number", min: 0, max: 1 },
    blend_mode: { type: "string", enum: VN_BLEND_MODES },
    // The colour of the current word of a text animation that paints one (see set_animation).
    active_word_color: { type: "string" },
    ...TEXT_LOOK_ARGS,
    ...TEXT_EFFECT_ARGS,
  },
  run(a, ctx) {
    if (a.text_index !== undefined) {
      // One text of a text template: VN changes its words, never its look.
      for (const k of ["active_word_color", ...Object.keys(TEXT_LOOK_ARGS), ...Object.keys(TEXT_EFFECT_ARGS)]) {
        if (a[k] !== undefined && a[k] !== null) {
          throw new UsageError(
            `${ctx.where} text_edit.${k}: a text template's look cannot be changed; give content with text_index`,
          );
        }
      }
      if (a.content === undefined) throw new UsageError(`${ctx.where} text_edit.text_index: needs content`);
    }
    if (a.active_word_color !== undefined) {
      colorOf(a.active_word_color, `${ctx.where} text_edit.active_word_color`, { alpha: true });
      ctx.notes.push(
        "text_edit active_word_color only works for a text animation that paints one (active-word, active-word-zoom, active-line-pop, active-word-pop, active-word-background, typewriter-background): set it with set_animation first.",
      );
    }
    needAtLeastOne(
      ctx,
      "text_edit",
      {
        ...a,
        font: a.font ?? undefined,
        color: a.color ?? undefined,
        glow: a.glow ?? undefined,
        curve: a.curve ?? undefined,
      },
      TEXT_EDIT_FIELDS,
    );
    const { ref, index } = oneItem(ctx, a);
    if (a.content === "") throw new UsageError(`${ctx.where} text_edit.content: must not be empty`);
    checkTextLength(a.content, `${ctx.where} text_edit.content`);
    eachItem(ctx, "update_text", ref, [index], {
      ...given(a, {
        content: "content",
        at: "atSec",
        duration: "durationSec",
        opacity: "opacity",
        blend_mode: "blendMode",
        active_word_color: "activeWordColor",
        text_index: "textIndex",
      }),
      ...textLook(a, ctx.where, "text_edit", { existingText: true }),
      ...textEffects(a, ctx.where, "text_edit", { existingText: true }),
    });
  },
};

export const TIMELINE_BLOCKS: BlockSpec[] = [
  splitClipBlock,
  moveClipBlock,
  removeItemsBlock,
  duplicateClipsBlock,
  textEditBlock,
];
