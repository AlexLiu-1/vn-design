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
| `expect` | what `vn-design verify-export` checks; every field is optional, and what the pack does not state is reported as not checked: `duration_sec` (leave it out when an AI transition adds a length VN decides), `aspect` (`original` or a ratio) and `resolution` (the short edge). A stated `aspect` or `resolution` must be the one `create_project` / `export_video` set (when the recipe leaves it to VN a correct export could fail), and neither goes with a sound-only export (`audio_only`), which has no picture; `pack check` reports a mismatch |
| `stages` | one entry per stage: `setup`, `rough`, `style`, `export`, `replace` |
| `requires` | facts that must exist before the stage is built (`image` means path, width and height); an entry may be `{ "path": "clip", "when_mode": "per-clip" }`, which counts only in that mode (see Modes) |
| `record` | facts the agent records after the stage; `revision` is always added; an entry may name a mode like `requires` |
| `blocks` | block calls in order: `block` names the block, `as` names its result, `when_mode` (`per-clip` or `single-project`) runs the block in that mode only, every other key is an argument |

## Modes

A pack that cuts clips out of one long video (kind `clip-slicing`) is built in one of two
modes, chosen with `vn-design build --mode`:

| Mode | What is built |
|---|---|
| `per-clip` (default) | one project per clip; `facts.json` holds `source` and the one `clip` the project is for |
| `single-project` | one project that holds every clip one after another, for when VN limits the number of projects; `facts.json` holds `source` and `clips` (in playing order). The project is exported once and `split_exported` cuts the file into one file per clip |

A block with `when_mode` runs only in that mode; a block without it runs in both. `pack check`
dry-runs a recipe in both modes when it names one anywhere, so a block of the mode you did not
try is checked too. A recipe that names no mode is built once, with no mode.

## References

Any argument value may be, or contain, one of these:

| Reference | Value |
|---|---|
| `{ "$param": "rows" }` | `params.rows` |
| `{ "$input": "main_image" }` | the user's value for a declared input (text, path, or list), or nothing |
| `{ "$input": "words", "index": 2 }` | one entry of a list input (0 is the first), or nothing when the list is shorter; the index may be an expression that comes to a whole number, such as the place of a `for_each` (`"index": { "$var": "i" }`) |
| `{ "$asset": "reusable/ring.svg" }` | the path of one of the pack's own files: an asset of `manifest.json` marked `reusable` and kept in `reusable/` (`pack check` refuses any other) |
| `{ "$fact": "music.beatsSec" }` | a value from facts.json, or nothing |
| `{ "$var": "cells" }` | the result of an earlier block in the same stage, or a name a `let` or a `for_each` gave; `{ "$var": "e.t0" }` takes a path into it |
| `{ "$token": "colors.accent.value" }` | a text value from `tokens/tokens.json`, or nothing |
| `{ "$preset": "cell_in", "field": "tool_value" }` | a field (default `id`) of a role in `reusable/vn-presets.json`; `null` when not chosen yet |
| `{ "$add": [a, b] }`, `$sub`, `$mul`, `$div`, `$min`, `$max` | arithmetic on numbers (float noise beyond nine decimals is removed) |
| `$sin`, `$cos`, `$abs`, `$round`, `$mod` | `{ "$sin": [30] }` (angles are in degrees), `{ "$round": [x, 4] }` (to 4 decimals; the digits may be left out), `{ "$mod": [a, 3] }` (never negative) |
| `$at`, `$len`, `$get`, `$merge` | `{ "$at": [list, 1] }`, `{ "$len": [list] }`, `{ "$get": [object, "key"] }` (an error naming the keys when there is no such key), `{ "$merge": [a, b] }` (objects, the later wins) |
| `$chars` | `{ "$chars": [text] }`: the characters of a text as a list, a whole one each (an accent, an emoji with a joiner or a flag is one): `for_each` over it gives one title for each letter of a word |
| `$text_width` | `{ "$text_width": ["Motion is only", { "size": 10, "font": "Inter-Bold", "letter_spacing": 0, "em": 0.0029, "monospaced": false, "text_case": "original" }] }`: the width of a one-line text as a fraction of the picture's width, by the estimate `title_text` holds an edge by (a known face such as Inter by its glyph widths, any other by the letter table; `size` is needed, the rest is optional). Size a pill or centre a two-colour title (two `title_text`, the second at the first one's `left` plus its width plus a space) without a width measured by hand |
| `$eq`, `$lt`, `$gt` | `{ "$lt": [a, b] }`: true or false |
| `{ "$map": [list, "e", body] }`, `[list, ["e", "i"], body]` | the body worked out for each item (and its place) under those names: a list as long as the one given |
| `{ "$flat": [[a, b], [c]] }` | the items of a list of lists, one level down: `[a, b, c]` (works on what a `$map` gives too) |
| `{ "$if": [condition, then, else] }`, `{ "$default": [value, other] }` | only the branch taken is worked out; `$default` gives `other` when `value` is missing |
| `{ "$call": ["pose", { "th": 7 }] }` | the result of a function of `build.defs` (see below) |

Any other key starting with `$` is an error. Values may nest at most 64 levels,
and lists in block arguments hold at most 1000 items.

## Expressions in a recipe

A recipe can work values out and repeat blocks without a block of its own: a style that needs a calculation (a head that
tilts, a row of titles, a grid) writes it in its recipe, and vn-design needs no new block for it. Nothing here is code that
runs: it is data, checked by `pack check` without running anything, and bounded.

Entries of a stage's `blocks` are block calls, or one of these:

| Entry | What it does |
|---|---|
| `{ "let": { "w1": expr, "w2": expr } }` | works the values out one after the other (a later one may use an earlier one) and keeps them under their names (`$var`) |
| `{ "for_each": list, "item": "e", "index": "i", "blocks": [...] }` | runs `blocks` once for each item of the list (`item` and `index` default to `item` and `index`); loops nest; the loop names are given back after the loop |
| `{ "assert": condition, "message": "..." }` | stops the build with the message and the place of the entry when the condition is not true |
| any entry with `"when": expr` | runs only when the expression is true (not missing, false, 0 or empty text) |

