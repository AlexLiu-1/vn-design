# Style card: city-grid-beat

Sources of numbers: [measured], [seen], [inferred], [unconfirmed]. This pack was
designed by its authors, not copied from a reference, so its numbers are design
decisions marked [inferred].

## 0. When to use

- **Fits:** one strong photo (a city at night, a landscape, a product shot) that
  you want to turn into a short, rhythmic reveal for vertical video.
- **Needs:** one photo of at least 1080 px on the short side; a title; music with
  a clear beat.
- **Does not fit:** several photos (use a slideshow), talking video, anything
  longer than about 20 seconds.
- **In one line:** a 3x3 grid of the same photo, revealed cell by cell on the beat.

**Core style (must keep)**

- One photo, cut into a 3x3 grid that tiles the whole 9:16 canvas without gaps.
- Cells appear on beats, in reading order, at least 0.4 s apart.
- A short title on a black background before the first cell.

**Adjustable**

- Grid size (rows and columns), reveal order (row-major, column-major, spiral).
- Title text and color; background color.
- Length (default 12 s) and intro length (default 1 s).

## 1. Design tokens

- Accent color #FFD400 [inferred], used for the title.
- Title font Montserrat [inferred]; the closest VN font is chosen in
  `reusable/vn-presets.json` (`title_font`).
- Title size 6% of the frame height [inferred].
- Background black.

## 2. Media and inputs

- `main_image`: the user's photo. Only a centered 9:16 part is used, so keep the
  subject near the middle.
- `title`: up to 20 characters.
- Music: a VN library track (chosen once, id in `vn-presets.json`) or the user's
  own file.

## 3. How to make it in VN

| Effect | Status | How |
|---|---|---|
| 3x3 grid from one photo | supported | one `add_overlay` call with nine overlays, each with a `frame` (its place) and a `crop` (its part of the photo) |
| Cells on the beat | supported | beats from `analyze_music` (VN's own beats), or a fixed 0.5 s interval |
| Cell entrance animation | untested | `set_animation` on each overlay with the `cell_in` preset |
| Title | supported | `add_text` with the default text style, in the accent color |
| Replace the photo later | approximate | VN replaces each cell separately; nine replacements plus nine crop updates |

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
