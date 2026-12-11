/**
 * Turn a VN project into the draft of a style pack recipe, so a pack is the copy of a project that was built and checked
 * in VN rather than a recipe written apart from it. The input is `vn-design.project-dump/1`: the agent writes it from
 * VN's own answers (get_project view=items and get_items), item by item, without the source of SVG overlays.
 *
 * The recipe keeps the project's timing (a timeline template). The user's words become one list input (`texts`), the
 * user's media other list inputs, and the project's SVG overlays become reusable files of the pack ($asset). What has no
 * block yet is listed in `unconverted`, never dropped silently.
 */
import path from "node:path";
import {
  type Animation,
  type DumpText,
  type Effect,
  type Keyframe,
  type MainClip,
  type Mask,
  type Overlay,
  type ProjectDump,
  parseDump,
} from "../project/dump.js";
import { given, range } from "../recipe/blocks/shared.js";
import type { BuildRecipe } from "../recipe/types.js";
import { round3 as round } from "../util/round.js";
import { colourRoles } from "./colour-roles.js";
import { type StillGroup, stillGroups, svgOfGroup } from "./still-groups.js";
import { isObject, type Json } from "./types.js";

export interface FromProjectResult {
  build: BuildRecipe;
  inputs: Json[];
  example: Json;
  /** Project files to copy into the pack (only SVG overlays: the user's media stays an input). */
  copy: { from: string; to: string }[];
  /** SVG files this conversion drew (--merge-static), to write into the pack at `to`. */
  write: { to: string; content: string }[];
  /** VN Pro resources the recipe uses (for the manifest's vn.pro_required): a custom mask shape needs VN Pro. */
  pro: { resource: string; kind: string }[];
  unconverted: { what: string; why: string }[];
  /** tokens.json with a colour role for every colour the recipe paints with (the recipe refers to them by `$token`). */
  tokens: Json;
  /** Lines for the style card about the new colour roles (the card must mention every colour token). */
  card: string[];
}

/** The keyframes block of an item saved under `ref`, when it has keyframes. */
function keyframesBlock(ref: string, list: Keyframe[] | undefined, base: Record<string, unknown> = {}): Json[] {
  if (!list?.length) return [];
  // get_items lists every value at every keyframe: one that never changes and equals what the item has anyway is noise
  const drop = new Set(
    [...new Set(list.flatMap((f) => Object.keys(f)))].filter((k) => {
      if (UNKEYED.has(k)) return true;
      const first = JSON.stringify(list[0]?.[k]);
      if (first !== JSON.stringify(k in base ? base[k] : KEYFRAME_DEFAULTS[k])) return false;
      return list.every((f) => JSON.stringify(f[k]) === first);
    }),
  );
  const frames = list.map(({ atSec, ...rest }) => ({
    at: round(atSec),
    ...Object.fromEntries(
      Object.entries(rest)
        .filter(([k]) => !drop.has(k))
        .map(([k, v]) => [snake(k), k === "mask" && isObject(v) ? snakeKeys(v) : v]),
    ),
  }));
  return frames.some((f) => Object.keys(f).length > 1) ? [{ block: "keyframes", ref, index: 0, frames }] : [];
}

/** The saved names a block works on (its ref, one or a list). */
const refsOf = (b: Json): string[] =>
  typeof b.ref === "string" ? [b.ref] : Array.isArray(b.ref) ? b.ref.map(String) : [];

/** What an item shows at a keyframe that does not set the value. */
const KEYFRAME_DEFAULTS: Record<string, unknown> = { scale: 1, opacity: 1, rotation: 0 };

/** VN's field names (strokeColor, filterIntensity, cornerRadius) as the blocks spell them (stroke_color, ...). */
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const snakeKeys = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [snake(k), v]));

/** Values get_items lists in a keyframe that the keyframes block does not set (an SVG's box is its frame). */
const UNKEYED = new Set(["width", "height"]);

/** The clip_fx block of the clips saved under `ref`. */
const fxBlock = (ref: string, fx: Effect, count = 1): Json => ({
  block: "clip_fx",
  ref,
  count,
  fx_id: fx.id,
  ...given({ ...fx }, { startSec: "start", durationSec: "duration", params: "params" }),
});

