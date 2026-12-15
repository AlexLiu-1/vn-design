# Analysis files

The `analyze` commands measure a reference video and turn the numbers into a draft
of a style pack. The measuring itself is done by the agent with VN's tools
(`inspect_media`, `extract_frame`, `detect_scenes`, `analyze_audio`) and with
`vn-design analyze colors`, `analyze video` and `analyze range`. These are the files that carry the
results between steps.

## `compare` output

```json
{
  "ok": false,
  "pairs": [
    {
      "index": 0,
      "brightness": { "reference": 0.54, "output": 0.51, "ok": true },
      "detail": { "reference": 0.14, "output": 0.02, "ok": false },
      "accent": { "reference": 0.12, "output": 0.1, "ok": true },
      "regionHeight": null
    }
  ]
}
```

Brightness is the mean luma of the picture (0 to 1), detail the mean gradient of its
256x256 gray copy, accent the share of pixels within a small distance of the accent
color, region height the share of rows of the region that hold something other than
its top left color. Each check is true when the output is within a relative tolerance
of the reference (defaults: brightness 0.1, detail 0.35, accent 0.35, region height 0.1); there is no combined score. The
exit code is 1 when any check is false.

## `measurements.json`

```json
{
  "format": "vn-design.measurements/1",
  "source": { "file": "reference.mp4", "durationSec": 8, "width": 720, "height": 1280, "fps": 30 },
  "tokens": [
    { "path": "colors.accent", "value": "#EE5C12", "source": "measured", "from": "frame at 0.3 s, pixel sample" },
    { "path": "fonts.title", "value": "Inter", "source": "inferred", "from": "looks like a geometric sans" },
    { "path": "type_scale.title", "value": 0.0375, "source": "measured", "from": "line pitch of the two title lines" },
    { "path": "aspect", "value": "9:16", "source": "measured", "from": "video stream, 720x1280" }
  ],
  "unknown": [
    { "question": "Which exact typeface does the title use?", "howToConfirm": "Ask the creator." }
  ]
}
```

- `source.file` is a file name, never a path: the pack must not point at the
  reference.
- `tokens[].path` is a group (`colors`, `fonts`, `type_scale`, `spacing`) and a name,
  like `colors.accent`; `aspect` stands alone. A font's `value` becomes its `family`.
- `tokens[].source` is how sure the value is: `measured` (a tool read it),
  `seen` (looked at, not measured), `inferred`, or `chosen` (the author decided).
  What cannot be confirmed goes into `unknown` and does not become a token.
- `tokens[].from` says where the value comes from and never holds a file path.

`vn-design analyze draft <pack> --measurements measurements.json` writes
`tokens/tokens.json`, `unrecovered.json`, `source/source.json` (the file name only,
with a "reference only" rights note) and, when there is none, a skeleton of
`style-card.md` that lists every token so that the card and the tokens agree. A file
that already has content is kept and reported; `--force` replaces it.

## Narration timing

`vn-design analyze timing` says when each sentence of a voice-over starts and ends, and where its
comma pauses are, so that pictures, texts and subtitles can be placed on the words.

```sh
vn-design analyze timing --narration story.json --silences silences.json \
  --chunks captions.json [--vo-end 35.87] [--out timing.json]
```

- `--narration`: a list of sentences, or a storyboard with a `narration` list.
- `--silences`: the `silence` list of `analyze_audio` on an audio-only export (threshold -38 dB,
  minimum 0.2 s), as `{ "silence": [...] }` or just the list of `{ startSec, endSec }` (pairs
  `[start, end]` work too). `analyze_audio` lists at most the 100 longest silences (`silenceCount` says how
  many there are): in a long voice-over the shortest ones, the commas and the seams, can be missing, and then
  more boundaries are estimated.
- `--chunks`: the voiced captions of the project: the result of `get_project view=captions` (only the voiced
  captions are used), or a list of `{ text, startSec, endSec }` (`start` and `end` work too). `get_project` answers
  with text unless the call asks for the structured result (`_meta` `com.frontrow.vn/structuredContent`): without
  it, write the list from the text yourself. It lists at most 50 captions per call (`limit` up to 100, then
  `nextOffset`): join the pages, or the chunks cover only some of the sentences and are left out.
