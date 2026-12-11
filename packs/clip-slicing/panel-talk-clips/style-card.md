# Style card: panel-talk-clips

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
This pack was designed by its authors, not copied from a reference, so its values
are design decisions marked [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules
(`rules.json`), how VN makes each effect (`feasibility.json`), acceptance
(`checklist.json`) and open questions (`unrecovered.json`). This card explains
the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a panel, interview, talk or lecture of a few minutes to a few hours, with one
  main picture (a stage, a table, a camera on the speaker) and a transcript with times.
- **Needs:** one long video, its transcript as an SRT file (the agent can make one with VN's
  `transcribe_media`), and a few minutes to look at the candidates.
- **Does not fit:** a video that is already short, footage that changes scene every few
  seconds (use a highlight reel), or a talk with no usable sound.
- **In one line:** whole-sentence clips of 20 to 60 seconds, cropped to 9:16, captioned and
  titled, one editable VN project each.

**Core style (must keep)**

The rules are in `rules.json` (R1 to R6). In short: cut at sentence boundaries only, keep each
clip to one point that stands alone, and keep everything editable in VN. A clip that ends in the
middle of a sentence is a defect even when the picture looks fine.

**Adjustable**

- Length range, the largest number of clips, the crop centre and height.
- Title size, position and time on screen; caption size and position.

## 1. Design tokens

See `tokens/tokens.json`. The title is the accent #FFD400, a warm yellow that stays readable on
most backgrounds; the captions are white (#FFFFFF) with a black (#000000) outline so they read on
any picture; the title font Montserrat is a plain geometric face (the closest VN font is chosen
once in `reusable/vn-presets.json`, `title_font`). [chosen]

## 2. Media and inputs

- `source_video`: the long video. VN copies the whole file into every project, so keep the disk
  space of the clips in mind (about the size of the video times the number of clips).
- `transcript`: an SRT file for that video. Cue times must be the video's own times.
- `clip_captions`: made for you by `vn-design slice captions --transcript <srt> --out <file>` with
  `--start` and `--end` (one file per clip), or with `--selection selection.json` (all clips joined
  into one file, for single-project mode).

## 3. How to make it in VN

See `feasibility.json`. A clip is the long video added to a new project with a start and an end
and a crop (`add_clips`), its captions are imported (`import_srt`, never typed in as texts), and
the title is one text over the first seconds. When VN limits the number of projects, build with
`--mode single-project`: every clip goes into one project, which is exported once and cut into one
file per clip with `trim_media`.

## 4. Cost and privacy

- Pro resources: none. Credit steps in the recipe: none.
- Outside the recipe: transcribing with the cloud engine spends credits and uploads the audio;
  the local engines are free. The agent asks before either.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing is copied: the pack has no reference, and its example transcript is invented. The long
video is the user's own.

## 7. Open questions

See `unrecovered.json`: the crop for a panel of several people, the title font, and how many
projects a free VN account allows.
