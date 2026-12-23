# Prompts

Variables use {VARIABLE}. If VN cannot make something, say so; do not fake it.

## Choose a style
Read `pack brief --variant`. Ask which look the user wants (ink-dark or lime-glow), say which you pick if they have no preference, and let them change it at the next stop.

## Write the words
"Write {COUNT} short questions a {AUDIENCE} might ask, two lines each, each at most {MAX} characters per line and close in length to these: {EXAMPLES}. Then write one answer word of {N} letters that answers all of them."

## Build
"Run `vn-design plan {PACK} --variant {VARIANT} --inputs {INPUTS}`, show the number of calls, then build the stages setup, rough, style, export. After the style stage, preview frames at the swing extremes and compare the wipe edge with the string."

## Check
"At every swing extreme (every 1.2 s) look at the preview: is the edge of the phrase exactly on the string, and is the new phrase appearing only when the old one is covered? If a phrase is much wider or narrower than the example, move its mask keyframes by hand and say so."

## Sound
Swing effects (both variants) are built by the recipe: a whoosh at every pass through the middle, a click at every phrase swap. Keep them clearly under any voice.

## Script (ink-dark, before anything is spent)
Show the six questions, the answer word, the closing word (5 letters) and the footer. Say that voicing sends the phrase texts to VN and spends about 0.008 credits per character. Wait for the user's yes to the script.

## Voice and word times (ink-dark)
1. Run `setup` (free: card, texts, shapes, invisible voice carriers). Quote `rough` (`set_text_voice` without `maxCredits` returns the price) and wait for a yes. Run `rough`, then stop so the user can listen.
2. For word times, quote and ask again: export the project audio only (`export_project` audioOnly), then `transcribe_media` with engine cloud, `includeWords` true, language set (credits, uploads the voice-only audio).
3. Convert every word start to timeline seconds (the exported file starts at timeline 0). Record in the facts: `voice.wordsSec` (all word starts, increasing) and `voice.endsSec` (the end of the last word of each of the seven voices, in order). Free alternative: take the starts of the voiced runs from `analyze_audio` energy (0.1 s steps) and say it is less exact. Show the user the times and wait for a yes.
4. Build `style`: the animation, the swing sounds and a pop on each word start. It stops with a message if a spoken phrase ends after its slot (shorten the phrase, or raise the voice speed with `set_text_voice`, free). Preview and say what you could not check.
5. `export`.

## Recolour a finished project
"Write the project as a dump with each item's itemId (get_project items and get_items), run `vn-design recolor <dump> --project {PROJECT} --pack {PACK} --theme {THEME}`, show what it changes, run its calls in order, then get_project_changes and a preview. Say what it skipped."
