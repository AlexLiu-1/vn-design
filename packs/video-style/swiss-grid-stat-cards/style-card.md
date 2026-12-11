# Style card: swiss-grid-stat-cards

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The layout, sizes, colours and timing were read from one reference template (frame-swiss-grid of html-video): [measured] where its source states the value. The pack's own choices are [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** a talking-head explainer with numbers to show: a survey result, a few findings, a product claim.
- **Needs:** a wide video of one person speaking, and two or three numbers that the person says.
- **Does not fit:** an upright video, footage with no speaker, a long list of numbers, anything that wants colour.
- **In one line:** a speaker in a moving frame over a fine grid, with gold-edged stat cards and navy captions.

**Core style (must keep)**

The grid page, the frame that moves to the free side, the light cards with a gold left edge and a gold number, navy type and captions.

**Adjustable**

- The places and sizes of the cards, the places of the frame, the lengths of the moves and the intro.
- The kind of card: a plain card, a card with a bar, a card with squares.
- The texts, and the colour of the cards only inside the five colours.

## 1. Design tokens

See `tokens/tokens.json`. Light grey #F2F2F2 for the page and the cards, off-white #F5F5F5 for the intro, navy #0A1E3D for type, rule and caption box, gold #D4A017 for the numbers, the edge and the bar, and #E0E0E0 for the track of the bar [measured]. The face is Inter [chosen] (Black for numbers and the intro title, Light for labels and the line under the title, Bold for captions); the template uses Helvetica, which VN does not have. Sizes follow the template's px on a 1920 px wide canvas and are in `build.params`.

## 2. Media and inputs

- The talking-head video is an overlay with its own sound; it is also what sets the length of the video (`facts.source.durationSec`).
- The backdrop is `reusable/grid-bg.png`, the same picture for the whole video.
- Captions are the user's SRT, optional.
- The callouts are facts written by the agent from the words of the speaker.

## 3. How to make it in VN

See `feasibility.json`. The main track is the grid picture. The talking head is an overlay with a frame; it has x, y and scale keyframes that move it to the place of each callout's kind. Its rounded corners (8 px) and shadow (`0 20px 40px` at 30%) are two svg overlays, the shadow below it and four corners in the page colour above it, with the same places and times (width and height in place of scale). The intro is an off-white block over everything, a navy rule revealed from the left, and two texts. A card is three colour blocks (a soft shadow, the card, the gold edge) and two texts; a bar is three blocks; four squares are seven blocks. Blocks are revealed from the side they sit on; the texts slide. VN places a text by its middle, so the recipe holds the left edge of each text by an estimate of its width.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. The layout, the sizes and the colours were taken; the backdrop picture, the example texts and the example captions are ours.

## 7. Open questions

See `unrecovered.json`: where the texts start, the frame and the sound.
