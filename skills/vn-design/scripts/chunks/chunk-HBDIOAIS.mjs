import {
  round4
} from "./chunk-NEIM264E.mjs";
import {
  UsageError
} from "./chunk-5XCWF63A.mjs";

// src/sequence/types.ts
var SEQUENCE_FORMAT = "vn-design.sequence/1";
var STAGES = ["setup", "rough", "style", "export", "replace"];
var MODES = ["per-clip", "single-project"];
var CALLOUT_KINDS = ["panel", "takeover", "side", "brand"];
function parseMode(value) {
  const mode = value ?? "per-clip";
  if (!MODES.includes(mode)) throw new UsageError(`--mode must be one of ${MODES.join(", ")}`);
  return mode;
}
function isRefArg(v) {
  return typeof v === "object" && v !== null && typeof v.$ref === "string";
}

// src/sequence/invariants.ts
var SUPPORTED_TOOLS = /* @__PURE__ */ new Set([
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
  "inspect_media"
]);
var BURN_TOOLS = /* @__PURE__ */ new Set(["generate_captions", "burn_srt_captions", "concat_videos"]);
var CREDIT_TOOLS = /* @__PURE__ */ new Set([
  "transcribe_media",
  "generate_captions",
  "set_transition",
  "set_cutout_image",
  "generate_captions_in_project",
  "generate_tts",
  "change_voice",
  "set_text_voice"
]);
var REVISION_TOOLS = /* @__PURE__ */ new Set([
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
  "set_cutout_image"
]);
function isRealVoice(tool, v) {
  if (typeof v !== "string" || v === "") return false;
  return v !== (tool === "change_voice" ? "original" : "none");
}
var isAiTransition = (args) => typeof args.type === "string" && args.type.startsWith("ai:");
function spendsCredits(tool, args) {
  if (tool === "set_transition") return isAiTransition(args);
  if (tool === "set_cutout_image") return args.method === "ai";
  if (tool === "generate_captions_in_project") return args.engine === "cloud";
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return CREDIT_TOOLS.has(tool);
}
function uploadsMedia(tool, args) {
  if (tool === "generate_tts") return true;
  if (tool === "set_transition") return isAiTransition(args);
  if (tool === "set_cutout_image") return args.method === "ai";
  if (tool === "generate_captions_in_project") return args.engine === "cloud";
  if (tool === "change_voice" || tool === "set_text_voice") return isRealVoice(tool, args.voiceId);
  return false;
}
var AGENT_ARGUMENTS = ["maxCredits", "waitSeconds", "expectedRevision"];
var PREVIEW_MAX_SIZE = 480;
var MAX_OVERLAYS_PER_CALL = 30;
var STAGE_END_CHECKPOINT = { rough: "rough_cut", style: "styled" };
function refsIn(value, out = []) {
  if (isRefArg(value)) out.push(value);
  else if (Array.isArray(value)) for (const v of value) refsIn(v, out);
  else if (typeof value === "object" && value !== null) for (const v of Object.values(value)) refsIn(v, out);
  return out;
}
var sameRef = (a, b) => isRefArg(a) && a.$ref === b.$ref && (a.index ?? 0) === (b.index ?? 0);
var hasCrop = (s) => s.args.crop !== void 0 || s.tool === "set_crop";
function cloneState(state) {
  return {
    ...state,
    origin: new Map(state.origin),
    consumed: new Map(state.consumed),
    locked: new Set(state.locked),
    keyframed: new Map([...state.keyframed].map(([k, v]) => [k, { frames: v.frames.map((f) => ({ ...f })) }])),
    reversed: new Set(state.reversed)
  };
}
function newSequenceState() {
  return {
    origin: /* @__PURE__ */ new Map(),
    consumed: /* @__PURE__ */ new Map(),
    locked: /* @__PURE__ */ new Set(),
    keyframed: /* @__PURE__ */ new Map(),
    reversed: /* @__PURE__ */ new Set(),
    imported: false,
    voiced: false,
    aiTransition: false,
    timedPlaced: false,
    tts: false
  };
}
var KEYFRAMED_APPEARANCE = {
  opacity: void 0,
  rotation: void 0,
  border: void 0,
  blur: void 0,
  adjust: "overwriteKeyframes"
};
var TEXT_KEYFRAMED = [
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
  "backgroundColor",
  "shadowColor",
  "shadowBlur",
  "letterSpacing",
  "lineSpacing",
  "textCase"
];
var AUDIO_KEYFRAMED = ["volume", "atSec", "trimStartSec", "trimEndSec", "durationSec"];
var KEYFRAME_SAME_TIME = 0.04;
var movesPicture = (f) => "x" in f || "y" in f || "scale" in f || "width" in f || "height" in f;
function forgetItems(state, names) {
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
var TIMED_TOOLS = /* @__PURE__ */ new Set([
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
  "generate_tts"
]);
function dependsOnPosition(s) {
  const a = s.args;
  if (s.tool === "import_srt" || s.tool === "move_clip") return true;
  if (s.tool === "add_clips") return a.insertAt !== void 0;
  if (!TIMED_TOOLS.has(s.tool)) return false;
  const lists = [a.overlays, a.stickers, a.keyframes].flatMap((l) => Array.isArray(l) ? l : []);
  const times = [
    a.atSec,
    ...lists.map((x) => typeof x === "object" && x !== null ? x.atSec : void 0)
  ];
  return times.some((t) => t !== void 0 && (typeof t !== "number" || t > 0));
}
var OVERLAY_LANE_ORIGINS = /* @__PURE__ */ new Set(["add_overlay", "add_svg", "add_sticker", "add_mosaic", "add_magnifier"]);
var duplicatedItems = (s) => Array.isArray(s.args.itemIds) ? s.args.itemIds.map((r) => isRefArg(r) ? r : void 0) : [];
function recordCopies(name, originals, state) {
  const { origin, keyframed, reversed } = state;
  originals.forEach((r, n) => {
    if (!r) return;
    const from = keyOf(r);
    const to = `${name}#${n}`;
    const frames = keyframed.get(from);
    if (frames) keyframed.set(to, { frames: frames.frames.map((f) => ({ ...f })) });
    if (reversed.has(from)) reversed.add(to);
  });
  const kinds = new Set(originals.map((r) => r ? origin.get(r.$ref) : void 0));
  const [only] = kinds;
  if (kinds.size === 1 && only) origin.set(name, only);
}
function staleReason(tool) {
  if (tool === "split_item") return "was split by an earlier step: its id is gone, use the saved halves";
  if (tool === "remove_items") return "was removed by an earlier step: its id is gone";
  if (tool === "move_to_track") {
    return "was moved by move_to_track: its id may be gone, use the new id saved under the step's as";
  }
  return `was changed by ${tool} earlier: its id is gone, read the project for the new ids`;
}
var keyOf = (r) => `${r.$ref}#${r.index ?? 0}`;
var label = (r) => `${r.$ref}[${r.index ?? 0}]`;
function refusedOnKeyframed(s, frames) {
  const given = (names) => names.some((k) => s.args[k] !== void 0);
  return s.tool === "set_mask" || s.tool === "set_clip_audio" && given(["volume", "muted"]) || s.tool === "update_text" && given(TEXT_KEYFRAMED) || s.tool === "update_overlay" && given(["frame"]) || s.tool === "update_audio" && given(AUDIO_KEYFRAMED) || s.tool === "set_clip_appearance" && given(
    Object.entries(KEYFRAMED_APPEARANCE).filter(([, waiver]) => !(waiver && s.args[waiver] === true)).map(([k]) => k)
  ) || s.tool === "set_crop" && frames.some((f) => f.position);
}
function applyKeyframes(before, args) {
  const known = before.map((f) => ({ ...f }));
  const nearest = (t) => {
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
      if (anchor === null || anchor === void 0) continue;
      for (let n = known.length - 1; n >= 0; n--) {
        const k = known[n];
        if (k && k.at !== null && Math.abs(k.at - anchor) <= KEYFRAME_SAME_TIME) known.splice(n, 1);
      }
    }
  }
  const written = Array.isArray(args.keyframes) ? args.keyframes : [];
  for (const f of written) {
    const fields = typeof f === "object" && f !== null ? f : {};
    const position = movesPicture(fields);
    const at = typeof fields.atSec === "number" ? fields.atSec : null;
    const same = at === null ? void 0 : known[nearest(at)];
    if (same) same.position = same.position || position;
    else known.push({ at, position });
  }
  return known;
}
function recordStep(s, target, state) {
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
  if (s.tool === "generate_tts" || s.tool === "set_text_voice" && isRealVoice(s.tool, s.args.voiceId)) {
    state.voiced = true;
  }
  if (s.tool === "reverse_clip" && target) {
    if (s.args.reversed === true) reversed.add(keyOf(target));
    else reversed.delete(keyOf(target));
  }
  if (s.saveAs) origin.set(s.saveAs, s.tool);
  if (s.tool === "duplicate_items" && s.saveAs) recordCopies(s.saveAs, duplicatedItems(s), state);
  if (s.tool === "move_to_track" && s.saveAs && target) {
    origin.set(s.saveAs, s.args.target === "overlay" ? "add_overlay" : "add_clips");
    const from = keyOf(target);
    const to = `${s.saveAs}#0`;
    const frames = keyframed.get(from);
    if (frames) keyframed.set(to, { frames: frames.frames.map((f) => ({ ...f })) });
    if (reversed.has(from)) reversed.add(to);
  }
}
function checkSequence(seq, opts) {
  const out = [];
  const state = opts.state ?? newSequenceState();
  const { origin, consumed, locked, keyframed, reversed } = state;
  for (const k of opts.knownItems) if (!origin.has(k)) origin.set(k, "known");
  seq.steps.forEach((s, i) => {
    const v = (rule, message) => out.push({ rule, stepId: s.id, message });
    const later = seq.steps.slice(i + 1);
    const refs = refsIn(s.args);
    const seen = /* @__PURE__ */ new Set();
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
    const target = isRefArg(s.args.itemId) ? s.args.itemId : void 0;
    const targetOrigin = target ? origin.get(target.$ref) : void 0;
    const kf = target ? keyframed.get(keyOf(target)) : void 0;
    if (target && kf && refusedOnKeyframed(s, kf.frames)) {
      v(
        "seq.keyframed_item",
        `${label(target)} has keyframes: ${s.tool} is refused (set the value first or clear the keyframes)`
      );
    }
    const copiesMain = s.tool === "duplicate_items" && duplicatedItems(s).length > 0 && duplicatedItems(s).every((r) => r !== void 0 && origin.get(r.$ref) === "add_clips");
    if (state.timedPlaced && (s.tool === "add_clips" && s.args.insertAt !== void 0 || copiesMain)) {
      v(
        "seq.insert_shift",
        `${s.tool} puts a clip into the main track after something was placed at a time: the later clips move back under it, so insert first`
      );
    }
    if (state.aiTransition && dependsOnPosition(s)) {
      v(
        "seq.ai_transition_shift",
        `${s.tool} depends on a time or a position of the main track after an AI transition, which adds a clip and pushes the later clips back: do the AI transitions last`
      );
    }
    const hasCaptions = s.tool === "import_srt" ? state.imported : s.tool === "generate_captions_in_project" && (state.imported || state.voiced);
    if (hasCaptions && s.args.replaceExisting !== true) {
      v(
        "seq.captions_exist",
        `${s.tool} is refused when the project already has captions: give replaceExisting or leave it out`
      );
    }
    if (s.tool === "set_clip_extract_audio" && s.args.extracted === true && target && reversed.has(keyOf(target))) {
      v(
        "seq.extract_reversed",
        "a reversed clip cannot give its sound: extract it before reversing, or play it forward first"
      );
    }
    if ((s.tool === "freeze_frame" || s.tool === "reverse_clip") && (targetOrigin === "add_overlay" || targetOrigin === "add_svg" || targetOrigin === "add_text")) {
      v("seq.main_track_only", `${s.tool} is for main-track video clips, not overlays or texts`);
    }
    if (s.tool === "set_keyframes" && targetOrigin !== void 0 && targetOrigin !== "known") {
      const frames = Array.isArray(s.args.keyframes) ? s.args.keyframes : [];
      if (targetOrigin !== "add_svg" && frames.some((f) => "width" in f || "height" in f)) {
        v(
          "seq.keyframe_box",
          "width and height keyframes are for a plain svg overlay (add_svg): use scale for other items"
        );
      }
    }
    if (BURN_TOOLS.has(s.tool)) v("seq.burn_tool", `${s.tool} burns content into media; keep it as project parameters`);
    else if (!SUPPORTED_TOOLS.has(s.tool)) v("seq.unknown_tool", `${s.tool} is not a VN tool vn-design supports`);
    if (s.tool === "set_clip_appearance" && targetOrigin === "add_clips" && (s.args.blendMode !== void 0 || s.args.chromaKey !== void 0)) {
      v("seq.overlay_only_look", "blendMode and chromaKey are for overlays: a main-track clip refuses them");
    }
    if (s.tool === "update_overlay" && (targetOrigin === "add_clips" || targetOrigin === "add_text")) {
      v(
        "seq.update_overlay_target",
        "update_overlay is for overlays: move main-track clips with move_clip, texts with update_text"
      );
    }
    if (s.tool === "set_crop" && targetOrigin === "add_svg") {
      v("seq.svg_set_crop", "an svg overlay keeps its own shape and is not cropped");
    }
    if (s.tool === "replace_media" && target && !later.some((l) => hasCrop(l) && sameRef(l.args.itemId, target))) {
      v("seq.replace_without_crop", "replace_media clears the crop: set one for the new picture after it");
    }
    if (s.tool === "set_aspect_ratio" && ([...origin.values()].some((o) => o === "add_clips" || o === "add_overlay") || seq.steps.slice(0, i).some((p) => p.tool === "add_clips" || p.tool === "add_overlay")) && !later.some(hasCrop)) {
      v("seq.aspect_without_crop_reset", "set_aspect_ratio clears crops; reset them afterwards");
    }
    if (REVISION_TOOLS.has(s.tool) !== s.revision) {
      v("seq.revision_flag", `revision must be ${REVISION_TOOLS.has(s.tool)} for ${s.tool}`);
    }
    if (s.tool === "set_animation" && s.args.textAnimation !== void 0 && OVERLAY_LANE_ORIGINS.has(targetOrigin ?? "")) {
      v(
        "seq.text_animation_target",
        "textAnimation is for texts only: an overlay or a sticker takes an entrance, an exit or a loop"
      );
    }
    if (s.tool === "set_animation" && targetOrigin === "add_clips") {
      v(
        "seq.main_clip_animation",
        "main-track clips take no preset animation (set_animation): use set_keyframes, or move the clip to an overlay"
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
      message: `stage ${seq.stage} must end at checkpoint ${end}`
    });
  }
  return out;
}

// src/flows/steps.ts
var PROJECT = { $ref: "project" };
var StepList = class {
  steps = [];
  add(tool, args, extra = {}) {
    const step = {
      id: `s${String(this.steps.length + 1).padStart(2, "0")}`,
      tool,
      args,
      saveAs: null,
      targets: [],
      rebase: "safe",
      checkpoint: null,
      quote: spendsCredits(tool, args),
      upload: uploadsMedia(tool, args),
      revision: REVISION_TOOLS.has(tool),
      ...extra
    };
    this.steps.push(step);
    return step;
  }
};

// src/flows/geometry.ts
var rect = (x, y, width, height) => ({
  x: round4(x),
  y: round4(y),
  width: round4(width),
  height: round4(height)
});
function aspectValue(aspect) {
  const [w, h] = aspect.split(":").map(Number);
  if (!w || !h) throw new Error(`not an aspect ratio: ${aspect}`);
  return w / h;
}
function gridCells(opts) {
  const { rows, cols, image } = opts;
  const canvas = aspectValue(opts.aspect);
  const picture = image.width / image.height;
  const regionW = picture > canvas ? canvas / picture : 1;
  const regionH = picture > canvas ? 1 : picture / canvas;
  const x0 = (1 - regionW) / 2;
  const y0 = (1 - regionH) / 2;
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({
        index: row * cols + col,
        row,
        col,
        frame: rect(col / cols, row / rows, 1 / cols, 1 / rows),
        crop: rect(x0 + col * regionW / cols, y0 + row * regionH / rows, regionW / cols, regionH / rows)
      });
    }
  }
  return cells;
}
function revealOrder(rows, cols, order) {
  if (order === "row-major") return Array.from({ length: rows * cols }, (_, i) => i);
  if (order === "column-major") {
    const out2 = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out2.push(r * cols + c);
    return out2;
  }
  const out = [];
  let top = 0;
  let bottom = rows - 1;
  let left = 0;
  let right = cols - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) out.push(top * cols + c);
    for (let r = top + 1; r <= bottom; r++) out.push(r * cols + right);
    if (top < bottom) for (let c = right - 1; c >= left; c--) out.push(bottom * cols + c);
    if (left < right) for (let r = bottom - 1; r > top; r--) out.push(r * cols + left);
    top++;
    bottom--;
    left++;
    right--;
  }
  return out;
}

export {
  SEQUENCE_FORMAT,
  STAGES,
  MODES,
  CALLOUT_KINDS,
  parseMode,
  isRefArg,
  SUPPORTED_TOOLS,
  PREVIEW_MAX_SIZE,
  MAX_OVERLAYS_PER_CALL,
  cloneState,
  newSequenceState,
  KEYFRAME_SAME_TIME,
  forgetItems,
  checkSequence,
  PROJECT,
  StepList,
  aspectValue,
  gridCells,
  revealOrder
};
