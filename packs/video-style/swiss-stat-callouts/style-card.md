# Style card: swiss-stat-callouts

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
Every size, place, colour and length here was read from the source of the `vignelli` example of HyperFrames (its CSS and GSAP timeline) and is [measured]; VN's font sizes were converted from pixels with a factor [inferred] from two earlier runs. The data files hold the values; this card explains them.

## 0. When to use

- **Fits:** one person speaking to the camera about a few numbers: a survey result, a product launch, a report, a short opinion with facts.
- **Needs:** an upright talking-head video, its captions, and the moments when each number is said.
- **Does not fit:** a video without a speaker, many speakers, landscape footage (the example's landscape sister, [`swiss-grid-stat-cards`](../swiss-grid-stat-cards/), is another layout), a warm or decorated look.
- **In one line:** the speaker full screen, numbers in white boxes with red bars, one charcoal takeover with a red column, black-on-white captions, curtains.

**Core style (must keep)**

The speaker full screen; callouts that slide in with the words; white boxes, a red bar or column, black heavy type; a charcoal full-screen takeover with a huge white number; black capitals in white caption boxes; only white, black, charcoal #1A1A1A and red #CC0000.

**Adjustable**

- Which callout kind each number gets, and when; the brand name.
- Sizes, places and lengths in `build.params`.

## 1. Design tokens

See `tokens/tokens.json`. White #FFFFFF, black #000000, charcoal #1A1A1A and red #CC0000 [measured]. The example sets Helvetica Black and Bold; VN has neither, so the pack uses Inter Black and Inter Bold [chosen]. The picture is 1080 x 1920 [measured] and the example lays it out on 6 columns of 180 px with 90 px margins [measured].

## 2. Media and inputs

- The talking-head video, upright, with its sound.
- Captions: a transcription grouped by `vn-design captions group --max-words 3`.
- Callouts: the agent writes them from the captions: when a number is said, the callout starts with the words and ends shortly after.

## 3. How to make it in VN

See `feasibility.json`. Measured from the example and rebuilt with VN's tools:

| Part | In the example [measured] | In VN |
|---|---|---|
| Panel | white 540 x 240 px at the bottom left, 200 px from the bottom; red bar 20 px; number 120 px weight 900, label 32 px weight 700 capitals; in from the left 0.8 s, out to the left 0.6 s | two colour blocks and two texts at the callout's time; the blocks wipe in from the left and out to the left (solid), the texts slide |
| Takeover | whole picture #1A1A1A; red column 180 px on the right; number 400 px weight 900 white; label 80 px capitals; in from the right 0.8 s, number rises 1 s; out to the left 0.8 s | two colour blocks and two texts; the blocks wipe in from the right and out to the left (solid), the texts rise in and slide out |
| Side note | white box 360 px wide at the top right, 400 px from the top; black bar 10 px; red highlight 64 px weight 900; line 48 px weight 700, set right; in from the right 0.8 s, out 0.6 s | two colour blocks and two texts (VN gives a text one colour) |
| Brand | name 64 px weight 900, spacing 10 px, 100 px from the bottom; red rule 8 px that draws from the left 0.8 s | a text and a colour block; rise and reveal from left |
| Curtains | a charcoal panel sweeps left to right (0.2 s in, 0.4 s out) just before a takeover, a red one just after | full-picture colour blocks, 0.8 s, wipe in from the left and out through the right, solid |
| Captions | black capitals 64 px weight 900 on a white box, red top edge 8 px; at most 3 words; centred, bottom edge 672 px from the bottom | imported captions, black on a white background, capitals; no red top edge (VN has one background colour) |

VN places a text by its middle, so the recipe estimates the width of each number and label and holds its left edge (or, for the side note, its right edge) at the example's padding. Texts and captions are on VN's text track above the overlays, so a curtain passes under them.

## 4. Cost and privacy

No Pro resources, no credits, no uploads. A local transcription is free.

## 5. Acceptance checklist

See `checklist.json`.

## 6. Do not copy

Nothing of the example is copied: not its words, its numbers, its brand, its code or its media. Its layout, sizes, colours and timing were measured and rebuilt.

## 7. Open questions

See `unrecovered.json`: the size factor, where VN puts a text, the animations, the curtains.
