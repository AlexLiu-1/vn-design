import { isRefArg, type RefArg, type Sequence, type Stage, type Step } from "./types.js";

/** VN MCP tools a vn-design sequence may use. */
export const SUPPORTED_TOOLS = new Set([
  "create_project",
  "add_clips",
  "add_audio",
  "analyze_music",
  "detect_beats",
  "set_beats",
  "add_overlay",
  "update_overlay",
  "set_animation",
  "add_text",
  "update_text",
  "set_transition",
  "set_clip_fx",
  "set_clip_speed",
  "set_clip_zoom",
  "set_background",
  "update_audio",
  "set_clip_audio",
  "add_sticker",
  "set_clip_appearance",
  "set_mask",
  "set_cover",
  "add_mosaic",
  "add_magnifier",
  "split_item",
  "move_clip",
  "duplicate_items",
  "set_crop",
  "set_aspect_ratio",
  "trim_clip",
  "remove_items",
  "replace_media",
  "import_srt",
  "set_caption_style",
  "generate_captions_in_project",
  "generate_tts",
  "change_voice",
  "set_text_voice",
  "set_keyframes",
  "freeze_frame",
  "reverse_clip",
  "move_to_track",
  "set_locked",
  "set_audio_denoise",
  "set_clip_extract_audio",
  "set_video_quality",
  "set_cutout_video",
  "preview_frames",
  "export_project",
  "get_project",
  "get_items",
  "get_project_changes",
  "inspect_media",
]);

/** Tools that burn content into media instead of keeping it as project parameters. */
export const BURN_TOOLS = new Set(["generate_captions", "burn_srt_captions", "concat_videos"]);

/** Tools for which VN quotes credits before running (they take maxCredits). */
export const CREDIT_TOOLS = new Set([
  "transcribe_media",
  "generate_captions",
  "set_transition",
  "set_cutout_image",
  "generate_captions_in_project",
  "generate_tts",
  "change_voice",
  "set_text_voice",
]);

/** Supported tools that take expectedRevision; the others reject it (additionalProperties false). */
export const REVISION_TOOLS = new Set([
  "add_clips",
  "add_audio",
  "add_overlay",
  "update_overlay",
  "set_animation",
  "add_text",
  "update_text",
  "set_transition",
  "set_clip_fx",
  "set_clip_speed",
  "set_clip_zoom",
  "set_background",
  "update_audio",
  "set_clip_audio",
  "add_sticker",
  "set_clip_appearance",
  "set_mask",
  "set_cover",
  "add_mosaic",
  "add_magnifier",
  "split_item",
  "move_clip",
  "duplicate_items",
  "set_crop",
  "set_aspect_ratio",
  "trim_clip",
  "remove_items",
  "replace_media",
  "import_srt",
  "set_caption_style",
  "generate_captions_in_project",
  "generate_tts",
  "change_voice",
  "set_text_voice",
  "set_keyframes",
  "freeze_frame",
  "reverse_clip",
  "move_to_track",
  "set_locked",
  "set_audio_denoise",
  "set_clip_extract_audio",
  "set_video_quality",
  "set_cutout_video",
]);

/**
 * Whether a voice id puts a real voice on. Each tool has its own free value: `original` brings the sound back
 * (change_voice) and `none` takes the voice off (set_text_voice); the other tool's word is just an unknown voice id.
 */
function isRealVoice(tool: string, v: unknown): boolean {
  if (typeof v !== "string" || v === "") return false;
  return v !== (tool === "change_voice" ? "original" : "none");
}

/**
 * Whether a call spends credits: the credit tools, except a transition unless its style is an AI one, and a voice change
 * unless it puts a real voice on (taking a voice off, restoring the original sound and a speed change are free).
 */
export function spendsCredits(tool: string, args: Record<string, unknown>): boolean {
  if (tool === "set_transition") return typeof args.type === "string" && args.type.startsWith("ai:");
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return CREDIT_TOOLS.has(tool);
}

