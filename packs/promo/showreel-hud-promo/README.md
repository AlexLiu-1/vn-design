# Style pack showreel-hud-promo

> A 15 s vertical "showreel" promo: nine flat ink / orange / cream scenes cut on a 120 BPM beat, each a small gesture of geometry and big type, tied together by a fixed interface frame (corner brackets, timecode, progress bar). Kind: video-style.

![style board](00-style-board/board.png)

## Read first

| File | Content |
|---|---|
| [00-style-board/](00-style-board/) | one image that explains the style (frames of our own rebuild) |
| [style-card.md](style-card.md) | why the style works, scene language, layout and motion rules |
| [build-spec/scenes.md](build-spec/scenes.md) | per-scene recipes to rebuild it natively in VN |
| [tokens/tokens.json](tokens/tokens.json) | colours, fonts, type scale, spacing |
| [build-spec/layout-numbers.json](build-spec/layout-numbers.json) | HUD, timing, dashboard, cards, ticker numbers |
| [agent-workflow.md](agent-workflow.md) | steps to make a video, the iteration log of the rebuild, VN lessons |
| [prompts.md](prompts.md) | prompts for the agent |
| [checklist.json](checklist.json) | 11 acceptance items |
| [feasibility.json](feasibility.json) | what VN can and cannot make, with alternatives |
| [unrecovered.json](unrecovered.json) | what was not measured or confirmed |
| [reusable/](reusable/) | VN presets and local generator scripts |
| [example/inputs.json](example/inputs.json) | what the user brings |
| [manifest.json](manifest.json) | asset index, cost and privacy declaration (`vn`), inputs |

## Rules

1. Assets marked `reference-only` are for analysis and comparison only. They never appear in published output and never ship in a public pack. This pack has none.
2. Output uses only what is in `reusable/`: VN presets and your own media. Music is the user's own or a VN library track; no recording is shipped.
3. Resource order: VN presets, your own media, local tools, CawCut (only when enabled), other AI. Quote any credit-spending step and get consent first; after a refusal, do not suggest it again. This pack spends no credits.
4. Steps that upload the user's media need the user's consent first and are listed in `vn.uploads_user_media` (beat detection only, optional; the pack sets beats by hand).
5. Account-private ids (workflow ids, asset ids, signed URLs) live only in a local `local.json`, never in a public pack.
6. Scripts in `reusable/tools/` are optional helpers; read them before running and run them with `python3 -I`.

## Status

- Version 1.0, created 2026-12-09. Rebuilt and exported once in VN (macOS); judged from preview frames; the final export was not reviewed frame by frame. See `unrecovered.json`.