- `--vo-end`: where the voice stops. Left out, it is the start of the silence that runs past the last chunk,
  else the end of the last chunk; without chunks it has to be given.

VN voices a long text in chunks, and a chunk ends where a sentence ends. With `--chunks` those ends are exact
sentence boundaries and only the boundaries inside a chunk are guessed, from the silences inside it. Without
them every boundary is guessed from the silences alone, and a comma pause longer than the seam between two
chunks can be taken for a sentence boundary: every sentence after it is then early or late, by about
2 s in the check of this command. Chunks that do not fit the narration (other text, missing sentences, times that
run backwards or past the end of the voice, or that leave a sentence with no length) are left out and the
reason is in `warnings`; a chunk that ends in the middle of a sentence is joined to the next one. Text is
compared by letters and digits only, so changed punctuation or spaces do not matter.

The result (`timing`): `voEnd`, `sentences` (`text`, `startSec`, `endSec`, `pauses`), `unmatched` (a boundary or
a comma no silence matched, so it was estimated), `warnings` and `chunksUsed`. With `--out` the command also
writes the file a pack engine reads (`method`, `vo_end`, `sentences` with `start` and `end`, `unmatched`), which is
the shape the `engine.build --timing` of a pack that draws its pictures with a script expects.

## `analyze video`: `analysis.md` and `analysis.json`

`vn-design analyze video <file> --out <folder> [--width <px>] [--max-sec <s>] [--start <s> --end <s>]` reads every frame of a video
at a small size (`--width`, default 96 pixels) and writes two files. It needs ffmpeg and prints only a summary. It holds the frames in memory,
so a video longer than about two minutes at 30 fps needs `--start` and `--end` for a part (times in the output are always times in the whole file).

- `analysis.md` is the file to read first, about 1 to 2 thousand tokens at most: one line per boundary (the first 60;
  the rest are in the JSON), what it is, and what VN can do about it; a table of the section files with the size of each in tokens (open only the stretch you build); then up to six places to look at, each with the
  `analyze range` command that shows it frame by frame (the boundaries whose `confidence` is `low`).
- `corrections.json` in the same folder is what the user said about a boundary, kept between looks: `[{ "at": 1.33, "kind": "cut" }, { "at": 4.4, "kind": "wipe", "direction": "left", "note": "the user's words" }, { "at": 2.1, "kind": "none" }]`.
  `at` is a time in seconds (the boundary within 0.2 s of it is meant), `kind` is any `kind` below or `none` (it was something moving inside a picture: the boundary is removed); where
  the frames found nothing a cut is added. The file is only written when the user corrects a reading, in their words; `analyze video` reads it every time it writes to the folder, marks the boundary
  `corrected` with `source` `user` and `confidence` `high`, and leaves the file as it is.
- `analysis.json` is for programs: `{ file, durationSec, fps, width, height, analysedWidth, layout, audio, timing, boundaries, innerChanges, sections }`. Each boundary has
  `kind`, `startFrame`, `endFrame`, `startSec`, `endSec`, `durationSec`, `strength` (0 to 1, how different the pictures on
  the two sides are) and `vn`. A transition also has `fit` (0 to 1, how well the reading explains the frames in between),
  and where they apply `direction`, `mode` and `via`. A wipe no preset covers also has `shape` (see below).
  Every boundary also has `confidence` (`high` for a boundary the user corrected; `low` when nothing read it, it is a `mask` candidate, `fit` is under 0.6 or something kept changing after it) and
  `source` (`measured` from the frames, `inferred` from descriptions: to be checked by looking, or `user`). A boundary also has `note` when something kept changing after a cut,
  and `vnMatches`: up to three of VN's own transitions whose measured look is nearest, `{ type, distance }`, the best first.
  `innerChanges` lists `{ startSec, share }` for the small changes that came one after another (pieces appearing inside a picture) and so are not boundaries; a lone small change stays a boundary.

`kind` is one of:

