# Evaluation files

vn-design is only worth using if it beats an agent that works with VN MCP alone. The
comparison runs the same task twice, once without and once with vn-design, and
compares the numbers. These are the files it uses.

## `evals/evals.json`

```json
{
  "format": "vn-design.evals/1",
  "evals": [
    {
      "id": "E1",
      "title": "One photo as a 3x3 grid revealed on the beat",
      "pack": "city-grid-beat",
      "promptWithout": "Make a vertical VN project ... {main_image} ... {music} ...",
      "promptWith": "Use vn-design with the style pack city-grid-beat. Inputs: ...",
      "inputs": {
        "main_image": "packs/video-style/city-grid-beat/example/grid-sample.png",
        "music": "packs/video-style/city-grid-beat/example/click-120bpm.m4a"
      },
      "expected": ["The nine cells tile the whole 9:16 canvas with no gap or overlap."]
    }
  ]
}
```

- `id`: `E` and a number, unique in the file.
- `promptWithout`: given to group A, which has only the VN MCP server. It describes
  the style and the media in words and never mentions vn-design.
- `promptWith`: given to group B, which also has the vn-design skill and command.
  It names the pack. **The facts in both prompts must be the same** (picture,
  length, title, music, stops): otherwise the comparison is not fair.
- `{name}` in a prompt stands for the input of that name; the person running the
  comparison replaces it with the absolute path of the file in `inputs`.
- `pack`: the pack group B uses; for a case that tests a mode of the skill rather than a pack (a remake), say which mode, e.g. `none: the recreate mode of the vn-design skill`.
- `inputs`: input id to a path relative to the repository root. Only files; text
  such as a title is written in the prompts.
- `expected`: what a good result looks like, one line per acceptance item of the
  pack (`checklist.json`).

`vn-design guard` checks this file (`evals.invalid`).

## Run records

Each run becomes one line in the metrics file (see `metrics add`), with
`withVnDesign` false for group A and true for group B. The maintainer command
`vn-design dev eval-report` fills in the numbers it can read from a Claude Code
session file: the VN MCP calls (`steps`), the tokens, the minutes and the number of
times the person stepped in. Raw run records and session files stay on the
maintainer's computer (`evals/runs/` is ignored by git); only summary numbers with
their date, platform, VN version and model are published.
