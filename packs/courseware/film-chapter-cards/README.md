# Style pack: film-chapter-cards

A short video of title cards in a cinematic film look. Each card is a wide 2.35:1 frame with a warm light-leak backdrop (dark brown, an amber glow at the top right, coral at the foot, a fine film grain), three thin scratches, six small typewriter-face captions along the top and the foot, and on the left a small line (CHAPTER I, II, ...), a cream serif italic title and a small italic line under it. Every card lasts the same number of seconds and the title and the small line above it fade in and out. Nothing is burned into the picture.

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

- `title`: the name of the project, up to 40 characters.
- `backdrop` (optional): the picture behind every card; use `reusable/glow-warm.jpg` for the look, or leave it out for a plain dark card.
- `music` (optional): background music, your own file; free, nothing is uploaded.

The cards are a script: a line `# A Quiet Year` starts a card (the title) and the line under it is the small line. `vn-design explain pages --script cards.md --each-sec 5 --out pages.json` gives every card the same length; the `pages` go into the facts.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Try it

`example/cards.md` holds five cards about a harbour town; `example/inputs.json` is a sample input that uses the backdrop picture of this pack.

## Credits

The layout idea and the colours were read from the `frame-light-leak-cinema` template of [html-video](https://github.com/nexu-io/html-video) (Apache-2.0); no code, text or media was copied. The backdrop `reusable/glow-warm.jpg` was made for this pack (CC0).

## Status

Version 0.4, aligned to the template's source after earlier versions took their layout from a guess. One run on Windows with VN 0.7.0.287 is recorded in `verification.json` as partial: the example went through setup, rough, style and export, every call was accepted and the exported file passed `verify-export`. Against the template (read from its source) the pack makes the wide frame, the glow, the vignette and the grain (baked into the backdrop), the three scratches, six small captions (three along the top and three along the foot; the top middle one is the project title), the small line, the title and the line under it with the template's sizes, left edge and opacity. Known gaps: the glow does not move; the template's mono face and EB Garamond are not in VN (Special Elite and Lora stand in); the fades are this pack's own. macOS is not checked.
