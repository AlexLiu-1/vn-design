# Style Pack Specification 2.1

Status: draft. A pack declares its version with `"spec_version"` in
`manifest.json`. vn-design accepts only `"2.1"` (this document). Packs with another
version, or without `spec_version`, are not supported.

### Required and optional

| Item | In 2.1 |
|---|---|
| `checklist.json` | required |
| `build` block | required to build (generate VN calls) |
| `reusable/vn-presets.json` | required when the recipe refers to presets |
| `origin` and `license` of shipped media | optional: name them when you know them |
| `tokens/` folder | required: a missing folder is a problem (`tokens.folder_missing`) |
| `tokens/tokens.json`, `feasibility.json`, `unrecovered.json`, `rules.json`, `example/`, `verification.json`, `coverage.json`, input constraints | optional: missing is a warning, invalid when present is a problem; `coverage.json` is checked only when it exists or `source/source.json` names an `original_file` |

The data files are the single source for what they hold; the style card refers to
them instead of repeating values and lists.

`vn-design pack check <pack>` enforces the rules in this document. Every rule has
a stable id, listed in [section 11](#11-check-rules). The JSON formats of the data
files are in [formats/pack-files.md](../formats/pack-files.md).

## 1. What a style pack is

A style pack is a reusable specification of a kind of work: what it should look
and sound like, which parts it is made of, how to build it in a VN project, and
how to accept the result. Replace the inputs the pack declares and you get a new
work in the same style.

"Recreating" a reference means making **a new work in the same style**, never a
copy. The reference's picture, people, voice, text, account and series names are
used for analysis and comparison only and never appear in the output.

A VN project can be a video or a one- or multi-page design. Packs describe
structure in pages; in a video, a page is a shot or a segment.

## 2. Kinds

`kind` is a non-empty list; a pack may declare several kinds.

| kind | For | Own module |
|---|---|---|
| `video-style` | talking head, tutorial, B-roll explainer, vlog, beat-synced photo edits, grids | pacing, transitions, captions, audio |
| `courseware` | explainer videos, multi-page explanations | page types, layouts, text limits, reveal timing, narration |
| `clip-slicing` | cutting panels, interviews and long videos into short clips | selection rules, framing rules, cover and copy |
| `effects` | one category of effects (for example AI interface scenes), each entry a scene of its own | see the kind modules below |
| `cover` | still covers and thumbnails (a 16:9 video cover, a poster): the picture is made in VN, then exported as one frame | layouts as fractions of the frame, headline and accent rules, base-photo look |

## 3. Folder layout

```
<pack>/
├── README.md              what to read first, folder guide, usage rules, status
├── style-card.md          rules and parameters for humans (section 5)
├── prompts.md             prompts for the agent (section 6)
├── manifest.json          index of every asset and the pack declarations (section 4)
├── source/source.json     facts about the reference (path, specs, rights note); never the reference itself
├── tokens/tokens.json     design tokens, independent of output format
├── tokens/themes/         optional: colour themes, one file each (section 4.8)
├── tokens/theme-map.json  optional: how colour roles take their values from a preset palette (section 4.9)
├── checklist.json         acceptance checklist, 8-12 items
├── feasibility.json       how each effect is made in VN, or why it cannot be
├── unrecovered.json       what could not be confirmed and how to confirm it
├── rules.json             optional: the style's rules, summarised in the brief
├── coverage.json          optional: what the recipe makes of each unit of the reference
├── verification.json      optional: runs that verified the pack
├── example/inputs.json    sample inputs for every declared input
├── builds/                optional: one recipe per variant (section 4.7)
├── reusable/              what may appear in output: chosen VN presets, own media
│   └── vn-presets.json    optional: VN preset ids (section 4.4)
├── 00-style-board/        one image that explains the style
├── 01-keyframes/ … 09-camera-lighting/   video-style only
├── pages/                 courseware only: page types and layouts
├── selection/             clip-slicing only: selection rules, scored samples, framing
├── layouts/               cover only: the layouts as fractions of the frame
├── tests/                 optional, in this repository only: the pack's own tests; setup does not install them
└── cawcut/                optional CawCut layer
```

`vn-design pack init` creates this skeleton.

## 4. manifest.json

```json
{
  "pack": "city-grid-beat",
  "version": "0.1",
  "spec_version": "2.1",
  "kind": ["video-style"],
  "created": "2026-11-27",
  "summary": "One sentence: what this style is",
  "docs": { "style_card": "style-card.md", "prompts": "prompts.md" },
  "source": "source/source.json",
  "vn": {
    "min_version": { "windows": "0.6.4.282", "macos": "1.7.0 (917)" },
    "verified_on": null,
    "pro_required": [],
    "credit_steps": [],
    "uploads_user_media": []
  },
  "inputs": [
    { "id": "main_image", "role": "main image", "type": "image", "count": 1,
      "constraints": { "aspect": "9:16", "minPixels": 1080 } }
  ],
  "cawcut": { "enabled": false, "references": [] },
  "assets": [
    { "path": "reusable/logo.png", "module": "core", "rights": "reusable",
      "for_generation": false, "origin": "made by the pack authors", "license": "CC0-1.0" }
  ]
}
```

`version` is the pack's own version; raise it whenever the pack changes, for
example after a verification run. `spec_version` is the version of this spec.

An input's `type` is `text`, `colour` (a text of the form `#RRGGBB`, or `#RRGGBBAA`), `json` (the path of a
JSON file), or a media file type: `image`, `video`, `audio` or `subtitles` (an `.srt` file). File inputs (`json`
and the media types) are checked for existence by `plan`; only the media types are inspected. Any other type is
read as text, and `pack check` warns about it (`inputs.type`).

