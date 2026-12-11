# Prompts: beat-photo-stack

Language note: the explanations in this file are in English to match the rest of this pack; the prompts for the model are in English too.

Groups 1 (script) and 5 (camera, light, art style) are not used: this pack does not depend on CawCut.

## Group 2 - Opening and ending (Agent operating VN)
None. The style has no opening or ending: cards start on the first beat and the last card stays to the end of the video.

## Group 3 - Captions, transitions, effects (Agent operating VN)
Corner text and brackets are static for the whole video (no animation). Cards enter with a hard cut, no transition. The only effect is the horizontal blur on the background.

## Group 4 - Music and sound (Agent operating VN)
One track covering the whole video. Cards are placed on the beat grid with interval = 60 / BPM / k (k in 1..4, interval 0.15-0.30 s). The MCP volume cap is 1.0; the measured export was about -20.9 LUFS, so tell the user the loudness is low and can be raised in VN's panel.

## Paste-ready Agent prompt
```
You are building a "Beat Photo Stack" short in VN. Read style-card.md first and follow its rules (PP-*) and the build steps in section 6.
- Canvas 16:9, 30 fps. Background: one clip on the main track, fill, horizontal blur 40, muted.
- Music: if the user supplied a track, call analyze_music. Do NOT call detect_beats on the user's own file without asking (it uploads the music).
- Run: node tools/make_slot_table.js --duration <s> --bpm <bpm> --beats <beat list> --photos <n> --out slots.json. Add cards with add_overlay in batches of at most 8 (oldest first), then update_overlay with the fit box from the table.
- Add the six static texts (four corner words + two brackets) with add_text, above the cards.
- Preview at several times, show the user, then export. Do not claim the beat lock is ear-checked: it was only measured.
```

## Operating rules for the Agent (spec v2 section 8)
1. Keep the project open in VN so the user can watch and edit at any time.
2. Stop and show the user at three points: after the rough cut, after the style is applied, and before export.
3. Before each action, read what the user changed (get_project_changes), tell them, and never overwrite their edits.
4. Stay parametric: use trim, speed, text and overlay parameters; do not burn text into the video unless VN cannot express it and the user has been told.
5. Preview after every visual change (preview_frames) before reporting it done.
6. For batch work, state the plan first (steps, credits, uploads) and wait for the user's confirmation.
7. If VN cannot do something, say so; do not fake it.
