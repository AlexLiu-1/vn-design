# Prompts: through-the-year-recap-video-style

Language note: the explanations in this file are in English to match the rest of this pack; the prompts for the model are in English too.

Groups 1 (script) and 5 (camera, light, art style) are not used: this pack does not depend on CawCut.

## Group 2 - Opening and ending (Agent operating VN)
Opening: year knockout roll-in, then a zoom through the digits into the picture (0.1-5.2 s, three matte files in assets/). Ending: one calm final shot of about 1.4 s, then a fade to black.

## Group 3 - Captions, transitions, effects (Agent operating VN)
Title card and four corner labels are VN text with fade or slide-in; fast cuts are hard cuts. Exact fonts, sizes and times are in tokens/tokens.json and the params file.

## Group 4 - Music and sound (Agent operating VN)
Music: trimStart so the drop lands just after the first cut (about 12.45 s in the measured build); volume 0.75, fade out 0.6 s. Narration: two short lines, local voice by default. Beat rule: the cut sits on the beat, at most 1 frame early; check the median lag on the export (0-33 ms).

## Paste-ready Agent prompt
```
You are building a "Through the Year" year-in-review mini-vlog in VN. Read style-card.md first (its opening block and sections 0.4 and the step-by-step flow) and follow its rules (A*).
- Prepare footage locally with tools/make_slices.sh (landscape) or tools/make_child_slices.sh (portrait), then tools/gen.js to build the add_clips lists (at most 30 per call).
- Opening: use the three files in assets/ (matte roll, static matte, zoom matte). Changing the year or font needs the matte scripts (`tools/make_matte.js` and the others, Node) and the user's `.ttf` font file.
- Titles and corner labels are VN text (add_text / update_text); the year inside the knockout opening is a matte graphic, not text.
- Narration: default to the local Windows voice. Ask before generate_tts (needs sign-in, costs credits). Ask before detect_beats on the user's own music.
- Footage with other people's likeness (especially minors): everything stays local; no cloud transcription, no uploading frames.
- Preview, show the user, export, then run tools/check_export.sh and tools/beat_cut_check.js and report measured values only.
```

## Operating rules for the Agent (spec v2 section 8)
1. Keep the project open in VN so the user can watch and edit at any time.
2. Stop and show the user at three points: after the rough cut, after the style is applied, and before export.
3. Before each action, read what the user changed (get_project_changes), tell them, and never overwrite their edits.
4. Stay parametric: use trim, speed, text and overlay parameters; do not burn text into the video unless VN cannot express it and the user has been told.
5. Preview after every visual change (preview_frames) before reporting it done.
6. For batch work, state the plan first (steps, credits, uploads) and wait for the user's confirmation.
7. If VN cannot do something, say so; do not fake it.
