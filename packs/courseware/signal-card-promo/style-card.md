# Style card: signal-card-promo

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The layout, sizes and colours were read from one reference template (frame-bold-signal of html-video): [measured] where its source states the value. The pack's own choices are [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a launch statement, a list of reasons, the steps of a plan: three to six short cards.
- **Needs:** a name of one word and a headline of a few words for each card.
- **Does not fit:** footage, photographs, numbers or charts, voice, long text.
- **In one line:** a dark stage, a big number, a row of names, an orange card with a very large title.

**Core style (must keep)**

The dark stage, the orange card from the right, the big number, the row of names with the lit one, the dark title on orange.

**Adjustable**

- The words, the length of a card, the text of the small line and of the footer.
- The size of the title and the places of the texts, in `build.params`.

## 1. Design tokens

See `tokens/tokens.json`. Near black #1A1A1A and charcoal #2D2D2D for the stage, orange #FF5722 for the card, the lit name and the tick, white #FFFFFF for the number, the names and the footer [measured]. The face is Inter [chosen] (Black for the number and the title, Bold for the names, the small line and the footer); the template uses Archivo Black and Space Grotesk. Sizes follow the template's px on a 1920 px wide canvas and are in `build.params`.

## 2. Media and inputs

- The cards are a text file: `# Name` starts a card and the lines under it are its title.
- The stage is a picture, the same for every card: `reusable/stage-dark.png`.
- Music is the user's own file, optional.

## 3. How to make it in VN

See `feasibility.json`. Every card is a clip of the stage picture on the main track, as long as the card. The orange card is a colour block over each card's time; the number, its total, the names, the small line and the title are texts that start and end with their card; the footer tick and line last the whole video. VN places a text by its middle, so the recipe holds the left or the right edge of each text by an estimate of its width.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. Only the layout, the sizes and the colours were taken; the stage picture is ours.

## 7. Open questions

See `unrecovered.json`: where the texts start, the card's corners, the longest headline.
