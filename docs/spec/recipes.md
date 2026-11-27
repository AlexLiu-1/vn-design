# Recipes

A recipe is the `build` block of a style pack's `manifest.json`. It tells
`vn-design build` how to generate the VN calls for each stage of a production.
A recipe is plain data: it chooses vn-design's built-in **blocks** and fills in
their arguments. It contains no code, and vn-design never runs anything from a
pack.

## Format

```json
"build": {
  "name": "grid-beat",
  "params": { "rows": 3, "cols": 3, "duration_sec": 12 },
  "expect": { "duration_sec": { "$param": "duration_sec" }, "aspect": "9:16", "resolution": 1080 },
  "stages": {
    "rough": {
      "requires": ["projectId", "image"],
      "record": ["items.grid"],
      "blocks": [
        { "block": "grid_cells", "as": "cells", "rows": { "$param": "rows" }, "cols": 3, "aspect": "9:16", "image": { "$fact": "image" } }
      ]
    }
  }
}
```

| Field | Meaning |
|---|---|
| `name` | written into every sequence as `flow` |
| `params` | the pack's adjustable values, referred to with `$param` |
| `expect` | what `vn-design verify-export` checks: `duration_sec`, `aspect`, `resolution` |
| `stages` | one entry per stage: `setup`, `rough`, `style`, `export`, `replace` |
| `requires` | facts that must exist before the stage is built (`image` means path, width and height) |
| `record` | facts the agent records after the stage; `revision` is always added |
| `blocks` | block calls in order: `block` names the block, `as` names its result, every other key is an argument |

## References

Any argument value may be, or contain, one of these:

| Reference | Value |
|---|---|
| `{ "$param": "rows" }` | `params.rows` |
| `{ "$input": "main_image" }` | the user's value for a declared input (text, path, or list), or nothing |
| `{ "$fact": "music.beatsSec" }` | a value from facts.json, or nothing |
| `{ "$var": "cells" }` | the result of an earlier block in the same stage |
| `{ "$token": "colors.accent.value" }` | a text value from `tokens/tokens.json`, or nothing |
| `{ "$preset": "cell_in", "field": "tool_value" }` | a field (default `id`) of a role in `reusable/vn-presets.json`; `null` when not chosen yet |
| `{ "$add": [a, b] }`, `$sub`, `$mul`, `$div`, `$min`, `$max` | arithmetic on numbers |

Any other key starting with `$` is an error. Values may nest at most 64 levels,
and lists in block arguments hold at most 1000 items.

## Blocks

**Compute blocks** produce data, stored under `as`.

| Block | Arguments | Result |
|---|---|---|
| `grid_cells` | `rows`, `cols` (1-6), `aspect` (VN ratio name), `image` (`{width, height}`) | the frame and crop of each cell of one picture cut into a grid that tiles the canvas |
| `reveal_order` | `rows`, `cols`, `order` (`row-major`, `column-major`, `spiral`) | cell indexes in the order they appear |
| `beat_times` | `beats` (list or nothing), `beat_source`, `count`, `start`, `end`, `min_gap` (at least 0.1), `fallback_interval` (positive) | `count` times on the music's beats, at least `min_gap` apart; a fixed interval when there are not enough beats or `beat_source` is `interval` |
| `pick_times` | `times`, `at` (`first`, `middle`, `last`), `offset` | some of the times, shifted |

**Output blocks** add VN calls to the stage's sequence; `as` is the name the
agent stores the new item ids under. Names are lowercase (`grid`, `title`),
unique within a stage, and never `project`. Media paths (`media_clips.paths`,
`captions_srt.srt_paths`, `music.own_path`, `overlay_cells.path`, `replace_cells.path`) must be `$input` references: a pack
cannot point at files itself. Durations are at least 0.05 s, the shortest item VN
accepts.

| Block | Arguments | VN calls |
|---|---|---|
| `create_project` | `title` (defaults to the pack name), `aspect` | `create_project` |
| `color_clip` | `color` (VN color name or `#RRGGBB`), `duration` | `add_clips` with a color block |
| `media_clips` | `paths` (a list input), `duration`, `trim_start`, `trim_end`, `scale` (`fill`, `fit`) | `add_clips` with the user's videos and pictures, 30 files per call at most; `duration` is a picture's length (or a video's first seconds), a trim is for one file and not with `duration`; `duration` applies to every file in the block (a video keeps only its first seconds), so give photos and videos separate blocks |
| `music` | `library_id`, `own_path`, `duration` | `add_audio` (the user's own music wins over the library track) and `analyze_music` |
| `overlay_cells` | `path`, `cells`, `order`, `times`, `end`, `fit` | `add_overlay`, 30 overlays per call at most |
| `animate_items` | `ref`, `count`, `animation` (or `null` to skip), `duration` | one `set_animation` per item |
| `title_text` | `content`, `at`, `duration` (0 skips), `font`, `color`, `x`, `y` (0-1, the box's place in the picture), `font_size` (1-400), `alignment`, `stroke_color`, `stroke_width` (needs `stroke_color`) | `add_text`; without `y` and `font_size` VN shows small text at the bottom |
| `captions_srt` | `srt_paths` (a list input of `subtitles`), `at`, `caption_style`, `replace_existing`, and the text look (`font`, `color`, `x`, `y`, `font_size`, `alignment`, `stroke_color`, `stroke_width`) | `import_srt`: captions on VN's subtitle track, never `add_text` |
| `caption_style` | `style` (one of VN's caption styles: `default`, `shadow`, `classic`, `black_fill`, `yellow_fill`, `purple_fill`, `active_word`, `active_word_zoom`, `word_by_word`, `popping_words`, `popping_lines`, `expanding_lines`, `typewriter_classic`, `yellow_bg_reveal`) | `set_caption_style` on every caption; put it after the captions exist, or VN answers `no_captions`; it replaces the style and font size that `captions_srt` set, so use one or the other |
| `preview` | `times`, `checkpoint` (`rough_cut`, `styled`, `pre_export`) | `preview_frames` at 480 px |
| `export_video` | `resolution` (720 or 1080) | `export_project` |
| `replace_cells` | `ref`, `path`, `cells`, `order` | `replace_media` and a new crop (`update_overlay`) per cell |

## Checks

`vn-design pack check` validates a recipe in two steps:

1. **Static**: the shape of the block, unknown blocks and arguments, a missing,
   malformed or repeated `as`, media paths that are not `$input` references,
   too deep nesting, and references to params, inputs, presets or results that
   do not exist.
2. **Dry run**: every stage is built in order with placeholder inputs and facts.
   Argument types and ranges, and impossible timings (an item that would start
   after the end), are reported with the stage and block position, for example
   `build.stages.rough[0] grid_cells.rows: must be an integer from 1 to 6`. The
   dry run also applies the sequence rules below, so a pack that passes the check
   builds.

Every generated sequence also passes vn-design's sequence rules (for example:
overlays are cropped with frame and crop, previews are small, each stage stops at
its checkpoint), whatever the recipe says.

## Adding a block

A new kind of calculation becomes a new block in vn-design, reviewed like any
other code, and then every pack can use it. Packs never carry their own code.