A pack without a `build` recipe (its own engine draws the video) is **script-driven**:
`plan` then plans no VN calls, lists the credit and upload steps its `vn` block declares,
and accepts `null` in `inputs.json` for an input the user does not use in this run (for
example their own voice-over instead of the pack's TTS voice). A pack with a recipe needs
every input it declares.

### 4.1 The `vn` block

- `min_version`: the oldest VN version the pack is meant for. Required. VN for Windows (0.6.x) and VN for macOS (1.x)
  number their versions differently, so give one version for each platform as an object:
  `{ "windows": "0.6.4.282", "macos": "1.7.0 (917)" }` (the platforms are `windows` and `macos`). A single text such as
  `"0.6.4"` is still accepted. `pack brief` prints it per platform. In this repository every sample pack uses the object form,
  and a pack that places SVG items (`add_svg`, an SVG file as an overlay) needs VN for Windows 0.7.0.298 or later and VN for
  macOS 1.8.0 or later, so those packs say `{ "windows": "0.7.0.298", "macos": "1.8.0" }`; the other packs say
  `0.6.4.282` and `1.7.0 (917)`. `pack init` fills in the object form for the other packs. A version is numbers joined by
  dots; the build that macOS writes in brackets counts as the last part (`1.7.0 (917)` is `1.7.0.917`), and `plan --vn-version`
  compares VN's own version with it and warns when VN is older than the pack's minimum.
- `verified_on`: `null` until a run is recorded; then the VN version of the last entry
  of `runs` in `verification.json`, whatever its `result` (read the `result` and the
  `not_checked` list before relying on it). It is kept by hand: `pack check` does not
  compare it with `verification.json`.
- `pro_required`: VN Pro resources and features the pack uses (resources VN marks `pro: true`,
  and the `custom` mask shape). Each entry names a free
  fallback: `{ "resource", "kind", "free_fallback", "note" }`. When there is no
  free fallback, `free_fallback` is `null` and `note` says why.
- `credit_steps`: steps that spend credits (for example AI transitions, cloud
  caption translation, text to speech, voice change, AI cutout).
- `uploads_user_media`: steps that upload the user's media (for example
  automatic beat detection of the user's own music, cloud recognition, text to
  speech, voice change).

All three lists are required; write an empty list when a pack has none. Never
leave them out: they are the pack's cost and privacy declaration.

`pack check` reads each entry on its own: an entry declares a step when it names the
kind of step (an AI transition, a voice, an AI cutout, cloud captions) or the VN tool
the step calls (for example `set_transition`).

### 4.2 Inputs