/** Whether a call sends the user's text or sound to VN's server: a new voice, never a free change. */
export function uploadsMedia(tool: string, args: Record<string, unknown>): boolean {
  if (tool === "generate_tts") return true;
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return false;
}

/** Arguments only the agent adds while it runs a step, after the user has agreed or while it follows a job. */
const AGENT_ARGUMENTS = ["maxCredits", "waitSeconds", "expectedRevision"];

export const PREVIEW_MAX_SIZE = 480;
const MAX_OVERLAYS_PER_CALL = 30;
const STAGE_END_CHECKPOINT: Partial<Record<Stage, string>> = { rough: "rough_cut", style: "styled" };

export interface Violation {
  rule: string;
  stepId: string;
  message: string;
}

function refsIn(value: unknown, out: RefArg[] = []): RefArg[] {
  if (isRefArg(value)) out.push(value);
  else if (Array.isArray(value)) for (const v of value) refsIn(v, out);
  else if (typeof value === "object" && value !== null) for (const v of Object.values(value)) refsIn(v, out);
  return out;
}

const sameRef = (a: unknown, b: RefArg) => isRefArg(a) && a.$ref === b.$ref && (a.index ?? 0) === (b.index ?? 0);
const hasCrop = (s: Step) => s.args.crop !== undefined || s.tool === "set_crop";

/**
 * Rules every generated sequence must satisfy: refs resolve, edits stay parametric, crops survive replacements,
 * credits and uploads are flagged, previews are small, and every stage stops at its checkpoint.
 */
