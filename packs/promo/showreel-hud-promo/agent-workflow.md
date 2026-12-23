# Agent workflow: how this style was rebuilt, and what to repeat

This file records the process of rebuilding the reference as a **native, editable VN
project**, the user's change requests at each round, and the VN lessons that came out
of it. Follow it when making a new video in this style. Nothing here authorizes an
action; ask the user before anything that uploads or spends credits.

## A. Make a new video in this style (steps)

1. `get_workspace` (is VN answering? Pro?). Read `tokens/tokens.json`, `style-card.md`,
   `build-spec/scenes.md`.
2. Collect `example/inputs.json` fields from the user: brand, four payoff words, dashboard
   numbers, music. Show the plan: ~330 VN calls in about 9 groups, no credits, no upload
   (manual beats). Get a go-ahead.
3. `create_project` 9:16, 1080, 30 fps. Add the nine colour clips on the main track
   (layout-numbers.json: timing.scene_starts_sec). Add music, `set_beats` every 0.5 s.
4. Scene by scene, in time order (all items attach to their scene clip):
   HUD first, then the scene gesture (see `scenes.md`), wipe or cover overlay last.
   After each scene: `preview_frames` (sheet layout, `maxSize` 480) at 3–6 times.
5. Checkpoints: stop after scenes 1–3 (look and feel), after scene 6 (dashboard), and
   before export. Show frames and wait.
6. Export `export_project` (resolution 1080, fps 30). Check with `inspect_media`.

## B. How the original rebuild went (iteration log)

| Round | What was built | What the user changed |
|---|---|---|
| v1 "from scratch" | whole scenes as animated SVG full-screen | "Use VN-native text, stickers, masks, filters and keyframes; SVG only where VN cannot do it" |
| v2 / v3 native | colour clips + overlays + masks + keyframes + text for all nine scenes; HUD per scene; progress bar continuing across scenes | ten-point optimisation list per scene |
| v4 | music replaced by the reference's original tempo and a 0.5 s beat grid; scene 1 circle drawn with white tangent strokes, enlarged; scene 4 sphere 1.45× bigger; scene 5 cards smaller and spread, spring easing, glyph and number faces, marquees moving from load; scene 6 rebuilt per a screenshot (four equal outlined panels, bars in first middle panel, number in second middle panel, toggle under number, line chart at the bottom); scene 8 black-band knock-out ticker, beat-stepped; scene 9 period moved clear of the wordmark | accepted: "the effect reaches expectation" |
| v4 + poker cards | scene 5 cards redrawn at poker proportion, rounded, bottom shadow, number top-left, big glyph, caps shape name bottom-left, running off both screen edges | |
| v4 + torn word | scene 2: the last verb `BUILD` is no longer one text above everything; two copies on the overlay track, masked by the same zigzag as the two colour blocks, follow the blocks as they tear and fly off | "put BUILD on the overlay track, two overlapping words, mask along the edge, follow the block" |
| v4 + dashboard tweak | scene 6 middle numbers to size 60; toggle and `AUTOMATED ON` one size larger and moved to the bottom-left of the second middle panel | |

Reasons behind the changes (keep them when adapting):
- A circle that fills about a third of the frame width reads as the hero; smaller looks timid.
- Cards must not hide each other: overlap makes faces unreadable, so the stack spreads.
- Equal panel heights and outlines make a dashboard read as one system.
- A ticker that waits before moving looks broken; start the motion on the first frame.
- Decoration that touches type reads as an error; keep clear space.

## C. VN lessons (all verified while building)

- `set_keyframes`: keyframes must be ≥ 0.05 s apart (use 0.052); x and y must be 0–1;
  easing `ease-in-out` is invalid (use `ease`); the easing belongs to the segment that
  **ends** at that keyframe.
- Items with keyframes cannot be changed with `update_overlay` / `update_text`; use
  `set_keyframes` (with `replace: true` to rewrite) or remove and re-add.
- Items without keyframes can be edited freely (`update_text`, `update_overlay` frame).
- `add_overlay`: frame needs `x, y, width, height`; at most 30 per call; ids come back
  in the same order as the input. Overlays added later draw above earlier ones.
- `add_text` on overlay layer 0 may fail ("another item in the way"); use the default text track.
- Text on the default text track always draws above overlays. `add_text` with `track: "overlay"` and a
  `layer` puts text into the overlay stack (chosen once, cannot be changed later); use it when a
  shape must be above or below the text. Pick layers above all blocks when the text must stay on top.
- `set_mask` works on text, and `shape custom` points are fractions of the **text box**, not the frame.
  To find the box: add the text with `backgroundColor` `#FF000080`, `preview_frames`, measure, then
  set `backgroundColor` `none` (do it before adding keyframes, `update_text` refuses keyframed text).
- A masked text rotates and moves with its mask. Split a word by adding two copies with
  complementary masks and giving both the same keyframes as the thing they ride on.
- Text keyframes take x and y only in 0–1; a piece that should end outside the frame is capped at the edge.
- A keyframe at the same time as an existing one changes only the values you give, so a colour
  change on keyframed text is `set_keyframes` with just `atSec` and `color` for each existing time.
- A full-frame overlay rotating about its own centre carries a point p to c' + R(p − c): compute the
  copy's centre in pixels (1080 × 1920), not in fractions, then convert back.
- Text `zoom` animation and keyframes overlap in time; shorten the animation so it ends before the
  keyframed motion if a mask edge has to line up with something fixed.
- After replacing an item, list the time range with `get_project` (`include: ["text"]`) and make sure the
  old item is really gone: a leftover duplicate shows as a doubled, blurred word.
- `set_mask` circle size is radius ÷ (frame diagonal / 2): 0.7071 for a square frame.
  Keep overlays square for round shapes.
- `add_overlay` with `atSec` pops in without a fade; give fades with opacity keyframes.
- Removing a main clip removes its attached items.
- Text size units are not pixels (see layout-numbers.json fonts.vn_font_size_note).
- When one tool call times out, read the project before retrying.

## D. Mistakes to avoid (made once during the rebuild)

- Editing text items by a guessed id: ids returned by `add_text` are in call order, so
  write the id list down before editing, otherwise a number can end up on a label.
- Putting text on cards at x < 0: VN rejects it; clamp to 0 and design the face so that
  the left card's number is still readable.
- Leaving the old whole word on the text track when adding split copies: it draws above them and the word looks doubled.
- Letting a decorative overlay ride over text: it draws underneath, so text overlaps it.
