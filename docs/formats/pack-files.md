# Style pack data files

JSON formats of the data files a spec 2.1 pack keeps next to `manifest.json`.
The rules that check them are listed in the
[style pack spec](../spec/style-pack.md#10-check-rules).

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

Acceptance checklist with stable ids, 8 to 12 items. In a pack with variants an item may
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
relative to `example/` or text.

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
`grid-beat` flow: `music` (only when the user brings no music), `cell_in`,
`title_font`.

## rules.json (optional)

The style's rules in one line each, summarised in `vn-design pack brief`. At most
30 items; ids like `R1`; text up to 200 characters.

```json
{ "items": [ { "id": "R1", "text": "The cells tile the whole canvas; lines continue across cell borders." } ] }
```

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
file names or paths). A run whose acceptance items nobody has looked at is `partial` at best.
