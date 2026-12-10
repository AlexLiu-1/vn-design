# Production files

Files an agent and `vn-design` exchange while producing a video. They live in a
work folder outside the pack (for example `<packs_root>/../vn-design-runs/<run>/`),
never inside a pack that might be published.

All files are UTF-8 JSON. Keys are `camelCase` (they are not pack files).

## inputs.json

One value per input id the pack declares. Media inputs are paths; relative paths
are resolved against the folder of `inputs.json`, because VN needs absolute paths.

```json
{ "main_image": "photos/night.jpg", "title": "Night city", "photos": ["a.jpg", "b.jpg"] }
```

List inputs (count above 1) take a list of values.

## sequence.&lt;stage&gt;.json

What `vn-design build <pack> --stage <stage>` generates: the VN MCP calls of one
stage, in order.

```json
{
  "format": "vn-design.sequence/1",
  "pack": "city-grid-beat",
  "packVersion": "0.1",
  "flow": "grid-beat",
  "stage": "rough",
  "steps": [
    {
      "id": "s01",
      "tool": "add_overlay",
      "args": { "projectId": { "$ref": "project" }, "overlays": [ { "path": "...", "atSec": 1, "frame": {}, "crop": {} } ] },
      "saveAs": "grid",
      "targets": [],
      "rebase": "bound",
      "checkpoint": null,
      "quote": false,
      "upload": false,
      "revision": true
    }
  ],
  "needsFacts": ["items.grid"],
  "notes": ["Placed on the music's beats."]
}
```

- `stage`: `setup`, `rough`, `style`, `export`, or `replace` (swap media later).
- Placeholders in `args`: `{ "$ref": "project" }` is the project id;
  `{ "$ref": name, "index": n }` is `facts.items[name][n]`; `{ "$fact": key }` is
  a value from facts.json.
- `saveAs`: where the agent stores the step's new item ids (the project id for
  `create_project`). Several steps may share a saveAs (for example overlays added
  in batches of 30): append their ids in order.
- `targets`: items the step changes, used to avoid overwriting the user's edits.
- `rebase`: `safe` steps stay valid after the user edits other items; `bound`
  steps assume the stage's structure: when the user changed it, stop and ask how to go on.
- `checkpoint`: `rough_cut`, `styled` or `pre_export`: stop for the user here.
- `quote`: VN quotes credits for this tool; `upload`: the step uploads user media.
- `revision`: pass the latest revision as `expectedRevision`. Tools that do not
  take it reject it, so pass it only when this is `true`.
- `needsFacts`: facts to record before building the next stage (always including
  `revision`, the latest project revision the agent received).

Every generated sequence satisfies rules that `vn-design` enforces (for example:
overlays are cropped with `frame` and `crop`, never `set_crop`; every
`replace_media` is followed by a new crop; previews use `maxSize` 480; each stage
ends at its checkpoint).

## facts.json

What the agent learned while running earlier stages.

```json
{
  "projectId": "...",
  "revision": "...",
  "image": { "path": "C:/.../night.jpg", "width": 4000, "height": 3000 },
  "music": { "itemId": "...", "beatsSec": [0.5, 1.0, 1.5], "beatSource": "vn" },
  "items": { "background": ["..."], "music": ["..."], "grid": ["...", "..."] }
}
```

`music.beatSource`: `vn` (VN's beats), `vn-auto` (after `detect_beats`), `bpm`,
or `interval` (no usable beats: fixed spacing).

A pack that cuts clips out of one long video also uses these (see "Modes" in
[Recipes](../spec/recipes.md)):

```json
{
  "source": { "path": "C:/.../talk.mp4", "width": 1920, "height": 1080, "durationSec": 1800 },
  "clip": { "id": "c3", "startSec": 412.5, "endSec": 458, "title": "Why sleep matters" },
  "clips": [{ "id": "c3", "startSec": 412.5, "endSec": 458, "title": "Why sleep matters" }],
  "export": { "outputPath": "C:/.../Talk clips.mp4" }
}
```

An explainer video (kind `courseware`) uses these instead:

```json
{
  "pages": [{ "id": "p1", "title": "Why the sky is blue", "text": "Sunlight looks white.", "startSec": 0, "endSec": 6.5, "durationSec": 6.5 }],
  "narration": { "path": "C:/.../narration.m4a", "durationSec": 20 }
}
```

`pages` come from `explain pages` (see [Explainer files](explain-files.md)); their ids are unique and
`startSec` is before `endSec`. `narration.path` is the user's recording and is left out when VN's voice reads the
text; `durationSec` is its length.

A talking-head video with callouts (the sample pack `swiss-stat-callouts`) uses `callouts`: timed callouts over
the video, by kind, each shaped like a page (its number or name in `title`, its label in `text`):

```json
{
  "callouts": {
    "panel": [{ "id": "c1", "title": "40%", "text": "Jump cuts", "startSec": 2.8, "endSec": 4.6, "durationSec": 1.8 }],
    "takeover": [{ "id": "c2", "title": "12 s", "text": "Average shot", "startSec": 4.8, "endSec": 7.4, "durationSec": 2.6 }],
    "side": [{ "id": "c3", "title": "3 of 10", "text": "had no captions", "startSec": 7.5, "endSec": 10.2, "durationSec": 2.7 }],
    "brand": [{ "id": "c4", "title": "Our studio", "text": "", "startSec": 10.5, "endSec": 12.4, "durationSec": 1.9 }]
  }
}
```

The kinds are `panel`, `takeover`, `side` and `brand`; a video may leave any of them out, and the blocks of that
kind then do nothing. Ids are unique within a kind and `startSec` is before `endSec`. The agent writes the
callouts from the captions: a callout starts when its words are said. Captions for such a video come in short
groups: `vn-design captions group --srt <file.srt> --max-words 3 --out <file.srt>` cuts each caption into groups of
at most that many words (a Chinese, Japanese or Korean character counts as a third of a word), ending a group
after a comma or a sentence end, and shares the caption's time among its groups by their letters.

`clip` is used in mode `per-clip`, `clips` (in playing order) in mode `single-project`;
`startSec` is at least 0 and before `endSec`. `export.outputPath` is the file the export step wrote,
used by `split_exported`.

## spec.json (for verify-export)

Copied by the agent from `inspect_media` on the exported file.

```json
{ "durationSec": 12.0, "width": 1080, "height": 1920, "fps": 30, "hasAudio": true }
```

## Metrics record (for metrics add)

One production run. `vn-design metrics add record.json` appends it to the
metrics file (default `<packs_root>/../vn-design-runs/metrics.jsonl`).

```json
{
  "time": "2026-12-01T10:00:00Z",
  "pack": "city-grid-beat",
  "packVersion": "0.1",
  "kind": "video-style",
  "platform": "windows",
  "vnVersion": "0.6.4.278",
  "steps": 20,
  "tokens": null,
  "minutes": 12,
  "creditsLocal": 0,
  "creditsCloud": 0,
  "interventions": 3,
  "cawcut": false,
  "status": "done",
  "checklist": { "passed": ["C1", "C2"], "failed": [] },
  "withVnDesign": true
}
```

`steps` counts VN MCP calls; credits are what VN reported; `interventions`
counts checkpoint stops and times the user stepped in; `withVnDesign` is `false`
for comparison runs made without vn-design. `status` is `done`, `partial` or
`abandoned`; any other value is refused.
