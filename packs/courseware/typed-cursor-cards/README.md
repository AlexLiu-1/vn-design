# Style pack: typed-cursor-cards

A short video of text cards. Each card is a near black backdrop with soft light rays, dark corners and fine grain. A large white text sits in the middle and is typed out letter by letter with a block cursor. Under the text is a small dim line; rows of small status texts run along the top and the bottom. Every card lasts the same number of seconds. Nothing is burned into the picture.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you may change, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [rules.json](rules.json) | the rules for the cards |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `title`: the name of the project.
- `backdrop` (optional): the picture behind every card; use `reusable/cursor-bg.jpg`, or leave it out for a plain near black card.
- `music` (optional): background music, your own file; free, nothing is uploaded.

The cards are a script: a line `# — Notes` starts a card (its small line under the text) and the line under it is the text that is typed. `vn-design explain pages --script cards.md --each-sec 6 --out pages.json` gives every card the same length; the `pages` go into the facts.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Try it

`example/cards.md` holds four cards; `example/inputs.json` is a sample input that uses the backdrop of this pack.

## Credits

The layout, sizes and colours were read from the `vfx-text-cursor` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0); no code, text or media was copied. The backdrop `reusable/cursor-bg.jpg` was made for this pack (CC0).

## Status

Version 0.1, built from the template's source. One Windows run (2026-12-03, VN 0.5.2.230) is recorded in [verification.json](verification.json) as partial; macOS is not checked. Known gaps against the template: the cursor is VN's own block (the colour of the text, gone when the typing ends), the pink and cyan edges of the text, the pink glow and the blinking pink cursor are not made, one word of the text cannot be pink, and the light rays do not move.
