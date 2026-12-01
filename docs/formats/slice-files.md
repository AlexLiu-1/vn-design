# Slice files

Files of the clip-slicing flow (`vn-design slice ...`, kind `clip-slicing`). All times are seconds
of the long video. Transcripts are UTF-8 SRT files (a byte order mark is ignored).

## candidates.json

Written by `vn-design slice candidates --out`. Format id `vn-design.candidates/1`.

```json
{
  "format": "vn-design.candidates/1",
  "transcript": "C:/work/transcript.srt",
  "minSec": 20,
  "maxSec": 60,
  "sentenceCount": 60,
  "candidates": [
    {
      "id": "c1",
      "startSec": 0,
      "endSec": 23.4,
      "durationSec": 23.4,
      "text": "Welcome to the panel. ... Most vegetables want six hours of sun."
    }
  ]
}
```

A sentence ends at a subtitle block whose text ends with an end mark (`. ? !`, an ellipsis or a
full-width mark, optionally followed by closing quotes or brackets), or whose next block starts at
least `--gap-sec` (default 0.8) later. A subtitle block is never split. A candidate is a run of
whole sentences inside the length range: for each first sentence, the shortest run that reaches
`minSec` and the longest run within `maxSec`. At most `--limit` (default 200) are kept, spread
evenly, always the first and the last. A `text` over 600 characters keeps its first and last 300.
The sentences themselves are not in the file: `slice check` and `slice captions` split the transcript again.

## selection.json

Written by the agent, read by `slice check` and `slice captions --selection`.

```json
{
  "clips": [
    { "id": "c1", "startSec": 16, "endSec": 47.4, "title": "How much light is enough", "reason": "A concrete answer." }
  ]
}
```

`id`, `startSec` and `endSec` are required; `reason` is for the user. `slice check` reports:

| Rule | Meaning |
|---|---|
| `slice.start_mid_sentence`, `slice.end_mid_sentence` | an edge is more than 0.25 s from the start or end of a sentence |
| `slice.too_short`, `slice.too_long` | the clip is outside `--min-sec` to `--max-sec` |
| `slice.overlap` | a clip starts before the one before it ends |
| `slice.duplicate_id` | an id is used twice |
| `slice.title_missing` | the title is empty |
| `slice.too_many` | more clips than `--max-clips` |
| `slice.out_of_range` | a clip starts before 0, ends after `--source-sec`, or ends before it starts |

## Clip captions

`slice captions --start --end` writes the cues that touch the clip, cut at its edges, moved so the
clip starts at 0 s; a cue left under 0.3 s is dropped. `--selection` joins every clip of the file on
one timeline (each clip's cues move to where the clip starts in the single project).

## facts.json for slicing

See [Production files](production-files.md): `source`, `clip` (mode `per-clip`) or `clips` (mode
`single-project`), and `export.outputPath`.
