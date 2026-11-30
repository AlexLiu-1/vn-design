import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import type { BlockSpec } from "../types.js";
import { exactlyOne, given, item, itemRefs } from "./shared.js";

/** generate_tts takes at most this many characters of text. */
const MAX_TEXT = 20000;
/** change_voice takes at most this many items per call. */
const MAX_VOICE_CHANGE = 30;
/** set_text_voice takes at most this many items per call. */
const MAX_TEXT_VOICE = 100;

const PRICE_NOTE =
  "It sends the text or sound to VN's server and, for a real voice, spends credits: run the step without maxCredits to get the price, tell the user, and go on only if they agree.";

/** A text read aloud: every sentence becomes a caption with a voice. One voice-over per project; the captions are saved under `as`. */
export const voiceOverBlock: BlockSpec = {
  name: "voice_over",
  kind: "output",
  needsAs: true,
  args: {
    text: { type: "string", required: true },
    // A voice id from search_resources kind tts_voice; null skips the block until the preset is chosen.
    voice_id: { type: "string", required: true, nullable: true },
    at: { type: "number", min: 0 },
    speed: { type: "number", min: 0.5, max: 2 },
    replace_existing: { type: "boolean" },
  },
  run(a, ctx) {
    if (!a.voice_id) {
      ctx.notes.push("No voice preset: the voice-over is skipped.");
      return;
    }
    const text = a.text as string;
    if (text === "") throw new UsageError(`${ctx.where} voice_over.text: must not be empty`);
    if (text.length > MAX_TEXT) throw new UsageError(`${ctx.where} voice_over.text: at most ${MAX_TEXT} characters`);
    ctx.notes.push(`voice_over: one voice-over per project (use replace_existing to replace it). ${PRICE_NOTE}`);
    ctx.steps.add(
      "generate_tts",
      {
        projectId: PROJECT,
        text: a.text,
        voiceId: a.voice_id,
        ...given(a, { at: "atSec", speed: "speed", replace_existing: "replaceExisting" }),
      },
      { saveAs: ctx.as ?? null, rebase: "bound" },
    );
  },
};

/** Change the voice of the speech in clips, overlays or audio items; `original` brings the sound back for free. */
export const voiceChangeBlock: BlockSpec = {
  name: "voice_change",
  kind: "output",
  args: {
    items: { type: "array", required: true },
    voice_id: { type: "string", required: true, nullable: true },
  },
  run(a, ctx) {
    if (!a.voice_id) {
      ctx.notes.push("No voice preset: the voice change is skipped.");
      return;
    }
    if (a.voice_id === "none") {
      throw new UsageError(
        `${ctx.where} voice_change.voice_id: none belongs to text_voice; use original to bring the sound back`,
      );
    }
    const refs = itemRefs(ctx, "voice_change", a.items, MAX_VOICE_CHANGE).map((r) => item(r.ref, r.index));
    if (a.voice_id !== "original") ctx.notes.push(`voice_change: ${PRICE_NOTE}`);
    ctx.steps.add(
      "change_voice",
      { projectId: PROJECT, itemIds: refs, voiceId: a.voice_id },
      { targets: refs, rebase: "bound" },
    );
  },
};

/** Change the voice or speed of texts and captions that already have a voice. A speed alone is free. */
export const textVoiceBlock: BlockSpec = {
  name: "text_voice",
  kind: "output",
  args: {
    items: { type: "array" },
    all_captions: { type: "boolean" },
    // A voice id, or "none" to take the voice off; null counts as not given.
    voice_id: { type: "string", nullable: true },
    speed: { type: "number", min: 0.5, max: 2 },
  },
  run(a, ctx) {
    const useItems = a.items !== undefined;
    const useAll = a.all_captions === true;
    exactlyOne(
      ctx,
      "text_voice",
      { items: useItems ? a.items : undefined, all_captions: useAll ? true : undefined },
      "items",
      "all_captions",
    );
    const voice = typeof a.voice_id === "string" && a.voice_id !== "" ? a.voice_id : undefined;
    if (voice === undefined && a.speed === undefined) {
      if (a.voice_id === null) {
        ctx.notes.push("No voice preset: the voice change is skipped.");
        return;
      }
      throw new UsageError(`${ctx.where} text_voice: give voice_id or speed`);
    }
    if (voice === "original") {
      throw new UsageError(
        `${ctx.where} text_voice.voice_id: original belongs to voice_change; use none to take the voice off`,
      );
    }
    const refs = useItems
      ? itemRefs(ctx, "text_voice", a.items, MAX_TEXT_VOICE).map((r) => item(r.ref, r.index))
      : undefined;
    if (voice !== undefined && voice !== "none") ctx.notes.push(`text_voice: ${PRICE_NOTE}`);
    ctx.steps.add(
      "set_text_voice",
      {
        projectId: PROJECT,
        ...(refs ? { itemIds: refs } : { allCaptions: true }),
        ...(voice !== undefined ? { voiceId: voice } : {}),
        ...given(a, { speed: "speed" }),
      },
      { ...(refs ? { targets: refs } : {}), rebase: "bound" },
    );
  },
};

export const VOICE_BLOCKS: BlockSpec[] = [voiceOverBlock, voiceChangeBlock, textVoiceBlock];
