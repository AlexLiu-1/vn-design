# Style pack: signal-card-promo

A short video of section cards. Each card is a dark stage with a big white section number (01 and a dim /04) at the top left, a row of all the section names at the top right with the name of the card lit in orange, and an orange card that is revealed from the right with a small line of capitals and a very large title. A short orange tick and a dim line stay at the bottom left. Every card lasts the same number of seconds. Nothing is burned into the picture.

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
- `backdrop` (optional): the stage picture; use `reusable/stage-dark.png`, or leave it out for a plain near-black card.
- `music` (optional): background music, your own file; free, nothing is uploaded.

The cards are a script: a line `# Signal` starts a card (its name in the row at the top) and the lines under it are the title. `vn-design explain pages --script cards.md --each-sec 4 --out pages.json` gives every card the same length; the `pages` go into the facts.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Try it

`example/cards.md` holds four cards; `example/inputs.json` is a sample input that uses the stage picture of this pack.

## Credits

The layout, sizes and colours were read from the `frame-bold-signal` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0), itself distilled from the Bold Signal preset of [frontend-slides](https://github.com/zarazhangrui/frontend-slides) (MIT); no code, text or media was copied. The stage picture `reusable/stage-dark.png` was made for this pack (CC0).

## Status

Version 0.1, built from the template's source. One run on Windows with VN 0.5.2.230 is recorded in `verification.json` as partial. Known gaps against the template: the card has no glow, the entrances only fade and reveal, and the label and the title start with the card. macOS is not checked.
