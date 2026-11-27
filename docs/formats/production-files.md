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
  "notes": ["Cells appear on the music's beats."]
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
for comparison runs made without vn-design.
