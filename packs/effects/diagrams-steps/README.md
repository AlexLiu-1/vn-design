# diagrams-steps

Short scenes for diagrams, steps and proof, built from VN items (colour panels, pictures, texts, masks, keyframes) with a few still SVGs for what VN cannot draw (a hairline grid, tilted tiles, loops, player marks). They follow five components of an open-source motion library (a card grid, a split with tilted tiles, a ranked list, a chain of cards, a clip sampled into stills): the same layout, order of arrival and proportions, with our own colours, sample pictures and neutral words. `feasibility.json` says where VN could not match it exactly.

| Variant | What it shows |
|---|---|
| `grid-priority` | Four picture cards fill a 2 by 2 grid (three together, the fourth after a pause), then the fourth gets an accent ring and a badge: the priority card. 7 s, 16:9 or 9:16 (input `aspect`), themes lime, yellow, lilac and blue (`--theme`). |
| `split-triptych` | A video card with a progress bar sits in the middle; two tilted tiles fan out from behind it and count up to 50% each, the title above in two colours. 6.6 s, 16:9 or 9:16 (input `aspect`), themes lime, yellow, lilac and blue (`--theme`). |
| `row-spotlight` | A short ranked list (number, icon, name, bar and percentage for four rows) counts up, then a highlight box sweeps down the rows and locks onto one while the others dim and a tag appears. 6.8 s, 16:9 or 9:16 (input `aspect`), themes lime, yellow, lilac and blue (`--theme`). |
| `pan-trail` | Three picture cards with coloured tags and words, linked by thin connectors: a big picture settles into the first card, the view pans along the chain, then pulls back to the whole set under a heading (a row in 16:9, a small tree in 9:16). 7 s, 16:9 or 9:16 (input `aspect`), themes lime, yellow, lilac and blue (`--theme`). |
| `clip-sampler` | A clip plays in a player panel; every 0.8 s the picture flashes and a still frame drops into a numbered slot with its time, until six frames fill the strip (a row under the player in 16:9, a 3 by 2 grid in 9:16). 6.8 s, 16:9 or 9:16 (input `aspect`), themes lime, yellow, lilac and blue (`--theme`). |

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: layout, colours, timings, words |
| [prompts.md](prompts.md) | prompts for the agent: what to ask the user for |
| [manifest.json](manifest.json) | variants, inputs, assets, cost and privacy declaration (`vn`) |
| [tokens/tokens.json](tokens/tokens.json) | colour roles (`<variant>-<role>`); [tokens/themes/](tokens/themes/) holds the `lime` (default), `yellow`, `lilac` and `blue` palettes |

## Rules

1. Everything a user may change is a VN item; the SVGs are still pictures of what VN cannot draw ([rules.json](rules.json)).
2. Output uses only what is in `reusable/`, VN presets and the user's own media. The sample pictures in `reusable/images/` were generated with CawCut from neutral prompts (8 credits for the 8 pictures, once, by the pack authors; the sample clip in `reusable/video/` cost 25 more); using the pack costs nothing.
3. Nothing is uploaded and nothing costs credits when the pack is built.

## Build

The recipe of each variant is one file in `builds/`, made of vn-design's blocks.

1. `vn-design plan diagrams-steps --variant grid-priority --inputs example/grid-priority/inputs.json`: the steps, checkpoints, credits and uploads.
2. `vn-design build diagrams-steps --variant grid-priority --stage setup`, then `rough`, `style` (with the item ids of the rough stage as facts) and `export`: the VN calls of each stage. Give `{ "aspect": "9:16" }` in the inputs for the vertical layout; add `--theme yellow`, `lilac` or `blue` for another palette.
3. After a run in VN, add it to `verification.json`.

## Status

- Version 0.1, created 2026-12-23. Pictures inside the cards are still (the source plays a video in each card). What is not checked yet and what could not be matched is in [verification.json](verification.json), [unrecovered.json](unrecovered.json) and [feasibility.json](feasibility.json).