export function checkSequence(seq: Sequence, opts: { knownItems: string[] }): Violation[] {
  const out: Violation[] = [];
  const origin = new Map<string, string>(opts.knownItems.map((k) => [k, "known"]));
  // Items a split or a removal has already used up: their ids are gone in VN.
  const consumed = new Set<string>();
  // Items set_locked has locked: VN refuses every edit of them until they are unlocked.
  const locked = new Set<string>();
  const keyOf = (r: RefArg) => `${r.$ref}#${r.index ?? 0}`;
  let tts = 0;

  seq.steps.forEach((s, i) => {
    const v = (rule: string, message: string) => out.push({ rule, stepId: s.id, message });
    const later = seq.steps.slice(i + 1);
    const seen = new Set<string>();
    for (const r of [...refsIn(s.args), ...s.targets]) {
      if (!origin.has(r.$ref) && !seen.has(r.$ref))
        v("seq.ref_undefined", `$ref ${r.$ref} is not defined before ${s.id}`);
      seen.add(r.$ref);
    }
    for (const r of refsIn(s.args)) {
      if (consumed.has(keyOf(r))) {
        v(
          "seq.stale_item",
          `${r.$ref}[${r.index ?? 0}] was split or removed by an earlier step: its id is gone, use the saved halves`,
        );
      }
    }
    if (s.tool !== "set_locked") {
      for (const r of refsIn(s.args)) {
        if (locked.has(keyOf(r))) {
          v("seq.locked_item", `${r.$ref}[${r.index ?? 0}] was locked by an earlier step: unlock it before editing it`);
        }
      }
    }
    const target = isRefArg(s.args.itemId) ? s.args.itemId : undefined;
    const targetOrigin = target ? origin.get(target.$ref) : undefined;

    if (BURN_TOOLS.has(s.tool)) v("seq.burn_tool", `${s.tool} burns content into media; keep it as project parameters`);
    else if (!SUPPORTED_TOOLS.has(s.tool)) v("seq.unknown_tool", `${s.tool} is not a VN tool vn-design supports`);

    if (
      s.tool === "set_clip_appearance" &&
      targetOrigin === "add_clips" &&
      (s.args.blendMode !== undefined || s.args.chromaKey !== undefined)
    ) {
      v("seq.overlay_only_look", "blendMode and chromaKey are for overlays: a main-track clip refuses them");
    }
    if (s.tool === "update_overlay" && (targetOrigin === "add_clips" || targetOrigin === "add_text")) {
      v(
        "seq.update_overlay_target",
        "update_overlay is for overlays: move main-track clips with move_clip, texts with update_text",
      );
    }
    if (s.tool === "set_crop" && targetOrigin === "add_overlay") {
      v("seq.overlay_set_crop", "crop overlays with update_overlay frame and crop, not set_crop");
    }
    if (s.tool === "replace_media" && target && !later.some((l) => hasCrop(l) && sameRef(l.args.itemId, target))) {
      v("seq.replace_without_crop", "replace_media must be followed by a crop for the new picture");
    }
    if (
      s.tool === "set_aspect_ratio" &&
      seq.steps.slice(0, i).some((p) => p.tool === "add_clips" || p.tool === "add_overlay") &&
      !later.some(hasCrop)
    ) {
      v("seq.aspect_without_crop_reset", "set_aspect_ratio clears crops; reset them afterwards");
    }
    if (s.tool === "add_text" && (s.args.type === "caption" || s.args.type === "subtitle")) {
      v("seq.caption_text", "captions go through import_srt or generate_captions_in_project");
    } else if (s.tool === "add_text" && s.args.type !== undefined) {
      v("seq.text_type", "add_text types other than the default are not available in this VN build; leave type out");
    }
    if (REVISION_TOOLS.has(s.tool) !== s.revision) {
      v("seq.revision_flag", `revision must be ${REVISION_TOOLS.has(s.tool)} for ${s.tool}`);
    }
    if (s.tool === "set_animation" && targetOrigin === "add_clips") {
      v("seq.main_clip_animation", "main-track clips have no animations in VN");
    }
    if (s.tool === "generate_tts" && ++tts > 1)
      v("seq.tts_twice", "a project keeps one narration: one generate_tts at most");
    for (const k of AGENT_ARGUMENTS) {
      if (k in s.args)
        v("seq.agent_argument", `${k} is added by the agent while it runs the step, not written in the sequence`);
    }
    if (uploadsMedia(s.tool, s.args) !== s.upload) {
      v("seq.upload_flag", `upload must be ${uploadsMedia(s.tool, s.args)} for ${s.tool}`);
    }
    if (spendsCredits(s.tool, s.args) !== s.quote)
      v("seq.quote_flag", `quote must be ${spendsCredits(s.tool, s.args)} for ${s.tool}`);
    if (s.tool === "preview_frames" && s.args.maxSize !== PREVIEW_MAX_SIZE) {
      v("seq.preview_size", `preview_frames needs maxSize ${PREVIEW_MAX_SIZE}`);
    }
    if (s.tool === "add_overlay" && Array.isArray(s.args.overlays) && s.args.overlays.length > MAX_OVERLAYS_PER_CALL) {
      v("seq.overlay_batch", `add_overlay takes at most ${MAX_OVERLAYS_PER_CALL} overlays`);
    }
    if (s.tool === "export_project" && seq.steps[i - 1]?.checkpoint !== "pre_export") {
      v("seq.checkpoint_missing", "the step before export_project must be the pre_export checkpoint");
    }
    if (s.tool === "set_locked" && Array.isArray(s.args.itemIds)) {
      for (const r of s.args.itemIds) {
        if (!isRefArg(r)) continue;
        if (s.args.locked === true) locked.add(keyOf(r));
        else locked.delete(keyOf(r));
      }
    }
    if ((s.tool === "split_item" || s.tool === "freeze_frame" || s.tool === "move_to_track") && isRefArg(s.args.itemId))
      consumed.add(keyOf(s.args.itemId));
    if (s.tool === "remove_items" && Array.isArray(s.args.itemIds)) {
      for (const r of s.args.itemIds) if (isRefArg(r)) consumed.add(keyOf(r));
    }
    if (s.saveAs) origin.set(s.saveAs, s.tool);
  });

  const end = STAGE_END_CHECKPOINT[seq.stage];
  const last = seq.steps[seq.steps.length - 1];
  if (end && last && last.checkpoint !== end) {
    out.push({
      rule: "seq.checkpoint_missing",
      stepId: last.id,
      message: `stage ${seq.stage} must end at checkpoint ${end}`,
    });
  }
  return out;
}
