import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LoadedPack } from "../src/pack/load.js";
import { BLOCKS } from "../src/recipe/blocks/index.js";
import { evaluateStage } from "../src/recipe/engine.js";
import type { BuildRecipe } from "../src/recipe/types.js";
import { REVISION_TOOLS, SUPPORTED_TOOLS } from "../src/sequence/invariants.js";
import { resolveRefs, validate } from "./helpers/schema.js";

/**
 * Every output block, called once with typical arguments: the steps it emits must conform to the input schema of the VN
 * tool they call (test/fixtures/vn: the names and input schemas of VN's tool list), so a block cannot send VN an argument it does not know.
 */
type Json = Record<string, unknown>;
const tools = JSON.parse(readFileSync("test/fixtures/vn/tools-windows-0.5.2.230.json", "utf8")) as Json | Json[];
const toolList = (Array.isArray(tools) ? tools : ((tools as Json).tools as Json[])) as Json[];
const schemaOf = (name: string) => {
  const t = toolList.find((x) => x.name === name);
  return (t?.inputSchema ?? t?.input_schema) as Record<string, unknown> | undefined;
};

const pack = {
  name: "demo",
  version: "0.1",
  dir: ".",
  inputs: [
    { id: "photos", role: "photos", type: "image", count: 40 },
    { id: "photo", role: "photo", type: "image" },
    { id: "clip", role: "clip", type: "video" },
    { id: "logo", role: "logo", type: "image" },
    { id: "srt", role: "subtitles", type: "text" },
    { id: "music", role: "music", type: "audio" },
    { id: "end", role: "picture", type: "image" },
    { id: "sfx", role: "sound", type: "audio" },
  ],
  tokens: {},
  checklist: [],
  presets: {},
} as unknown as LoadedPack;

const inputs = {
  photos: ["/work/a.png", "/work/b.png", "/work/c.png"],
  photo: "/work/p.png",
  clip: "/work/c.mp4",
  logo: "/work/logo.svg",
  srt: ["/work/a.srt"],
  music: "/work/m.mp3",
  end: "/work/end.png",
  sfx: "/work/s.wav",
};
const facts = {
  projectId: "p",
  pages: [
    { id: "p1", title: "One", text: "One.", startSec: 0, endSec: 4, durationSec: 4 },
    { id: "p2", title: "Two", text: "Two.", startSec: 4, endSec: 9, durationSec: 5 },
    { id: "p3", title: "Three", text: "Three.", startSec: 9, endSec: 12, durationSec: 3 },
  ],
  image: { path: "/work/p.png", width: 1000, height: 1000 },
  items: {
    shots: ["a", "b", "c"],
    pips: ["o1", "o2", "o3"],
    caps: ["c1", "c2"],
    music: ["m1"],
    title: ["t1"],
    vids: ["v1", "v2"],
    grid: ["g1", "g2"],
  },
};

const frame = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
const crop = { x: 0, y: 0, width: 0.5, height: 0.5 };
const cell = (i: number) => ({ index: i, row: 0, col: i, frame, crop });
const photos = { $input: "photos" };
/** The text look fields beyond the basic ones: spacing, case, shadow and background. */
const TEXT_EXTRAS = {
  letter_spacing: 4,
  line_spacing: 20,
  text_case: "upper",
  shadow_color: "#000000AA",
  shadow_blur: 10,
  background_color: "#00000080",
};

