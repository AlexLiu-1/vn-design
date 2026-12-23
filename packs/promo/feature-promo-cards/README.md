# Style pack feature-promo-cards

> A 40 s vertical feature promo: soft grey ground, floating cards with shadows, word-by-word captions, a counter, a progress card, an editor mock, input tiles, a brand card and a saved-style card. Kind: video-style.

## Read first

| File | Content |
|---|---|
| [00-style-board/](00-style-board/) | one image that explains the style |
| [style-card.md](style-card.md) | style card: core plus the modules of the chosen kinds |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | asset index, cost and privacy declaration (`vn`), replaceable inputs (`inputs`) |
| [tokens/tokens.json](tokens/tokens.json) | design tokens: colors, fonts, type scale |

## Rules

1. Assets marked `reference-only` are for analysis and comparison only. They never appear in published output and never ship in a public pack.
2. Output uses only what is in `reusable/`: VN presets and your own media.
3. Resource order: VN presets, your own media, local tools, CawCut (only when enabled), other AI. Quote any credit-spending step and get consent first; after a refusal, do not suggest it again.
4. Steps that upload the user's media need the user's consent first and are listed in `vn.uploads_user_media`.
5. Account-private ids (workflow ids, asset ids, signed URLs) live only in a local `local.json`, never in a public pack.

## Build

The recipe is the `build` block of [manifest.json](manifest.json) (or one file in `builds/` for each style of a pack with variants), made of vn-design's blocks; [coverage.json](coverage.json) says what it makes of each unit of the reference.

1. `vn-design plan <pack> --inputs example/inputs.json`: the steps, checkpoints, credits and uploads.
2. `vn-design build <pack> --stage setup --inputs example/inputs.json`, then `rough`, `style` and `export` with `--facts`: the VN calls of each stage.
3. After a run in VN, add it to `verification.json`.

## Status

- Version 0.1, created 2026-12-22, in analysis.
