# Style pack data files

JSON formats of the data files a spec 2.1 pack keeps next to `manifest.json`.
The rules that check them are listed in the
[style pack spec](../spec/style-pack.md#11-check-rules).

All files are UTF-8 JSON; a byte order mark is accepted.

## tokens/tokens.json

Design tokens, independent of output format. Allowed top-level groups:
`colors`, `fonts`, `type_scale`, `spacing` (objects of named tokens) and
`aspect` (a single token). Every token records where it came from.

```json
{
  "colors": {
    "accent": { "value": "#FFCC00", "source": "measured", "from": "reference.mp4@00:03.2" }
  },
  "fonts": {
    "title": { "family": "Inter", "vn_font_id": "font_123", "source": "seen", "from": "reference.mp4@00:01" }
  },
  "type_scale": {
    "title": { "value": 0.06, "source": "inferred", "from": "frames 00:01-00:04" }
  },
  "spacing": {
    "margin": { "value": 0.05, "source": "unknown" }
  },
  "aspect": { "value": "9:16", "source": "measured", "from": "source/source.json" }
}
```

- `source`: `measured`, `seen`, `inferred`, `chosen` or `unknown`.
- `from`: required unless `source` is `unknown`.
- Fonts use `family`; every other token uses `value`. Sizes and spacing are
  fractions of the frame height.
- Every color `value` and font `family` must also appear in `style-card.md`.

## checklist.json

Acceptance checklist with stable ids (`C1`, `C2`, ...: a `C` and a number), 8 to 12 items. In a pack with variants an item may
have `"variant": "<id>"` (the style it is for): the 8 to 12 then count, for each style, its own
items and those with no `variant`.

```json
{
  "items": [
    { "id": "C1", "text": "Every caption stays inside the 9:16 safe area." },
    { "id": "C2", "text": "Cuts land on the beat within two frames." }
  ]
}
```

## feasibility.json

How each effect of the style is made in VN.

```json
{
  "effects": [
    {
      "id": "E1",
      "name": "3x3 grid from one image",
      "status": "supported",
      "vn": { "tool": "add_overlay", "args": "nine overlays, each with frame and crop" },
      "alternative": "",
      "ref": "00:00-00:04",
      "deviation": ""
    }
  ]
}
```

`status`: `supported`, `approximate`, `impossible` or `untested`. Ids are unique.

## unrecovered.json

What could not be confirmed, and how to confirm it.

```json
{
  "items": [
    { "question": "Which font is used for the end card?", "how_to_confirm": "Ask the creator or compare at 4x zoom." }
  ]
}
```

## example/inputs.json

One sample value per declared input, keyed by input `id`. Values are paths
relative to `example/` or text. In a pack with variants each style may have its own
`example/<variant>/inputs.json`; a style without one uses `example/inputs.json`.

```json
{ "main_image": "city.jpg", "title": "Night city" }
```

## reusable/vn-presets.json

VN preset ids by role. `id: null` means the agent chooses one in VN on the
first run (with the user) and records it here.

```json
{
  "catalogVersion": null,
  "presets": {
    "music": { "kind": "music", "id": null, "pro": false },
    "cell_in": { "kind": "clip_animation", "id": null, "tool_value": null, "pro": false },
    "title_font": { "kind": "font", "id": null, "pro": false }
  }
}
```

`kind` is a `search_resources` kind. Record what `search_resources` returned:
its `id`, and its `tool_value` where it has one. Tools take different values: for
example `add_audio` takes a music `id`, but `set_animation` takes a clip
animation's `tool_value` (its `id` is `<slot>/<tool_value>`). Roles used by the
`city-grid-beat` pack: `music` (only when the user brings no music), `cell_in`,
`title_font`.

## rules.json (optional)

The style's rules in one line each, summarised in `vn-design pack brief`. At most
30 items; ids like `R1`; text up to 200 characters.

```json
{ "items": [ { "id": "R1", "text": "The cells tile the whole canvas; lines continue across cell borders." } ] }
```

## A project dump (`vn-design.project-dump/1`)

The input of `vn-design pack from-project <dump> [--tokens <tokens.json>] [--merge-static] [--out <file>]` (without `--out` the result is printed): the agent writes it from VN's answers (`get_project view=items`,
`get_items` for keyframes), without the source of SVG overlays (it names their files in `assets`). Each item may carry its `itemId` from `get_project`; `vn-design recolor <dump> --project <id> (--map <file> | --pack <pack> --theme <id>)` needs it, and `vn-design project audit <dump>` reads the same file.

```json
{
  "format": "vn-design.project-dump/1",
  "title": "My video",
  "aspect": "9:16",
  "durationSec": 15,
  "main": [{ "type": "color", "startSec": 0, "endSec": 1.6, "color": "#0F0F0C", "transition": { "type": "dissolve", "durationSec": 0.3 } }],
  "texts": [{ "content": "WATCH", "atSec": 1.6, "durationSec": 0.6, "font": "Inter-Black", "fontSize": 56, "x": 0.5, "y": 0.53, "color": "#F6F3E9",
              "animation": { "in": "scale-up", "inSec": 0.3 }, "textAnimation": null, "keyframes": [{ "atSec": 1.6, "opacity": 0 }] }],
  "overlays": [{ "type": "color|svg|video|photo|sticker|mosaic|magnifier", "atSec": 0, "durationSec": 1.6, "frame": { "x": 0, "y": 0, "width": 1, "height": 1 },
                 "rotation": 0, "color": "#F24D1F", "stickerId": null, "source": "a1", "keyframes": [], "animation": {} }],
  "captions": [],
  "audio": [{ "kind": "music|sound-effect|voice", "atSec": 0, "durationSec": 15, "soundEffectId": null }],
  "assets": { "a1": "C:/.../particles.svg" }
}
```