| kind | meaning |
|---|---|
| `cut` | the picture changes between two frames; `startSec` is the first frame of the new picture |
| `fade` | through a flat black or white frame; `via` says which |
| `dissolve` | cross-fade: every frame in between is a blend |
| `wipe` | the new picture replaces the old one region by region; `direction` is `left`, `right`, `up`, `down` (where the edge travels to), `center_out` (a disc opens), `edges_in` (a disc closes) or `diagonal` |
| `slide` | the pictures move; `mode` is `push` (both together), `cover` (the new one over the old) or `reveal` (the old one away from the new); `direction` is where they move to |
| `flash` | a burst of light: the in-between frames climb to near white well above both pictures, with the picture still showing through, and fall back (`via` is `white`) |
| `zoom` | the old picture grows about the centre (`direction` `zoom_in`) or the new one settles from a larger size (`zoom_out`); a quick push-in into the next scene is read this way |
| `spin` | the in-between frames are the old or the new picture turned about the centre, more each frame the same way; `turn` is the largest angle in degrees (positive clockwise) and `grows` tells whether the picture also gets larger |
| `whip` | the frames are smeared along one direction (the detail along it collapses, across it stays) while the picture travels fast; `from` names the edge or corner the new picture comes in from |
| `glitch` | rows of the frames are shifted sideways by different amounts: scan lines and streaks |
| `blur` | the in-between frames lose most of their detail although they are not flat |
| `mask` | nothing above read it, but it meets the guide's description of one of VN's masks; `presets` lists up to three candidates `{ type, score }`, the best first |
| `uncertain` | the frames were not read with confidence: look at them, do not guess |

A change that was not read, and a wipe whose shape no preset covers, is also held against the descriptions VN's guide gives of its other transitions: where the new picture starts, which way it spreads (one
straight front or out from a point), how ragged and how soft the front is, whether it goes through black or a glow, whether the frames are made of coarse blocks. These are measured without regard to what the
pictures show (the turn time of each cell of an 8 by 12 grid is fitted by a plane and by a distance from the first cells). The matches are written from the descriptions and not calibrated against VN's own output, so they are
candidates to preview against the reference, never a reading; presets of one family (the two inks, the three lines, the three squares) come out close together. `vn` is then `{ support: "candidates", types, ... }` for a
`mask`, and a wipe's `vn.candidates` lists them next to the cover SVG. `spin` and `spin-reverse` (a swing about the bottom centre) cannot be told from the frames and are not offered.

`spin`, `whip`, `glitch` and `blur` are only read between pictures that differ clearly (a mean of 20 grey levels): a small change is something moving inside one shot.

`analysis.json` also has `sections`: the stretches between boundaries (a stretch starts where the last transition ended, or at the cut, and
is at least 0.3 s). Each has `index`, `startSec`, `endSec`, `keyFrames` (seconds of the frames from which the rest of the motion could be
filled in: where each move starts, settles and turns), `layer` (places that keep changing through the stretch: a drifting gradient, a particle
field; or null) and `events`. `sections/<n>.md` holds the same as a small table, at most 20 events, the biggest and longest first. An event is
`{ t0, t1, box, area, kind, easing, sweep?, slide?, scale?, colour? }` (the table also has a `VN` column: the closest `set_animation` preset, or `set_keyframes`): `box` is x, y, width, height as shares of the picture; `kind` is `appear`,
`disappear` or `change`; `easing` is where in its life the change is done (`ease_out` early, `ease_in` late, `linear` evenly, `ease_in_out`, or
`instant`); `sweep` means a front crossed the place leaving it changed (drawn, grown or typed along that direction), `slide` that something travelled
through it. Elements that overlap in place and time merge into one event: look at the key frames with `analyze range`, and follow one colour with
`--follow`.

Each section also has `camera`, or null: what the camera does through the section, measured as one global move (scale about the centre and a shift) between pictures a fifth of a second
apart, chained into a path. `{ kind, moves?, scale, dx, dy, shake, fit, points }`: `kind` is `zoom_in`, `zoom_out`, `pan` (`moves` is the way the content travels), `zoom_pan` or `shake`; `scale` is the net scale
(above 1 the picture grew), `dx` and `dy` the net shift as shares of the width and height, `shake` the size of the fast jitter, `fit` the share of steps one global move explained (below 0.6
the stretch is things moving on their own, and there is no camera entry), and `points` the path at up to eight times, to copy into scale, x and y keyframes. Rotation is not measured.