/** The animate_items block of an item saved under `ref`, when it has an entrance, an exit, a loop or a text animation. */
function animationBlock(ref: string, a: Animation | undefined, textAnimation?: DumpText["textAnimation"]): Json[] {
  const args: Json = {};
  if (a?.in) Object.assign(args, { animation: a.in, ...(a.inSec ? { duration: a.inSec } : {}) });
  if (a?.out) Object.assign(args, { out_animation: a.out, ...(a.outSec ? { out_duration: a.outSec } : {}) });
  if (a?.loop) Object.assign(args, { loop_animation: a.loop, ...(a.loopSec ? { loop_duration: a.loopSec } : {}) });
  if (typeof textAnimation === "string") args.text_animation = textAnimation;
  else if (textAnimation) {
    args.text_animation = textAnimation.id;
    if (textAnimation.durationSec) args.text_duration = textAnimation.durationSec;
  }
  return Object.keys(args).length ? [{ block: "animate_items", ref, count: 1, ...args }] : [];
}

/** The text fields that go to title_text as they are, under the block's name. */
const TEXT_ARGS = {
  font: "font",
  x: "x",
  y: "y",
  color: "color",
  alignment: "alignment",
  textStyleId: "text_style_id",
  backgroundColor: "background_color",
  letterSpacing: "letter_spacing",
  lineSpacing: "line_spacing",
};

/** A text on screen for at least this share of the video belongs to all scenes (a header, a running label). */
const WHOLE_VIDEO = 0.9;

/**
 * The texts of a dump grouped for the inputs: the ones on screen the whole video, then those of each scene (a main-track
 * clip) by the scene they start in, each group in order of appearance. Empty scenes have no input.
 */
function textGroups(d: ProjectDump, texts: DumpText[]): { id: string; short: string; role: string; texts: number[] }[] {
  const order = texts.map((t, i) => ({ i, at: t.atSec, whole: t.durationSec >= WHOLE_VIDEO * d.durationSec }));
  order.sort((a, b) => a.at - b.at);
  const whole = order.filter((t) => t.whole).map((t) => t.i);
  const groups = whole.length
    ? [{ id: "hud_texts", short: "H", role: "the texts on screen the whole video, in order", texts: whole }]
    : [];
  // the others by the scene (main-track clip) they start in; one after the last clip goes with the last
  const scenes = d.main.map(() => [] as number[]);
  const other: number[] = [];
  for (const t of order.filter((x) => !x.whole)) {
    const k = d.main.findIndex((c, n) => t.at >= c.startSec && (t.at < c.endSec || n === d.main.length - 1));
    (k >= 0 ? (scenes[k] as number[]) : other).push(t.i);
  }
  scenes.forEach((mine, k) => {
    const c = d.main[k] as MainClip;
    if (mine.length)
      groups.push({
        id: `scene${k + 1}_texts`,
        short: `S${k + 1}.`,
        role: `the texts of scene ${k + 1} (${round(c.startSec)}-${round(c.endSec)} s), in order of appearance`,
        texts: mine,
      });
  });
  if (other.length) groups.push({ id: "other_texts", short: "O", role: "the other texts, in order", texts: other });
  return groups;
}

/** How many characters a word may have where the project's word was: a fifth more, at least one more. */
const roomFor = (word: string) => {
  const n = [...word].length;
  return Math.max(n + 1, Math.ceil(n * 1.2));
};

/** A placeholder of exactly `length` characters that starts with its label. */
const placeholder = (label: string, length: number) => (label + "x".repeat(length)).slice(0, Math.max(1, length));