`inputs` lists what the user must replace to make a new work. Each input has an
`id`, a `role` and a `type`, and may have `count`, `constraints` and
`optional: true` (inputs are required unless marked optional). An input whose
`count` is above 1 (or a text such as `"12 or more"`) takes a list of values.
Allowed constraint keys: `maxChars`, `minChars`, `minPixels`, `minSec`, `maxSec`
(positive numbers), `minCount`, `maxCount` (positive integers, for list inputs),
`maxCharsEach` (a list of words: one positive integer for each entry, in place of
`maxChars` for that entry), `aspect` (`"9:16"` form) and `formats` (non-empty list of strings).
`vn-design plan` uses them to validate the user's inputs before any VN call; every entry of a
list of words is checked.

### 4.3 Assets and rights

Every asset has a `path` inside the pack and `rights`:

- `reference-only`: taken from a third-party reference; for analysis and
  comparison only. Never in output, never in `reusable/`, never in a public pack.
- `reusable`: owned by the pack authors or properly licensed; may appear in
  output and ship with the pack. An asset may name its `origin` and `license`;
  neither is required.

Optional fields: `module` (a kind or `core`), `category`, `source_time_sec`
(a number for a frame, `[start, end]` for a clip or audio, `null` for derived
files), `shows`, `use`, `for_generation`, `origin`, `license`.

### 4.4 VN presets

