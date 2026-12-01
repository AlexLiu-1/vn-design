import { makePack } from "./pack.js";

export const explainInputs = [
  { id: "title", role: "title", type: "text", count: 1, constraints: { maxChars: 40 } },
  { id: "narration", role: "the narration, recorded by the user", type: "audio", count: 1, optional: true },
  {
    id: "narration_text",
    role: "the narration as one line of text, for text to speech",
    type: "text",
    count: 1,
    optional: true,
  },
  { id: "page_media", role: "one picture per page", type: "image", count: "any number", optional: true },
  { id: "captions", role: "captions of the narration", type: "subtitles", count: 1, optional: true },
];

/** The explainer recipe: the narration in setup, the pages in rough, their titles in style. */
export const explainRecipe = (params: Record<string, unknown> = {}) => ({
  name: "explainer",
  params: { aspect: "16:9", card_colour: "navy", title_y: 0.12, title_size: 40, title_wrap: 18, ...params },
  stages: {
    setup: {
      requires: [],
      record: ["projectId", "items.narration"],
      blocks: [
        { block: "create_project", title: { $input: "title" }, aspect: { $param: "aspect" } },
        {
          block: "narration_audio",
          as: "narration",
          own_path: { $input: "narration" },
          tts_text: { $input: "narration_text" },
          voice_id: { $preset: "narrator" },
          duration: { $fact: "narration.durationSec" },
        },
      ],
    },
    rough: {
      requires: ["projectId", "pages"],
      record: ["items.pages"],
      blocks: [
        {
          block: "page_clips",
          as: "pages",
          pages: { $fact: "pages" },
          media: { $input: "page_media" },
          color: { $param: "card_colour" },
        },
        { block: "captions_srt", as: "captions", srt_paths: { $input: "captions" }, optional: true },
        { block: "preview", times: [1], checkpoint: "rough_cut" },
      ],
    },
    style: {
      requires: ["projectId", "pages", "items.pages"],
      record: ["items.titles"],
      blocks: [
        { block: "length_of", as: "page_count", list: { $fact: "pages" } },
        { block: "transitions", ref: "pages", count: { $var: "page_count" }, type: "dissolve", duration: 0.6 },
        {
          block: "page_titles",
          as: "titles",
          pages: { $fact: "pages" },
          y: { $param: "title_y" },
          font_size: { $param: "title_size" },
          wrap: { $param: "title_wrap" },
        },
        { block: "preview", times: [1], checkpoint: "styled" },
      ],
    },
    export: {
      requires: ["projectId"],
      record: [],
      blocks: [
        { block: "preview", times: [1], checkpoint: "pre_export" },
        { block: "export_video", resolution: 1080 },
      ],
    },
  },
});

/** A valid courseware pack with the explainer recipe and an empty narrator voice preset. */
export function makeExplainPack(opts: { voice?: string | null } = {}): Promise<string> {
  return makePack({
    manifest: {
      kind: ["courseware"],
      inputs: explainInputs,
      build: explainRecipe(),
    },
    files: {
      "pages/README.md": "# pages\n",
      "reusable/vn-presets.json": JSON.stringify({
        catalogVersion: null,
        presets: { narrator: { kind: "tts_voice", id: opts.voice === undefined ? "voice-1" : opts.voice, pro: false } },
      }),
      "example/inputs.json": JSON.stringify({ title: "Demo" }),
    },
  });
}