Each section also has `sequences`: runs of three or more like events that start at a steady interval, `{ n, kind, firstAt, interval, each }` (a stagger: give each item its own start, `interval` apart), and `statics`: blocks `{ box, colour }` that
do not change through the section although they are not its main colour (a rule, a bar, a card, a logo): add them once for the whole section.

Each section also has `tones`: changes of tone where no edge moves, which the events above cannot see (they need a change of more than 12 grey levels): a faint
ghost fading in or out, a glow that grows, a flicker. A tone is `{ t0, t1, box, kind, from, to, curve }`; `kind` is `brighten` or `darken` (a smooth
rise or fall; the brightness 0 to 255 of the part at up to eight frames is in `curve`) or `flicker` (up and down at least three times). It is read from the
brightness of each 8-pixel cell frame by frame, so a faint fade is a number and not a guess from a picture. Map a fade to opacity keyframes taken from `curve`
(opacity is about the change in brightness divided by the difference between the element and the background); `sections/<n>.md` lists them under the events.

Each section also has `shapes` and `thinLines`, read from one picture of 540 px at the middle of the stretch (at the small size a line of two pixels is gone). `shapes` are the solid blocks of colour
that cover over 1.5% of the picture, apart from the colour that fills most of it: `{ shape, box, colour, area, cut }` with `shape` one of `rectangle`, `ellipse`, `triangle`, `diamond` or `irregular` (a template of the
shape covers at least 86% of the block's box, including half shapes for a block that runs off the picture, which `cut` lists by side: a half ellipse on the top edge is an ellipse centred outside the picture). `thinLines` are
`{ direction, at, widthPx }`: dark lines of at most four pixels that run along most of the picture, `at` their places as shares across (vertical) or down (horizontal). Draw a `rectangle` as a colour block, an
`ellipse` as a circle sticker stretched to its box, a `triangle` or `diamond` as a triangle sticker or a rotated block; the lines as thin blocks.

A run of frames longer than `--max-sec` (default 2.5 s) is a busy stretch where everything moves, not a boundary, and is
left out. A very quick circle that is over in two or three frames can still be read as a cut.

`vn` says what VN offers: `{ support: "none" }` for a cut; `{ support: "supported", tool: "set_transition", type }`
with VN's own name, the `tool_value` of VN's transition catalog (VN names a wipe, push, slide or whip (`shake-<side>`) after the edge it comes in from, the opposite of the way the picture travels). Kinds read
and the VN transition they map to: `flash` `fade-white`; `zoom` `zoom-blur` (`zoom-blur-reverse` for `zoom_out`); `spin` `rotate-blur` for a half turn or more (`rotate-blur-reverse` anticlockwise), else `rotate-zoom`
(`rotate-zoom-reverse` when it grows); `whip` `shake-<side or corner>`; `glitch` `glitch`; `blur` `blur`; or
`{ support: "unsupported", reason, nearest?, overlay, ai }` when no preset matches (a change that was not read, a wipe of another shape): `overlay`
says how to build the change from VN items (a colour block or a shape moved by keyframes over the cut; a cover SVG only when the
shape of the edge matters), and `ai` names VN's AI transition (`ai:custom`, which spends credits: quote first). When the shape of the wipe could be
measured, `vn.file` names a ready cover SVG, `transitions/<n>.svg` (`<n>` is the row number in `analysis.md`).

### Wipes that no preset covers: `shape` and `transitions/<n>.svg`

A wipe whose front is not one of VN's straight edges (a band that opens to both sides, a jagged edge, steps of a block grid, a slanted
straight edge) is measured from the frames in between: `shape = { form, angle, edge, jag, block?, steps, color, fit }`.
`form` is `sweep` (the new picture arrives as a half plane) or `band` (a band that grows to both sides); `angle` is the travel direction in
degrees (0 right, 90 down; for a band the axis, 0 to 165); `edge` is `straight`, `jagged` (`jag` is the roughness as a share of the shorter
side) or `stairs` (`block` is the grid `{ cols, rows }`); `steps` is, per in-between frame, where the new part starts and ends along the
travel (-1 far side to 1 near side); `color` is the colour of the new part; `fit` is the share of changed pixels the front explains.