/** One typical call per output block. */
const SAMPLES: Record<string, Json> = {
  create_project: { title: "Trip", aspect: "9:16" },
  color_clip: { as: "bg", color: "navy", duration: 6 },
  media_clips: { as: "m", paths: photos, duration: 2, scale: "fit" },
  music: { as: "mus", library_id: "lib-1", duration: 20, at: 0, volume: 0.6 },
  overlay_cells: {
    as: "oc",
    path: { $input: "photo" },
    cells: [cell(0), cell(1)],
    order: [0, 1],
    times: [1, 2],
    end: 6,
    fit: "fill",
  },
  animate_items: {
    ref: "pips",
    count: 3,
    animation: "fade-in",
    duration: 0.5,
    out_animation: "fade-out",
    out_duration: 0.5,
  },
  title_text: {
    as: "t",
    content: "Hello",
    at: 1,
    duration: 3,
    font_size: 40,
    color: "#FFFFFF",
    x: 0.5,
    y: 0.4,
    blend_mode: "screen",
    ...TEXT_EXTRAS,
  },
  captions_srt: {
    as: "cs",
    srt_paths: { $input: "srt" },
    at: 0,
    caption_style: "default",
    replace_existing: true,
    ...TEXT_EXTRAS,
  },
  caption_style: { style: "default" },
  preview: { times: [1, 2], checkpoint: "rough_cut" },
  export_video: { resolution: 1080, fps: 30, bitrate_kbps: 8000 },
  page_clips: { as: "pg", pages: { $fact: "pages" }, media: { $input: "photos" }, color: "navy", scale: "fit" },
  page_titles: { as: "pt", pages: { $fact: "pages" }, y: 0.1, font_size: 40, color: "#FFD400", wrap: 9 },
  page_blocks: {
    as: "pb",
    pages: { $fact: "pages" },
    color: "#CC0000",
    frame: { x: 0, y: 0.77, width: 0.02, height: 0.125 },
    opacity: 0.9,
    from: "end",
    offset: -0.2,
    duration: 0.6,
  },
  narration_audio: { as: "nar", own_path: { $input: "sfx" }, duration: 12, volume: 0.9 },
  split_exported: {
    clips: [
      { id: "a", startSec: 5, endSec: 15 },
      { id: "b", startSec: 40, endSec: 52 },
    ],
  },
  replace_cells: { ref: "grid", path: { $input: "photo" }, cells: [cell(0), cell(1)], order: [0, 1] },
  sound_effect: { as: "fx", own_path: { $input: "sfx" }, at: 2, duration: 1, volume: 0.5, fade_in: 0.1, fade_out: 0.1 },
  trim_clip: { ref: "shots", index: 0, trim_start: 1, trim_end: 4 },
  audio_edit: { ref: "music", index: 0, volume: 0.5, fade_in: 1, fade_out: 1, start: 0 },
  clip_audio: { ref: "shots", count: 3, volume: 0.5, muted: false, fade_in: 0.2, fade_out: 0.2 },
  stickers: { as: "st", stickers: [{ id: "builtin:1", at: 1, duration: 2, opacity: 0.9, rotation: 5, frame }] },
  transitions: { ref: "shots", count: 3, type: "dissolve", duration: 0.5 },
  transition_list: {
    ref: "shots",
    count: 3,
    items: [
      { at: 0, type: "zoom-blur", duration: 0.8 },
      { at: 1, type: "glitch" },
    ],
  },
  clip_zoom: { ref: "shots", count: 3, zoom: "zoom-in" },
  clip_speed: { ref: "shots", count: 3, speed: 1.5 },
  clip_fx: { ref: "shots", count: 3, fx_id: "builtin:fx-1", start: 0, duration: 1 },
  background: { type: "color", color: "#112233" },
  clip_look: {
    ref: "shots",
    count: 3,
    opacity: 0.9,
    rotation: 5,
    border_color: "#FFFFFF",
    border_width: 4,
    brightness: 10,
    hsl: { red: { hue: 5 } },
    blur_type: "gaussian",
    blur_strength: 20,
  },
  clip_mask: { ref: "shots", count: 3, shape: "circle", size: 0.8, feather: 10 },
  cover: { at: 2 },
  split_clip: { as: "halves", ref: "shots", index: 0, at: 1 },
  move_clip: { ref: "shots", index: 1, to_index: 0 },
  remove_items: { items: [{ ref: "pips", index: 2 }] },
  duplicate_clips: { as: "copies", items: [{ ref: "shots", index: 0 }] },
  text_edit: { ref: "title", content: "New", at: 1, duration: 2, opacity: 0.8, blend_mode: "multiply", ...TEXT_EXTRAS },
  keyframes: {
    ref: "shots",
    frames: [
      { at: 0, opacity: 0, scale: 1 },
      { at: 1, opacity: 1, scale: 1.2, easing: "ease-out" },
    ],
  },
  page_nav: {
    as: "nav",
    pages: [
      { id: "p1", title: "One", text: "a", startSec: 0, endSec: 3, durationSec: 3 },
      { id: "p2", title: "Two", text: "b", startSec: 3, endSec: 6, durationSec: 3 },
    ],
    right: 0.95,
    gap: 0.015,
    y: 0.1,
    font_size: 6,
    color: "#FFFFFF",
    active_color: "#FF5722",
  },
  follow_callouts: {
    ref: "shots",
    index: 0,
    start: { x: 0.5, y: 0.5, scale: 1 },
    states: { panel: [{ x: 0.75, y: 0.44, scale: 0.75 }] },
    move_sec: 0.25,
    easing: "ease-out",
    end: { x: 0.5, y: 0.5, scale: 1.5 },
  },
  effect_rig: {
    part: "add",
    as: "rig",
    rig: {
      canvas: [1920, 1080],
      pivot_px: [960, 770],
      background: "#1B2644",
      hair_back: { path: "/work/hair.svg", frame: { x: 0.39, y: 0.31, width: 0.22, height: 0.59 } },
      body: { path: "/work/body.svg", frame: { x: 0.36, y: 0.64, width: 0.28, height: 0.36 } },
      head: {
        path: "/work/head.svg",
        frame: { x: 0.4, y: 0.31, width: 0.21, height: 0.41 },
        center_px: [960, 560],
        amp_px: 15,
      },
      face: {
        frame: { x: 0.44, y: 0.45, width: 0.12, height: 0.23 },
        center_px: [960, 610],
        amp_px: 26,
        expressions: { faceA: "/work/a.svg", faceL: "/work/l.svg" },
      },
      headwear: {
        Hat: { path: "/work/hat.svg", frame: { x: 0.39, y: 0.07, width: 0.22, height: 0.36 }, rot: 0, amp_px: 11 },
      },
    },
    timeline: {
      total_sec: 3,
      intro: { D: 0.5, expr: "faceA" },
      effects: [{ t0: 0.5, D: 2, react: "faceL", hold: "faceA", hats: ["Hat"] }],
    },
  },
  glitch_keyframes: {
    ref: "shots",
    pages: [
      { id: "p1", title: "One", text: "a", startSec: 0, endSec: 5, durationSec: 5 },
      { id: "p2", title: "Two", text: "b", startSec: 5, endSec: 10, durationSec: 5 },
    ],
    x: 0.5,
    y: 0.4,
    shakes: [
      { dx: -0.003, dy: 0.001 },
      { dx: 0.004, dy: -0.002 },
    ],
    at: [3.5],
    step_sec: 0.06,
  },
  rounded_frame: {
    as: "shadow",
    mode: "shadow",
    frame: { x: 0.25, y: 0.1111, width: 0.5, height: 0.7778 },
    at: 0,
    duration: 10,
    radius: 8,
    shadow: { dy: 20, blur: 40, opacity: 0.3, color: "#000000" },
  },
  voice_over: { as: "vo", text: "Hello there", voice_id: "voice-1", at: 0, speed: 1 },
  voice_change: { items: [{ ref: "shots", index: 0 }], voice_id: "voice-2" },
  text_voice: { all_captions: true, voice_id: "voice-1", speed: 1 },
  freeze_frame: { ref: "shots", index: 0, at: 1 },
  reverse_clip: { ref: "shots", count: 3, reversed: true },
  move_to_track: { as: "moved", ref: "shots", index: 0, target: "overlay" },
  lock_items: { items: [{ ref: "pips", index: 0 }], locked: true },
  clip_crop: { ref: "shots", count: 3, crop },
  aspect_ratio: { aspect: "1:1" },
  extract_audio: { ref: "shots", count: 3, extracted: true },
  video_quality: { ref: "shots", count: 3, frame_rate: 60, stabilization: "recommended" },
  cutout_video: {
    ref: "shots",
    count: 3,
    enabled: true,
    feather: 10,
    stroke: { style: "outline", size: 5, color: "#FFFFFF" },
  },
  beats: { ref: "music", beats: [1, 2, 3], mode: "replace" },
  denoise: { items: [{ ref: "shots", index: 0 }], level: "moderate" },
  overlays: { as: "ov", paths: photos, at: 1, gap: 0.5, duration: 2, opacity: 0.9, rotation: 5, frame, fit: "fit" },
  overlay_edit: { ref: "pips", index: 0, at: 2, frame, fit: "fit", layer: 1 },
  mosaic: { as: "mo", at: 1, duration: 2, frame, style: "blur", shape: "circle", strength: 30 },
  magnifier: { as: "mg", at: 1, duration: 2, frame, shape: "round", zoom: 3, border_width: 4, border_color: "#FFFFFF" },
  cutout_image: { ref: "shots", count: 3, enabled: true, method: "quick", stroke: { style: "glow", size: 20 } },
  auto_captions: {
    as: "ac",
    engine: "whisper_base",
    language: "en",
    replace_existing: true,
    caption_style: "default",
    font_size: 40,
    ...TEXT_EXTRAS,
  },
};

