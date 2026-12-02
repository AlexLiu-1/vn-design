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
  "add_svg",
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
  "trim_media",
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
  "set_cutout_image",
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
  "add_svg",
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
  "set_cutout_image",
]);

/**
 * Whether a voice id puts a real voice on. Each tool has its own free value: `original` brings the sound back
 * (change_voice) and `none` takes the voice off (set_text_voice); the other tool's word is just an unknown voice id.
 */
function isRealVoice(tool: string, v: unknown): boolean {
  if (typeof v !== "string" || v === "") return false;
  return v !== (tool === "change_voice" ? "original" : "none");
}

/** Whether a set_transition call asks for one of VN's AI styles (ai:custom, ...), which VN generates on its server. */
const isAiTransition = (args: Record<string, unknown>) => typeof args.type === "string" && args.type.startsWith("ai:");

/**
 * Whether a call spends credits: the credit tools, except a transition unless its style is an AI one, and a voice change
 * unless it puts a real voice on (taking a voice off, restoring the original sound and a speed change are free).
 */
export function spendsCredits(tool: string, args: Record<string, unknown>): boolean {
  if (tool === "set_transition") return isAiTransition(args);
  if (tool === "set_cutout_image") return args.method === "ai";
  if (tool === "generate_captions_in_project") return args.engine === "cloud";
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return CREDIT_TOOLS.has(tool);
}

/** Whether a call sends the user's text, sound or pictures to VN's server: a new voice, an AI cutout, cloud speech recognition or an AI transition; never a free local change. */
export function uploadsMedia(tool: string, args: Record<string, unknown>): boolean {
  if (tool === "generate_tts") return true;
  if (tool === "set_transition") return isAiTransition(args);
  if (tool === "set_cutout_image") return args.method === "ai";
  if (tool === "generate_captions_in_project") return args.engine === "cloud";
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return false;
}

/** Arguments only the agent adds while it runs a step, after the user has agreed or while it follows a job. */
const AGENT_ARGUMENTS = ["maxCredits", "waitSeconds", "expectedRevision"];

export const PREVIEW_MAX_SIZE = 480;
/** add_overlay takes at most this many overlays per call. */
export const MAX_OVERLAYS_PER_CALL = 30;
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
 * What the rules remember about items between stages: where each saved name came from, which ids a step used up, which
 * items are locked or keyframed, and which clips are reversed. A pack's stages run one after the other on the same
 * project, so a dry run passes one state through all of them.
 */
export interface SequenceState {
  /** The tool that saved each name (`known` for a name that was only in the facts). */
  origin: Map<string, string>;
  /** Items (`ref#index`) whose id is gone, with the tool that used it up. */
  consumed: Map<string, string>;
  locked: Set<string>;
  /** Items with keyframes; `position` when some keyframe moves or resizes the picture. */
  keyframed: Map<string, { frames: { at: number | null; position: boolean }[] }>;
  reversed: Set<string>;
  /** Whether the project has imported or recognised captions: a new set needs replaceExisting. */
  imported: boolean;
  /** Whether it has voiced texts (a voice-over, a voice on a text): generate_captions_in_project counts them too. */
  voiced: boolean;
  /** Whether an AI transition was made: it added a clip and pushed the later clips back by the length VN generated. */
  aiTransition: boolean;
  /** Whether a step has placed something at a time of the timeline: a later insert on the main track moves the clips under it. */
  timedPlaced: boolean;
  /** Whether the project has a voice-over made by generate_tts (one per project, in whatever stage it was made). */
  tts: boolean;
}

/** A copy of the state, to try steps without remembering them. */
export function cloneState(state: SequenceState): SequenceState {
  return {
    ...state,
    origin: new Map(state.origin),
    consumed: new Map(state.consumed),
    locked: new Set(state.locked),
    keyframed: new Map([...state.keyframed].map(([k, v]) => [k, { frames: v.frames.map((f) => ({ ...f })) }])),
    reversed: new Set(state.reversed),
  };
}

export function newSequenceState(): SequenceState {
  return {
    origin: new Map(),
    consumed: new Map(),
    locked: new Set(),
    keyframed: new Map(),
    reversed: new Set(),
    imported: false,
    voiced: false,
    aiTransition: false,
    timedPlaced: false,
    tts: false,
  };
}

