# Knowledge-explainer production workflow (v1.0)

Order matters: the voice and its word times come first, everything visual is anchored to them. Nothing that costs credits runs without a quote and a yes.

| # | Stage | Output | Cost | Gate |
|---|---|---|---|---|
| 0 | **Topic** the user picks (or the agent proposes one) | `topic.md`: idea, audience, one-line promise, length target (30 s = about 60 words / 330 characters: about 2 words and 11 characters per second at native speed) | free | the user agrees the topic |
| 1 | **TTS script**: spoken text only, one idea per sentence, hook in the first sentence, no unspoken subheadings | `script.txt`, `script.json` (sentences, character count) | free | none |
| 2 | **Credit quote**: `generate_tts` without `maxCredits` returns the price (about 0.008 credit per character for the default voice). Word-level times: VN gives them only from cloud recognition (`transcribe_media` / `generate_captions_in_project`, engine `cloud`, `includeWords`), which uploads the audio and can be quoted only once the audio file exists | quote in the chat | free (a quote spends nothing) | **ASK the user**: TTS price, cloud word-time price (a second quote after the audio), and the free fallback (local sentence times plus estimated word times, about +-0.2 s). Wait for the answer. Never infer consent |
| 3 | **TTS + word times** | voice in the project; `words.json` (`{w, start, end}` in timeline seconds, `source`: `cloud` or `estimated`) | the quoted credits only | after TTS: if a cloud quote is higher than agreed, stop and ask again |
| 4 | **Storyboard** `storyboard.json`: shots, each starting on a spoken word; beats anchored to words (`at`: a word, `word@n` for the nth occurrence, or a phrase); sfx; heading 1-4 words | `storyboard.json` | free | `linework_plan.py compile` gates G1-G8 |
| 5 | **Draw script** `drawscript.json`: figures (preset, x, flip, move), notes, marks, charts, texts: what to draw, where, how it animates | `drawscript.json` | free | schema check |
| 6 | **Compile** `python3 -I engine/linework_plan.py compile ...` (macOS: `python3`; Windows: `python` or `py -3`) | `build/`: SVG assets, `captions.srt`, `timeline.json`, `vn_steps.json`, `report.md` | free | the report has no failed gate |
| 7 | **Build in VN** from `vn_steps.json` (one project, 16:9, grid overlay, figures, native notes, headings and marks, SFX, music, SRT captions) | VN project | free | `preview_frames` at every beat |
| 8 | **QA**: export, frame strips (0.1 s steps at each beat), `analyze_audio`, caption check against the transcript; export only when the user says so | `PROGRESS.md` | free | what was not checked is listed |

## The credit gate (stage 2), exactly

Tell the user, in one message: (a) the script, (b) the TTS price from the quote and the remaining balance, (c) that word-level times cost extra cloud credits quoted after the audio exists, or are estimated for free, (d) what each choice changes (accuracy of the sync). Then ask: *spend for TTS and cloud word times / TTS only with estimated word times / change the script first*. Record the answer in `BRIEF.md`. A second ask is needed before cloud recognition when its quote differs from what was said.

## Rules that keep the look consistent

* The voice leads at native 1x speed; every reveal is anchored to a spoken word (`at`), never to a fixed timer. Lead each visual 0 to 0.1 s before its word.
* Screen copy is 1-4 spoken keywords; headings in ShortStack 36 top-left; captions single line, grey, at the bottom.
* The principal picture changes at least every 2.5 s; the first 3 s carry a figure, a heading and a sound; the first beat of every shot is on its first word.
* One idea per shot; whitespace at least 55%; at most 2 underlines in the video; figure feet at y 0.78, height at most 0.54 of the frame, planted figures do not slide.
* Acting changes with meaning: pick the preset per line (see the figure library); no two neighbouring shots with the same preset and face, and no preset twice in one video.
* Charts and arrows draw themselves (`marks-anim`, `linework_charts`); notes pop; figures blink and rock (`anim=True`).

## Files

`schemas/` (script, words, storyboard, drawscript), `templates/` (starter files), `engine/linework_plan.py` (compiler and gates), `engine/linework_charts.py` (hand-drawn axes and curves), `engine/linework_fig.py` (figures, marks, hands, gait). A worked example with every file of stages 0-6 is in `example/knowledge-forgetting-curve/`.