const run = (block: Json) =>
  evaluateStage(
    {
      pack,
      recipe: {
        name: "d",
        params: {},
        stages: { rough: { requires: [], record: [], blocks: [block] } },
      } as unknown as BuildRecipe,
      inputs: inputs as never,
      facts,
    },
    "rough",
  );

describe("every block sends VN only what its tool takes", () => {
  const outputs = Object.values(BLOCKS).filter((b) => b.kind === "output");

  it("has a sample for every output block", () => {
    expect(outputs.map((b) => b.name).filter((n) => !(n in SAMPLES))).toEqual([]);
    expect(Object.keys(SAMPLES).filter((n) => !outputs.some((b) => b.name === n))).toEqual([]);
  });

  // A second sample for a block whose arguments change the tool call (not in the coverage list above).
  const VARIANTS: [string, Json][] = [
    ["animate_items", { ref: "title", count: 1, text_animation: "typewriter-cursor", text_duration: 1.5 }],
    ["text_edit", { ref: "title", active_word_color: "#FFD400" }],
    [
      "background",
      { type: "gradient", gradient_colors: ["#FF0000", "#0000FF"], gradient_angle: 45, gradient_stops: [0, 0.8] },
    ],
    [
      "clip_speed",
      {
        ref: "shots",
        count: 3,
        curve_points: [
          { x: 0, speed: 1 },
          { x: 0.5, speed: 4 },
          { x: 1, speed: 1 },
        ],
      },
    ],
    ["clip_fx", { ref: "shots", count: 3, fx_id: "glitch", params: { amount: 0.5 } }],
    ["background", { type: "image", image_path: "/w/a.png", blur: 40 }],
    ["media_clips", { as: "mc", paths: ["/w/a.png"], insert_at: 1 }],
    [
      "media_clips",
      {
        as: "mc",
        paths: "/w/a.mp4",
        trim_start: 5,
        trim_end: 30,
        scale: "fill",
        crop: { x: 0.3, y: 0.1, width: 0.3, height: 0.8 },
      },
    ],
    [
      "media_clips",
      {
        as: "mc",
        paths: "/w/a.mp4",
        segments: [
          { startSec: 5, endSec: 30 },
          { startSec: 50, endSec: 70 },
        ],
        scale: "fit",
      },
    ],
    ["narration_audio", { as: "nar", tts_text: "Hello there. Welcome.", voice_id: "voice-1", speed: 1.1 }],
    ["split_exported", { clips: [{ id: "a", startSec: 5, endSec: 15 }], output_dir: "/w/out" }],
    ["stickers", { as: "st", stickers: [{ id: "device-1", at: 0, media_path: "/w/a.mp4" }] }],
  ];
  const cases: [string, string, Json][] = [
    ...Object.entries(SAMPLES).map(([name, sample]): [string, string, Json] => [name, name, sample]),
    ...VARIANTS.map(([name, sample]): [string, string, Json] => [`${name} (variant)`, name, sample]),
  ];
  for (const [label, name, sample] of cases) {
    it(`${label} conforms to its tool's schema`, () => {
      const steps = run({ block: name, ...sample }).steps;
      expect(steps.length).toBeGreaterThan(0);
      for (const s of steps) {
        const schema = schemaOf(s.tool);
        expect(schema, `${s.tool} is in the tool snapshot`).toBeDefined();
        expect(SUPPORTED_TOOLS.has(s.tool), `${s.tool} is supported`).toBe(true);
        // The agent adds these while it runs a step: a block never writes them.
        const problems = validate(resolveRefs(s.args), schema as Record<string, unknown>);
        expect(problems, `${name} -> ${s.tool}`).toEqual([]);
        // A tool that takes expectedRevision is flagged for one, and the other way round.
        const takes = "expectedRevision" in ((schema?.properties ?? {}) as Json);
        expect(REVISION_TOOLS.has(s.tool), `${s.tool} revision flag`).toBe(takes);
      }
    });
  }
});

