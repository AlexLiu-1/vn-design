# Production flow (script-driven)

This pack has no fixed recipe: the narration decides the timeline. Run the stages in this order. Stop where it says STOP and wait for the user. Run the engine with Node (any platform):

    node <pack>/engine/pendulum-engine.mjs <command> [--option value]

Keep every work file in a work folder outside the pack. Never edit the pack itself.

## Stage 1. Confirm the theme (free)
Ask and write down: topic (one sentence), audience, brand name, number of swings (4 to 8), devices (desktop only or desktop plus phone), tone (light, with or without a dark page), language, and the voice route (VN voice or own recording). Show `vn-design pack brief <pack> --format text` and say what the voice route costs. STOP: the user confirms the theme.

## Stage 2. Script (free)
Write `script.json` (format below) from the topic. One swing per spoken line. STOP: the user confirms the script. Nothing is voiced, uploaded or timed before this yes.

    { "swings": [ { "id": "s1", "say": "spoken line, at most 8 words",
        "before": { "bg": "<token or #RRGGBB>", "text": "TWO\nLINES", "textColor": "...", "footer": "..." },
        "after":  { "bg": "...", "text": "...", "textColor": "...", "tone": "light|dark", "footer": "..." } } ] }

Limits: 14 characters per headline line, two lines, `say` lines of similar length.

## Stage 3. Voice and word times
Plan first: `vn-design plan <pack> --inputs <inputs.json>` lists the credit and upload steps. Then choose one route.

