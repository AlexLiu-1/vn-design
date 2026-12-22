# Style pack: swiss-stat-callouts

A talking-head video in the Vignelli look, rebuilt from the `vignelli` example of HyperFrames. The speaker fills the 9:16 picture; numbers they say appear as callouts that slide in and out: a white panel with a red bar at the bottom left, a full-screen charcoal takeover with a red column and a huge white number, a white side note at the top right; captions are black capitals in white boxes, a few words at a time; a charcoal and a red curtain sweep across each takeover; a spaced brand name with a red rule closes. Nothing is burned into the picture.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style, measured from the example, and how VN makes each part |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the rules for callouts and captions |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `title`: the name of the project.
- `a_roll`: the talking-head video, upright (9:16), one person speaking to the camera.
- `captions` (optional): what is said, as an SRT in groups of at most three words. Transcribe the video (VN's local engines are free), then `vn-design captions group --srt <file> --max-words 3 --out captions.srt`.

The callouts are facts, not an input file: `callouts` in `facts.json` lists them by kind (`panel`, `takeover`, `side`, `brand`), each with an id, a `title` (the number or name), a `text` (the label) and its `startSec` and `endSec`, taken from when the words are said. `example/callouts.json` shows the format; see `callouts` under facts.json in the skill's [production-files.md](../../../skills/vn-design/references/formats/production-files.md).

## Cost and privacy

No credits, no uploads, no Pro resources. A local transcription is free; a cloud one spends credits and uploads the sound, so ask first.

## Try it

`example/` holds a short script, its captions grouped by three words and four callouts timed on them. There is no example video: give your own `a_roll`.

## Credits

Rebuilt from the `vignelli` example of [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache-2.0, by HeyGen): the layout, sizes, colours and timing were read from its CSS and timeline; no code, text or media was copied. The example's grid look in navy and gold ([`swiss-grid-stat-cards`](../swiss-grid-stat-cards/)) is a different layout (the video in a moving framed box) and is not this pack.

## Status

Version 0.4. The first two tries (a headline over a photograph, then number cards) were built from the example's preview video and missed that it is a talking-head edit; 0.3 followed the example's source. In a run on Windows (VN 0.7.0.287) with a 28 s lecture clip, every call of the rough and style stages was accepted; 0.4 makes the colour blocks wipe solid instead of sliding with a fade, and lifts the takeover's texts clear of the captions. `verification.json` records that run (2026-12-02, VN 0.7.0.287) as partial: it was exported at 1080 and verify-export passed, while the checklist and the played motion were not checked; sizes are converted from the example's pixels (see `unrecovered.json`).
