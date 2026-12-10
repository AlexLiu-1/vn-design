# Style pack: swiss-grid-stat-cards

A talking-head video over a light grey page with a fine navy grid. The speaker is in a frame that moves and changes size as stat cards come and go: a light card with a gold left edge, a large gold number and a thin navy label, sometimes with a progress bar or a row of squares. It opens on an off-white card with a heavy title and ends with the frame growing to the middle. Captions are in a navy box. Nothing is burned into the picture: the cards, the texts and the video are separate items in VN.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the rules for the video |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `title` and `subtitle`: the intro card, in capitals.
- `a_roll`: the talking-head video, wide (16:9), one person speaking to the camera.
- `backdrop`: the grid picture; use `reusable/grid-bg.png`.
- `captions` (optional): the captions in groups of at most five words (`vn-design captions group --srt <file> --max-words 5 --out <file>`).

The callouts are not an input file: the agent writes them into the facts (`callouts`, as in `example/callouts.json`) from what the speaker says. Three kinds: `panel` (a plain card on the left), `takeover` (a card on the left with a progress bar) and `side` (a card on the right with four squares). The number or the name is `title`, the label under it is `text`.

## Cost and privacy

No credits, no uploads, no Pro resources. The speaker's sound is the video's own.

## Try it

`example/inputs.json` and `example/callouts.json` are a sample run: a 16 second video, three callouts and five captions. The video is not in the pack; use any wide talking-head video of that length.

## Credits

The layout, sizes, colours and timing were read from the `frame-swiss-grid` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0); no code, text or media was copied. The backdrop `reusable/grid-bg.png` was made for this pack (CC0).

## Status

Version 0.2 (0.1 had a square frame without a shadow; its projects have no svg layers, so build them again), built from the template's source. One run on Windows with VN 0.5.2.230 is recorded in `verification.json` as partial. Known gaps against the template: the frame has no mask (VN refuses one on a picture that moves), so its rounded corners are two svg overlays, a shadow below and four corners in the page colour above, that follow it (they hide 8 px of grid line behind each corner), the frame keeps its first shape while it changes size, the squares do not pop in one by one. macOS is not checked.
