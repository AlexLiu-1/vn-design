# Make an explainer video

For a script read by one narration, shown as pages, with a style pack of kind `courseware`. Read
`vn-constraints.md` (in this folder) first, then `produce.md` section 2 ("Run each stage"): you run every stage
the same way. This file says what is different: the script, the narration, and how the pages get their times.

What VN cannot do, and what you must not promise: there is no page (sub-project) tool, so a page is a clip on the
main track with a title; there are no chart or formula items (a chart of the user's real data is a picture they make
elsewhere; a simple growing chart may be an SVG element, see below); there is
no preset entrance or exit animation for a page (`set_animation` refuses a main-track clip; `set_keyframes` can fade,
scale or move it, which the courseware recipes do not do yet), but a page changes into the next with a transition; a project
has one narration; and what comes out is a video, not a PDF. Anything you add to a page beyond the pack's recipe
follows `vn-native.md`: VN texts, shapes and animations first; a simple drawn diagram or a growing chart may be an SVG
element with `data-vn-reason`, while a chart of the user's real data stays the user's picture.

## 1. Prepare

1. Make a work folder outside the pack, like `produce.md` says. Read `vn-design pack brief <pack> --format text`.
2. Ask for the outline: the idea to explain and its steps. Without a script, write one (the pack's `prompts.md` says
   how) and show it to the user. **The user confirms the script before you time anything**: every later step
   follows it. A script is pages: a line `# Title` starts a page and the text below it is what the narration says;
   `explain sentences` reports a script it cannot read (no heading, text before the first heading, an empty page).
   To decide what each page shows and what moves (a concrete object that carries the idea, not a title card), you can
   read the explainer grammars of the vendored source `huashu-art-motion`: its overview in
   `vendor/huashu-art-motion/references/craft-workflow.md` picks a grammar for a line of narration, and the one card in
   `explainer-grammars.md` says how it is drawn (how to use a source: `vendor.md`). They are ideas for the script and
   the page contents only: the look stays the pack's, and every element follows `vn-native.md`.
3. Ask which narration: the user's own recording (free, nothing uploaded), or VN's voice reading the text (it
   sends the text to VN's server and spends credits). Ask for a picture only for a page that needs one.
4. `vn-design explain sentences --script script.md --out narration.json` lists the sentences of the script in
   reading order. Every later step uses exactly these sentences.

## 2. Time the narration

Both ways end with `timing.json`:
`vn-design analyze timing --narration narration.json --silences silences.json [--chunks chunks.json] --vo-end <seconds> --out timing.json`.

**The user's recording.** Call `inspect_media` for its length, then `analyze_audio` for its silences (threshold
-38 dB, minimum 0.2 s) and save them as `silences.json`. The recording must say the sentences of the script: if the
speaker changed words, use `transcribe_media` (local engines are free; a cloud engine spends credits and uploads
the audio, so quote first) to read what was said and make the script match it, then run `explain sentences` again.
`--vo-end` is where the voice stops.

**VN's voice.** The plan lists the quote and the upload of the text; start only after the user agrees. Put the whole
narration on one line, no line breaks (`narration.json` joined by spaces), in `inputs.json` as `narration_text`, and
run the `setup` stage now, before the timing, as `produce.md` says: it needs no facts and gives `create_project` and
`generate_tts`. Quote `generate_tts` as `vn-constraints.md` says ("Cost, privacy and Pro"). It runs as a job: follow it with `get_job`. A project has one voice-over, and
vn-design flags a second `generate_tts` in the same project (`seq.tts_twice`); never call it again to fix a
sentence. To time it: take the voiced captions of the project (`get_project` view captions, `limit` 100) as
`chunks.json`, a list of `{ "text", "startSec", "endSec" }`. VN voices the text in chunks that end where a
sentence, or a part of one, ends, which makes the sentence times exact, and `analyze timing` joins a chunk that ends
mid-sentence to the next. `silences.json` can be `{ "silence": [] }`: silences only place the pauses at commas, and
for that you may make an audio-only export (tell the user it is not the final video) and run `analyze_audio` on it.

## 3. Pages and captions

1. `vn-design explain pages --script script.md --timing timing.json --out pages.json`. The pages tile the
   narration: no gap, no overlap, the last one ends a short tail after the last sentence. If the command says the
   script and the timing have different numbers of sentences, the timing is not of `narration.json`: fix that,
   never edit the numbers.
2. With a recording: `vn-design explain captions --timing timing.json --out captions.srt`. With VN's voice there
   is no `captions` input: its voiced captions are the captions.

## 3a. Cards without a voice

Some packs (`pack brief` says: the narration and the music are optional inputs) also make cards with no narration:
pages with a title, each as long as the others, and music of the user's own if they have it. Ask which they want
when the pack allows both. For cards, skip section 2 and the captions: write each card as a heading (`# Title`; text
under it is not shown), ask how long a card lasts (3 to 6 seconds suit a headline) and run
`vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`. Then `inputs.json` has `title`,
`music` if they bring some, and `page_media` if there are pictures; `facts.json` has `projectId` and `pages` and **no
`narration`**. Run `plan` and the stages as below; the `setup` stage is only `create_project`. There is no voice, so
nothing is uploaded and no credits are spent.

## 3b. Pictures

Pictures go to the first pages in order, one for a page (`page_media`), and a page without one is a colour card.
To give a picture to a later page and none to an earlier one, change the order of the script or ask for a plain
picture. A picture of a chart of the user's real data or of a formula is theirs to make; a simple growing chart may be
an SVG element (above).

## 4. Build

`inputs.json` has `title`, and `narration` (the recording), `narration_text` (the one-line text) and `captions`
as they apply, and `page_media` when there are pictures. `facts.json` has `projectId` (once it exists), `pages`
(the `pages` list of `pages.json`) and `narration`: `{ "path": <recording or left out>, "durationSec": <the voice's
length> }`. Then run `vn-design plan` once, and the stages `setup`, `rough`, `style`, `export` as in `produce.md`.
With VN's voice the `setup` stage was already run in section 2: do not run it again.

VN's voiced captions have VN's own look, which is large (up to three lines near the bottom): after the `style`
stage, change one caption with `update_text` to the size, colour and place of the pack's captions
(`caption_size`, `caption_y`), and VN gives the same look to all of them, except the translated lines of a
bilingual caption (`set_caption_style` lists those in `skippedItemIds`): tell the user.

Without a chosen voice the plan says so as an input problem: search VN's voices (`search_resources` kind
`tts_voice`), pick one with the user, and use it in a copy of the pack in the work folder; never edit a pack in
the vn-design repository.

The `style` stage first sets a transition from each page into the next (a free dissolve of 0.6 s: change
`transition` or `transition_sec` in a copy of the pack, after `search_resources` kind `transition`, if the user
wants another) and then the titles. It needs the ids of the page clips from the `rough` stage (`items.pages` in
`facts.json`). A script of one page has nothing to change into, so no transition is set and the stage says so in a note.

The stops and when the user may skip them: "The user works in the same project" in `vn-constraints.md`. Never export
unless the user said to; after the export, `inspect_media` the file and run `verify-export` as `produce.md` says.

## 5. Report

Say what was made (pages, narration, captions), what it cost, what you did not check, and the limits above that
touch what the user asked for (for example, if they wanted a page to fly in, say the pack changes pages with a
transition; a fade or slide-in with keyframes is possible but not tried here, so offer it as an extra step and
show the preview).

When the video is done, add one sentence: its look can be kept as a style pack to use again or share. Do not offer it
before then and do not make one unasked; if the user says yes, follow `make-pack.md`.