describe("the schema checker", () => {
  const schema = schemaOf("set_clip_zoom") as Record<string, unknown>;
  const good = { projectId: "p", itemId: "i", zoom: "zoom-in" };

  it("accepts a conforming call and finds each kind of mistake", () => {
    expect(validate(good, schema)).toEqual([]);
    expect(validate({ ...good, extra: 1 }, schema)).toEqual(["$.extra: not a property of this schema"]);
    expect(validate({ projectId: "p", itemId: "i" }, schema)).toEqual(["$.zoom: required"]);
    expect(validate({ ...good, zoom: "sideways" }, schema).join("\n")).toContain("is not one of");
    expect(validate({ ...good, itemId: 5 }, schema)).toEqual(["$.itemId: expected string, got integer"]);
  });

  it("checks ranges and nested objects", () => {
    const set = schemaOf("set_clip_appearance") as Record<string, unknown>;
    const base = { projectId: "p", itemId: "i" };
    expect(validate({ ...base, opacity: 2 }, set)).toEqual(["$.opacity: 2 > maximum 1"]);
    expect(validate({ ...base, border: { width: 60 } }, set)).toEqual(["$.border.width: 60 > maximum 50"]);
    expect(validate({ ...base, border: { size: 5 } }, set)).toEqual(["$.border.size: not a property of this schema"]);
  });
});
