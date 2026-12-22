# Motion reel promo: style card

A 15 s landscape reel made of 13 flat colour scenes. Everything is a timeline template: the scenes, their times and the motion are fixed; the words, the five colour roles and the page colours change.

## Look

- Flat scenes only: paper, ink, accent, blue, yellow and pink fill the whole picture, one colour for each scene, so a cut is a colour change.
- Small HUD labels sit in the four corners of most pages (a title, a year tag, a section label, a counter); the big words are a heavy display face (Russo One), small labels in Inter and one italic serif tag (Playfair Display) in accent.
- Drawings are our own SVGs with a reason each: a floor with a bouncing ball, register crosses, a shape morph, a halftone ring, ribbons, a toggle and a dashboard, quick icon flashes and an end ball. The cube burst is a rendered clip.

## Colour roles (tokens)

- `ink` #0C0C0F: dark pages, text on light pages, most line drawings.
- `paper` #EDE8DB: light pages and text on dark pages.
- `accent` #FC491B: the orange page, the ball, highlights, the italic tag.
- `blue` #1B33EF: the cube page and a few shapes.
- `yellow` #FFC726 and `pink` #FCACC8: the quick flash pages and small shapes.
- A theme (`mint`, `navy-cream`) changes these roles for the page colours, the texts and every svg that carries one of them.

## Motion

- Rhythm: slow first scene (1.6 s), then pages of 1.4 to 3.1 s, then six flashes of 0.18 s, then a long end page.
- Type: three words slide in from three sides and fly off the page together; a counter flips five numbers in 0.06 s steps; the end title types letter by letter.
- Shapes: a circle grows from a small dot to cover the picture (the cut into the next page); a band grows from the middle for the first cut.

## What the user brings

Only words (a title, labels, timecodes, three big words, an end title, three footer lines) and, optionally, a theme. Nothing here uses the user's pictures or sound.

## What it is not

Not an edit of footage and not a caption style. No music is included; add your own.

## VN version

The cube burst was made with VN's three.js scene support (Windows 0.7.2.313, macOS 1.9.0 or newer). The pack ships it as a rendered clip, so replaying the recipe does not call the 3D tools, but the minimum version is kept at that level so a pack author can regenerate the clip.
