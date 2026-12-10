# Style pack: split-panel-quotes

A short video of quote cards. Each card is split in two: a white panel above and a blue panel below. A short black bar sits on the seam, and a large quote in heavy type crosses it, black on the white and white on the blue. At the bottom left of the blue panel are the name of the one who says it and a small line of capitals; two small marks sit at the right edge. Every card lasts the same number of seconds. Nothing is burned into the picture.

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
- `music` (optional): background music, your own file; free, nothing is uploaded.

The cards are a script: a line `# The editor` starts a card (the name at the bottom left) and the lines under it are the quote. `vn-design explain pages --script cards.md --each-sec 5 --out pages.json` gives every card the same length; the `pages` go into the facts.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Try it

`example/cards.md` holds four cards; `example/inputs.json` is a sample input.

## Credits

The layout, sizes and colours were read from the `frame-electric-studio` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0), itself distilled from the Electric Studio preset of [frontend-slides](https://github.com/zarazhangrui/frontend-slides) (MIT); no code, text or media was copied. The example cards were written for this pack (CC0).

## Status

Version 0.1, built from the template's source. One run on Windows with VN 0.5.2.230 is recorded in `verification.json` as partial. Known gaps against the template: only the blue panel opens, the lines of the quote rise in two groups, and the colour of the quote changes by line. macOS is not checked.
