import { makePack } from "./pack.js";

export const sliceInputs = [
  { id: "source_video", role: "long video", type: "video", count: 1 },
  { id: "clip_captions", role: "captions of the clip", type: "subtitles", count: 1 },
];

/** The slice recipe: a project per clip, or (single-project) one project holding every clip. */
export const sliceRecipe = (params: Record<string, unknown> = {}) => ({
  name: "talk-clips",
  params: { max_clips: 5, aspect: "9:16", ...params },
  stages: {
    setup: {
      requires: [],
      record: ["projectId"],
      blocks: [
        {
          block: "create_project",
          title: { $fact: "clip.title" },
          aspect: { $param: "aspect" },
          when_mode: "per-clip",
        },
        { block: "create_project", aspect: { $param: "aspect" }, when_mode: "single-project" },
      ],
    },
    rough: {
      requires: [
        "projectId",
        "source",
        { path: "clip", when_mode: "per-clip" },
        { path: "clips", when_mode: "single-project" },
      ],
      record: ["items.clips"],
      blocks: [
        {
          block: "crop_window",
          as: "window",
          src_width: { $fact: "source.width" },
          src_height: { $fact: "source.height" },
          cx: 0.5,
          height_frac: 0.85,
          y: 0.075,
        },
        {
          block: "media_clips",
          as: "clips",
          paths: { $input: "source_video" },
          trim_start: { $fact: "clip.startSec" },
          trim_end: { $fact: "clip.endSec" },
          crop: { $var: "window" },
          scale: "fill",
          when_mode: "per-clip",
        },
        {
          block: "media_clips",
          as: "clips",
          paths: { $input: "source_video" },
          segments: { $fact: "clips" },
          crop: { $var: "window" },
          scale: "fill",
          when_mode: "single-project",
        },
        { block: "captions_srt", as: "caps", srt_paths: { $input: "clip_captions" } },
        { block: "preview", times: [1, 5], checkpoint: "rough_cut" },
      ],
    },
    style: {
      requires: ["projectId"],
      record: [],
      blocks: [{ block: "preview", times: [2], checkpoint: "styled" }],
    },
    export: {
      requires: ["projectId"],
      record: ["export.outputPath"],
      blocks: [
        { block: "preview", times: [2], checkpoint: "pre_export" },
        { block: "export_video", resolution: 1080 },
        { block: "split_exported", clips: { $fact: "clips" }, when_mode: "single-project" },
      ],
    },
  },
});

/** A valid clip-slicing pack with a small recipe (the sample pack panel-talk-clips ships a fuller one). */
export function makeSlicePack(opts: { params?: Record<string, unknown>; kind?: string[] } = {}): Promise<string> {
  return makePack({
    manifest: {
      kind: opts.kind ?? ["clip-slicing"],
      inputs: sliceInputs,
      build: sliceRecipe(opts.params),
    },
    files: {
      "selection/README.md": "# selection\n",
      "example/inputs.json": JSON.stringify({ source_video: "talk.mp4", clip_captions: "clip.srt" }),
    },
  });
}
