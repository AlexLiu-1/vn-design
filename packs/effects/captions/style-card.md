# Captions effects: style card

## Look

- **Page:** one plain colour, #262626 by default.
- **Captions:** VN captions from the user's SRT, Inter SemiBold at size 19, white #FFFFFF, a soft shadow, centred at 85% of the height.
- **Accent:** one colour, yellow #FACC15 by default.
- **Dim and bar:** the dimmed caption is #FFFFFF59; the redact bar is #0A0A0A.

See `tokens/tokens.json`.

## Effects

- `underline`: a rounded bar under the word being spoken. It slides to the next word in about 0.15 s and hides between captions.
- `marker`: a translucent accent block (80% opacity, about three quarters of the line high) behind the caption's keyword; it grows from the word's left edge in 0.25 s and stays until the caption ends.
- `redact`: the caption is uncovered word by word in 0.12 s steps; a near-black bar #0A0A0A covers the rest of the line and shrinks from the left.
- `dim-progress`: the caption at 35% white; a white copy over it is uncovered word by word and stays.
- `stamp`: the caption's keyword is hidden by an inverted mask on the caption and stamped over by a red #EF4444 copy, tilted -8 to -4 degrees, and a rounded red frame (an SVG outline: VN has no outline rectangle) that slams down from 1.6 times its size in 0.09 s and settles; the frame sits a little low (0.6% of the height) to follow the tilted letters.
- `drop`: the caption is made clear (it stays in the project, editable); a plain text a word falls 9% of the height from above, tilted up to 4 degrees, and lands with a back-out easing in 0.24 s; 0.2 s before the caption ends the words fall out and fade.
- `emoji`: a colour emoji (a plain text at size 26) above the word, scaling up in 0.15 s; the emoji are given to captions words with `--emoji word=glyph`, or a sparkle goes over each caption's keyword. Emoji look like the system's emoji font (Windows and macOS differ).
- `speaker`: the caption is made clear; over it a copy in the speaker's colour at 40% and a full-colour copy uncovered word by word. Speakers take #FACC15, #38BDF8, #F472B6 and #4ADE80 in the order they first speak.
- `weight`: the caption is made clear; a light copy of each word (Inter Regular, white at 70%) stays all caption long; a heavy copy (Inter ExtraBold, white, shadow) fades in over 0.08 s when the word starts and out 0.08 s before the next word, so only one heavy word shows.
- `slice`: the caption is made clear; each word is two plain texts, the top and the bottom one with a mask over its half; the top mask opens from the left and the bottom from the right in 0.2 s.
- `blur-in`: the caption is made clear; a plain text a word starts at 35% white inside a white shadow of blur 90, and within 0.2 s the shadow turns the normal dark one (blur 30) and the word full white. VN texts have no blur, so the halo is a shadow.
- `stack`: the caption is made clear; a plain text a word, set two words a line with the caption's keyword (the longest word, or the ones given) on a line of its own at 1.7 times the size in the accent; the block is centred on y 0.5 and each word rises 1.2% of the height into place in 0.14 s. A caption may take several lines here.
- `teleprompter`: the caption made clear; a plain text a caption for the whole video, lines 12% of the height apart; 0.3 s before a caption starts the lines scroll up so that it sits at the middle (y 0.5), full white, the lines next to it at 42%, the next ones at 16% and the rest hidden.
- `timeline`: the caption made clear; a plain text a word that moves left at a fixed speed (0.26 of the picture's width a second, size 14; the recipe stops when two words of a caption would touch) with x keyframes from the right edge to the left edge, so each word is at the middle (under a thin playhead bar) at the middle of its time and the gaps between captions show as space; the word under the playhead is in the accent.
- `karaoke`: an accent copy over the white caption is uncovered across each word through its time.

## How it is built

- Words as texts of their own: VN centres the ink of a text (from its tallest letter to its deepest) on its y, so a word placed at its caption's y sits off the line when it has a descender or no ascender. `captions words` gives each word an `inkY` that puts its baseline on the line's; the effects that draw a word as a text of its own (stamp, drop, weight, slice) use it.

- The captions are imported with import_srt. A canvas-sized colour block carries a rounded rectangle mask; set_keyframes moves and resizes the mask from word to word (underline, marker, the redact bar).
- VN draws texts above every overlay: a block can sit behind the words, never over them. What covers or recolours words is a plain text over the caption (the same words, place and size) whose own mask grows word by word (dim-progress, karaoke), or a mask on the caption itself (redact).
- Each caption's time is shared evenly over its words, as VN's own word animations share it. A caption takes one line.
- The word places come from the face's glyph widths (vn-design captions words); VN kerns, so a bar can sit a few pixels off.

## Names

Effects that VN has of its own are not repeated here (see `feasibility.json`).