/** What the keyframe rules refuse on the calls below (set_clip_appearance only for the values that change over time). */
const KEYFRAMED_APPEARANCE = ["opacity", "rotation", "border", "blur", "adjust", "filter"];
/** What update_text refuses on a text that has keyframes (its words are free). */
const TEXT_KEYFRAMED = [
  "opacity",
  "atSec",
  "durationSec",
  "font",
  "color",
  "x",
  "y",
  "fontSize",
  "alignment",
  "strokeColor",
  "strokeWidth",
];
/** What update_audio refuses on an audio item that has volume keyframes. */
const AUDIO_KEYFRAMED = ["volume", "atSec", "trimStartSec", "trimEndSec", "durationSec"];

/** Two keyframe times this close (seconds) are the same keyframe for VN (its MCP tolerance). */
export const KEYFRAME_SAME_TIME = 0.04;

/** Whether a keyframe (or the fields of one) moves or resizes the picture. */
export const movesPicture = (f: object) => "x" in f || "y" in f || "scale" in f || "width" in f || "height" in f;

/**
 * Forget what the rules know about items the agent has read again and recorded (facts.items.<name>): their ids and indexes
 * are new. The used-up ids go; locks, keyframes and reversals of the name go with them only when ids were used up, since
 * only then the indexes moved.
 */
export function forgetItems(state: SequenceState, names: string[]): void {
  for (const name of names) {
    const prefix = `${name}#`;
    const used = [...state.consumed.keys()].filter((k) => k.startsWith(prefix));
    if (used.length === 0) continue;
    for (const k of used) state.consumed.delete(k);
    for (const k of [...state.locked]) if (k.startsWith(prefix)) state.locked.delete(k);
    for (const k of [...state.keyframed.keys()]) if (k.startsWith(prefix)) state.keyframed.delete(k);
    for (const k of [...state.reversed]) if (k.startsWith(prefix)) state.reversed.delete(k);
  }
}

/** The tools that place something at a time of the timeline (seconds from its start). */
const TIMED_TOOLS = new Set([
  "add_overlay",
  "add_svg",
  "add_text",
  "add_audio",
  "add_mosaic",
  "add_magnifier",
  "add_sticker",
  "update_overlay",
  "update_text",
  "update_audio",
  "split_item",
  "freeze_frame",
  "set_keyframes",
  "set_cover",
  "generate_tts",
]);

/**
 * Whether a step depends on where the clips of the main track are: it places something at a time after the start (atSec,
 * or a list of overlays, stickers or keyframes: a time of 0 comes before any transition), imports an SRT (its own times
 * are timeline times), or names a position of the main track (move_clip, add_clips with insertAt).
 */
function dependsOnPosition(s: Step): boolean {
  const a = s.args;
  if (s.tool === "import_srt" || s.tool === "move_clip") return true;
  if (s.tool === "add_clips") return a.insertAt !== undefined;
  if (!TIMED_TOOLS.has(s.tool)) return false;
  const lists = [a.overlays, a.stickers, a.keyframes].flatMap((l) => (Array.isArray(l) ? l : []));
  const times = [
    a.atSec,
    ...lists.map((x) => (typeof x === "object" && x !== null ? (x as { atSec?: unknown }).atSec : undefined)),
  ];
  // A time that is not a plain number (a reference) is taken as after the start.
  return times.some((t) => t !== undefined && (typeof t !== "number" || t > 0));
}

/** The tools whose items live on the overlay lanes: a text animation is not for them. */
const OVERLAY_LANE_ORIGINS = new Set(["add_overlay", "add_svg", "add_sticker", "add_mosaic", "add_magnifier"]);

/** The items a duplicate_items step copies, in order (undefined for an entry that is not a reference). */
const duplicatedItems = (s: Step): (RefArg | undefined)[] =>
  Array.isArray(s.args.itemIds) ? s.args.itemIds.map((r) => (isRefArg(r) ? r : undefined)) : [];

/**
 * The copies saved under `name` have the origin, the keyframes and the reversal of their originals (the n-th copy is of
 * the n-th item); copies of mixed originals stay unknown.
 */
