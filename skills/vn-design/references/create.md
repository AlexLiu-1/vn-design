# Make a video from an idea

For a user who gives an idea, a topic, a script or a mood, and **no style pack**: you design the look yourself, draw the
scenes as animated SVG (see `vn-svg.md`) and build the project in VN with its own captions, transitions and effects.
Read `vn-constraints.md` first. If a pack in the packs folder already fits the idea, say so and offer it (`produce.md`);
use this file when the user wants something of their own, or no pack fits.

The result is one editable VN project. A saved style is optional (step 6).

## 1. Understand what the video is

Ask only what changes the video, and not what you can decide:

- What it says, how long, which shape (16:9, 9:16, 1:1), which language for the captions.
- The voice: the user's own recording (free), VN's voice (spends credits and sends the text to VN's server: quote first,
  see `explain.md` section 2), or none. Music: the user's own file or none.
- A reference (a video, a picture, a link) only as a mood: use it to understand, never copy its picture, text or sound.
  If the user wants the style saved from a reference, that is `make-pack.md`.

## 2. Decide the look: a style brief

Before you draw, write the brief in the chat (or a file in the work folder) and let the user change it:

- Palette with hex values: paper, ink, one or two accents.
- Type: a font VN has (`search_resources` kind font; a font VN lacks needs `import_fonts`), caption size and place.
  For ready-made type look first at `text_style` (14 default styles: title with subtitle, video title, underline, cutout, frame, film, bubbles, time, date, location), `text_template`, `caption_style` and `text_animation_template`. `add_text` takes a `textStyleId` in a VN that has the text styles (newer than 0.5.2.230): read the tool's parameters before relying on it. A style pack's `title_text` block takes it as `text_style_id`.
- The drawing language: line weight, head and body shapes, how much colour.
- The motion rules: what moves in every scene, the period of a loop, what is drawn once.
- The finish, if any: one VN effect or a vignette. Only things VN can do (`vn-constraints.md`, `vn-svg.md`).

One style for the whole video. Say what you chose and why, in a sentence.

For a look from art or a known visual language (ink wash, Bauhaus, pop art, 8-bit, rubber hose, ...), read the index of
the bundled skill `huashu-art-motion` (`skills/huashu-art-motion/references/index.md` in this skill's folder), and then
only the one card you need. It is Open Design's copy of huashu-art-motion (MIT), kept as it is and mostly in Chinese:
take its palette, materials, composition and motion; its Canvas code and its notes on Open Design's own workflow do not
apply here.

## 3. Scenes

Write the script as pages (`# Scene title`, then what is said). Each scene is a card (a colour clip of the paper), one
animated SVG over it, and VN captions. For an explainer, the nine explainer grammars of the same library
(`skills/huashu-art-motion/references/explainer-grammars.md`) and its storyboard table
(`skills/huashu-art-motion/references/craft-workflow.md`) help decide what object explains each sentence and what
moves: let a concrete object carry the idea rather than a title card. With a voice, make the voice first and cut the
pages from its timing (`explain.md` sections 2 and 3); without one,
`vn-design explain pages --script <file> --each-sec <n>`.

Show every scene before it goes in (render the file in a browser or look at a preview frame) and change it until the user
likes it.

## 4. Plan before anything starts

There is no recipe to run `vn-design plan` on, so the plan is yours: write it in the chat. List the stages (setup, rough
cut, style, export), the number of VN calls in each, where you will stop for the user, what costs credits (the voice,
with its price once VN has quoted it), what uploads their media or text, and what you cannot do. Start only after they
agree. That go-ahead covers the uploads the plan lists.

## 5. Build

In this order, one call per step, reading the result of each before the next:

1. `create_project` with the shape.
2. The voice, if VN's: `generate_tts` (quote first), then read its captions; the pages are cut from them.
3. `add_clips` (a colour clip of the paper for each scene, as long as the scene), then `set_background` with the same
   colour (it applies to the clips that exist).
4. The scenes: `add_overlay` with the `.svg` files (or `add_svg`), each from the start of its scene.
5. Captions: `import_srt` (or the voiced captions, given the look with `update_text`). A second language is a second
   caption track.
6. Transitions, effects, music, if the brief has any.

Stop after the rough cut, after the style and before export, as in `produce.md` section 2: show preview frames, tell the
user what is next, wait. After every pause call `get_project_changes` and never overwrite what the user changed. Export
only when the user says so; then `inspect_media` frames of the file and `verify-export` if you have a spec.

## 6. Save the style (only if the user wants it)

Do not offer this before the video is done, and do not do it unasked. When it is done, one sentence: the look can be kept
as a style pack to use again or share. If they say yes, follow `make-pack.md` for the data (tokens, rules, example
scenes); the video you made is the first example.

## Say plainly

What VN could not do and what you did instead, the loops that do not follow the voice unless you scheduled them, and the
credits spent. Do not fake an effect.