`transitions/<n>.svg` is a cover drawn from that shape in `color`, with the video's own canvas and one change per frame: add it with
`add_svg` at the boundary's `startSec` and `durationSec` of `(frames in between + 1) / fps`. It covers the old picture with a flat colour
the way the original wipe did; the new scene's own pictures go on a layer above it. It is a start, not a promise: look at it with
`preview_frames` against the reference. A disc, a blend or a zoom is not read as a wipe shape and gets no file.

### Bars and frozen blocks: `layout`

`layout = { border, frozen }` is read from frames spread over the whole video. `border` is `{ top, bottom, left, right }`, shares (0 to 1) of the frame
that are flat bars which never change (letterbox or pillarbox), or null. When there are bars, every boundary and section is measured inside them
(the bars would bend the wipe fits), and the boxes of events are shares of the picture inside the border; `analysis.md` says so and suggests the
crop or aspect ratio to set in VN. `frozen` lists blocks `{ box }` (x, y, width, height as shares of the whole frame) that keep their detail and do not move
while the footage around them changes: candidates for a logo, a watermark, a lower third or a caption lane, to add as an overlay or sticker for the whole video.

### Sound and timing: `audio` and `timing`

`audio` (null for a video with no sound) is `{ transients, bpm, bpmConfidence, cutsOnBeat }`. `transients` are the loudest sudden rises in loudness, at most 12:
`{ t, rise, kind }` with `rise` in decibels over the half second before and `kind` one of `click`, `pop`, `hit`, `swell` by how fast they fall away. On a mixed track
these are close to chance, so they are only candidates for a sound effect; look at the picture event nearest each one. `bpm` is the tempo from the repeats of the onset
curve (60 to 200 beats a minute; null when no pulse stands out) and `bpmConfidence` how far it stands out (above 2 is clear). `cutsOnBeat` is `{ n, share, chance, synced,
medianOffsetMs }`: the share of cuts and transitions that start within 60 ms of a beat, the share chance alone would give, and `synced` when it is at least half and at least
1.8 times chance. When it is synced, place the cuts from the beat grid (`detect_beats`, `set_beats`) and not from the measured seconds.

`timing` is `{ holds, sourceFps }`. `holds` are stretches (at least 0.25 s) where the picture does not change at all: natural for a still scene, a freeze frame when the picture moved before and
after (`freeze_frame`). `sourceFps` is set when single repeated frames come at a steady spacing, which shows the video was made at a lower rate than it plays (24 in a 30 fps file): make the project at that
rate, or the motion runs at the wrong speed.

## `analyze range`: pictures and numbers for one stretch

`vn-design analyze range <file> --start <s> --end <s> --out <folder> [options]` reads one stretch of a video (needs ffmpeg).
It writes only what was asked for and prints a short summary.

- Default: sheets of the frames that change, each with its time under it (`range-<start>-<end>.png`; more sheets are numbered). A still
  stretch is one frame. `--max-frames` (default 24) thins the busiest stretch evenly. `--every <s>` samples evenly instead and
  `--every-frame` keeps every frame (give one of them, not both). `--cell <px>` is the width of a frame (default 240) and
  `--crop x,y,w,h` shows only that part of the picture, enlarged to the cell width. A sheet is at most 1568 pixels on its long side
  (about 1.6k tokens); the summary says how many tokens each file costs.
- `--follow <#RRGGBB>`: instead of sheets, `follow-<colour>-<start>-<end>.json`: for every frame `{ t, area, cx, cy, x, y, width, height, angle }`
  in the video's own pixels (the origin is the top left of the part shown when `--crop` is used). `angle` is the direction of the long axis in degrees
  (0 horizontal, 90 vertical) and null for a round shape; a frame without the colour is null. The summary adds the average speed of the centre
  and the biggest step between two frames. `--tolerance <n>` (default 48) is how far from the colour, in rgb distance, a pixel may be.