function recordCopies(name: string, originals: (RefArg | undefined)[], state: SequenceState): void {
  const { origin, keyframed, reversed } = state;
  originals.forEach((r, n) => {
    if (!r) return;
    const from = keyOf(r);
    const to = `${name}#${n}`;
    const frames = keyframed.get(from);
    if (frames) keyframed.set(to, { frames: frames.frames.map((f) => ({ ...f })) });
    if (reversed.has(from)) reversed.add(to);
  });
  const kinds = new Set(originals.map((r) => (r ? origin.get(r.$ref) : undefined)));
  const [only] = kinds;
  if (kinds.size === 1 && only) origin.set(name, only);
}

/** What a tool did to an id: why a later use of it is stale. */
function staleReason(tool: string): string {
  if (tool === "split_item") return "was split by an earlier step: its id is gone, use the saved halves";
  if (tool === "remove_items") return "was removed by an earlier step: its id is gone";
  if (tool === "move_to_track") {
    return "was moved by move_to_track: its id may be gone, use the new id saved under the step's as";
  }
  return `was changed by ${tool} earlier: its id is gone, read the project for the new ids`;
}

/** The key of an item in the state, and how a message names it. */
const keyOf = (r: RefArg) => `${r.$ref}#${r.index ?? 0}`;
const label = (r: RefArg) => `${r.$ref}[${r.index ?? 0}]`;

/** Whether VN refuses this step because its item has keyframes (the values would change over time). */
function refusedOnKeyframed(s: Step, frames: { position: boolean }[]): boolean {
  const given = (names: string[]) => names.some((k) => s.args[k] !== undefined);
  return (
    s.tool === "set_mask" ||
    (s.tool === "set_clip_audio" && given(["volume", "muted"])) ||
    (s.tool === "update_text" && given(TEXT_KEYFRAMED)) ||
    (s.tool === "update_overlay" && given(["frame"])) ||
    (s.tool === "update_audio" && given(AUDIO_KEYFRAMED)) ||
    (s.tool === "set_clip_appearance" && given(KEYFRAMED_APPEARANCE)) ||
    (s.tool === "set_crop" && frames.some((f) => f.position))
  );
}

/**
 * The keyframes of an item after a set_keyframes call, as VN would hold them: a remove takes the nearest keyframe within
 * the tolerance and every other within it of that one, a written frame changes the nearest within it or adds a keyframe.
 * A time the rules cannot read stays until the item is cleared.
 */
function applyKeyframes(before: { at: number | null; position: boolean }[], args: Step["args"]) {
  const known = before.map((f) => ({ ...f }));
  const nearest = (t: number) => {
    let best = -1;
    for (const [i, k] of known.entries()) {
      if (k.at === null || Math.abs(k.at - t) > KEYFRAME_SAME_TIME) continue;
      if (best < 0 || Math.abs(k.at - t) < Math.abs((known[best]?.at ?? 0) - t)) best = i;
    }
    return best;
  };
  if (Array.isArray(args.remove)) {
    for (const t of args.remove) {
      if (typeof t !== "number") continue;
      const anchor = known[nearest(t)]?.at;
      if (anchor === null || anchor === undefined) continue;
      for (let n = known.length - 1; n >= 0; n--) {
        const k = known[n];
        if (k && k.at !== null && Math.abs(k.at - anchor) <= KEYFRAME_SAME_TIME) known.splice(n, 1);
      }
    }
  }
  const written = Array.isArray(args.keyframes) ? args.keyframes : [];
  for (const f of written) {
    const fields = (typeof f === "object" && f !== null ? f : {}) as Record<string, unknown>;
    const position = movesPicture(fields);
    const at = typeof fields.atSec === "number" ? fields.atSec : null;
    const same = at === null ? undefined : known[nearest(at)];
    if (same) same.position = same.position || position;
    else known.push({ at, position });
  }
  return known;
}

