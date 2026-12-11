# Style card: typed-cursor-cards

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The layout, sizes and colours were read from one reference template (vfx-text-cursor of html-video): [measured] where its source states the value. The pack's own choices are [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a line of text that should appear as if it were typed: a quote, a command, a code-demo intro, a tech narrative, a terminal vibe.
- **Needs:** a sentence or two for each card, up to about 60 letters (three lines).
- **Does not fit:** footage, photographs, long text, a warm or calm mood.
- **In one line:** a dark screen, a large white text typed out letter by letter with a block cursor.

**Must keep (this is the look)**

- The near black backdrop with soft light rays, dark corners and grain (`reusable/cursor-bg.jpg`).
- The large white text in the middle, about 108 px on a 1920 px wide picture, in Inter Black, three lines at most.
- The text typed out letter by letter with VN's typing animation (`typewriter-cursor`), the full text staying until the card ends.
- The small dim line under the text and the small status texts at the top and the bottom.
- The palette: near black, pale grey, pink (the middle of the footer), cyan (in the backdrop only).

**You may change (use judgment)**

- The words: the text, the small line, the status texts at the top and the bottom.
- How long a card lasts and how long the typing takes (`typing_sec`): a longer text wants a longer typing time; leave about two seconds of the full text at the end.
- A pink shadow on the text, if you want one: VN draws it as a hard drop shadow offset down and to the right, not as the template's soft glow, so it is left out by default.
- The size of the text a little, when a text would not fit in three lines; the position of the text and the small line if the text is shorter.
- Music: the user's own file, or none.

**Do not**

Add colours, photographs or other effects; stack extra typed copies of the text or a hand-made cursor over it: that was tried and in VN's editor the copies do not type in step.

## 1. Design tokens

See `tokens/tokens.json`. Near black #06070A, pale grey #F5F5F7, pink #FF3B6F and cyan #00D4FF [measured]. The face is Inter [chosen] (Black for the text, Bold for the rest); the template uses Inter Tight and JetBrains Mono. Sizes follow the template's px on a 1920 px wide canvas and are in `build.params`.

## 2. Media and inputs

- The cards are a text file: `# Line` starts a card and the line under it is the text that is typed.
- The backdrop is a picture, the same for every card: `reusable/cursor-bg.jpg`.
- Music is the user's own file, optional.

## 3. How to make it in VN

See `feasibility.json`. Every card is a clip of the backdrop picture on the main track, as long as the card. The text is one text over the card's time, and VN's typing animation `typewriter-cursor` with a duration of `typing_sec`. VN draws its own block cursor after the last typed letter and takes it away when the typing ends. The byline and the small texts are plain texts.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. Only the layout, the sizes and the colours were taken; the backdrop picture is ours.

## 7. Open questions

See `unrecovered.json`: the typing in VN's editor, the pace of the typing.
