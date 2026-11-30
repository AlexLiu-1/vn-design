# Analysis files

The `analyze` commands measure a reference video and turn the numbers into a draft
of a style pack. The measuring itself is done by the agent with VN's tools
(`inspect_media`, `extract_frame`, `detect_scenes`, `analyze_audio`) and with
`vn-design analyze colors` and `analyze motion`. These are the files that carry the
results between steps.

## `cuts.json`

```json
{ "durationSec": 8, "cutsSec": [2, 5] }
```

Cut times in seconds, increasing and inside the video (from `detect_scenes`). The
duration may also be given with `--duration`. `vn-design analyze cuts cuts.json`
prints the number of cuts, the cuts per minute and the shot lengths (average,
median, shortest, longest).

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
