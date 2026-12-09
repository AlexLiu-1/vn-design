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
  the rest are in the JSON), what it is, and what VN can do about it.
- `analysis.json` is for programs: `{ file, durationSec, fps, width, height, analysedWidth, boundaries }`. Each boundary has
  `kind`, `startFrame`, `endFrame`, `startSec`, `endSec`, `durationSec`, `strength` (0 to 1, how different the pictures on
  the two sides are) and `vn`. A transition also has `fit` (0 to 1, how well the reading explains the frames in between),
  and where they apply `direction`, `mode` and `via`. A wipe no preset covers also has `shape` (see below).

`kind` is one of:

| kind | meaning |
|---|---|
| `cut` | the picture changes between two frames; `startSec` is the first frame of the new picture |
| `fade` | through a flat black or white frame; `via` says which |
| `dissolve` | cross-fade: every frame in between is a blend |
| `wipe` | the new picture replaces the old one region by region; `direction` is `left`, `right`, `up`, `down` (where the edge travels to), `center_out` (a disc opens), `edges_in` (a disc closes) or `diagonal` |
| `slide` | the pictures move; `mode` is `push` (both together), `cover` (the new one over the old) or `reveal` (the old one away from the new); `direction` is where they move to |
| `uncertain` | the frames were not read with confidence: look at them, do not guess |

`analysis.json` also has `sections`: the stretches between boundaries (a stretch starts where the last transition ended, or at the cut, and
is at least 0.3 s). Each has `index`, `startSec`, `endSec`, `keyFrames` (seconds of the frames from which the rest of the motion could be
filled in: where each move starts, settles and turns), `layer` (places that keep changing through the stretch: a drifting gradient, a particle
field; or null) and `events`. `sections/<n>.md` holds the same as a small table, at most 20 events, the biggest and longest first. An event is
`{ t0, t1, box, area, kind, easing, sweep?, slide?, scale?, colour? }` (the table also has a `VN` column: the closest `set_animation` preset, or `set_keyframes`): `box` is x, y, width, height as shares of the picture; `kind` is `appear`,
`disappear` or `change`; `easing` is where in its life the change is done (`ease_out` early, `ease_in` late, `linear` evenly, `ease_in_out`, or
`instant`); `sweep` means a front crossed the place leaving it changed (drawn, grown or typed along that direction), `slide` that something travelled
through it. Elements that overlap in place and time merge into one event: look at the key frames with `analyze range`, and follow one colour with
`--follow`.

Each section also has `tones`: changes of tone where no edge moves, which the events above cannot see (they need a change of more than 12 grey levels): a faint
ghost fading in or out, a glow that grows, a flicker. A tone is `{ t0, t1, box, kind, from, to, curve }`; `kind` is `brighten` or `darken` (a smooth
rise or fall; the brightness 0 to 255 of the part at up to eight frames is in `curve`) or `flicker` (up and down at least three times). It is read from the
brightness of each 8-pixel cell frame by frame, so a faint fade is a number and not a guess from a picture. Map a fade to opacity keyframes taken from `curve`
(opacity is about the change in brightness divided by the difference between the element and the background); `sections/<n>.md` lists them under the events.

A run of frames longer than `--max-sec` (default 2.5 s) is a busy stretch where everything moves, not a boundary, and is
left out. A very quick circle that is over in two or three frames can still be read as a cut.

`vn` says what VN offers: `{ support: "none" }` for a cut; `{ support: "supported", tool: "set_transition", type }`
with VN's own name (VN names a wipe, push or slide after the edge it comes in from, the opposite of `direction`); or
`{ support: "unsupported", reason, nearest?, overlay, ai }` when no preset matches: draw the change as an SVG overlay
(free, editable), or ask VN's AI transition (`ai:custom`, which spends credits: quote first). When the shape of the wipe could be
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
- `--trace <#RRGGBB>`: `trace-<colour>-<start>-<end>.json`, a list of `{ t, d }` with the outline of the colour in each frame as one SVG
  path in video pixels. It is the reference's own shape: keep it in the work folder, never in a style pack.

## `compare video`: how close a recreation is

`vn-design compare video --reference <video> --output <video> [--out <folder>] [--every <s>] [--worst <n>] [--max-lag <s>]` compares two videos
frame by frame (every 0.1 s by default; needs ffmpeg). The output is laid over the reference (resized when its shape differs). The result:
`score` (0 to 1: 0.4 layout, 0.4 detail, 0.2 colour), the three parts, `offsetSec` (the lag within `--max-lag`, default 3 s, that makes the
two most alike when that is clearly better than none; negative means the output runs early; the scores are taken after lining up), and
`worst`, the times in the reference of the frames that agree least. With `--out`, `compare-worst.png` shows those frames (reference left, output right)
and `compare.json` holds the score of every frame. `dropped` lists the times of single frames of the output that drop out (a picture that vanished
for one frame, which shows as a flash) while the frames around them track the reference; it reads every frame of both videos, so it is left out for
a video over the same length limit as `analyze video`, and a busy stretch where the output is far from the reference anyway cannot show one.
