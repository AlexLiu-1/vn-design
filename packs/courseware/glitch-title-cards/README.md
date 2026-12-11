# Style pack: glitch-title-cards

A short video of title cards. Each card is a near black backdrop with a faint teal grid, scanlines, grain and dark corners. A large title sits in the middle in capitals, as a pale copy with a cyan and a magenta copy 3 px to either side, so that its edges show a colour fringe. Above it is a small line between dashes, under it a line in amber; rows of small status texts run along the top and the bottom. Three times in each card (at 0.4, 2.1 and 3.7 s; see `build.params.burst_at`) the three copies of the title jump a few pixels for a quarter of a second and come back. Every card lasts the same number of seconds. Nothing is burned into the picture.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the rules for the cards |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `title`: the name of the project.
- `backdrop` (optional): the picture behind every card; use `reusable/signal-lost-bg.jpg`, or leave it out for a plain near black card.
- `music` (optional): background music, your own file; free, nothing is uploaded.

The cards are a script: a line `# Signal lost` starts a card (its title) and the line under it is the line in amber. `vn-design explain pages --script cards.md --each-sec 5 --out pages.json` gives every card the same length; the `pages` go into the facts.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Try it

`example/cards.md` holds four cards; `example/inputs.json` is a sample input that uses the backdrop of this pack.

## Credits

The layout, sizes and colours were read from the `frame-glitch-title` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0); no code, text or media was copied. The backdrop `reusable/signal-lost-bg.jpg` was made for this pack (CC0).

## Status

Version 0.1, built from the template's source. One Windows run with VN 0.5.2.230 is recorded in [verification.json](verification.json) as partial; macOS is not checked. Known gaps against the template: the glitch does not split the colours further while it runs, the small texts are not monospaced, and the line under the title is not struck through.
