# Style card: glitch-title-cards

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The layout, sizes and colours were read from one reference template (frame-glitch-title of html-video): [measured] where its source states the value. The pack's own choices are [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a title card for a broken-signal, retro-tech or cyberpunk piece, chapter titles, a countdown, an error screen.
- **Needs:** a title of one or two short words and one line under it for each card.
- **Does not fit:** footage, photographs, long text, a warm or calm mood.
- **In one line:** a dark screen, a title with a colour fringe, and three glitch bursts in each card.

**Core style (must keep)**

The near black backdrop, the title in three copies (pale, cyan, magenta) with the screen blend, the small status texts, and the bursts of shakes.

**Adjustable**

- The words, the length of a card, the status texts at the top and the bottom.
- The size of the title, the shift of the copies and the times and size of the bursts, in `build.params`.

## 1. Design tokens

See `tokens/tokens.json`. Near black #0D0E10, pale grey #F5F5F7, cyan #00F0FF, magenta #FF2BD6 and amber #FFB547 [measured]. The face is Inter [chosen] (Black for the title, Bold for the rest); the template uses Space Grotesk and JetBrains Mono. Sizes follow the template's px on a 1920 px wide canvas and are in `build.params`.

## 2. Media and inputs

- The cards are a text file: `# Title` starts a card and the line under it is its line in amber.
- The backdrop is a picture, the same for every card: `reusable/signal-lost-bg.jpg`.
- Music is the user's own file, optional.

## 3. How to make it in VN

See `feasibility.json`. Every card is a clip of the backdrop picture on the main track, as long as the card. The title is three texts of the same words over the card's time: the pale one in the middle and a cyan and a magenta one shifted by 3 px and mixed with `screen`. The glitch is a set of x and y keyframes on each of the three (`glitch_keyframes`): at rest, four shakes 0.06 s apart, at rest. The small texts last the whole video.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. Only the layout, the sizes and the colours were taken; the backdrop picture is ours.

## 7. Open questions

See `unrecovered.json`: the block characters, the colour fringe, the feel of the burst.