/** What a step did to the items, remembered for the steps after it (and for the next stage). */
function recordStep(s: Step, target: RefArg | undefined, state: SequenceState): void {
  const { origin, consumed, locked, keyframed, reversed } = state;
  if (s.tool === "set_locked" && Array.isArray(s.args.itemIds)) {
    for (const r of s.args.itemIds) {
      if (!isRefArg(r)) continue;
      if (s.args.locked === true) locked.add(keyOf(r));
      else locked.delete(keyOf(r));
    }
  }
  if ((s.tool === "split_item" || s.tool === "freeze_frame" || s.tool === "move_to_track") && target) {
    consumed.set(keyOf(target), s.tool);
  }
  if (s.tool === "remove_items" && Array.isArray(s.args.itemIds)) {
    for (const r of s.args.itemIds) if (isRefArg(r)) consumed.set(keyOf(r), "remove_items");
  }
  if (s.tool === "set_keyframes" && target) {
    const key = keyOf(target);
    if (s.args.replace === true) keyframed.delete(key);
    const known = applyKeyframes(keyframed.get(key)?.frames ?? [], s.args);
    if (known.length > 0) keyframed.set(key, { frames: known });
    else keyframed.delete(key);
  }
  if (s.tool === "import_srt" || s.tool === "generate_captions_in_project") {
    // Replacing removes the captions saved before: their ids are gone.
    if (s.args.replaceExisting === true) {
      for (const [name, tool] of origin) {
        if (name !== s.saveAs && (tool === "import_srt" || tool === "generate_captions_in_project"))
          consumed.set(`${name}#*`, "replaced captions");
      }
    }
    state.imported = true;
  }
  if (s.tool === "set_transition" && isAiTransition(s.args)) state.aiTransition = true;
  if (TIMED_TOOLS.has(s.tool) && dependsOnPosition(s)) state.timedPlaced = true;
  if (s.tool === "generate_tts" || (s.tool === "set_text_voice" && isRealVoice(s.tool, s.args.voiceId))) {
    state.voiced = true;
  }
  if (s.tool === "reverse_clip" && target) {
    if (s.args.reversed === true) reversed.add(keyOf(target));
    else reversed.delete(keyOf(target));
  }
  if (s.saveAs) origin.set(s.saveAs, s.tool);
  if (s.tool === "duplicate_items" && s.saveAs) recordCopies(s.saveAs, duplicatedItems(s), state);
  if (s.tool === "move_to_track" && s.saveAs && target) {
    // The clip is on the other track now and keeps its keyframes and its direction under the new id.
    origin.set(s.saveAs, s.args.target === "overlay" ? "add_overlay" : "add_clips");
    const from = keyOf(target);
    const to = `${s.saveAs}#0`;
    const frames = keyframed.get(from);
    if (frames) keyframed.set(to, { frames: frames.frames.map((f) => ({ ...f })) });
    if (reversed.has(from)) reversed.add(to);
  }
}

/**
 * Rules every generated sequence must satisfy: refs resolve and are not stale, locked or keyframed where VN refuses it,
 * edits stay parametric, crops survive replacements, credits and uploads are flagged, previews are small, and every stage
 * stops at its checkpoint. `state` carries what earlier stages did to the items; without it the sequence stands alone.
 */
