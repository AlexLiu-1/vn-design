# Style card: split-panel-quotes

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The layout, sizes and colours were read from one reference template (frame-electric-studio of html-video): [measured] where its source states the value. The pack's own choices are [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a quote, a saying, a testimonial, a principle: three to six short cards, one sentence each.
- **Needs:** a name for the speaker and a quote of at least two lines.
- **Does not fit:** footage, photographs, numbers or charts, voice, long text.
- **In one line:** a white panel above a blue one, and a large quote that crosses the seam.

**Core style (must keep)**

The split of white and blue at the middle, the bar on the seam, the quote across it with the colour changing at the seam, the name at the bottom left.

**Adjustable**

- The words, the length of a card, the small line under the name and the two marks.
- The size of the quote and the places of the texts, in `build.params`.

## 1. Design tokens

See `tokens/tokens.json`. White #FFFFFF, near black #0A0A0A and blue #4361EE [measured]. The face is Inter [chosen] (Black for the quote, Bold for the rest); the template uses Manrope. Sizes follow the template's px on a 1920 px wide canvas and are in `build.params`.

## 2. Media and inputs

- The cards are a text file: `# Name` starts a card and the lines under it are its quote.
- There is no picture: the cards are colour.
- Music is the user's own file, optional.

## 3. How to make it in VN

See `feasibility.json`. Every card is a white colour clip on the main track, as long as the card. The blue panel and the bar are colour blocks over the card's time; the quote, the name, the small line and the marks are texts that start with the card, after a delay. The quote is wrapped by the recipe and cut at the seam into two texts (`page_titles` with `split`), so that its lines above the seam are black and its lines below white. VN places a text by its middle, so the recipe holds the left or the right edge of each text by an estimate of its width.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. Only the layout, the sizes and the colours were taken.

## 7. Open questions

See `unrecovered.json`: the longest quote.