Calls cost time, so build a list with `$map` and give it to one block where a block takes a list (`overlay_items`, the
`frames` of `keyframes`) rather than calling the block in a `for_each` for each item: the sample pack `bust-face-expressions`
adds its 35 overlays in three calls this way.

A `let` inside a loop keeps its names after the loop, so a counter works: `{ "let": { "n": { "$add": [{ "$var": "n" }, 1] } } }`.
The items a block saves under `as` pile up over the repeats, so a block in a loop saves one id for each turn.

`build.defs` holds functions: `{ "pose": { "params": ["th"], "let": { ... }, "return": { ... } } }`. A call
`{ "$call": ["pose", { "th": 7 }] }` sees only its parameters, the `let` values of the function and the recipe's params, and may
call other functions (at most 16 deep).

Limits: a `for_each` repeats over at most 500 items, and a stage runs at most 5000 entries.

A block argument that takes files (`paths` of `overlays`, `own_path` of `music`, ...) may be an expression (`$get`, `$var`, `$if`,
`$at`, `$default`, `$call`) so that a recipe can pick one of its files by name; what it comes to is checked when the stage is built:
it must be an `$asset` of the pack or an `$input` the user gave, so a pack still names files only that way.

```json
{ "for_each": { "$var": "tl.effects" }, "item": "e", "index": "i", "blocks": [
  { "let": { "w1": { "$add": [{ "$var": "e.t0" }, { "$mul": [0.4, { "$var": "e.D" }] }] } } },
  { "block": "overlays", "as": "faces", "paths": { "$get": [{ "$var": "faces" }, { "$var": "e.react" }] },
    "at": { "$var": "e.t0" }, "duration": { "$sub": [{ "$var": "w1" }, { "$var": "e.t0" }] },
    "frame": { "$param": "face_frame" }, "fit": "fit" }
] }
```

## Blocks

**Compute blocks** produce data, stored under `as`.