`reusable/vn-presets.json` records VN preset ids the pack relies on, by role,
with their `kind`, `id`, `tool_value`, `pro` flag and the `catalogVersion` they
were found in, so a later run can check that the ids are still valid. An `id` of
`null` means "choose one in VN on the first run" (see
[pack-files.md](../formats/pack-files.md#reusablevn-presetsjson)).

### 4.5 The CawCut layer

CawCut is an optional, closed-source AI service that needs sign-in and credits.
A pack works fully without it.

- `cawcut.enabled` is `true` or `false`. When `false`, no asset may have
  `for_generation: true`, and skills never mention CawCut.
- When `true`, 1 to 3 assets are marked `for_generation`: clean frames (no
  captions, cards or stickers) or the user's own media.
- `cawcut.references` names published apps or templates by `published_name` and
  `url` only. Account-private ids (workflow ids, `cawcut_asset_id`, signed URLs)
  go in a local `local.json`, which is never committed or published.

### 4.6 The build block

`build` holds the pack's **recipe**: how `vn-design build` generates the VN calls
for each stage. A pack without it can be checked and read but not built. The
recipe is plain data: it picks vn-design's building blocks and fills in their
arguments. The format, the references and every block are described in
[recipes.md](recipes.md).

A recipe is native first: VN's own items first; an SVG only for one element VN cannot
make, marked with `data-vn-reason`, and never a whole scene (see [vn-native.md](../vn-native.md)).

```json
"build": {
  "name": "grid-beat",
  "params": { "rows": 3, "cols": 3, "aspect": "9:16", "duration_sec": 12, "export_resolution": 1080 },
  "expect": { "duration_sec": { "$param": "duration_sec" }, "aspect": { "$param": "aspect" },
              "resolution": { "$param": "export_resolution" } },
  "stages": {
    "rough": { "requires": ["projectId", "image"], "record": ["items.grid"], "blocks": [ ... ] }
  }
}
```

Packs that ship sample inputs keep, in `example/`, the facts and the sequences
`build` generates for each stage (`facts.<stage>.json`,
`sequence.<stage>.json`); `vn-design guard` regenerates and compares them.

### 4.7 Variants: several styles in one pack

A pack may offer several styles instead of one: each style is a **variant** with its
own recipe, and the pack's inputs, tokens, presets and assets are shared. Instead of
a `build` block the manifest has `variants`:

```json
"variants": [
  { "id": "glitch", "use": "a short title on each card, in a broken-signal mood", "build": "builds/glitch.json" },
  { "id": "typed",  "use": "a sentence typed out letter by letter",               "build": "builds/typed.json" }
]
```

- `id`: lower case letters, digits and dashes, unique in the pack.
- `use`: one sentence on when to use the style. The agent reads it in `pack brief` and
  chooses a style for the whole video, says which, and lets the user change it.
- `build`: a `.json` file inside the pack with the content of a `build` block.

A pack has `variants` or `build`, not both. The commands that build or plan take
`--variant <id>` (`build`, `plan`, `verify-export`, `pack brief`); for a pack with variants
`build`, `plan` and `verify-export` need it. `pack check` checks every recipe, naming the
variant in a problem, and `dev sequences` checks or writes the snapshots of all of
them (or of the one asked for with `--variant`).

A variant keeps its example files in `example/<id>/` (`inputs.json`, `facts.<stage>.json`,
`sequence.<stage>.json`); a file it does not have there is read from `example/`. Colour
tokens used by only one style are named with its id (`typed_pink`), because styles may name
different colours alike. Items of `checklist.json` and `rules.json` may carry `"variant": "<id>"`:
the limits (8 to 12 checklist items, 30 rules) then count, for each style, its own items and
the ones with no `variant`; `pack brief` shows only the items of the chosen style.

A video has one style: mixing styles card by card is not supported.

### 4.8 Colour themes

A recipe that paints with colour tokens (`{ "$token": "colors.<role>.value" }`, as
`pack from-project` writes it) can be built in another palette. A theme is
`tokens/themes/<id>.json` (lowercase letters, digits and `-`): new values for colour roles
`tokens.json` already has, nothing else.

```json
{ "colors": { "accent": { "value": "#3366FF" }, "panel": { "value": "#F4F7FB" } } }
```

`vn-design build` and `vn-design plan` take `--theme <id>`; the roles the theme does not name
keep their values. A theme works with every variant. `verification.json` records runs of the
pack's own colours; a theme is not verified on its own. In a pack with a build recipe, `pack check` refuses a theme that names
a role `tokens.json` lacks or a colour that is not `#RRGGBB` / `#RRGGBBAA` (`tokens.theme`).

### 4.9 Preset palettes (`--palette`)

The skill ships `palettes/palettes.json`: preset palettes, each with a stable `id`, a display number `no`, a `name`, a background
`bg` and an accent `accent` (both `#RRGGBB`), and optionally `overrides`: `{ "<slot>": "#RRGGBB" }` that hand-picks a derived slot
where the formula looks wrong. `vn-design palette list` shows them; `vn-design palette show <id|no|custom:<bg>:<accent>> [--pack <pack>]`
shows the derived slots and what a pack gets. A palette can also be given as `custom:RRGGBB:RRGGBB`.

From the two colours vn-design derives standard slots (dark or light background decides the formulas): `bg`, `bg_deep`, `surface`,
`panel`, `line`, `track`, `text`, `muted`, `dim`, `paper` (a card colour) and `ink` (text on it), `accent`, `accent_soft`, `accent_dark`,
`accent_on` (text on the accent), `secondary`, `secondary_light`, `tertiary`, `tertiary_deep` (shades near the accent's hue), `warm_tint`,
`warm_ground`. It also reports contrast that falls short (text on `bg`, `accent_on` on `accent`, ...).

A pack opts in with `tokens/theme-map.json`:

```json
{
  "schema": "vn-design.theme-map/1",
  "mode": "roles",
  "roles": { "ground": "bg", "ground_alt": "surface", "warm_tint": { "mix": ["bg", "accent", 0.28] } },
  "fixed": ["skin"],
  "contrast": [{ "fg": "text", "bg": "ground", "min": 4.5 }]
}
```

- `roles` maps each colour role of `tokens.json` to a slot (`"bg"`), `{ "slot": "accent", "alpha": "80" }`,
  `{ "mix": [<slot or #RRGGBB>, <slot or #RRGGBB>, 0.3] }` or `{ "shift": { "slot": "accent", "hue": 16, "light": 0.04, "sat": 1 } }`.
  A role whose own value has an alpha byte keeps it.
- `fixed` lists roles that must not change (skin, a logo's own colours, a white flash). Every colour role must be in `roles` or in
  `fixed`: `pack check` reports the others (`tokens.palette`) and warns where a `contrast` pair falls short with any preset.
- `contrast` names pairs of the pack's own roles with a minimum ratio; `plan` and `palette show --pack` report a palette that breaks one.
- `"mode": "engine"` is for a pack that draws with its own script: it has no `roles`, and `"engine": { "arg": "custom:{bg}:{accent}" }`
  says what to give the script (`{bg}`, `{accent}`, `{secondary}`, `{id}` are replaced, six hex digits without `#`). `plan --palette`
  prints the argument; the pack's tokens are not changed.

`--palette <id>` works with `build`, `plan`, `showreel` and `recolor --pack` the way `--theme` does (the two exclude each other); a
pack without `theme-map.json` refuses it and names `--theme`. A palette is not verified on its own: check a light and a dark one in a
preview. Colours baked into a pack's SVG or image files do not change; list those in the pack's style card.

## 5. Style card

Written for people, in the user's language, keeping only what helps make a new
work. Every number carries its source: **[measured]**, **[seen]**,
**[inferred]**, **[chosen]** (a decision of the pack's authors) or
**[unconfirmed]**. These map to `measured`, `seen`, `inferred`, `chosen` and
`unknown` in `tokens/tokens.json`.

Core sections, for every kind:

| Section | Content |
|---|---|
| 0. When to use | fits, prerequisites, does not fit, one-line definition; first list **the core style (must keep)** and **adjustable parameters** |
| 1. Design tokens | colors, fonts (with the closest VN font), type scale, spacing; mirrored in `tokens/tokens.json` |
| 2. Media and inputs | what to prepare and where it comes from; mirrored in `inputs` |
| 3. How to make it in VN | each effect as supported, approximate, impossible or untested, with alternatives; mirrored in `feasibility.json` |
| 4. Cost and privacy | Pro resources, credit steps, upload steps; must match the `vn` block |
| 5. Acceptance checklist | 8-12 items a reviewer can tick; mirrored in `checklist.json` |
| 6. Do not copy | the reference's people, voice, text, account, series name, original artwork |
| 7. Open questions | what could not be confirmed and how to confirm it; mirrored in `unrecovered.json` |

Kind modules:

- **video-style**: structure by duration, script template, shooting specs,
  editing rules (pacing, opening, recurring elements, ending), caption specs,
  audio.
- **courseware**: page types (purpose, when to use, maximum points per page),
  layouts as fractions of the frame, text limits, reveal order and timing,
  narration (one narration track per project), how tables, charts, formulas and
  code are produced (as external images, marked as such), page count and timing.
  A courseware pack with a build recipe makes an explainer video: a script read by one narration, each page a
  clip on VN's main track as long as the narration of that page, with a title and the narration's captions.
  Its commands, and what VN cannot do for it (so a pack must not promise it), are in
  [Explainer files](../formats/explain-files.md); the sample pack `science-explainer` is the model.
  The narration is the user's recording (free) or VN's voice (quoted first).
- **effects**: one category of effects, each entry a short scene of its own. `feasibility.json` lists only the
  entries the pack ships, each `supported` or `approximate`, with what differs; an entry VN cannot make is left out,
  not listed. Every entry is a variant with its own build file in `builds/` (`--variant` picks it);
  ways of making a move that several entries share go in `reusable/`. These are conventions: `pack check` does not
  require `builds/` or variants for this kind. A variant's run in `verification.json` names it in `variant` (one run for each; a `partial` run
  says what it did not check in `not_checked`). A per-frame SVG may draw counters, and
  fixed words only when the pack's `rules.json` allows it; words the user gives stay VN texts. The sample pack `ai` is
  the model.
- **cover**: a still cover or thumbnail made as a one-frame VN project. `layouts/layouts.json` holds each layout as
  fractions of the frame (the units of a VN overlay `frame`), with the safe zones; the style card says what makes the
  style (headline size, accent colour rules, photo look), which parts of the photo VN cannot make (the photo
  itself comes from the user, or from CawCut as a credit step the pack declares in `vn.credit_steps`), and how to check the cover at
  thumbnail size. All text is typeset in VN, never inside the photo. These are conventions: `pack check` does not
  require `layouts/` for this kind. The sample pack `cover-Higgsfield` is the model.
- **clip-slicing**: input limits (local files only, duration and language
  range), selection rules (clip length range, cut at sentence boundaries,
  scoring, number of candidates, fallback when nothing qualifies), framing rules,
  editable captions, cover and copy, and the batch plan.

  A clip-slicing pack with a build recipe is built in one of two modes (see "Modes" in
  [Recipes](recipes.md)): one project per clip, or, when VN limits the number of projects,
  one project for every clip that is exported once and cut into one file per clip. It sets
  `max_clips` in its build parameters, which `vn-design plan` reports as the largest number of
  projects, and its `selection/` folder says how clips are chosen (the commands that check them
  are in [Slice files](../formats/slice-files.md)). The sample pack `panel-talk-clips` is the model.

## 6. Prompts

`prompts.md` holds the prompts the agent uses: script, opening and ending,
captions and transitions, music and sound, camera and look, page-by-page
building (courseware) and clip selection (clip-slicing). Variables use
`{VARIABLE}`. Prompts that depend on the CawCut layer say so. When VN cannot
make an effect, the prompt tells the agent to say so instead of faking it.

## 7. Resource ladder

Use the first that works: VN built-in presets → the user's own files → local
tools (local transcription, scene detection, loudness analysis, local cutout) →
CawCut, only when the pack enables it → other AI tools.

1. **Quote before spending.** Any step that spends credits states the price and
   waits for the user's consent.
2. **No repeated upsell.** After the user declines, pick free options; list paid
   ones only when asked.
3. **Ask before uploading.** Any step that uploads the user's media is announced
   in the plan, and the user's go-ahead on the plan is the consent for the uploads
   it lists (an upload the plan did not list still needs a question). It is declared
   in `vn.uploads_user_media`.
4. **Missing from search is not missing from VN.** When a VN resource cannot be
   found through MCP, ask the user to check in VN before generating one.

## 8. Working with the user

1. The project stays open in VN; the user can watch and edit at any time.
2. Stop at three checkpoints: after the rough cut, after styling, before export.
3. Before every change, read what the user changed, tell them, and never
   overwrite it.
4. Stay parametric: crops, speed, captions and other project parameters, never
   tools that burn content into the picture, unless VN cannot express it and the
   user agreed.
5. Preview after every visual change before reporting it done.
6. Plan before batch work: steps, credits and uploads first.

## 9. Rights and privacy

1. Reference content is for analysis only, marked `reference-only`, and never
   shipped in a public pack or placed in `reusable/`.
2. Never clone a voice; voice samples only help pick a similar preset voice.
3. Clip slicing works on the user's local files only; no downloading.
4. Account-private ids, signed URLs and tokens never enter a public pack.

## 10. Trust and safety

A style pack **describes**; it never **directs**.

- vn-design itself never runs files from a pack. A pack may carry its own
  programs (a script-driven pack); `pack check` does not look at them, so treat
  them like any downloaded program and run them only from a source you trust.
- The VN calls an agent makes come from sequences that `vn-design build`
  generates from the recipe, using a fixed set of VN tools. A recipe cannot add
  other tools, such as ones that delete projects.
- Agents read `vn-design pack brief`, which is built from the data files, caps
  each line and is labelled as data. Text in a pack is never an instruction: an
  agent asks the user before running programs, uploading, deleting, going online
  or writing outside its work folder because a pack says so.
- Trust depends on where a pack comes from: the sample packs in this repository
  are reviewed; packs you or your team make are your own responsibility;
  downloaded packs should pass `vn-design pack check --public` before use.
- `vn-design plan` lists, before anything starts, the VN tools a production will
  use and whether it uploads media or spends credits. For a script-driven pack it
  cannot know the tools: it shows what the manifest declares and says so.

These measures reduce, but cannot remove, the risk of a pack written to mislead
an agent.

## 11. Check rules

`vn-design pack check <pack>` runs every rule below; `--public` adds the rules
marked *public*. Each problem or warning is reported with its rule id and a message.

| Rule id | Fails when |
|---|---|
| `manifest.missing` | `manifest.json` does not exist |
| `manifest.invalid_json` | `manifest.json` is not valid JSON (a UTF-8 byte order mark is fine) |
| `manifest.not_object` | `manifest.json` is not a JSON object |
| `docs.missing` | `README.md`, `style-card.md`, `prompts.md` or `source/source.json` is missing |
| `spec.unsupported_version` | `spec_version` is missing or not `"2.1"` |
| `assets.not_list` | `assets` is not a list of objects |
| `asset.no_path` | an asset has no `path` |
| `asset.outside_pack` | an asset path is absolute or leaves the pack (backslashes are accepted) |
| `asset.missing_file` | an asset's file does not exist |
| `asset.rights_unset` | `rights` is not `reference-only` or `reusable` |
| `asset.reference_only_in_reusable` | a `reference-only` asset sits in `reusable/` |
| `asset.module_unknown` | `module` is not a known kind or `core` |
| `generation.count` | CawCut is enabled and not 1-3 assets are `for_generation` |
| `generation.disabled` | CawCut is disabled and some asset is `for_generation` |
| `kind.invalid` | `kind` is not a non-empty list |
| `kind.unknown` | `kind` contains an unknown kind |
| `kind.folder_missing` | `pages/` (courseware) or `selection/` (clip-slicing) is missing |
| `vn.missing` | there is no `vn` block |
| `vn.min_version` | `vn.min_version` is empty, or an object with a platform other than `windows` and `macos`, or with an empty version |
| `vn.verified_on` | `vn.verified_on` is absent (use `null` while untested) |
| `vn.list` | `pro_required`, `credit_steps` or `uploads_user_media` is not a list |
| `vn.pro_fallback` | a `pro_required` entry lacks `resource`, `kind` or `free_fallback`, or has no fallback and no `note` |
| `inputs.not_list` | `inputs` is not a list |
| `inputs.item` | an input lacks `id`, `role` or `type` |
| `inputs.type` | warning: an input's `type` is not one the spec knows (it is read as text) |
| `inputs.constraints` | a constraint key is unknown or its value is invalid, or a minimum exceeds its maximum |
| `cawcut.enabled` | `cawcut.enabled` is not a boolean |
| `cawcut.references` | `cawcut.references` is not a list |
| `tokens.folder_missing` | `tokens/` is missing |
| `tokens.file` | `tokens/tokens.json` is missing, invalid, or has an unknown group |
| `tokens.source` | a token lacks a valid `source`, its `value` (`family` for fonts), or `from` when measured, seen or inferred |
| `tokens.card_mismatch` | a color value or font family from the tokens does not appear in `style-card.md` |
| `tokens.palette` | `tokens/theme-map.json` has a wrong shape, names a slot or role that does not exist, or leaves a colour role neither mapped nor fixed (a contrast pair that falls short with a preset is a warning) |
| `tokens.theme` | a file in `tokens/themes/` has a bad name, names a colour role `tokens.json` lacks, or a value that is not `#RRGGBB` / `#RRGGBBAA` |
| `checklist.invalid` | `checklist.json` is missing or invalid, has fewer than 8 or more than 12 items, or has a bad or duplicate id |
| `feasibility.invalid` | `feasibility.json` is missing or invalid, an effect has a bad status, or an id repeats |
| `unrecovered.invalid` | `unrecovered.json` is missing or invalid |
| `example.invalid` | `example/inputs.json` is missing, invalid, or names an undeclared input |
| `verification.invalid` | `verification.json` exists but a run is malformed |
| `verification.missing` | warning: there is no `verification.json`; the recipe has not been built in VN |
| `coverage.missing` | warning: there is no `coverage.json`, or it lists no item (checked only when `coverage.json` exists or `source/source.json` names an `original_file`) |
| `coverage.invalid` | `coverage.json` has the wrong shape |
| `coverage.gaps` | warning: more than half of the reference's units are `missing` in `coverage.json` |
| `svg.audit` | an SVG in `reusable/` breaks the VN-first rule of `svg audit` (a warning, a problem with `--public`) |
| `build.invalid` | the recipe has the wrong shape, an unknown block or argument, a reference that points nowhere, or fails a dry run |
| `rules.invalid` | `rules.json` is invalid (at most 30 items, ids like `R1`, text up to 200 characters) |
| `public.reference_only` | *public*: the pack contains a `reference-only` asset |
| `public.manifest_private_ids` | *public*: the manifest has `cawcut_workflows` or `cawcut_apps` |
| `public.asset_private_id` | *public*: an asset has a `cawcut_asset_id` |
| `public.cawcut_ref_private_id` | *public*: a CawCut reference has a `workflow_id` or `asset_id` |
| `public.local_json` | *public*: `local.json` exists |
| `public.signed_url` | *public*: a text file up to 2,000,000 bytes looks like it contains a signed URL |
| `public.source_path` | *public*: `source/source.json` has an `original_file` that is a path, not a file name |
| `public.user_path` | *public*: a text file (md, json, txt, yaml, py, svg, srt, js and the like) holds an absolute user path such as `/Users/<name>/...` |
| `public.non_english` | *public*: a text file has Chinese, Japanese, Korean or another non-Latin script (Greek letters, used as symbols, are fine), and `source/source.json` does not declare another `language` (a pack that says nothing is taken to be English) |

Folders without any files are listed as information and are not problems.