`main[].type` is `color`, `video`, `photo` or `svg`; times are timeline seconds. `title` and an overlay's `rotation` are
optional. An overlay of type `mosaic` or `magnifier` is not converted yet: it is listed in `unconverted`. Besides the fields shown, an item may
carry what `get_items` lists for it: a main clip `scaleMode`, `background`, `fx` (`{ id, startSec, durationSec, params }`)
and `cutout` (`{ method }`); an overlay `crop`, `layer`, `svgColors`, `mask` (`{ shape, ... }`), `chromaKey`, `blendMode`, `fx`,
`speed` and `opacity`; a text `textStyleId`, `templateId`, `strokeColor`, `strokeWidth`, `shadowColor`, `shadowBlur`,
`backgroundColor`, `letterSpacing`, `lineSpacing`, `track`, `layer` and `mask`; a music item `volume`, `fadeInSec`,
`fadeOutSec`, `trimStartSec` and `trimEndSec`. Keyframes are written as `get_items` lists them (`atSec` and the values). A text's `textAnimation` is its id or `{ id, durationSec }`. A sticker's `frame` is set again in the style stage, because VN may ignore it when it adds the sticker.
Each becomes the block that sets it (`background`, `clip_fx`, `cutout_image`, `overlay_edit`, `clip_mask`, `clip_look`,
`clip_speed`, `audio_edit`, the look of `title_text`); a mask is kept on a moving item too, and only a custom mask whose
outline the dump lacks is listed in `unconverted`. The result has `build` (a timeline
recipe: the project's times and number of scenes are fixed, only the words, media and colours change), `inputs` and
`example`, `tokens`, `card`, `copy` (SVG files to put in `reusable/`, then list them as reusable assets), `write` (with
`--merge-static`: the SVG files it drew for groups of still colour blocks, written beside the draft) and
`unconverted` (what has no block yet: say so, and record it in `coverage.json`). `pro` names the VN Pro features the recipe uses (a `custom` mask shape): put them in `vn.pro_required` with a free fallback.

- Inputs: `title`; the words, one input per scene (`scene3_texts`: the texts that start in the third main-track clip,
  in order) and `hud_texts` for the texts on screen the whole video, each word with a limit about a fifth above its own
  length (`maxCharsEach`, or `maxChars` for a scene with one word); `media` and `overlay_media`, lists of the
  main-track and overlay pictures and clips; and, when the project has them, optional `music` and `captions`. The
  example gives placeholders as long as each word: the project's words never go into the pack.
- Colours: every `#RRGGBB` the recipe paints with becomes a colour role of `tokens` (named by what it paints:
  `scene-1`, `text-1`, `block-1`, `shape-1`; a colour `--tokens` already names keeps that name), and the recipe refers
  to it with `$token`, so a theme (`tokens/themes/<id>.json`) recolours the whole pack. Put `tokens` into
  `tokens/tokens.json`, rename the roles by what they do, and add the `card` lines to the style card (it must mention
  every colour token). A colour with an alpha byte stays as it is.
- `tokens/theme-map.json` (optional) says how each colour role takes its value from a preset palette's slots, so
  `--palette <id>` recolours the pack (`spec/style-pack.md` section 4.9).

## coverage.json (optional)

How much of the reference the recipe makes: one item for each scene, page, clip or section of the reference.

```json
{
  "unit": "scene",
  "items": [
    { "ref": "00:00-01.6", "what": "a disc grows out of a drawn ring", "status": "aligned", "how": "rough: stickers + keyframes" },
    { "ref": "04.8-06.6", "what": "a particle cloud", "status": "approximate", "how": "rough: overlays of reusable/particles.svg" },
    { "ref": "09.5-11.0", "what": "a ticker of moving words", "status": "missing", "how": "no block moves a long text yet" }
  ]
}
```

`unit`: `scene`, `page`, `clip` or `section`. `status`: `aligned`, `approximate` or `missing`. `pack check`
looks at it only when it exists or `source/source.json` names an `original_file`; it then warns when the file is missing, refuses it when it has the wrong shape, and warns that the recipe is only a skeleton of
the style when more than half of the items are `missing`.

## verification.json (optional)

Runs that verified the pack.

```json
{
  "runs": [
    {
      "date": "2026-12-05",
      "platform": "windows",
      "vn_version": "0.6.4.278",
      "inputs": "example/inputs.json",
      "checked": ["sequence ran without error", "preview at 3 checkpoints", "export decoded"],
      "not_checked": ["macOS", "cloud captions"],
      "result": "pass",
      "notes": ""
    }
  ]
}
```

`platform`: `windows` or `macos`. `result`: `pass`, `partial` or `fail`. `inputs`: the path of the
inputs file the run used, or a short description when it used the user's own files (never their
file names or paths). A run whose acceptance items nobody has looked at is `partial` at best, and a `partial`
run lists what it did not check in `not_checked`. A run may name the variant it verified in `variant` (a pack with
variants keeps one run for each, and `pack add-variant` writes it); `pack check` refuses a `variant` the pack does not
have and a second run for the same one.
`pack check` warns when the file is missing: a recipe is not done until it has been built once in VN.

## SVG files in `reusable/`

Each is one element VN cannot make itself, with `data-vn-reason` (`undrawable`, `steps`, `per-frame` or `group`) on
its root, checked with the rules of `vn-design svg audit`: what the audit calls a problem is a warning for a pack you
keep, and a problem for `pack check --public`.
