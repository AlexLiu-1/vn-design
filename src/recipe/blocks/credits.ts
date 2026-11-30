import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { BlockSpec } from "../types.js";
import { VN_CAPTION_STYLES } from "../vn.js";
import { CREDIT_RULES, everyClip, given, itemRefs, strokeOf, TEXT_LOOK_ARGS, textLook } from "./shared.js";

// Blocks whose tools can spend the user's credits or send their media to VN's server. Each is free and local by default;
// the flags of a step (quote, upload) follow the arguments, so the plan lists what needs the user's go-ahead.

/** generate_captions_in_project takes at most this many videos per call (itemIds). */
const MAX_CAPTION_ITEMS = 100;
const CUTOUT_METHODS = ["quick", "ai"];
const CAPTION_ENGINES = ["whisper_turbo", "whisper_medium", "whisper_base", "whisper_tiny", "cloud"];
/** A spoken language: auto, or a code such as en, zh or zh-Hans. */
const LANGUAGE = /^[a-z]{2,3}(-[a-z]{2,4})?$/i;

/** Remove the background of each photo (enabled true) or bring it back (false). `quick` is local and free; `ai` spends credits. */
export const cutoutImageBlock: BlockSpec = {
  name: "cutout_image",
  kind: "output",
  args: {
    ref: { type: "string", required: true },
    count: { type: "integer", required: true, min: 1 },
    enabled: { type: "boolean", required: true },
    method: { type: "string", enum: CUTOUT_METHODS },
    invert: { type: "boolean" },
    stroke: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} cutout_image`;
    if (a.enabled === false) {
      for (const k of ["method", "invert", "stroke"]) {
        if (a[k] !== undefined) throw new UsageError(`${at}.${k}: not used when enabled is false`);
      }
    }
    const stroke = a.stroke === undefined ? undefined : strokeOf(a.stroke, `${at}.stroke`);
    if (a.method === "ai") {
      ctx.notes.push(
        `cutout_image method ai spends credits and sends the photo to VN's server (a photo already cut out by AI is not charged again). ${CREDIT_RULES}`,
      );
    } else {
      ctx.notes.push("cutout_image runs on this computer and is free (method ai is the one that spends credits).");
    }
    if (a.invert === true) {
      ctx.notes.push(
        "cutout_image invert flips the result once and is not stored: look at the picture with preview_frames.",
      );
    }
    everyClip(ctx, "set_cutout_image", a, {
      enabled: a.enabled,
      ...given(a, { method: "method", invert: "invert" }),
      ...(stroke ? { stroke } : {}),
    });
  },
};

/** Speech recognition of the project's videos as captions. Whisper engines are local and free; `cloud` spends credits. */
export const autoCaptionsBlock: BlockSpec = {
  name: "auto_captions",
  kind: "output",
  args: {
    engine: { type: "string", enum: CAPTION_ENGINES },
    language: { type: "string" },
    replace_existing: { type: "boolean" },
    caption_style: { type: "string", nullable: true, enum: VN_CAPTION_STYLES },
    items: { type: "array" },
    translate_language: { type: "string" },
    keep_original: { type: "boolean" },
    ...TEXT_LOOK_ARGS,
  },
  run(a, ctx) {
    const at = `${ctx.where} auto_captions`;
    const cloud = a.engine === "cloud";
    if (a.language !== undefined && a.language !== "auto" && !LANGUAGE.test(a.language as string)) {
      throw new UsageError(`${at}.language: must be auto or a language code like en or zh`);
    }
    for (const k of ["translate_language", "keep_original"]) {
      if (a[k] !== undefined && !cloud) throw new UsageError(`${at}.${k}: only with engine cloud`);
    }
    if (a.translate_language !== undefined && !LANGUAGE.test(a.translate_language as string)) {
      throw new UsageError(`${at}.translate_language: must be a language code like en or zh`);
    }
    if (a.keep_original !== undefined && a.translate_language === undefined) {
      throw new UsageError(`${at}.keep_original: needs translate_language`);
    }
    const itemIds = a.items === undefined ? undefined : itemRefs(ctx, "auto_captions", a.items, MAX_CAPTION_ITEMS);
    const look = textLook(a, ctx.where, "auto_captions", { existingText: Boolean(a.caption_style) });
    ctx.notes.push(
      "auto_captions runs as a job: follow it with get_job and never repeat the call. The first use of a whisper model downloads it (whisper_turbo about 1.5 GB), which can take minutes. A project that already has captions refuses it (captions_exist) unless replace_existing is true.",
    );
    if (cloud) {
      ctx.notes.push(
        `auto_captions engine cloud spends credits and uploads the audio to VN's server (a whisper engine is free; cloud is more accurate and the only one that translates). ${CREDIT_RULES}`,
      );
    }
    ctx.steps.add(
      "generate_captions_in_project",
      {
        projectId: PROJECT,
        ...given(a, {
          engine: "engine",
          language: "language",
          replace_existing: "replaceExisting",
          caption_style: "captionStyle",
          translate_language: "translateLanguage",
          keep_original: "keepOriginal",
        }),
        ...(itemIds ? { itemIds } : {}),
        ...look,
      },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

export const CREDIT_BLOCKS: BlockSpec[] = [cutoutImageBlock, autoCaptionsBlock];
