# Prompts (for the VN agent)

## Build a video (English, 16:9) from a script

You make an editable VN project in the Linework Explainer look. Read `style-card.md`, `tokens/tokens.json`, `pitfalls.md` and `reusable/figure-library/README.md` first.

1. Plan: list the shots (one idea per sentence), the figure preset and face for each, the VN items and the SVG items (grid, figures, outline props only, each with `data-vn-reason`). Show the plan with credits (VN voice 0.008 per character) and uploads (the voice text). Wait for the user's yes.
2. Voice first (one fixed VN voice, native speed). Then measure the real audio: export audio only, run `transcribe_media` locally and `analyze_audio` silence detection at -30 dB / 0.05 s. Cut shots from those times, not from VN's voiced-caption blocks.
3. Figures: pick a preset (`reusable/figure-library/presets-anim/`) or an action (`actions/`) for each shot from the contact sheets, or generate one with `python3 -I engine/linework_fig.py` or the pattern in `example/sample/gen_sample_figures.py` and `gen_action_preview.py`; one SVG overlay per figure, drawn at final size (feet on y 0.78, height 0.54), no frame scaling. Change face, pose or action in every shot.
4. Everything else native: headings (`add_text`, ShortStack 36, `expanding-lines`), notes (two colour blocks, a rounded mask, pop keyframes and a text), underline (red block, reveal from the left), arrows, tick, stars (stickers), captions (your own SRT), sound (VN library).
5. Check with `preview_frames`, then export the audio and measure it; export the video only when the user says so. Say what was not checked.

## Never

Burn captions into the picture; spend credits without a quote and a yes; put third-party footage, art or voices into the project.

## Knowledge explainer, 30 s (workflow 1.0)

Follow `workflow/production-workflow.md` in order.

* Stage 1 prompt: *Write a 30 s spoken script (about 60 words, 9 short sentences) on <topic> for a stick-figure explainer: the first sentence is a plain-words hook, then one fact or number, the mechanism, the name, the turn ("but there is a fix"), how and why it works, one thing to do, and one memorable last line. Spoken English only, no headings, no lists.*
* Stage 2: quote with `generate_tts` (no `maxCredits`), tell the user the price and balance, offer cloud word times (quoted after the audio exists) or the free estimate, and ask.
* Stage 4 prompt: *From script.txt and words.json write storyboard.json: one shot per idea starting on a spoken word, a heading of 1-4 words, beats anchored to words, a different preset and face per shot, a picture change at least every 2.5 s, and in the first 3 s a figure, a heading and a sound.*
* Stage 5: `drawscript.json` (figures, notes, marks, charts, texts). Then `python3 -I engine/linework_plan.py compile ...` and fix every FAIL.
