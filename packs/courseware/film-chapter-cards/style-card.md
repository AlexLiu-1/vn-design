# Style card: film-chapter-cards

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
The colours and the layout idea were read from one reference template (frame-light-leak-cinema of html-video): [measured] where a tool read the value. Sizes follow the template's px [measured].

The data files are the source for tokens (`tokens/tokens.json`), rules (`rules.json`), how VN makes each effect (`feasibility.json`), acceptance (`checklist.json`) and open questions (`unrecovered.json`). This card explains the choices; it does not repeat the values.

## 0. When to use

- **Fits:** the title cards of a short film or a chapter list: an opening, chapter names, a place and a date, a quiet announcement.
- **Needs:** a list of cards, each a title of a few words and one short line.
- **Does not fit:** footage, photographs, numbers or charts, voice, anything fast or bright.
- **In one line:** a warm grainy glow, a cream serif italic title on the left with a small CHAPTER line above and an italic line under it, small typewriter captions along the top and the foot, a slow fade.

**Core style (must keep)**

The wide 2.35:1 frame, the dark warm backdrop with an amber glow, the cream serif italic on the left, nothing else.

**Adjustable**

- The size and place of the title and the line, the length of a card, the fade.
- The backdrop picture: another glow made in the same colours.

## 1. Design tokens

See `tokens/tokens.json`. The card is a dark warm brown #1A0D08 [measured]; the type is cream #F5E9D6 [measured]; the backdrop picture is built from the amber glow #FFB547 and the coral #D97757 [measured] on that brown. The face is Lora [chosen], a serif with brush-like curves that VN has in an italic (`title_font` and `label_font` in `reusable/vn-presets.json`); the template uses EB Garamond, which VN does not have. The small captions use Special Elite, VN's typewriter face [chosen], for the template's IBM Plex Mono (`chip_font`). Sizes follow the template's px of a 1600 px wide frame and are in `build.params`: 18 for the title (5.25% of the width for an em), 5 for the line, 2 for the small captions [measured in VN: 0.29% of the width for a unit of size for Lora italic, 0.135% for one letter of Special Elite].

## 2. Media and inputs

- The cards are a text file: `# Title` starts a card and the line under it is the small line.
- The backdrop is a picture, the same for every card: `reusable/glow-warm.jpg`.
- Music is the user's own file, optional.

## 3. How to make it in VN

See `feasibility.json`. Every card is a clip of the backdrop picture on the main track, filled to the wide frame and as long as the card. Each title, each line under it and each small line above it (CHAPTER I, II, ...) is a text that starts and ends with its card; the title and the small line above it fade in and out. Three scratches (thin cream blocks) and six small captions (three along the top, three along the foot) last the whole video. VN places a text by its middle, so the recipe holds the left or right edge of each text by an estimate of its width (title_text left, right, em, monospaced). The grain is in the backdrop picture.

## 4. Cost and privacy

No Pro resources, no credits, no uploads.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the reference template is copied: not its text, its code or its media. Only the layout idea and the colours were taken; the backdrop picture is ours.

## 7. Open questions

See `unrecovered.json`: whether the estimated text widths hold, whether a two-line title sits right, whether the line under the title needs a fade of its own, and whether the backdrop is sharp enough.
