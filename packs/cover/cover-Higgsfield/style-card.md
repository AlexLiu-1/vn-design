# Style card: cover-Higgsfield (16:9 YouTube covers in the Higgsfield style)

Tags: **[measured]** pixel thresholds on hi-res covers, **[seen]** looked at, **[inferred]** our reading, **[chosen]** a decision of the pack's authors, **[unconfirmed]** not confirmed. Every number is a starting value, not a hard rule.

## 0. When to use

**The style in one line:** a full-bleed 16:9 frame. One large person (often the same host, with an exaggerated expression and a dramatic pose) or a cinematic still takes one side; the other side holds a huge, tightly leaded headline of 1 to 3 words (5 at most). The accent colour is the **brand colour**: acid lime `#D2FD02` on about 60% of the covers, white or black type with a partner colour on the rest. Series use a fixed template: a vertical bar and title bottom-left, a brand tile top-left, a label top-right, and the lower-right corner left free for the duration badge.

### Core style (must keep) and adjustable parameters

| Must keep | Adjustable |
|---|---|
| Full-bleed 16:9; a close-up person or a cinematic still; skin with texture, shallow depth of field, one motivated light [seen] | The layout (A to F) |
| Headline of 1 to 3 words (5 at most), huge, tightly leaded, upper case [seen, 87 covers] | The headline font: condensed, geometric bold, wide black or italic condensed |
| One accent colour, in 1 to 3 places, never a full background [measured+seen]; lime `#D2FD02` is on 41 of 66 channel thumbnails, 19 have none | **The accent colour itself** (a brand colour) and where it goes: a word, a bar, a highlight box, a chip, a brand tile |
| The subject takes one side, the other side is empty space for the headline [seen] | Subject left or right |
| Nothing in the lowest-right 18% x 14% of the frame [measured: 85 of 87] | The chip text (EP.1, SHORT FILM, NEW ...) |
| Readable at 200 px wide: headline cap height at least 8% of the frame height [measured: smallest 8.2%] | Hand-drawn arrow, handwritten role line, tool icon tiles |
| Expression and pose serve the topic: tutorial or news covers are exaggerated (surprise, laughing, reaching out, flying); Originals and quote covers are restrained [seen, 66 covers] | Who the person is (the user's own photo) |

### The references

87 covers from two sources, **both from one brand**: source 1 is a gallery of 21 covers (a 16-up grid, 4-up grids, one single cover; many with made-up titles), source 2 is 66 real thumbnails of one channel (11 screenshots, 6 each) over about 11 months. The two sources confirm each other on the left margin (4.0% to 4.7%), the bottom margin (7.6% to 8.8%), the bar + title + top-right label structure and the empty lower-right corner. What only source 2 shows (lime on about 60% of covers, the exaggerated host, tool icon tiles, brand tile) is its own finding. Brand accident and style cannot be told apart yet: whether the big person + big headline + strong contrast frame fits other brands needs a third source (another channel). Pictures of the references are not shipped; the third-party people, titles and logos stay out of every cover you make.

### Fits

- YouTube landscape covers: tool releases, tutorials, product reviews, documentaries and interviews, short films and series.
- A subject photo exists (the user themselves, a product or a scene), or the user agrees to an AI-made one.

### Does not fit

- Infographics with a lot of text, collage posters, covers of more than 7 words.
- Vertical 9:16 covers and animated thumbnails.

## 0.1 When something is missing

- **No portrait:** use a product close-up or a scene lead as the subject; layout C (clean proof) or D (cinematic) is easiest; layout A needs two images of the same pose, so skip it without them.
- **Only one image, but layout A (split):** grey, desaturate and darken the left half as "before", keep the right half as "after"; in VN use the same clip twice with two crops (no cutting of the file). [inferred, untested]
- **Too many headline words:** cut to 3; if it still does not fit, move the rest into a chip or sub-line of at most 4 words.
- **A vertical photo in a 16:9 frame:** put the subject off-centre (x 0.55 to 0.95), extend the background or use a vignette on the other side for the headline; do not stretch. [inferred]
- **No UI screenshot or cut-out product (layout C proof):** use a hand-drawn arrow pointing at the subject, or a small card with one number.
- **Font missing:** condensed falls back to BebasNeueBold, geometric bold to Inter-ExtraBold, wide black to PeaceSans or Poppins-ExtraBold (see `tokens/fonts.json`).

## 1. Design tokens

See `tokens/tokens.json` (the checked file) and the longer notes in `tokens/colors.json`, `tokens/fonts.json`, `tokens/type-scale.json` and `tokens/photo-look.json`. Summary:

| Role | Value | Source |
|---|---|---|
| Accent | `#D2FD02` (median of four hi-res covers: `#D4FD00 #D2FD01 #D2FD03 #CEFC04`) | [measured] |
| Text on the accent | `#000000` | [seen] |
| Headline | `#FFFFFF` on dark, `#000000` on bright | [measured/seen] |
| Dark backdrop | near `#0E0F13` | [measured, gallery background] |
| NEW chip | `#FD4949`, white text | [measured] |
| Condensed headline | BebasNeueBold (alt Mohave-Bold, Barlow-Bold) | [chosen] |
| Geometric headline | Inter-ExtraBold (alt Poppins-ExtraBold) | [chosen] |
| Wide black headline | PeaceSans (alt Poppins-ExtraBold) | [chosen] |
| Handwritten label | DancingScript-Regular | [chosen] |
| Chip label | Barlow-SemiBold | [chosen] |
| Headline cap height | 13% to 22% of the frame height (a two-line stack about 13.6% per line, a single big line 22%) | [measured/inferred] |
| Left / bottom margin | 4.7% of the width / 8.8% of the height | [measured] |
| Bar | 2.1% of the width wide, as high as the title ink, 2.7% of the width from the text | [measured] |
| Highlight box | 12.9% of the frame height, hugging the words, black on lime | [measured] |
| Lime EP chip | 15.1% x 15.7% of the frame, right margin 2.8%, top margin 5.2% | [measured] |

## 2. The six layouts (`layouts/layouts.json` has every ratio)

| Layout | One line | Key measurements |
|---|---|---|
| **A split transformation** | left "before", right "after", same pose and framing, headline across the divider | divider at x 50.0%; one headline x 15.8% to 84.2%, y 81.9% to 90.1%, last word lime [measured] |
| **B sunlit editorial** | bright natural light and a concept prop, headline in the sky or on the wall | one lime headline x 59% to 96%, y 7% to 49% [measured] |
| **C clean proof** | a clean backdrop, the subject and one piece of proof (a product, a UI card, a table, a chalk arrow) | one headline x 10.8% to 44.9%, y 32.8% to 58.8%; arrow y 57.9% to 72.8% [measured] |
| **D cinematic spectacle** | a film-poster frame: title and lime bar bottom-left, chip top-right | bar x 4.7% to 6.8%, y 61.9% to 91.0%; text x 9.5% to 54.8% [measured] |
| **E documentary quote** | a dark portrait, a left-aligned quote with the key words on a lime box, a handwritten role and an arrow at the face | box x 7.1% to 50.4%, y 48.6% to 61.5%; first line y 35.6% to 46.9% [measured] |
| **F host reaction** | the host's face large and expressive on one side, a red, black or blue backdrop, a huge condensed headline on the other side or across the top | headline cap height 12% to 25%; brand tile in a corner; sometimes a NEW chip [seen, 13 of 66] |

The grouping into six is our own [inferred]; some covers sit between groups (B and F, C and B).

### Findings from the 66 thumbnails

| Finding | Content | Source |
|---|---|---|
| **Originals template** | bar x 4.0% to 5.0% of the width, bottom at 92.2% of the height, 15.6% high (one line) or 24% (two lines); title left at 8.1%, bottom at 92.4%, cap height 12.7% (one line) or a 23.7% block (two lines); a brand tile top-left; a label top-right on 14 of 16 (outline: SHORT FILM / FEATURE FILM / SPECIAL EP.; filled: EP.1 / EP 2 / BTS); white title (2 gold) | [measured] 14 thumbnails; chip and tile positions [seen] |
| The accent is not unique | lime on 41 of 66 (at least 0.3% of the pixels), 19 have none; those use white or black type and a partner colour (a coral `#D36B53`, a blue box `#0575F1`, gold `#E9D163`, a red NEW chip) | [measured] |
| Tool icon tiles | rounded app-icon squares with a plus between them, about 13 of 66; third-party marks, so the user supplies them and a model never draws them | [seen] |
| Depth overlap | hair or a hat over the headline letters on at least 4 covers: the headline sits behind the subject, which needs a cut-out in VN | [seen] |
| Before / after | halves, often with small tags such as "BEFORE / AFTER"; sometimes wireframe vs real | [seen, 6] |
| Expression and pose | surprise, laughing, a hand at the camera, flying, lying on a prop, pointing at the headline, a finger at the lips; Originals are restrained | [seen] |
| One recurring host | the same person is put in different scenes, which for a user means "my photo, a scene changed by AI" (base image mode I) | [seen] |

## 2.1 The base photo (for a CawCut text-to-image or image-to-image run)

The candid feel of a cover comes from the photo, not from VN. The photo look is written as prompts in `prompts.md` group 2 and as parameters in `tokens/photo-look.json`. With a user photo, edit it (mode I); without one, generate it (mode T); if the photo is good enough, do not generate (mode P).

| Element | What goes into the prompt | Source |
|---|---|---|
| Lens | a close-up, the subject 0.5 to 1 m from the camera, a 24 mm view, the face 35% to 70% of the frame height | [seen]; 24 mm from the skill description [inferred] |
| Eyes and position | looking into the camera, eye line in the upper third (y 0.30 to 0.45) | [seen] |
| Expression | two kinds: tutorial, news and reaction covers (B, C, F) are exaggerated; Originals and quote covers (D, E) are restrained: serious or calm, skin with sweat, mud or water. Never a restrained face on a tutorial cover or a laugh on an Originals cover | [seen] |
| Pose | flying or floating, lying on a prop, reaching a hand at the camera, pointing at the headline or a UI card, holding a product, hands behind the head | [seen] |
| Background | saturated sky blue with clouds (about 9 of 66), deep red (about 4), white seamless or a light studio (about 7), black or a dark studio (the most), simple gradients | [seen, rough] |
| Light | one motivated light with natural falloff and real shadow on one side of the face | [seen] |
| Depth of field | shallow, a soft background; night scenes with bokeh | [seen] |
| Texture | pores, flyaway hair, sweat or dust, a little film grain, no smoothing | [seen] |
| Composition | slightly imperfect: the head may touch the edge, a prop or animal may cover part of the subject | [seen] |
| Colour | warm gold (desert, daylight) or teal-blue night with warm lamps; natural skin; the lime is added afterwards, never in the photo | [seen+inferred] |
| Empty space | lowest-right 18% x 14% empty and low in detail; the headline side calm, evenly lit and without faces | [seen+inferred] |
| Text | no letters, numbers, logos or watermark anywhere in the photo | rule |

The face position and headline zone of each layout are in `tokens/photo-look.json` under `archetype_photo_plan`.

**How it is made:** VN's MCP has no AI image generation, so the base photo comes from CawCut (`text-to-image` or `image-to-image`, default model `gpt-image-2.5-sunburst`, ratio 16:9). Prompts, commands and models are in `prompts.md` group 2. It costs credits: quote with `--estimate` and wait for the user's yes first. **Not verified [unconfirmed]:** the prompts have never been run on a model.

## 3. How to make it in VN

The cover is one 16:9 project: the photo on the main track, text, colour blocks and stickers on top; export, then take one frame. `feasibility.json` lists every effect with its status.

| Effect | How in VN | Status |
|---|---|---|
| 16:9 canvas | `create_project` with `aspectRatio: "16:9"` | supported |
| Base photo | `add_clips`, `scaleMode fill`; a `crop` of 75% pushes the subject to the right and leaves the left for the headline (a source enlarged by 1.33 goes slightly soft); after `replace_media`, redo the crop | crop supported; `replace_media` untested |
| Condensed headline | `add_text`, font `BebasNeueBold`, `textCase upper`; on a 16:9 project `fontSize 46` is about 15% of the frame height (0.0033 H per unit; `fontSize 150` fills 47%); a three-line stack has a line pitch of about 0.153 H at the default `lineSpacing` | supported |
| Geometric or wide headline | `Inter-ExtraBold` or `PeaceSans` (downloaded on first use) | untested |
| One word in the accent | a VN text has one colour: use one `add_text` per line or word. Text `x` is the centre of the text box, so for left-aligned text use the left margin plus half the text width (left margin 5.2% of the width gave x about 0.203 for the first two lines and 0.159 for a shorter third) | approximate, checked |
| White text on a busy photo | `shadowColor #000000B3`, `shadowBlur 30` | supported |
| Long headline (5 or 6 words) | a small label (`fontSize 18` to 34, for example "HOW TO") plus a 3 or 4 word big headline; a 14-character line at `fontSize 34` is about 0.44 W wide | supported |
| Accent box with black text | `add_text` with `backgroundColor #D2FD02` and `color #000000`; a space before and after the text gives the padding (a small label: `fontSize 18`, `letterSpacing 2`; a whole-word box: `fontSize 62`, box about 0.30 H high and 0.44 W wide); the box sticks out about 0.03 W on each side, so shift the text x left by that much | supported; the padding is VN's |
| Accent bar | `add_overlay` solid `#D2FD02`, `frame` from `layouts/layouts.json` | untested |
| Chips (EP.1, FEATURE) | a colour block (`add_overlay`) plus text; rounded corners need `set_mask`; the outline chip uses `set_clip_appearance` border | approximate / untested |
| Arrow | a white arrow sticker (candidates in `reusable/vn-presets.json`), recoloured with `update_overlay svgColors` | approximate: no chalk texture |
| Handwritten role | `DancingScript-Regular` | approximate |
| Headline behind the subject | build the main track, then `add_overlay` the same image and `set_cutout_image method quick` (local, free); the headline is `add_text` on `track overlay` with its `layer` below the cut-out overlay. A big headline is `fontSize` about 90 (cap height about 30% of the frame height). One word's last letter hidden by the neck still reads at 5% to 10% hidden; fully hidden it reads wrong, so move the text left a little and look | supported, checked on one image; a cut-out method other than `quick` may cost credits |
| Split transformation | one source twice, `add_overlay` with `crop` of the left and right half, plus a thin dark block as the divider | untested |
| Photo look (24 mm candid, skin texture, light falloff) | **VN cannot make it**: it comes from the photo | impossible |
| Tool icon tiles | the user's logo files as `add_overlay`, rounded with `set_mask`; the plus is an `add_text` | untested; third-party marks the user supplies |
| Right-top labels | outline: `add_text` plus `set_clip_appearance` border; filled (EP.1, BTS): `add_text` with `backgroundColor` lime, white or yellow and black text | untested |
| Red NEW chip | `add_text` with `backgroundColor #FD4949`, white `Barlow-SemiBold`; angle and corner via `rotation` / `set_mask` | untested |
| Brand tile top-left | the user's logo image plus a lime block (`set_mask` for the corner) | untested; the user supplies the logo |
| Italic condensed headline | `BebasNeueBold` with the text italic switch | untested |
| Originals template | ratios in `layouts/layouts.json` -> `D_cinematic_spectacle.originals_template`; bar as an `add_overlay` block, title as `add_text` `Inter-ExtraBold` | possible in theory, not laid out |
| AI base image | VN has none: CawCut `text-to-image` / `image-to-image`, download, then `add_clips` | not run |
| Export a still | `export_project` to mp4, then `extract_frame` to a PNG (or `set_cover`) | approximate, not run |
| 200 px phone preview | resize locally to 200 px wide and paste a duration badge | local tool, not VN |

### 3.1 The test cover (version 0.3.1)

One user photo (a figure on grass, 1922 x 1080) and a six-word headline, VN only, no CawCut. Four versions, each its own VN project:

| Version | Idea | Key numbers | At 200 px |
|---|---|---|---|
| V1 | F host reaction: three lines on the left and a lime "HOW TO" label | `crop {0,0,0.75,0.75}`; `fontSize 46`; x 0.203 / 0.203 / 0.159, y 0.237 / 0.39 / 0.543 | the steadiest, reads at once |
| V2 | D Originals: two lines bottom-left, a bar, a frosted label top-right | bar as `add_overlay`; shadow on the title; label x 0.89 | small type, the least punch |
| V3 | the headline behind the subject | cut-out overlay and `track overlay` text; main word x 0.343; the label is smaller so it does not cover the second line | the most punch |
| V4 | the highlight box: black on lime plus white type | label `fontSize 34` x 0.28 y 0.2; boxed word `fontSize 62` x 0.282 y 0.44; last word `fontSize 44` x 0.16 y 0.69 | the strongest contrast, the clearest small |

These numbers are starting points for that one photo, not rules: a character is about 0.043 W wide at `fontSize 46` in BebasNeueBold; lay out, run `preview_frames`, measure and then adjust x.

Lessons:

- When the subject is centred and no side is clear, a 75% `crop` that pushes the subject right is cheaper than moving the text.
- Do not keep changing one project: build each version as its own VN project, compare them in one picture (2 x 2 plus a 200 px row), then export one. The free plan limits the number of projects, so run `list_projects` first.
- In V3 the main word's last letter was fully hidden at x 0.388, half hidden at 0.358 and clear only at 0.343: preview after every move.

## 4. Cost and privacy

- VN Pro: not needed (the chosen fonts and stickers are free).
- Credit step: a CawCut base image, optional; quote with `--estimate` and get the user's yes first. CawCut is VN's own product: it needs a sign-in and costs credits. Laying out in VN costs nothing.
- Upload step: image-to-image uploads the user's own portrait to CawCut: ask first. Modes P and T upload nothing; the VN work is local.
- The reference covers are never shipped and never uploaded as a generation reference.

## 5. Acceptance checklist

`checklist.json` holds the 12 items: full-bleed 16:9, word budget, headline typeset in VN, one accent colour in 1 to 3 places, expression matches the topic, the subject and the empty headline side, cap height at least 8%, an empty lower-right corner, a 200 px check with a duration badge, the user's own logos, skin texture without garbled AI text, and nothing copied from a reference.

## 6. Do not copy

The people, headline texts, characters, brand logos and the exact chip texts of the reference covers. Learn composition, type proportions, colours and layout logic only.

## 7. Open questions

`unrecovered.json` has them. In short: the base-photo prompts have never been run on a model (candid texture, the closest model, whether image-to-image keeps the person); rounded chips, `replace_media` and the still export are untried; the quick cut-out is checked on one portrait only; the fonts are guesses by eye; and both sources are from one brand, so whether the style is general needs a third source.

## Version history

- 0.4 (2026-12-18): rewritten in English for spec 2.1 and the `cover` pack kind: new `tokens/tokens.json`, `checklist.json`, `feasibility.json`, `unrecovered.json`, `verification.json`; the CawCut layer is documented in `prompts.md` and declared off in the manifest because the pack uses no generation references; the intro pages and Chinese files are gone.
- 0.3.1 (2026-12-04): the first test cover (4 versions): the quick cut-out works, BebasNeueBold size and width calibrated, whole-word box, long-title split and shadow written as rules, the usage flow.
- 0.3: a second source of 66 channel thumbnails: the accent is a brand colour, not a law; expressions split into exaggerated and restrained; layout F, the Originals template, tool icon tiles and label chips.
- 0.2: the base-photo look (`tokens/photo-look.json`, prompts group 2, modes T / I / P).
- 0.1: first version from 21 covers: five layouts, tokens, VN preset candidates.
