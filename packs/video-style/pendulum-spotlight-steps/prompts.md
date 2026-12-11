# Prompts and build order (VN first)

Use these with the vn-design skill or by hand in an agent that has the VN MCP tools.
All geometry assumes a 1080x1920 canvas. Positions are fractions of the canvas at the
item centre.

## Prompt for an agent

> Make a 9:16 explainer in the style of `pendulum-spotlight-steps`. Topic: {topic}.
> Hook lines: {5 lines, one accent word each}. Claim: {two-line claim, second line is
> the italic accent}. Steps: {4 steps: title, italic object, one small widget each}.
> Brand: {logo file, wordmark}. Call to action: {text}. Use only native VN items (text,
> overlays with masks, keyframes). Do not use a whole-animation SVG. Build in the order
> in `prompts.md`, preview after each stage, keep every step at least 2.5 s.

## Build order

Always pass `projectId` and the latest `expectedRevision`. Check each stage with
`preview_frames` (`maxSize: 480`).

1. **Project and background.** `create_project` 9:16. Add the cream picture as the main
   clip for the whole length. Add the logo as an overlay top left for the whole length.
2. **Generate keyframes.** Run `reusable/tools/pendulum_kit.py --out <folder>` with one
   `--text name:start:end:LR|RL:widthPx:fontSize` per hook line (alternate LR and RL,
   so each pass uncovers a line). Measure the text width with `get_items` after
   `add_text` and adjust.
3. **Hook text.** `add_text` for each line (extra-bold uppercase, centre). Accent word
   as its own text item in orange or blue. Then `set_keyframes` with the `reveal_*`
   file as `mask`.
4. **Pendulum.** Overlay for the line: tall frame, rect mask on the lower half so the
   rotation pivot sits at the top, colour `line_grey`; `set_keyframes` with
   `rotation_line_01` then `rotation_line_02` (second call without `replace`).
5. **Ball, glow and tail.** Ball: square overlay with circle mask size 0.707. Glow:
   same, larger, feathered, lower opacity. Four ghosts: smaller, feathered, opacity
   falling 0.6 to 0.15. Keyframes: `ball_*` for the ball and the glow, `ghostN_*` for
   each ghost. Put the ball on the highest layer of the group.
6. **Dark overlay.** Black full frame overlay from the start of the transition swing,
   custom mask with `invert: true`, `feather` 25; `set_keyframes` with `dark_hole`
   (then `dark_hole_fade`). Its layer is above the claim text and below the ball.
7. **Claim text.** Two `add_text` items on the overlay track with an explicit layer
   below the dark overlay: bold line and italic serif accent line, starting a little
   after the dot appears so nothing shows early.
8. **Park the ball.** Keyframe the ball and glow from the swing end to the apex
   (`apex_y` in `_meta.json`), ghosts fade out.
9. **Timeline.** Title as two text items (bold + italic). Gray rounded line, orange
   rounded line that reveals downward (reveal mask keyframes). Per step: label (mono,
   grey), title (bold + italic), widget:
   - toggle: gray pill, orange pill, white knob that slides right;
   - copy card: white rounded card, mono prompt text, orange pill button that turns to
     "Copied";
   - terminal chip: dark rounded card, `typewriter-cursor` on the command;
   - progress bar: rounded track + orange fill that grows, pill that shows done.
   Step start times: first step 9.9 s, then +3.2 s each. Dim finished steps with opacity
   keyframes to about 0.35.
9b. **Pages.** Count the steps first. Up to 4: one page. More than 4: build page 1
    with steps 1-4 (or 1-3 when the copy is long), then at the page break fade out all
    page items (0.4 s), restart the title, line, nodes and ball at the top, and load the
    next steps. Give each page its own item set so the user can edit pages
    independently. Never leave a node, label or card of a removed step behind.
    One step = one panel: merge a typed command and its result list into a single
    rounded card (build one tall card; do not stack two cards).
10. **Ball on the timeline.** Ball position keyframes: one per step, ease, 0.4 s.
11. **Outro.** Wordmark (bold + italic accent), ball above it, black pill overlay with
    the call to action, arrow down (text glyph or small overlay).
12. **Audio.** Music from `reusable/vn-presets.json`, volume 0.4, fade out 1.5 s; one
    SFX per event listed in the style card.
13. **Check.** Walk `checklist.json`. Show the user the frames, then export.

## Pitfalls that cost time in the reference build

- `set_mask` cornerRadius is 0-100. 0.2 or 0.5 looks like a square corner.
- `set_mask` cannot change an item that has keyframes. Put `cornerRadius` inside the
  `mask` of `set_keyframes`.
- Keyframes: at most 50 per call, at least 0.05 s apart, inside the item's time range.
  Existing times merge; `replace: true` clears first.
- Custom mask points must stay between -0.5 and 1.5. A polygon whose points lie on one
  line is rejected: use a tiny triangle for the "dot" state.
- Rotation is clockwise-positive: line rotation = -theta, or the line mirrors the ball.
- A round glow needs a square overlay. A wide or tall overlay stretches it.
- Overlays on one track stack in creation order; the text track always draws on top.
- A removed step must take its node, label, hint and sfx with it, and its widget must
  be re-homed into the previous step's panel. Items with keyframes cannot be resized
  by `update_overlay`: delete and add a new overlay, then `set_mask` and keyframes.
- Send keyframes to the right item id: a ball keyframe list sent to the fill bar is
  accepted without complaint.