export function checkSequence(seq: Sequence, opts: { knownItems: string[]; state?: SequenceState }): Violation[] {
  const out: Violation[] = [];
  const state = opts.state ?? newSequenceState();
  const { origin, consumed, locked, keyframed, reversed } = state;
  for (const k of opts.knownItems) if (!origin.has(k)) origin.set(k, "known");

  seq.steps.forEach((s, i) => {
    const v = (rule: string, message: string) => out.push({ rule, stepId: s.id, message });
    const later = seq.steps.slice(i + 1);
    const refs = refsIn(s.args);
    const seen = new Set<string>();
    for (const r of [...refs, ...s.targets]) {
      if (!origin.has(r.$ref) && !seen.has(r.$ref))
        v("seq.ref_undefined", `$ref ${r.$ref} is not defined before ${s.id}`);
      seen.add(r.$ref);
    }
    for (const r of refs) {
      const by = consumed.get(keyOf(r)) ?? consumed.get(`${r.$ref}#*`);
      if (by) v("seq.stale_item", `${label(r)} ${staleReason(by)}`);
    }
    if (s.tool !== "set_locked") {
      for (const r of refs) {
        if (locked.has(keyOf(r)))
          v("seq.locked_item", `${label(r)} was locked by an earlier step: unlock it before editing it`);
      }
    }
    const target = isRefArg(s.args.itemId) ? s.args.itemId : undefined;
    const targetOrigin = target ? origin.get(target.$ref) : undefined;
    const kf = target ? keyframed.get(keyOf(target)) : undefined;
    if (target && kf && refusedOnKeyframed(s, kf.frames)) {
      v(
        "seq.keyframed_item",
        `${label(target)} has keyframes: ${s.tool} is refused (set the value first or clear the keyframes)`,
      );
    }
    const copiesMain =
      s.tool === "duplicate_items" &&
      duplicatedItems(s).length > 0 &&
      duplicatedItems(s).every((r) => r !== undefined && origin.get(r.$ref) === "add_clips");
    if (state.timedPlaced && ((s.tool === "add_clips" && s.args.insertAt !== undefined) || copiesMain)) {
      v(
        "seq.insert_shift",
        `${s.tool} puts a clip into the main track after something was placed at a time: the later clips move back under it, so insert first`,
      );
    }
    if (state.aiTransition && dependsOnPosition(s)) {
      v(
        "seq.ai_transition_shift",
        `${s.tool} depends on a time or a position of the main track after an AI transition, which adds a clip and pushes the later clips back: do the AI transitions last`,
      );
    }
    // VN's import_srt counts imported and recognised captions; generate_captions_in_project counts the voiced ones too.
    const hasCaptions =
      s.tool === "import_srt"
        ? state.imported
        : s.tool === "generate_captions_in_project" && (state.imported || state.voiced);
    if (hasCaptions && s.args.replaceExisting !== true) {
      v(
        "seq.captions_exist",
        `${s.tool} is refused when the project already has captions: give replaceExisting or leave it out`,
      );
    }
    if (s.tool === "set_clip_extract_audio" && s.args.extracted === true && target && reversed.has(keyOf(target))) {
      v(
        "seq.extract_reversed",
        "a reversed clip cannot give its sound: extract it before reversing, or play it forward first",
      );
    }
    if (
      (s.tool === "freeze_frame" || s.tool === "reverse_clip") &&
      (targetOrigin === "add_overlay" || targetOrigin === "add_svg" || targetOrigin === "add_text")
    ) {
      v("seq.main_track_only", `${s.tool} is for main-track video clips, not overlays or texts`);
    }
    if (s.tool === "set_keyframes" && targetOrigin !== undefined && targetOrigin !== "known") {
      const frames = (Array.isArray(s.args.keyframes) ? s.args.keyframes : []) as Record<string, unknown>[];
      if (targetOrigin === "add_svg" && frames.some((f) => "scale" in f)) {
        v("seq.svg_keyframe_scale", "a plain svg overlay is sized by width and height keyframes, not scale");
      }
      if (targetOrigin !== "add_svg" && frames.some((f) => "width" in f || "height" in f)) {
        v(
          "seq.keyframe_box",
          "width and height keyframes are for a plain svg overlay (add_svg): use scale for other items",
        );
      }
    }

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
    if (s.tool === "set_crop" && targetOrigin === "add_svg") {
      v("seq.svg_set_crop", "an svg overlay keeps its own shape and is not cropped");
    }
    if (s.tool === "set_crop" && targetOrigin === "add_overlay") {
      v("seq.overlay_set_crop", "crop overlays with update_overlay frame and crop, not set_crop");
    }
    if (s.tool === "replace_media" && target && !later.some((l) => hasCrop(l) && sameRef(l.args.itemId, target))) {
      v("seq.replace_without_crop", "replace_media must be followed by a crop for the new picture");
    }
    if (
      s.tool === "set_aspect_ratio" &&
      ([...origin.values()].some((o) => o === "add_clips" || o === "add_overlay") ||
        seq.steps.slice(0, i).some((p) => p.tool === "add_clips" || p.tool === "add_overlay")) &&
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
    if (
      s.tool === "set_animation" &&
      s.args.textAnimation !== undefined &&
      OVERLAY_LANE_ORIGINS.has(targetOrigin ?? "")
    ) {
      v(
        "seq.text_animation_target",
        "textAnimation is for texts only: an overlay or a sticker takes an entrance, an exit or a loop",
      );
    }
    if (s.tool === "set_animation" && targetOrigin === "add_clips") {
      v(
        "seq.main_clip_animation",
        "main-track clips take no preset animation (set_animation): use set_keyframes, or move the clip to an overlay",
      );
    }
    if (s.tool === "generate_tts") {
      if (state.tts) v("seq.tts_twice", "a project keeps one narration: one generate_tts at most");
      state.tts = true;
    }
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
    recordStep(s, target, state);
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
