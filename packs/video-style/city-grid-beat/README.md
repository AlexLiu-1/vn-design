# Style pack: city-grid-beat

One photo cut into a 3x3 grid. After a short title, the cells appear one by one
on the beat of the music, row by row, until the whole photo is back together and
holds to the end. 9:16, 12 seconds.

The result is an editable VN project: nine overlays that all use your photo, a
title, and a music track. Nothing is burned into the picture.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, build parameters |
| [tokens/tokens.json](tokens/tokens.json) | colors and fonts |
| [checklist.json](checklist.json) | acceptance checklist |
| [verification.json](verification.json) | the runs in VN and what they checked |

## Inputs

- `main_image`: your photo. A centered 9:16 part of it is used.
- `title`: up to 20 characters.
- `music` (optional): your own music. Without it, pick a track from VN's music
  library and record its id in `reusable/vn-presets.json` (`music`).

## Cost and privacy

- No credits are spent.
- VN's music library tracks are identified by id; nothing is uploaded.
- With your own music, VN's automatic beat detection uploads the music to VN's
  server; the agent asks first. If you decline, cells appear every 0.5 s.

## Try it

`example/` holds a test-pattern picture, a 120 BPM click track, sample inputs and
the call sequences `vn-design build` generates for them.

## Status

Version 0.4. One run on Windows with VN 0.7.0.287 is recorded in `verification.json` as a pass: the
technical checks passed and the user looked at the nine acceptance items, all of which passed. macOS is
not checked, and no preset ids are chosen yet (`reusable/vn-presets.json`), so a run with the pack as it
is skips the cell animation and uses VN's default title font.
