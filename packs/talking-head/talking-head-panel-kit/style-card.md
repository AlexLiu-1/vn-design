# Style card: Talking Head Panel Kit

## 0. When to use

Fits: a 9:16 talking-head video that explains a list of things (tips, tools, skills, steps) and shows one visual per point on top. Prerequisites: one talking-head clip of at least 12 seconds, four short clips for the cards, four short phrases.
Does not fit: wide 16:9 videos, videos with no speaker, or more than six cards in a row.

**Core style (must keep)**
- Top 46.6% of the frame is a pale panel, `#F5F3EF`, with faint grid lines `#E6E2DA` and a feathered bottom edge. [chosen]
- A white `#FFFFFF` rounded card with a soft shadow holds the card clips. [chosen]
- The speaker is cut out and sits in the lower half, scale 1.1, centre y 0.74. [chosen]
- Bold white captions under the face at y 0.88. [chosen]

**Adjustable parameters**: `scene_count`, `scene_sec`, `person_y`, `panel_height`, `sfx_volume`, `export_resolution`; the colour themes in `tokens/themes/`.

## 1. Design tokens

| Token | Value | Use |
|---|---|---|
| panel | `#F5F3EF` | panel colour block |
| grid_line | `#E6E2DA` | grid lines in `reusable/panel_grid.svg` |
| text | `#1A1A1A` | phrase under the panel |
| caption | `#FFFFFF` | caption words |
| keyword | `#FFE45E` | one emphasised caption word at a time |
| accent | `#2B50E5` | italic keyword in a phrase |
| card | `#FFFFFF` | white card |

Fonts: captions Inter-Bold 34; phrases Inter-Regular 27; accent words Inter-Italic 27. All are VN fonts or common system fonts. Sizes are VN's font-size box values. [chosen]

## 2. Media and inputs

- `talker`: speaker video, 9:16, at least 12 s, plain background.
- `panel_media`: exactly four clips, each at least 3 s.
- `panel_phrases`: exactly four phrases, 28 characters each at most.
- `captions` (optional): an SRT file with one word per cue.
- `narration` (optional): an audio recording; without it the video has only the pop sounds.

## 3. How to make it in VN

See `feasibility.json`. Cut-out, mask feather, rounded masks, keyframes and sound effects are VN's own tools. The grid and the card shadow are the only SVG parts. A mixed-style phrase (plain plus italic word) is impossible in one text; use two texts.

## 4. Cost and privacy

No Pro resources, no credit steps and no uploads. The cutout and the whisper captions run on the Mac or PC. The sound effect `Cues/1758038400-Satisfying Cute Pop SFX` is part of VN's own library.

## 5. Acceptance checklist

See `checklist.json` (C1 to C10).

## 6. Do not copy

Do not copy any person, voice, wording, handle or artwork from other videos. The pack ships only its own grid, card and settings.

## 7. Open questions

See `unrecovered.json`.

## Video-style module

**Structure.** Four scenes of three seconds. Each scene: one card clip, one phrase, one pop sound, a continuous speaker below.
**Pacing.** Scene borders are hard cuts of the card clip; the white card stays. The first scene fades the card in over 0.17 s.
**Captions.** One word at a time, bold, white, shadow `#000000AA` blur 40, y 0.88, centred. Emphasised words may use `#FFE45E`.
**Audio.** The speaker and the four card clips are muted (a silent clip answers `no_audio` from VN: skip it and go on). Captions are optional: without an SRT the rough stage adds no caption items and the style stage skips the caption text edit. Narration at volume 0.85, pop sounds at 0.15.