Route A, VN voice (spends credits, uploads the text)
1. Create the project (9:16, one colour clip as the main track).
2. Join all `say` lines into one text. Call `generate_tts` WITHOUT a spending limit first: it returns the quote (about 0.008 credits per character). Tell the user the price and the balance. STOP: wait for the yes. Then call again with `maxCredits` equal to the quote and follow the job with `get_job`. A project has one voice-over: never call it twice (use `update_text` and `set_text_voice` only for small fixes).
3. Word times: the sentence starts are exact because VN voices the text sentence by sentence (the voiced captions' start times); the engine needs only these, so cloud word times are optional. Only if word-level cues are wanted, quote cloud recognition the same way (`generate_captions_in_project` or `transcribe_media`, engine cloud, `includeWords` true, language set). STOP for the yes. Save the words as `words.json`: a list of `{ "text", "startSec", "endSec" }` in timeline seconds.
4. If the user declines the second quote: take the voiced caption chunks (`get_project` view captions) as `segments.json` and run `words --segments segments.json --out words.json` (estimated word times, about +-0.2 s; say so).

Route B, the user's own voice (free, nothing uploaded)
1. Ask the user to record the `say` lines in order, with a short pause between them. `inspect_media`, then `transcribe_media` with a local engine (free) to get sentence times (`segments.json`).
2. Run `words --segments segments.json --out words.json` (estimated). Add the recording with `add_audio`.

Show the first word of each `say` line with its time. STOP: the user confirms the timing.

## Stage 4. Storyboard (free)
    node engine/pendulum-engine.mjs storyboard --script script.json --words words.json --end <video length> --out storyboard.json
The first swing starts on the first frame (the rope and logo move from the start, before the voice begins); every later swing starts on the first words of its line and lasts until the next one starts. The pendulum never stops: each swing runs from one end of the window to the other, the next continues from that end, and the direction alternates. If `phoneFrom` names a swing, the phone rises on that swing and the window settles from a larger, lower place into its resting place at the same time. The command refuses a swing shorter than 0.9 s: merge two lines or slow the voice. Show the table (swing, start, end, direction, colours, headline). STOP: the user approves the storyboard.

## Stage 5. Sound effects
`search_resources` kind `sound_effect` (the pack's chosen ids are in `reusable/vn-presets.json`; if an id is not found in the catalogue, search "whoosh" and "click" and ask the user). Add with `add_audio` kind `sound-effect`: the swing sound at every `sfx.whoosh` time and the click at every `sfx.tick` time of `storyboard.json`, volume about 0.5, clearly under the voice (15 to 20 dB). Add the user's music only if they brought some.

## Stage 6. Draw the scene and animate
First run `node engine/pendulum-engine.mjs geometry ...`, then `node engine/pendulum-engine.mjs plan --script script.json --storyboard storyboard.json --geometry geometry.json --out <work>/build [--logoLight <png> --logoWhite <png>]`. It writes `plan_glow.json` (layers from 0), `plan_desktop.json`, `plan_phone.json` and `plan_misc.json`: ready operations (create, layer, mask, keyframes) for every item. The three drawing plans share one layer numbering, so merge the operations of `plan_glow.json`, `plan_desktop.json` and `plan_phone.json` and make the VN calls in ASCENDING layer order (items on the same layer may go in parallel); `plan_misc.json` (titles, sound effects, captions) comes after them. Layers are compacted over everything the plan emits, so a script without chips leaves no empty layer. Without logo pictures the logo is a native rounded colour mark. The plan also holds the navigation bar with its chips (a white pill marks the chip of the current swing), the phone's status, brand, call-to-action and bottom button, and two soft background glows per page colour (above and below the window) that follow the page colour.

Things VN does that the plan already respects (keep them in mind when you change it):
- A rectangle mask must be given x, y, width and height: VN's defaults are 0.5 x 0.5 and show only the middle of the item. `set_mask` is refused on an item that already has keyframes, so set masks first.
- Colour overlays need `#RRGGBB`, never a token name. Keyframe `y` may not exceed 1.
- A layer may be at most one above the highest in use: the plan's layers are dense integers, so process the ops in ASCENDING layer order (in parallel inside a layer). Two items on one layer must not overlap in time: every full-length item has its own layer key (the plan command refuses a plan that overlaps).
- A circle or rectangle mask of an item that already has keyframes can only be changed through the mask fields of its keyframes.
- The wipe edge of a page block must be computed at the block's own centre height, not at the headline's height: the mask turns about the item's centre, and a different height shifts the edge by height difference times the tangent of the rope angle (about 7 px at 20 degrees for a 20 px difference). The engine does this per role (`centerY` in layout.json); measure the export with a frame scan to confirm.
- Never remove or replace the main clip with `add_clips` and `remove_items`: the voiced captions are attached to it and go with it. Use `replace_media` and `trim_clip` (a picture's duration) to change the background or its length.
- To make the video longer than the voice at the start, move each voiced caption later with `update_text atSec` (last caption first).
- To add one sentence later, `duplicate_items` a voiced caption and `set_text_voice` with `content` on the copy: only that sentence is quoted and spent. Check the style of every caption afterwards: a style change can miss one added later.

The steps:
1. Scaffold. Build the items of `layout/layout.json` `stage` in layer order with VN items (colour blocks, texts, rectangle masks); put the title block texts with the `reveal-from-bottom` animation; use the brand name in the page header. Everything is attached to the main clip.
2. Per swing, make the page items: `page_new` (the after colour, under) and `page_old` (the before colour, over, role `old_bg`), the old and new headline texts, the footers. A swing needs its own pair of blocks and texts that exist only for its time range [t0, t1]. Set a rectangle mask on `page_old`, `old_head` and `new_head` BEFORE setting keyframes (VN refuses mask values in keyframes of an item without a mask).
3. (see above) Geometry:
       node engine/pendulum-engine.mjs geometry --storyboard storyboard.json --out geometry.json
   `geometry.json` holds, for each device, `rope` and `logo` keyframes and one mask keyframe list per `<swing>.<role>`. Apply them with `set_keyframes`: at most 50 keyframes per call, at least 0.05 s apart; a keyframe within one frame of an existing one overwrites it. Every mask keyframe keeps `height` 2 and `y` 0.5.
4. The logo: split the logo item at every tone change in the storyboard and use the light mark on dark pages (rope: brightness up, or recolour the block to white).
5. Corner patches: after the pages exist, sample the backdrop tint beside each window corner on a preview and colour that swing's bottom patch with it; keep the patch 2 px larger than the window. The phone's black corner patch has square outer corners on the screen corners; the bezel is therefore drawn 2 percent larger (`devices.phone.bezelScale`, scale keyframes on the bezel) so those corners stay inside the bezel arc. If black spikes show at a phone corner, enlarge that corner 8 times in an export frame and raise `bezelScale` a little.
6. The window entry (layout.json `entry`) at the start of the device stage, if the video starts with an empty canvas.

## Stage 7. Check
    node engine/pendulum-engine.mjs check --storyboard storyboard.json --geometry geometry.json
It reports a logo that leaves its window, a rope that changes length and a jump of the bob. Then `preview_frames` at t0, the middle, sweepEnd and 0.05 s before and after each colour cut, and enlarge every window corner. Walk the checklist (C1 to C10). If a wipe edge drifts from the rope, measure the headline box, set `boxPx` for that text in `script.json` and regenerate. STOP: show the previews and what you could not check.

## Stage 8. Export
Only after the user says so: `export_project` at 1080, `inspect_media` on the file, `analyze_audio` for loudness (about -14 LUFS, true peak at or below -1 dBTP). VN has no volume setting for a voice-over, so a quiet voice (about -19 LUFS) is fixed after the export, on the exported file and not in the project. Measure, then normalise in two passes without re-encoding the picture (the project stays untouched; redo it after every new export):

    ffmpeg -i in.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null -
    ffmpeg -i in.mp4 -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=<input_i>:measured_TP=<input_tp>:measured_LRA=<input_lra>:measured_thresh=<input_thresh>:offset=<target_offset>:linear=true" -c:a aac -b:a 256k -ar 48000 out.mp4

Check the result with `analyze_audio` (about -14 LUFS, true peak -1.5 dBTP). Tell the user that this step changed the file and not the project. Report what was made, what it cost, and what was not checked.
