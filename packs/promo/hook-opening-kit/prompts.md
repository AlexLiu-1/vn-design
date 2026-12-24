# Prompts

Variables: `{VIDEO}` the user's talking-head file, `{ASPECT}` 16:9 or 9:16, `{TITLE}`, `{KEYWORD}`, `{LINES}`, `{NUMBER}`, `{THEME}` volt, signal or ocean.

## Plan first
Read `style-card.md`, `checklist.json` and `feasibility.json`. Tell the user: the hook type, the number of VN calls, that nothing is uploaded and no credits are spent. Wait for a yes. If VN cannot do something, say so; do not fake it.

## Build (any hook)
1. `create_project` with {ASPECT}, add {VIDEO} as the main clip, trim to 5 s, mute its speech.
2. Add the dim overlay (layer 0, opacity 0.5).
3. Add back texts below the cut-out layer, `set_cutout_video` on a copy of the video above them, then front texts, then the face-guard copy with the rectangle mask from the style card.
4. Animate with `set_keyframes` (slam, bounce, shake, drift) and flash the dim overlay on each hit.
5. Add music and sound effects from `reusable/vn-presets.json` after checking each id with `search_resources`.
6. `preview_frames` at 0.5 s, 1 s, 2.5 s and the last frame; fix any text that touches the face or is cut off.
7. Export, then check loudness with `analyze_audio` and tell the user what you did not check (listening, other platforms).

## Hook 1: Impact title
"Make a 5 s impact-title hook: {TITLE} slams in behind the speaker at 0.12 s with an impact sound, {KEYWORD} hits in front at an angle without covering the face, then four bottom lines {LINES} pop in one by one."

## Hook 2: Question card
"Make a 5 s suspense-question hook from {LINES}: the first words sit behind the speaker, the last question word in front below the face; the answer line pops in at about 3 s; flash the dim layer on every new line."

## Hook 3: Brand wall
"Make a 5 s authority hook: tiles from `reusable/logos/` appear one by one around the speaker's head with a plop sound, then the title '{NUMBER} + noun' in front and the user's own tile larger at the end."

## Hook 4: Number hook
"Make a 5 s number hook: a counter runs to {NUMBER}, holds, then drops to 1; two labels sit in front of the chest on a layer above the cut-out; then the bottom lines."

## 9:16 tension
"Enlarge the text for 9:16: title about the full width with at most 5 % bleed, front words scale 1.4-2.3 below the face, bottom lines whip in from the left and right edges."

## Theme switch
For a preset palette, first run `vn-design palette show {PALETTE} --pack <pack>` and use the colours it prints for bg, ink, accent, accent-ink and sub as the theme.
"Rebuild with theme {THEME}: recolour the dim overlay, texts and strokes. Text effect packs only change fill; use plain text with colour and stroke keyframes when the whole look must change."