- `--curve`: instead of sheets, `curve-<start>-<end>.json`: for every frame `{ t, luma, r, g, b }`, the mean brightness (0 to 255) and colour of the picture
  or of the `--crop` part. The summary prints the brightness values in a row. Use it for what a picture shows badly: a faint ghost that fades in, a flicker,
  a flash, a glow that grows; a fade is a smooth rise, a flicker goes up and down.
- `--grade`: the colour grade of the picture or the `--crop` part, pooled over the frames: `saturation` (colourfulness of the lit pixels, 0 to 100), `contrast` (spread of brightness), `black` and `white` (the 2nd and
  98th percentile of brightness), `shadowTint` and `highlightTint` (red minus blue of the near-neutral pixels in the darkest and lightest fifth; positive is warm). Measure the reference and a VN preview or export the same way and adjust
  until they agree. `compare video` does this for the whole of both videos and says in words where the output's grade is off (`grade` in its result).
- `--cue` (needs `--crop x,y,w,h`, the box a caption, title or sticker sits in): reads one cue from every frame of the box, without OCR. `cue = { t0, t1, enter, exit, enterFrom?, exitTo?, dipAt, style }`: the first and last
  second something is drawn there; how it enters and leaves (`cut`, `fade`, `pop` for a scale from the middle, `slide` with the side it comes from or goes to, `reveal` for growing along one axis); `dipAt`, a dip in the
  middle of the cue (a keyword bounce or a flicker); and `style = { fill, stroke, box, inkHeightPx, inkHeight }`, the colour of the drawn part, the colour just outside it when it differs (a stroke or shadow; null
  otherwise), the colour behind it and the height of the drawn part in pixels of the video. Give a box and a rough time (`--start`, `--end` a second either side); use `inkHeightPx` to size the text in VN. A slide that
  starts outside the box looks like a reveal: make the box wider than the text.
- `--trace <#RRGGBB>`: `trace-<colour>-<start>-<end>.json`, a list of `{ t, d }` with the outline of the colour in each frame as one SVG
  path in video pixels. It is the reference's own shape: keep it in the work folder, never in a style pack.

## `compare video`: how close a recreation is

`vn-design compare video --reference <video> --output <video> [--out <folder>] [--every <s>] [--worst <n>] [--max-lag <s>]` compares two videos
frame by frame (every 0.1 s by default; needs ffmpeg). The output is laid over the reference (resized when its shape differs). The result:
`score` (0 to 1: 0.4 layout, 0.4 detail, 0.2 colour), the three parts, `offsetSec` (the lag within `--max-lag`, default 3 s, that makes the
two most alike when that is clearly better than none; negative means the output runs early; the scores are taken after lining up), and
`worst`, the times in the reference of the frames that agree least. With `--out`, `compare-worst.png` shows those frames (reference left, output right)
and `compare.json` holds the score of every frame. `advice` has, for each of the frames that agree least, `{ t, shiftX, shiftY, spread, cover, inkColour, background, lines }`: the output's drawn
shapes (everything that is not the frame's main colour) against the reference's. `shiftX` and `shiftY` are output minus reference as shares of the width and height (positive: the output is
further right or further down), `spread` and `cover` are output over reference (how widely it is spread, how much of the frame it fills), `inkColour` and `background` are
per-channel differences, and `lines` says it in words, largest first ("drawn too far left by 8% of the width", "1.4x as much drawn", "ink colour is off by 14: too dark"). Fix the
largest line of the earliest frames first and compare again. `dropped` lists the times of single frames of the output that drop out (a picture that vanished
for one frame, which shows as a flash) while the frames around them track the reference; it reads every frame of both videos, so it is left out for
a video over the same length limit as `analyze video`, and a busy stretch where the output is far from the reference anyway cannot show one.

`--retime` is for something else: `--output` is then the user's own clip, not an export. It lines the clip up with the reference shot by dynamic time warping of their motion curves (the clip may advance 0 to 3 frames per
reference frame) and prints points `{ t, source, speed }`: at reference second `t` play clip second `source` at `speed` (1 as recorded, 0 a freeze, above 1 a speed-up). Copy them into `set_clip_speed` (a speed curve)
and `freeze_frame`. Only the motion is compared, so it works with different footage, but a clip without distinct motion gives a flat, unreliable answer; `cost` says how well they matched (low is good).