| Block | Arguments | Result |
|---|---|---|
| `grid_cells` | `rows`, `cols` (1-6), `aspect` (VN ratio name), `image` (`{width, height}`) | the frame and crop of each cell of one picture cut into a grid that tiles the canvas |
| `reveal_order` | `rows`, `cols`, `order` (`row-major`, `column-major`, `spiral`) | cell indexes in the order they appear |
| `beat_times` | `beats` (list or nothing), `beat_source`, `count`, `start`, `end`, `min_gap` (at least 0.1), `fallback_interval` (positive) | `count` times on the music's beats, at least `min_gap` apart; a fixed interval when there are not enough beats or `beat_source` is `interval` |
| `length_of` | `list` (a list from the facts, such as `$fact pages`), `optional` (true: a list that is not in the facts counts as 0) | the number of items of the list, for a block that works on every item (`transitions` on every page, `animate_items` on every callout) |
| `span_of` | `list` (a list of items with `startSec` and `endSec`, such as `$fact pages`) | where the last item ends: the length of a video made of pages, whether or not it has a narration, for a block that runs over the whole video (a music track, a rule, the half-way preview) |
| `pick_times` | `times`, `at` (`first`, `middle`, `last`), `offset` | some of the times, shifted |
| `crop_window` | `src_width`, `src_height` (the source picture), `cx` (centre, 0-1), `height_frac` (0.05-1, how much of the picture's height the window takes), `y` (top edge, 0-1; `y + height_frac` at most 1) | `{ x, y, width, height }` as fractions of the picture: a 9:16 window centred on `cx` and moved inside the frame; an error when the picture is too narrow for 9:16 at that height |
| `offsets` | `durations` (a list of numbers above 0) or `clips` (a list of `{ startSec, endSec }`, as `facts.clips`); exactly one | where each part starts when the parts play one after another: `[0, d1, d1 + d2, ...]` |

**Output blocks** add VN calls to the stage's sequence; `as` is the name the
agent stores the new item ids under. Names are lowercase (`grid`, `title`),
unique within a stage, and never `project`. Every file argument must be an `$input` or `$asset`
reference: `media_clips.paths`, `music.own_path`, `overlay_cells.path`, `captions_srt.srt_paths`,
`replace_cells.path`, `split_exported.output_dir`, `overlays.paths`, `page_clips.media`,
`narration_audio.own_path`, `cover.path`, `background.image_path`, `transitions.end_picture`,
`sound_effect.own_path` and each `media_path` of `stickers`: a pack names the user's files through its inputs and its own files only as listed reusable assets, never by a path. Durations are at least 0.05 s, the shortest item VN
accepts.

| Block | Arguments | VN calls |
|---|---|---|
| `create_project` | `title` (defaults to the pack name; 1 to 200 characters), `aspect` (`original` or a ratio of VN's menu; left out, the canvas follows the first clip, as VN's own default) | `create_project`; the project stays closed: a recipe never opens it in the editor |
| `color_clip` | `color` (VN color name or `#RRGGBB`), `duration` | `add_clips` with a color block |
| `media_clips` | `paths` (a file input, or a list input), `duration`, `trim_start`, `trim_end`, `scale` (`fill`, `fit`; VN on Windows has no default, so give it when the framing matters), `crop` (`{ x, y, width, height }` as fractions of the picture, on every clip of the block), `segments` (a list of `{ startSec, endSec }`: several parts of one file, in one call; needs exactly one file and none of `duration`, `trim_start`, `trim_end`), `insert_at` (put the clips before the one at that position; later clips move back; a list of more than 30 files goes in several calls, each after the last, on the assumption that every file imports) | `add_clips` with the user's videos and pictures, 30 files per call at most; a file that fails to import is skipped and counted in the result, so compare the count with the files given; `duration` is a picture's length (or a video's first seconds), a trim is for one file and not with `duration`; `duration` applies to every file in the block (a video keeps only its first seconds), so give photos and videos separate blocks |
| `music` | `library_id`, `own_path`, `duration`, `at` (default 0), `volume`, `analyze` (`false` for a plain background track), `optional` (true: with no file and no preset nothing is added and a note says so, for a video whose music is the user's choice) | `add_audio` (the user's own music wins over the library track) and, unless `analyze` is `false`, `analyze_music` |
| `overlay_cells` | `path`, `cells`, `order`, `times`, `end`, `fit` | `add_overlay`, 30 overlays per call at most |
| `animate_items` | `ref`, `count` (0: nothing to animate, the block does nothing), `animation` and `duration` (entrance), `out_animation` and `out_duration` (exit), `loop_animation` and `loop_duration` (loop), `text_animation` and `text_duration` (a text's own reveal, for texts only, not together with the other three unless those are `none`); a preset left `null` is skipped; a length needs its animation; an entrance or exit lasts at least 0.1 s (VN also caps it at half of the item, checked when the call runs); `none` switches an animation off. `pages` (the pages or callouts the items belong to, in order) with `per_page` (items in a row for each page, default 1): an entrance or an exit longer than half of its page, and a `text_duration` longer than its page, is refused before any call, as VN would refuse it | one `set_animation` per item, with the pages that are given |
| `title_text` | `content` (at most 2000 UTF-16 units, VN on Windows' limit; `text_edit` has the same limit), `wrap` (at least 2: break `content` into lines of that width, a wide character counting 1 and another 0.55, at a space when there is one; VN does not wrap a title, so a long one runs past the edges of the picture), `template_id` (a text template of VN's Text panel; it brings its own words and look, so `content` and the look arguments are not used with it), `text_style_id` (one of VN's 14 default text styles, not with `template_id`; see "Text styles" below), `type` (VN's text type: `title`, `subtitle` or `caption`; `caption` only picks the font, real captions go through `captions_srt` or `auto_captions`), `opacity`, `at`, `duration` (0 skips), `font`, `color`, `x`, `y` (0-1, the box's place in the picture), `font_size` (1-400), `alignment`, `stroke_color`, `stroke_width` (needs `stroke_color`), `letter_spacing` (-10 to 100), `line_spacing` (-50 to 200), `text_case` (`original`, `upper`, `lower`, `title`), `shadow_color`, `shadow_blur` (0-100, needs `shadow_color`), `background_color` (colours: `#RRGGBB`, `#RRGGBBAA` or `none`), `blend_mode` (VN's 16 modes; with `opacity`, the only fields that go with `template_id`), `glow` (an object `{ type: soft or radial, strength, range, color #RRGGBB, x, y }` or `none`; a new glow needs its type; `x` and `y` only with radial) and `curve` (`{ degrees }`, -360 to 360, or `none`; a plain text only, not with `template_id` or `text_style_id`), `track` (`text`, VN's text track above every overlay, the default, or `overlay`: among the overlays) and `layer` (with `track` `overlay`: the overlay layer, 0 the lowest) and, to hold an edge of the text instead of its middle, `left` or `right` (0-1, a fraction of the picture's width; not with `x`, not both; needs `font_size`; the alignment becomes `left` or `right`), `em` (how much of the picture's width one em takes for one unit of `font_size`; default 0.0029, measured for an italic serif face of VN on Windows) and `monospaced` (every letter counts as one em, and `em` is then required: the width of one letter for one unit of `font_size`) | `add_text`; without `y` and `font_size` VN shows small text at the bottom. VN places a text box by its middle, so with `left` or `right` the recipe estimates the width of the text (a per-letter table, within a few percent; with the letter spacing, at 0.268% of the width for each step, and the letter case) and puts the middle half of it from the edge |
| `captions_srt` | `srt_paths` (a file input or a list input of `subtitles`), `optional` (true: do nothing when there is no file, for a project whose captions are the voiced ones of text to speech), `at`, `caption_style`, `replace_existing`, and the text look (`font`, `color`, `x`, `y`, `font_size`, `alignment`, `stroke_color`, `stroke_width`, `letter_spacing`, `line_spacing`, `text_case`, `shadow_color`, `shadow_blur`, `background_color`; as for `title_text`, no blend mode; with a `caption_style` a `shadow_blur` or `stroke_width` may stand alone) | `import_srt`: captions on VN's subtitle track, never `add_text` |
| `caption_style` | `style` (one of VN's caption styles: `default`, `shadow`, `classic`, `black_fill`, `yellow_fill`, `purple_fill`, `active_word`, `active_word_zoom`, `word_by_word`, `popping_words`, `popping_lines`, `expanding_lines`, `typewriter_classic`, `yellow_bg_reveal`) | `set_caption_style` on every caption; put it after the captions exist, or VN answers `no_captions`; it replaces the style and font size that `captions_srt` set, so use one or the other |
| `transitions` | `ref`, `count` (at least 2, or 1 with `allow_single`), `allow_single` (true: with one clip no transition is set and a note says so, instead of a usage error), `type` (a VN transition name such as `dissolve`, or an AI style `ai:custom` / `ai:<name>`), `duration` (0.2-5; not for AI styles), `only` (the clips, 0 is the first, whose leaving transition is set; all but the last when left out; **required for AI styles**, which cost credits for each clip; an AI style may also name the last clip of `ref`: if no clip follows it on the main track `ai:custom` ends the video (no end image) and the other styles are refused by VN, if one follows VN makes the transition into it), and for AI styles `prompt` (3 to 2500 characters; needed with `ai:custom`, refused for the others), `end_image` (`next`, the default, or `none`) or `end_picture` (a picture input) | `set_transition`; an AI style is generated on VN's server: the step is flagged `quote` and `upload` (it spends credits and sends frames of the clips); an AI transition adds a generated clip to the main track and pushes the later clips back, so the project gets longer and its steps are bound to the stage |
| `transition_list` | `ref` (one saved name, or a list of saved names whose clips play one after another, such as a main track added block by block), `count` (at least 2, all the clips), `items` (a list of `{ at, type, duration? }`: `at` is the clip, 0 is the first, whose leaving transition is set, each once from 0 to `count` - 2; `type` a free VN transition name such as `zoom-blur` or `shake-left`; `duration` 0.2-5; not an AI style, which goes through `transitions` with its credit rules); the boundaries not listed are left as they are; there is no `allow_single`: a pack whose clips may be one uses `transitions` | `set_transition` once for each entry, so a run of clips can have a different transition at each boundary (what `analyze video` lists for a reference) |
| `clip_zoom` | `ref`, `count`, `zoom` (`zoom-in`, `zoom-out`, `move-left`, ...; `none` removes it) | `set_clip_zoom` on every clip |
| `clip_speed` | `ref`, `count`, `speed` (0.1-100; VN on Windows offers 0.1 to 5 in steps of 0.1, whole numbers 6 to 10 and 20 to 100 in steps of 10, and a speed off that scale gets a note) or `curve` (`montage`, `hero-time`, `bullet-time`, `jump-cut`, `fast-in`, `fast-out`) or `curve_points` (a list of 2-20 `{ x, speed }`: x from 0 to 1 and rising, first 0, last 1, speed 0.1-10); give only one | `set_clip_speed` on every video clip; it changes clip lengths and later clips move, so run it before blocks that use timeline times |
| `clip_fx` | `ref`, `count`, `fx_id` (an effect id from `search_resources`, or `null` to skip), `start`, `duration`, `params` (numbers by key, as `get_resource` lists them for the effect; body effects only) | `set_clip_fx` on every clip; a body effect needs a clearly visible person |
| `background` | `type` (`color`, `gradient`, `blur`, `image`), `color`, `gradient_preset` (1-28) or `gradient_colors` (2-16 colours) with `gradient_angle` and `gradient_stops` (one per colour, 0-1, not going back), `image_path` (an `$input` or `$asset` reference: a picture blurred behind the clips), `blur` (0-100) | `set_background` behind main-track clips that do not fill the canvas; give only the field of the chosen `type` |
| `audio_edit` | `ref`, `index` (default 0), `volume` (0-1), `fade_in`, `fade_out`, `start`, `trim_start`, `trim_end`, `duration`; at least one, and `duration` not with a trim | `update_audio` on one music or sound-effect item; fades are limited by VN to about half its length |
| `clip_audio` | `ref`, `count`, `volume` (0-1), `muted`, `fade_in`, `fade_out`, `voice_effect` (an id from `search_resources` kind `audio_effect`); at least one | `set_clip_audio` on every video clip; photos and silent videos have no sound (VN answers `no_audio`) |
| `stickers` | `stickers`: a list of `{ id, at, duration, frame, opacity, rotation, media_path }` (`media_path` is an `$input` or `$asset` reference: the video or picture shown inside a shape frame or a device frame, the pack cannot name a file by its path; `id` from `search_resources` kind sticker, shape or frame; `null` skips it until chosen) | `add_sticker`, 30 per call at most; a sticker must start inside the main track; VN may ignore `frame` and warn when it does not know the canvas size yet (check the result's `warnings`); a sticker or a plain shape refuses `media_path` |
| `trim_clip` | `ref`, `index` (default 0), `trim_start`, `trim_end` (source seconds, video), `duration` (a photo's length, or a video's length from its in point); at least one, `duration` not with an in or out point | `trim_clip` on one clip; later clips move, so run it before blocks that use timeline times |
| `clip_look` | `ref`, `count`, `opacity`, `rotation`, `flip_horizontal`, `flip_vertical`, `border_color`, `border_width` (0-50), `filter_id` (from `search_resources` kind filter; `null` skips it), `filter_intensity` (needs `filter_id`), the Adjust sliders `brightness`, `contrast`, `saturation`, `exposure`, `temperature`, `vignette`, `hue`, `vibrance` (-100 to 100) and `highlight`, `shadow`, `sharpness`, `noise_reduction` (0 to 100), `hsl` (per hue `red`, `orange`, `yellow`, `green`, `cyan`, `blue`, `violet`, `crimson`: `{ hue, saturation, lightness }`, -100 to 100, only the values given change), a blur (`blur_type`: `none`, `gaussian`, `horizontal`, `vertical`, `radial`; `blur_strength` 0-100; `blur_x`, `blur_y` 0-1 for radial only; strength and centre need a type), for overlays only a `blend_mode` (VN's 16 modes, `none` is normal) and a chroma key (`chroma_color` as `#RRGGBB` or `none`, `chroma_intensity`, `chroma_spill` 0-100; a main-track clip refuses both, flagged `seq.overlay_only_look`), `apply_to_all` (gives this call's border, blend mode and filter to every other clip of the same kind; goes with `border_color`, `border_width`, `blend_mode` or `filter_id`) and `color` (a colour block's new colour: a VN colour name or `#RRGGBB`; not with `apply_to_all`); `filter_id` `none` removes the filter and also resets the Adjust values and HSL of the clip (those given in the same block are written after the reset). With `apply_to_all` the call goes on the first clip only and the other clips get the rest. A clip with keyframes refuses opacity, rotation, border, blur and adjust values (flips, the filter, blend mode and chroma key are not affected). At least one change | `set_clip_appearance` on every clip |
| `clip_mask` | `ref`, `count`, `shape` (VN's mask shapes; `none` removes the mask), `x`, `y`, `size`, `feather`, `invert`, `rotation`; a `rectangle` takes `width`, `height`, `corner_radius` and not `size`; the `custom` shape takes `points` (3 to 64 `{ x, y }` corners, each -0.5 to 1.5 of the picture) or `svg` (one straight-edged polygon, polyline, rect or M/L/H/V/Z path), plus `invert`, `rotation` and `feather` and none of the place and size fields; the `custom` shape needs VN Pro (declare it in `vn.pro_required` with a free fallback). The mask also goes on a text or an overlay; it is refused on an item that already has keyframes, so put `clip_mask` before `keyframes`, and the mask then moves with the item's `x`, `y` and `scale` keyframes | `set_mask` on every clip |
| `cover` | `at` (a time of the timeline) or `path` (a photo, an `$input` or `$asset` reference), one of them | `set_cover` |
| `mosaic` | `at`, `duration`, `frame` (`{x, y, width, height}`, no other keys), `style`, `shape`, `strength` (0-100) | `add_mosaic`: a patch that pixelates, blurs or frosts what is under it |
| `magnifier` | `at`, `duration`, `frame`, `shape`, `zoom` (1-5), `border_width`, `border_color` | `add_magnifier`: a lens that enlarges what is under it |
| `sound_effect` | `sound_effect_id` (a built-in effect; `null` skips it) or `own_path` (a file input), `at`, `duration`, `volume`, `fade_in`, `fade_out` | `add_audio` with `kind` sound-effect |
| `split_clip` | `ref`, `index` (default 0), `at` (a time of the timeline) | `split_item`: the item is replaced by two new items, saved under `as` in time order; the original is gone, so a later block must use the saved halves (`seq.stale_item` flags a use of the original); a block can use them from the next stage on, because the agent saves the halves only after the stage ran |
| `move_clip` | `ref`, `index`, `to_index` (0 is first) | `move_clip` on the main track; VN keeps a transition on the clip after it, so check the transitions afterwards |
| `remove_items` | `items`: a list of `{ ref, index }`, at most 100 | `remove_items`: deletes for good, only what the user asked to delete |
| `duplicate_clips` | `items`: a list of `{ ref, index }`, at most 30 (main-track clips cannot be mixed with other items) | `duplicate_items`; the copies are saved under `as` in the order of the list |
| `text_edit` | `ref`, `index`, `text_index` (which text of a template), `content`, `at`, `duration`, `opacity`, `blend_mode`, `active_word_color` (`#RRGGBB` or `#RRGGBBAA`; for a text animation that paints the current word; not with `text_index`) and the text look (as for `title_text`, including spacing, case, shadow and background; a `shadow_blur` or `stroke_width` may stand alone, the text may have the shadow or stroke already); at least one | `update_text` on a text or caption saved earlier; `glow` and `curve` as for `title_text` (a field alone changes a glow the text already has) |
| `keyframes` | `ref`, `index`, `frames` (a list of at most 500 frames, sent in calls of 50 (VN's limit), the first with `replace` and `remove`; increasing and more than 0.05 s apart, each with `at` and at least one value: `opacity`, `rotation`, `scale`, `x`, `y`, `volume`, `filter_intensity` (0-1), `adjust` (the sliders of `clip_look` and `hsl`), `blur` (`{ strength, x, y }`), `border` (`{ width, color }`), `mask` (`{ x, y, size, width, height, corner_radius, rotation, feather }` or, for a custom outline, `{ points, rotation, feather }` with as many points as the mask has now), for texts only `color`, `stroke_color`, `stroke_width`, `background_color`, `shadow_color`, `shadow_blur`, `letter_spacing`, `line_spacing`; and `easing` with, for `custom`, a `curve` `{ points: [{ x, y }] }` of at most 5 points), `remove` (times of keyframes to delete), `replace` (delete every keyframe first; not with `remove`) | `set_keyframes` on one saved item; `easing` is one of VN's 25 curve presets or `custom` with a drawn `curve` (x from 0.01 to 0.99, in order and 0.01 apart; y from -0.25 to 1.25); blur, mask and filter keyframes need an item that already has a blur, mask or filter (add it first with `clip_look` or `clip_mask`: both are refused on an item that has keyframes); a mask goes with `x`, `y` and `scale` keyframes and moves with the item (VN can refuse mask keyframes on an item whose earlier keyframes already move it: keep them in one `keyframes` block; a text's mask moves with its animations and can be keyframed for a wipe); only a mask outline made from `points` can be keyframed, not a custom `svg` shape; `scale` on a text is its size (1 = its font size), so a word can pop in from a larger scale to 1; the text look fields cannot go with `adjust`, `blur`, `border` or `filter_intensity` (VN refuses those on a text), and a stroke, shadow or background colour turns it on for the whole text, so give it in every frame; VN refuses some values by kind of item (for example the picture values on an audio item), which only shows when the call runs; a clip with `x`, `y` or `scale` keyframes refuses `set_crop` (not `move_to_track`: the keyframes travel with the clip); the step is bound to its stage because the times are on the timeline |
| `follow_callouts` | `ref`, `index` (the picture, usually a video overlay), `start` (`{ x, y, scale }`: its centre as fractions of the canvas and its size, 1 = as added), `states` (for each kind of callout in the facts, a list of places `{ x, y, scale }`: a callout of that kind moves the picture to the next place of its list, over again when the list is shorter; a kind that is not listed moves nothing), `move_sec` (default 0.25), `easing` (a preset of `keyframes`) and `end` (a place to go to when the last callout is over) and, for a plain svg overlay of `rounded_frame` that follows the picture, `box_frame` (the picture's frame, as its overlay has it; the overlay is then keyframed with `width` and `height` as large as that frame at scale 1, instead of `scale`), `box_shadow` (with `box_frame`, for the shadow: its `{ dy, blur }`, so the box is the frame and the margin `rounded_frame` gives the shadow) and `canvas` (pixels, default 1920 x 1080) | `set_keyframes`: the picture holds its place until a callout starts and moves to the place of its kind in `move_sec`; the moves wait for each other, two keyframes are always more than 0.05 s apart; a mask on the picture moves with it |
| `voice_over` | `text`, `voice_id` (a `tts_voice` id from `search_resources`; `null` skips the block), `at`, `speed` (0.5-2), `replace_existing` | `generate_tts`: every sentence becomes a caption with a voice, saved under `as`; one voice-over per project; **spends credits and sends the text to VN's server** (the step is flagged `quote` and `upload`) |
| `voice_change` | `items` (`{ ref, index }` list, at most 30), `voice_id` (a voice, `original` to bring the sound back, or `null` to skip) | `change_voice`; a real voice spends credits and sends the sound to VN's server; `original` is free |
| `text_voice` | `items` (at most 100) or `all_captions`, `voice_id` (a voice or `none`), `speed` (0.5-2); give a voice or a speed | `set_text_voice` on texts and captions that already have a voice; a new voice spends credits and sends the text; `none` and a speed alone are free |
| `freeze_frame` | `ref`, `index`, `at` (a time of the timeline inside the clip) | `freeze_frame`: splits the clip and inserts a 1.5 s picture; the clip's id is gone and later clips move, so the step is bound to its stage and a later use of the id is flagged (`seq.stale_item`) |
| `reverse_clip` | `ref`, `count`, `reversed` (true or false) | `reverse_clip` on each clip; a reversed clip is muted, and VN may change the revision once more when it has baked the reversed copy |
| `move_to_track` | `ref`, `index`, `target` (`overlay` or `main`) | `move_to_track`; the clip may get a new id, so the original is treated as used up (`seq.stale_item`) and the new id (`newItemId`) is saved under `as` (required); moving to the overlay lanes drops the clip's transition; keyframes travel with the clip, but those that move or resize the picture are relative to the track's base size, so look at the result and adjust them |
| `lock_items` | `items`: a list of `{ ref, index }`, at most 100, `locked` | `set_locked`; audio items cannot be locked; unlock only what the user asked; VN refuses every edit of a locked item, so a later step that uses it is flagged (`seq.locked_item`) until it is unlocked |
| `clip_crop` | `ref`, `count`, `crop`: `{ x, y, width, height }` as fractions of the picture (width and height at least 0.05, inside the picture); without `crop` the whole picture shows again | `set_crop` on each clip (VN crops main-track and overlay video and photo clips; an overlay can also be cropped with `overlay_edit`, frame and crop) |
| `aspect_ratio` | `aspect` (`original` or a ratio of VN's menu) | `set_aspect_ratio`; it clears the crops of main-track clips, so crop again afterwards (a sequence that does not is flagged `seq.aspect_without_crop_reset`) |
| `beats` | `ref`, `index`, `beats` (timeline seconds inside the used part of the music, at least 0.05 s from its ends; at most 5000; `replace` needs them increasing and at least 0.05 s apart), `mode` (`replace`, `add`, `remove`) | `set_beats`: takes no `expectedRevision` and is not an undo step; bound to its stage because the times are on the timeline |
| `denoise` | `items`: a list of `{ ref, index }`, at most 30, `level` (`off`, `low`, `moderate`, `high`, `veryHigh`) | `set_audio_denoise`: free; follow it with `get_job` when a `jobId` comes back |
| `extract_audio` | `ref`, `count`, `extracted` | `set_clip_extract_audio`; refused for photos, clips without sound, muted, speed-changed and reversed clips and clips already separated |
| `video_quality` | `ref`, `count`, `frame_rate` (`original`, 30, 50, 60) and/or `stabilization` (`off`, `min-crop`, `recommended`, `max-stable`) | `set_video_quality`: runs as a job, free |
| `cutout_video` | `ref`, `count`, `enabled`, `expand` (-20 to 20), `feather` (0 to 100), `stroke` (`{ style, color, opacity, size, distance, texture }`; with `enabled` true only; size, distance and texture exist only for some styles, each with its own range; the styles include `dotted` and `paper`: `paper` has its own colour and opacity and takes `texture`) | `set_cutout_video`: removes the background of a video, local and free, runs as a job |
| `overlays` | `paths` (a file input or a list; videos, pictures, svg) or `color` (a VN colour name or `#RRGGBB`, with `count` and a required `duration`), `at` (one start time or one per overlay; give `pages` instead of `at`, `gap` and `duration`), `pages` (the pages of the video, `$fact pages`: each file goes on a page, the first file on the first page, from the start of the page for as long as the page; a page after the last file gets none, more files than pages is refused) with `repeat_media` (true: the one file on every page, for a picture or an animated svg that every page shares), `optional` (true: nothing when the file input was not given), `gap` (spacing for one start time), `duration`, `trim_start` / `trim_end` (one file only), `opacity`, `rotation`, `frame` (`{ x, y, width, height }` as fractions of the canvas), `fit` (`fill` or `fit`, needs `frame`; not with `color`; an svg takes `fit` only, never `fill`), `crop` (fractions of the picture, needs `frame`; not for svg or colour); `.svgz` is refused | `add_overlay`, at most 30 per call; the ids are saved under `as`; without VN's Sub-Track Extension an overlay must start inside the main track; bound to its stage |
| `rounded_frame` | `mode` (`shadow` or `corners`), `frame` (`{ x, y, width, height }`: the rectangle of the picture, as its overlay has it), `at`, `duration`, `canvas` (`{ width, height }` in pixels, default 1920 x 1080: what the radius and the shadow are measured in), `radius` (px, default 8), `color` (corners: the colour of the page behind the picture), `shadow` (`{ dy, blur, opacity, color }` like CSS `box-shadow: 0 dy blur`, default 20, 40, 0.3, `#000000`) | `add_svg` and `update_overlay frame` (`add_svg` takes the frame in VN 0.5.2.230; the extra `update_overlay` keeps older VN builds right): a moving picture looks like a rounded card with a drop shadow. `shadow` is a white rounded rectangle with a drop shadow in a canvas with a margin of dy + blur px; `corners` is the area outside a rounded rectangle of the picture's size, in `color`. Add the shadow before the picture and the corners after it (a later overlay is drawn on top), then give each the keyframes of the picture with `follow_callouts`, passing the same `frame` as `box_frame` (and for the shadow the same `shadow` as `box_shadow`) |
| `overlay_edit` | `ref`, `index`, `at`, `frame`, `fit`, `crop` (`fit` needs `frame`), `svg_colors` (`[{ original, color }]`, at most 64, recolours an svg; not with `crop` or `fit` `fill`), `layer` (0 is the lowest), or `mosaic` (`{ style, shape, strength }`) or `magnifier` (`{ shape, zoom, border }`) on their own | `update_overlay` on an overlay (a main-track clip or a text is flagged `seq.update_overlay_target`); an overlay with keyframes refuses a frame; length is `trim_clip`, look is `clip_look`; `pack check` finds an `original` that is a colour of none of the svg files the recipe names (VN would refuse it) |
| `overlay_items` | `items`: a list of overlays (at most 500), each with `path` (an `$asset` or `$input`, or picked by an expression) or `color`, `at`, `duration`, and optionally `frame`, `fit`, `crop`, `opacity`, `rotation` | `add_overlay`, in calls of 30. The list may be built with `$map`; every file it comes to must be an `$asset` of the pack or an `$input` the user gave. VN puts the overlays of one call on rows without looking at the others of that call, so overlays that must stack in a set order (a face above a head) go in separate `overlay_items`, one after the other; a `path` may be a choice between files, `{ "$default": [{ "$input": "logo" }, { "$asset": "reusable/mark.svg" }] }` or `$if`, whose branches are each an `$input` or an `$asset` (a literal path in a branch is refused) |
| `cutout_image` | `ref`, `count`, `enabled`, `method` (`quick`, local and free, or `ai`), `invert`, `stroke` (as `cutout_video`); `method`, `invert` and `stroke` are not used with `enabled` false | `set_cutout_image`; `method` `ai` spends credits and sends the photo to VN's server: the step is flagged `quote` and `upload`, runs as a job |
| `auto_captions` | `engine` (`whisper_turbo` by default, `whisper_medium`, `whisper_base`, `whisper_tiny`, or `cloud`), `language` (`auto` or a code), `replace_existing`, `caption_style` (one of VN's caption styles; `null` skips it), `language` takes a code such as `en` or `zh-Hans`, `items` (the videos, `{ ref, index }` list; all videos when left out), the text look fields of `captions_srt` (a stroke width needs a stroke colour, a shadow blur a shadow colour, unless a `caption_style` is given: VN's style may bring them), and for `cloud` only `translate_language` and `keep_original` (needs `translate_language`) | `generate_captions_in_project`: captions saved under `as` when given; the whisper engines are local and free (the first use downloads a model, about 1.5 GB for `whisper_turbo`); `cloud` spends credits and uploads the audio: the step is flagged `quote` and `upload`; runs as a job; a project that has captions refuses it unless `replace_existing` is true |
| `preview` | `times`, `checkpoint` (`rough_cut`, `styled`, `pre_export`) | `preview_frames` at 480 px |
| `export_video` | `resolution` (the short edge: 480, 720, 1080, 1520 for 2.7K, 2160 for 4K), `fps` (24, 25, 30, 50, 60, 120), `bitrate_kbps` (1000 to 300000), `audio_only` (an .m4a; none of the picture settings goes with it); what is left out is VN's automatic choice for the project's clips | `export_project`; the file goes to VN's outbox under the project's title, a recipe cannot name a folder; a long export runs as a job (`get_job`, never start it again) |
| `replace_cells` | `ref`, `path`, `cells`, `order` | `replace_media` and a new crop (`update_overlay`) per cell |
| `page_clips` | `pages` (`$fact pages`), `media` (a list input of pictures: the first picture is for the first page and so on, at most as many as pages; the pages after the last picture are colour cards), `color` (a VN colour name or `#RRGGBB`, for a page without a picture), `scale` (`fill`, `fit`), `repeat_media` (true: the one picture given is the backdrop of every page) | `add_clips`: one clip per page on the main track, as long as the page (a picture, or a colour card), 30 clips to a call; pages are made by the page implementation `main-track` (VN has no page tool); the pages change into each other with `transitions`, in the style stage, when the ids of the clips are known |
| `page_titles` | `pages` (pages, or a kind of callout such as `$fact callouts.panel`), `field` (`title`, the default; `text`: a page without text gets none; or `number`: 1, 2, 3, ... with `prefix`, `suffix` and `numbering` `digits`, `roman`, `padded` (01, 02, ...) `total` (the number of pages, padded, on every page) or `none` (no number: the prefix and the suffix are the text of every page), such as `Chapter ` and `roman` for Chapter I, Chapter II), `optional` (true: nothing when the list is not in the facts), `wrap`, `opacity`, `require_text` (with `text`: a page without text is refused instead of getting no text, for a video whose later stages need one text for every page), `blend_mode` (how the text mixes with what is under it, such as `screen` for the coloured copies of a title split in colours), `delay` (seconds after the start of the page: the text starts later and still ends with the page; a delay that leaves a page under 0.05 s is refused), `split` (`{ at_y, line_height, part, overhang }`, with `wrap`, and no `y`: the wrapped lines are cut in two, the first half (the first of an odd number) `above` and the rest `below`, each half one text; the text is put so that the cut falls between two lines on the line `at_y`, with `line_height` (a fraction of the picture's height) per line and the last upper line reaching `overhang` below the line, negative to stop short of it; so a quote that crosses the seam of two panels can be one colour on each, every page has both texts, and a text of one line is refused), and the look of `title_text` (`font`, `color`, `x` or `left` / `right` with `em` and `monospaced`, `y`, `font_size`, `alignment`, ...) | `add_text`: the title (or text) of each page as a text that starts with the page and lasts as long as it |
| `page_nav` | `pages` (as `page_titles`), `optional`, `right` (where the row ends, a fraction of the picture's width), `gap` (the space between two titles, same unit), `active_color`, `active_opacity` (default 1), `dim_opacity` (default 0.35), `em`, and the look of `title_text` (`font`, `color` for the dim titles, `y`, `font_size`, `letter_spacing`, `text_case`, ...; `font_size` is needed) | `add_text`: on every page the title of every page in a row, right-aligned by the estimated widths, the title of the page in `active_color` and the others dim: the breadcrumb of a promo of sections; one text for each title on each page, page by page |
| `page_blocks` | `pages` (as `page_titles`), `optional`, `color` (a VN colour name or `#RRGGBB`), `frame` (`{ x, y, width, height }`, fractions of the canvas), `opacity`, `from` (`start`, the default, or `end` of each page), `offset` (seconds, may be negative), `duration` (the page's length when left out; with a positive `offset` from the start, the length that is left of the page, so the block ends with it) | `add_overlay`: a colour block for each page or callout, 30 to a call; a panel behind a callout, a bar beside it, or a wipe across a cut (`from` `end`, a short `duration`); a block never starts before 0 |
| `glitch_keyframes` | `ref` (the saved texts, one for each page), `pages` (as `page_titles`), `optional`, `x` and `y` (the place of each text at rest, its middle, fractions of the picture), `shakes` (a list of `{ dx, dy }`: how far the text is from its place at each shake), `at` (when each burst starts, seconds from the start of the page), `step_sec` (the time between two shakes, at least 0.06, default 0.06) | `set_keyframes` on the text of each page, in the style stage: at rest, a keyframe for each shake and at rest again, for every burst; a burst must end before its page ends and two bursts must leave a gap; at most 50 keyframes a page |
| `narration_audio` | `own_path` (the user's recording, a file input), `tts_text`, `voice_id`, `duration` (the recording's length, `facts.narration.durationSec`), `at`, `volume`, `speed`, `optional` (true: with no recording and no text nothing is added and a note says so, for cards timed in seconds); give `own_path` or `tts_text` unless `optional` | with a recording: `add_audio` (kind `music`, because VN has no narration kind; free, nothing uploaded); without one: `generate_tts` as `voice_over` does (**spends credits and sends the text to VN's server**, quoted first); one `generate_tts` per project, in any stage (`seq.tts_twice`) |
| `split_exported` | `clips` (a list of `{ id, startSec, endSec }`, as `facts.clips`), `output_dir` (an `$input` or `$asset` reference; the pieces go beside the exported file when left out) | one `trim_media` per clip, after the export: local and free, a job; the piece of a clip starts where the clip starts on the joined timeline and is as long as the clip; its `inputPath` is `{ "$fact": "export.outputPath" }`, which the agent fills in from the export step's result |

## Text styles

`title_text` takes `text_style_id`, one of VN's 14 default text styles (`search_resources` kind `text_style`): `title-subtitle`, `video-title`, `underline`, `cutout`, `frame`, `film`, `bubble-left`, `bubble-right`, `time-horizontal`, `time-vertical`, `date-vertical`, `date-horizontal`, `location-horizontal`, `location-vertical`. It becomes `textStyleId` on `add_text`.

- Not with `template_id`. `content` is optional: without it VN shows the style's placeholder, and a note says so.
- The time and date styles (they show the shooting date) and `title-subtitle` (several texts, set afterwards with `update_text` and `text_index`) take no `content`, `wrap`, `left` or `right`.
- Holding an edge (`left` or `right`) needs `content`, because the width is estimated from the words.
- The look fields are sent on top of the style.
- `update_text` cannot change the style of a text yet.

## Checks

`vn-design pack check` validates a recipe in two steps:

1. **Static**: the shape of the block, unknown blocks and arguments, a missing,
   malformed or repeated `as`, media paths that are not `$input` or `$asset` references,
   too deep nesting, and references to params, inputs, presets or results that
   do not exist.
2. **Dry run**: every stage is built in order with placeholder inputs and facts (a list input gets its `minCount` placeholders, or two, within its `count`).
   Argument types and ranges, and impossible timings (an item that would start
   after the end), are reported with the stage and block position, for example
   `build.stages.rough[0] grid_cells.rows: must be an integer from 1 to 6`. The
   dry run also applies the sequence rules below, so a pack that passes the check
   builds. A step that spends credits or sends the user's media to VN (an AI cutout,
   cloud captions, an AI transition, a voice) must be declared in the pack's
   `vn.credit_steps` and `vn.uploads_user_media`, which the brief shows to the user: a
   list that does not mention the kind of step (an AI transition, a voice, ...) does
   not declare it, and a step behind a preset still empty counts once it is chosen.

Every generated sequence also passes vn-design's sequence rules (for example:
every replace_media is followed by a new crop, previews are small, each stage stops at
its checkpoint), whatever the recipe says. The rules that follow an item through
the stages remember what earlier stages did to it in a dry run (`pack check`);
`build` checks the stage it builds on its own:

- `seq.stale_item`: an id that `split_item`, `freeze_frame`, `move_to_track` or
  `remove_items` used up is not used again: use the ids saved under `as` (split,
  move) or read again and recorded in `record` (`items.<name>`, which makes the
  name usable again in the dry run).
- `seq.locked_item`: a locked item is not edited until it is unlocked.
- `seq.keyframed_item`: after `set_keyframes`, VN refuses the volume and
  mute of `set_clip_audio` (fades and voice effects are fine), the opacity, rotation,
  border, blur and adjust values of `set_clip_appearance` (adjust with
  `overwriteKeyframes: true`, for the whole clip once the user chose that, is allowed), a text's opacity,
  start, length and look (`update_text`; its words are free), an overlay's frame
  (`update_overlay`), an audio item's volume, start and trims (`update_audio`), and
  `set_crop` when a keyframe moves or resizes the picture; a moved
  clip keeps its keyframes under its new id; clearing the keyframes (`replace` with
  no frames, or `remove` of every keyframe the rules know of) lifts it. Keyframe times
  within 0.04 s are one keyframe, as in VN, and a call cannot remove and write the same one.
- `seq.extract_reversed`: a reversed clip does not give its sound.
- `seq.main_track_only`: `freeze_frame` and `reverse_clip` take main-track video
  clips, not overlays (svg overlays included) or texts.
- `seq.keyframe_box`, `seq.svg_set_crop`: `width` and `height` keyframes are for a plain
  svg overlay (`add_svg`) alone (it also takes `scale`), and it keeps its own shape so
  `set_crop` does not apply. They fire when the sequence itself added the item (an item read from the
  facts has an unknown kind).
- `seq.overlay_only_look`, `seq.update_overlay_target`: what VN takes only on overlays
  (blend mode, chroma key), and only on overlays and not on main-track clips or texts
  (`update_overlay`).
- `seq.captions_exist`: `import_srt` is refused when the project already has imported or
  recognised captions, and `generate_captions_in_project` also when it has voiced texts
  (a voice-over, a voice on a text), unless `replaceExisting` is true; replacing uses up
  the ids of the captions saved before.
- `seq.ai_transition_shift`: an AI transition adds a clip and pushes the later clips
  back by the length VN generates, so a step that depends on a time after the start or
  on a position of the main track (`atSec` above 0, overlays, stickers, keyframes, a
  split, a cover frame, a voice-over time, an SRT import, `move_clip`, `add_clips` with
  `insertAt`) after it is flagged, in the same stage or a later one: put the AI
  transitions last. Steps behind a preset still empty are checked as if it were chosen.
- `seq.text_animation_target`: `textAnimation` of `set_animation` is for texts only, not for
  an overlay, a sticker, a mosaic or a magnifier (`seq.main_clip_animation`:
  main-track clips take no preset animation; use `keyframes` to fade, scale or move one).
- `seq.insert_shift`: `add_clips` with `insertAt`, or a copy of main-track clips, after something was
  placed at a time of the timeline (the later clips move back under it); insert first.
- `seq.aspect_without_crop_reset`: `set_aspect_ratio` clears the crops of the clips
  added before it, so they are cropped again afterwards.

## Adding a block

A block is for a step that has to be known to vn-design: a VN tool and what it takes. A calculation that only one style needs
is not a block: write it in the recipe with expressions ("Expressions in a recipe"), so that vn-design stays the same for every
style. A new kind of calculation that many styles need may become a block, reviewed like any other code.

Whatever a recipe asks for, the steps it produces use only the fixed list of VN tools
that vn-design supports (`SUPPORTED_TOOLS`); a step with any other tool is refused by
the sequence rule `seq.unknown_tool`, so a recipe cannot reach a tool the blocks do not
know.