/** Draft a pack recipe from a project dump. */
export function fromProject(raw: unknown, opts: { tokens?: Json; mergeStatic?: boolean } = {}): FromProjectResult {
  const d = parseDump(raw);
  const unconverted: FromProjectResult["unconverted"] = [];
  const copy: FromProjectResult["copy"] = [];
  const write: FromProjectResult["write"] = [];
  /**
   * The clip_mask block of a text or overlay saved under `ref` (set_mask works on both, moving or not). A custom shape
   * needs its outline (points or svg): a dump without one cannot give it.
   */
  const maskBlock = (what: string, ref: string, mask: Mask | undefined): Json[] => {
    if (!mask) return [];
    if (mask.shape === "custom" && mask.points === undefined && mask.svg === undefined) {
      unconverted.push({ what: `${what} mask (custom)`, why: "the dump gives no outline (points or svg) for it" });
      return [];
    }
    return [{ block: "clip_mask", ref, count: 1, ...snakeKeys(mask) }];
  };
  const rough: Json[] = [];
  const style: Json[] = [];
  const record: string[] = [];
  const inputs: Json[] = [{ id: "title", role: "the name of the project", type: "text", count: 1 }];
  const example: Json = { title: "My video" };

  /** A list input read entry by entry ($input with index), so it needs exactly `n` values; the example names them. */
  const listInput = (id: string, role: string, type: string, n: number, name: (i: number) => string) => {
    inputs.push({ id, role, type, count: n, constraints: { minCount: n } });
    example[id] = range(n).map((i) => name(i + 1));
  };
  const items = d.main.flatMap((c, i) =>
    c.transition && i < d.main.length - 1
      ? [
          {
            at: i,
            type: c.transition.type,
            ...(c.transition.durationSec ? { duration: c.transition.durationSec } : {}),
          },
        ]
      : [],
  );
  const MEDIA_ROLE = "the clips and photos of the main track, in order";

  // The main track: the user's own media in one block, or colour clips and media one block each.
  const media = d.main.filter((c) => c.type === "video" || c.type === "photo");
  if (media.length) listInput("media", MEDIA_ROLE, "video", media.length, (i) => `clip-${i}.mp4`);
  const n = d.main.length;
  if (media.length === n) {
    const scale = d.main.every((c) => c.scaleMode === "fit") ? "fit" : "fill";
    rough.push({ block: "media_clips", as: "main", paths: { $input: "media" }, scale });
    record.push("items.main");
    // clip_fx and cutout_image act on every clip of a block: only a look all the clips share carries over
    const same = <T>(get: (c: MainClip) => T) => {
      const v = JSON.stringify(get(d.main[0] as MainClip));
      return d.main.every((c) => JSON.stringify(get(c)) === v);
    };
    if (d.main.some((c) => c.fx)) {
      if (same((c) => c.fx)) style.push(fxBlock("main", d.main[0]?.fx as Effect, n));
      else
        unconverted.push({
          what: "effects of some main clips",
          why: "clip_fx sets one effect on every clip of a block",
        });
    }
    if (d.main.some((c) => c.cutout)) {
      if (same((c) => c.cutout)) {
        style.push({ block: "cutout_image", ref: "main", count: n, enabled: true, method: d.main[0]?.cutout?.method });
      } else
        unconverted.push({ what: "cut-outs of some main clips", why: "cutout_image acts on every clip of a block" });
    }
    if (items.length) style.push({ block: "transition_list", ref: "main", count: n, items });
  } else {
    // colour clips and media mixed: one block per clip, the media from one list input, the transitions across them all
    let k = 0;
    const refs: string[] = [];
    d.main.forEach((c, i) => {
      const ref = `main${i}`;
      if (c.type === "color" && c.color) {
        rough.push({ block: "color_clip", as: ref, color: c.color, duration: round(c.endSec - c.startSec) });
      } else if (c.type === "video" || c.type === "photo") {
        rough.push({
          block: "media_clips",
          as: ref,
          paths: { $input: "media", index: k++ },
          duration: round(c.endSec - c.startSec),
          scale: c.scaleMode ?? "fill",
        });
        if (c.cutout) style.push({ block: "cutout_image", ref, count: 1, enabled: true, method: c.cutout.method });
      } else {
        unconverted.push({ what: `main clip ${i} (${c.type})`, why: "no block adds it from a dump yet" });
        return;
      }
      refs.push(ref);
      record.push(`items.${ref}`);
      if (c.fx) style.push(fxBlock(ref, c.fx));
    });
    if (items.length && refs.length === n) {
      style.push({ block: "transition_list", ref: refs, count: refs.length, items });
    } else if (items.length) {
      unconverted.push({ what: "transitions of the main track", why: "some main clips were not converted" });
    }
  }

  const bg = d.main.find((c) => c.background)?.background;
  if (bg) rough.push({ block: "background", type: "color", color: bg.color });

  // Texts: the words of each scene are one list input (and the texts on screen the whole video, one more), so a new
  // video only needs new words, scene by scene; each word keeps about the room its own had (maxCharsEach).
  const texts = d.texts ?? [];
  const groups = textGroups(d, texts);
  const slot = new Map<number, Json>();
  for (const g of groups) {
    const limits = g.texts.map((i) => roomFor(texts[i]?.content ?? ""));
    // a placeholder as long as the project's word, so the example fits the limits and shows the room there is
    const words = g.texts.map((i, j) => placeholder(`${g.short}${j + 1}`, [...(texts[i]?.content ?? "")].length));
    const one = g.texts.length === 1;
    inputs.push({
      id: g.id,
      role: g.role,
      type: "text",
      count: g.texts.length,
      constraints: one
        ? { maxChars: limits[0] }
        : { minCount: g.texts.length, maxCount: g.texts.length, maxCharsEach: limits },
    });
    example[g.id] = one ? (words[0] as string) : words;
    for (const [j, i] of g.texts.entries()) slot.set(i, one ? { $input: g.id } : { $input: g.id, index: j });
  }
  texts.forEach((t, i) => {
    const ref = `text${i}`;
    rough.push({
      block: "title_text",
      as: ref,
      content: slot.get(i) ?? null,
      at: round(t.atSec),
      duration: round(t.durationSec),
      ...given({ ...t }, TEXT_ARGS),
      ...(t.fontSize ? { font_size: Math.round(t.fontSize) } : {}),
      // a width or blur only goes with its colour; a layer only with the overlay track
      ...(t.track === "overlay" ? { track: "overlay", ...given({ ...t }, { layer: "layer" }) } : {}),
      ...(t.strokeColor ? given({ ...t }, { strokeColor: "stroke_color", strokeWidth: "stroke_width" }) : {}),
      ...(t.shadowColor ? given({ ...t }, { shadowColor: "shadow_color", shadowBlur: "shadow_blur" }) : {}),
    });
    record.push(`items.${ref}`);
    if (t.templateId)
      unconverted.push({
        what: `text ${i} template`,
        why: "a template brings its own words: give it with template_id and text_edit by hand",
      });
    style.push(
      ...maskBlock(`text ${i}`, ref, t.mask),
      ...animationBlock(ref, t.animation, t.textAnimation),
      ...keyframesBlock(ref, t.keyframes, {
        x: t.x,
        y: t.y,
        color: t.color,
        strokeColor: t.strokeColor,
        strokeWidth: t.strokeWidth,
      }),
    );
  });

  // Overlays: colour blocks and stickers are VN's own; an SVG ships with the pack; other media is the user's.
  // With --merge-static, a group of still colour blocks becomes one SVG with steps, added where its first block was.
  const overlays = d.overlays ?? [];
  const stills = opts.mergeStatic ? stillGroups(overlays) : [];
  const inGroup = new Set(stills.flatMap((g) => g.overlays));
  const firstOf = new Map(stills.map((g, n): [number, [StillGroup, number]] => [g.overlays[0] as number, [g, n]]));
  const mergeGroup = (g: StillGroup, n: number) => {
    const blocks = g.overlays.map((i) => overlays[i] as Overlay);
    const ref = `merged${n}`;
    const to = `reusable/merged-${n + 1}.svg`;
    write.push({ to, content: svgOfGroup(blocks, d.aspect) });
    rough.push({
      block: "overlays",
      as: ref,
      paths: { $asset: to },
      at: round(g.atSec),
      duration: round(g.durationSec),
      frame: { x: 0, y: 0, width: 1, height: 1 },
      fit: "fit",
    });
    record.push(`items.${ref}`);
    // its colours as svg_colors (each to itself), so the colour roles and a theme reach them; the lowest layer it had
    const colours = [...new Set(blocks.map((o) => String(o.color).toUpperCase()))];
    const layers = blocks.flatMap((o) => (o.layer ? [o.layer] : []));
    style.push({
      block: "overlay_edit",
      ref,
      index: 0,
      svg_colors: colours.map((c) => ({ original: c, color: c })),
      ...(layers.length ? { layer: Math.min(...layers) } : {}),
    });
  };
  let mediaOverlays = 0;
  overlays.forEach((o, i) => {
    if (inGroup.has(i)) {
      const first = firstOf.get(i);
      if (first) mergeGroup(...first);
      return;
    }
    const ref = `overlay${i}`;
    const place = {
      ...(o.frame ? { frame: o.frame } : {}),
      ...(o.opacity !== undefined ? { opacity: o.opacity } : {}),
      ...(o.rotation ? { rotation: o.rotation } : {}),
    };
    const timing = { at: round(o.atSec), duration: round(o.durationSec) };
    const file = o.source ? d.assets?.[o.source] : undefined;
    let block: Json | null = null;
    if (o.type === "color" && o.color)
      block = { block: "overlays", as: ref, color: o.color, count: 1, ...timing, ...place };
    else if (o.type === "svg" && file) {
      // one file is copied once; two files of the same name get the overlay's number so neither replaces the other
      const taken = copy.find((c) => c.from === file)?.to;
      const plain = `reusable/${path.basename(file)}`;
      const to = taken ?? (copy.some((c) => c.to === plain) ? plain.replace(/(\.[^./]+)?$/, `-${i}$1`) : plain);
      if (!taken) copy.push({ from: file, to });
      block = {
        block: "overlays",
        as: ref,
        paths: { $asset: to },
        ...timing,
        ...place,
        ...(o.frame ? { fit: "fit" } : {}),
      };
    } else if (o.type === "video" || o.type === "photo") {
      block = {
        block: "overlays",
        as: ref,
        paths: { $input: "overlay_media", index: mediaOverlays++ },
        ...timing,
        ...place,
      };
    } else if (o.type === "sticker" && o.stickerId) {
      // one block per sticker, saved under its own name, so it can be recoloured and animated on its own
      block = { block: "stickers", as: ref, stickers: [{ id: o.stickerId, ...timing, ...place }] };
      if (o.keyframes?.length) {
        unconverted.push({ what: `overlay ${i} keyframes`, why: "VN's set_keyframes refuses stickers" });
      }
    } else {
      unconverted.push({ what: `overlay ${i} (${o.type})`, why: "no block makes it from a dump yet" });
      return;
    }
    // a colour block is the same colour everywhere, so its crop changes nothing; a sticker keeps its own shape
    if (o.crop && o.type === "svg")
      unconverted.push({ what: `overlay ${i} crop`, why: "the overlays block takes no crop for an SVG" });
    else if (o.crop && o.frame && (o.type === "video" || o.type === "photo")) block.crop = o.crop;
    rough.push(block);
    record.push(`items.${ref}`);
    // VN may ignore a sticker's frame when it adds it (VN issue B4): the style stage puts it in place again
    const reframe = o.type === "sticker" ? o.frame : undefined;
    if (o.svgColors?.length || o.layer || reframe) {
      style.push({
        block: "overlay_edit",
        ref,
        index: 0,
        ...(reframe ? { frame: reframe } : {}),
        ...(o.svgColors?.length ? { svg_colors: o.svgColors } : {}),
        ...(o.layer ? { layer: o.layer } : {}),
      });
    }
    style.push(...maskBlock(`overlay ${i}`, ref, o.mask));
    if (o.chromaKey || o.blendMode) {
      style.push({
        block: "clip_look",
        ref,
        count: 1,
        ...given({ ...o.chromaKey }, { color: "chroma_color", intensity: "chroma_intensity", spill: "chroma_spill" }),
        ...given({ ...o }, { blendMode: "blend_mode" }),
      });
    }
    if (o.fx) style.push(fxBlock(ref, o.fx));
    if (o.speed && o.type === "video") style.push({ block: "clip_speed", ref, count: 1, speed: o.speed });
    style.push(...animationBlock(ref, o.animation), ...(o.type === "sticker" ? [] : keyframesBlock(ref, o.keyframes)));
  });
  if (mediaOverlays) {
    listInput(
      "overlay_media",
      "the pictures and clips over the main track, in order",
      "image",
      mediaOverlays,
      (i) => `overlay-${i}.png`,
    );
  }

  if ((d.captions ?? []).length) {
    inputs.push({ id: "captions", role: "the captions, an SRT file", type: "subtitles", count: 1, optional: true });
    rough.push({ block: "captions_srt", as: "captions", srt_paths: { $input: "captions" }, optional: true });
  }
  for (const [i, a] of (d.audio ?? []).entries()) {
    if (a.kind === "music") {
      rough.push({
        block: "music",
        as: `music${i}`,
        own_path: { $input: "music" },
        at: round(a.atSec),
        duration: round(a.durationSec),
        ...(a.volume !== undefined ? { volume: Math.min(1, a.volume) } : {}),
        analyze: false,
        optional: true,
      });
      const edit = {
        ...(a.fadeInSec ? { fade_in: a.fadeInSec } : {}),
        ...(a.fadeOutSec ? { fade_out: a.fadeOutSec } : {}),
        ...(a.trimStartSec ? { trim_start: a.trimStartSec } : {}),
        // a trim end that is the item's own length is where it ends anyway
        ...(a.trimEndSec && a.trimEndSec !== (a.trimStartSec ?? 0) + a.durationSec ? { trim_end: a.trimEndSec } : {}),
      };
      if (Object.keys(edit).length) style.push({ block: "audio_edit", ref: `music${i}`, index: 0, ...edit });
    } else if (a.kind === "sound-effect" && a.soundEffectId) {
      rough.push({
        block: "sound_effect",
        as: `sound${i}`,
        sound_effect_id: a.soundEffectId,
        at: round(a.atSec),
        duration: round(a.durationSec),
      });
    } else {
      unconverted.push({
        what: `audio ${i} (${a.kind})`,
        why: "a voice is made per video (voice_over or narration_audio), not copied",
      });
    }
  }

  if ((d.audio ?? []).some((a) => a.kind === "music")) {
    inputs.push({ id: "music", role: "background music, your own file", type: "audio", count: 1, optional: true });
  }

  const usedRefs = new Set(style.flatMap(refsOf));
  const total = round(d.durationSec);
  const mid = [round(total / 2)];
  const build = {
    name: "from-project",
    params: { aspect: d.aspect ?? "9:16", duration_sec: total },
    expect: { aspect: { $param: "aspect" }, duration_sec: { $param: "duration_sec" } },
    stages: {
      setup: {
        requires: [],
        record: ["projectId"],
        blocks: [{ block: "create_project", title: { $input: "title" }, aspect: { $param: "aspect" } }],
      },
      rough: {
        requires: ["projectId"],
        record,
        blocks: [...rough, { block: "preview", times: mid, checkpoint: "rough_cut" }],
      },
      style: {
        // only the items a style block works on: the others were recorded for the user, not for this stage
        requires: ["projectId", ...record.filter((r) => usedRefs.has(r.slice("items.".length)))],
        record: [],
        blocks: [...style, { block: "preview", times: mid, checkpoint: "styled" }],
      },
      export: {
        requires: ["projectId"],
        record: [],
        blocks: [{ block: "preview", times: mid, checkpoint: "pre_export" }, { block: "export_video" }],
      },
    },
  };
  const roles = colourRoles(build, opts.tokens);
  return {
    build: roles.build as unknown as BuildRecipe,
    tokens: roles.tokens,
    card: roles.card,
    inputs,
    example,
    copy,
    write,
    pro: style.some((b) => b.block === "clip_mask" && b.shape === "custom") ? [{ resource: "mask", kind: "mask" }] : [],
    unconverted,
  };
}
