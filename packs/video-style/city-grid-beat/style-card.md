# Style card: city-grid-beat

Sources of numbers: [measured], [seen], [inferred], [chosen], [unconfirmed].
This pack was designed by its authors, not copied from a reference, so its values
are design decisions marked [chosen].

The data files are the source for tokens (`tokens/tokens.json`), rules
(`rules.json`), how VN makes each effect (`feasibility.json`), acceptance
(`checklist.json`) and open questions (`unrecovered.json`). This card explains
the choices; it does not repeat the values.

## 0. When to use

- **Fits:** one strong photo (a city at night, a landscape, a product shot) that
  you want to turn into a short, rhythmic reveal for vertical video.
- **Needs:** one photo of at least 1080 px on the short side; a title; music with
  a clear beat.
- **Does not fit:** several photos (use a slideshow), talking video, anything
  longer than about 20 seconds.
- **In one line:** a 3x3 grid of the same photo, revealed cell by cell on the beat.

**Core style (must keep)**

The rules are in `rules.json` (R1 to R5). In short: one photo cut into a grid that
tiles the canvas, cells on the beat, a short title before the first cell, and
everything still editable in VN. The grid, not the photo, is what makes the style:
keep it even when you change the photo.

**Adjustable**

- Grid size (rows and columns), reveal order (row-major, column-major, spiral).
- Title text and color; background color.
- Length (default 12 s) and intro length (default 1 s).

## 1. Design tokens

See `tokens/tokens.json`. The accent #FFD400 is a warm yellow that stays
readable on black; the title font Montserrat is a plain geometric face (the
closest VN font is chosen once in `reusable/vn-presets.json`, `title_font`); the
background is black so the grid's edges stay crisp. [chosen]

## 2. Media and inputs

- `main_image`: the user's photo. Only a centered 9:16 part is used, so keep the
  subject near the middle.
- `title`: up to 20 characters.
- Music: a VN library track (chosen once, id in `vn-presets.json`) or the user's
  own file.

## 3. How to make it in VN

See `feasibility.json`. The grid is nine overlays of the same photo, each with
its own frame and crop, added in one call; cells land on VN's beats or, without
them, every 0.5 s. Replacing the photo later is approximate: VN replaces each
cell separately.

## 4. Cost and privacy

- Pro resources: none. Credit steps: none.
- Upload: only automatic beat detection on the user's own music.

## 5. Acceptance

See `checklist.json` (C1 to C9).

## 6. Do not copy

Nothing here comes from a third-party work. Do not add someone else's photo or
music to a public copy of this pack.

## 7. Open questions

See `unrecovered.json`.
