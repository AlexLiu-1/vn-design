# Make a video from an idea

For a user who gives an idea, a topic, a script or a mood, and **no style pack**: you design the look yourself and build the
project in VN from its own items: colour clips, texts, shapes, captions, animations, keyframes, transitions and effects.
An animated SVG is only for an element VN cannot make (`vn-native.md`). Read `vn-constraints.md` and `vn-native.md` first. If a pack in the packs folder already fits the idea, say so and offer it (`produce.md`);
use this file when the user wants something of their own, or no pack fits.

The result is one editable VN project. A saved style is optional (step 6).

## 1. Understand what the video is

Ask only what changes the video, and not what you can decide:

- What it says, how long, which shape (16:9, 9:16, 1:1), which language for the captions.
- The voice: the user's own recording (free), VN's voice (spends credits and sends the text to VN's server: quote first,
  see `explain.md` section 2), or none. Music: the user's own file or none.
- Pictures and clips: what the user has. For what they lack and VN cannot make, CawCut can generate it (`cawcut.md`:
  optional, costs credits).
- A reference (a video, a picture, a link) only as a mood: use it to understand, never copy its picture, text or sound.
  If the user wants the style saved from a reference, that is `make-pack.md`.

## 2. Decide the look: a style brief

Before you draw, write the brief in the chat (or a file in the work folder) and let the user change it:

- Palette with hex values: paper, ink, one or two accents.
- Type: a font VN has (`search_resources` kind font; a font VN lacks needs `import_fonts`), caption size and place.
  For ready-made type look first at VN's 14 default text styles, text templates, `caption_style` and
  `text_animation_template`; how to use the text styles and templates is in `vn-native.md` (the text row).
- The motion rules: which VN animation or keyframes each kind of element gets, what loops, what is drawn once.
- Only if the video has drawings VN cannot make (figures, diagrams, particles): their drawing language (line weight,
  shapes, how much colour).
- The finish, if any: one VN effect or a vignette. Only things VN can do (`vn-constraints.md`, `vn-svg.md`).

One style for the whole video. Say what you chose and why, in a sentence.

These vendored sources help here (`vendor.md` says how to use one; all are written for another host, so fit every number
and every element to what VN can do, `vn-constraints.md` and `vn-native.md`):

- For a look from art or a known visual language (ink wash, Bauhaus, pop art, 8-bit, rubber hose, ...): the index
  `vendor/huashu-art-motion/references/index.md`, then only the one card it points to. Take its palette, materials,
  composition and motion. It is in Chinese.
- For the story and the motion of the whole video (a beat map, what leads and what supports, timing and spacing, how
  scenes change, a table of defects and better decisions): the index `vendor/motion-design/references/index.md`, then
  only the section you need.
- For the palette (which colours go together, enough contrast for text, how to name a colour): the index
  `vendor/color-expert/references/index.md`, then only the section you need.

## 3. Scenes

Write the script as pages (`# Scene title`, then what is said). Each scene is a card (a colour clip of the paper) with
its elements on it: VN texts, shapes and stickers, with animations and keyframes, and VN captions. Write the element list
of each scene (`vn-native.md`, rule 4): an element is an SVG only with a reason, and then only that element, not the
scene. For an explainer, the explainer grammars of the same source
(`vendor/huashu-art-motion/references/craft-workflow.md`, its overview of the grammars, picks one; then the one card in
`explainer-grammars.md`) and its shot-table template (also in `craft-workflow.md`) help decide what object explains each
sentence and what moves: let a concrete object carry the idea rather than a title card. With a voice, make the voice
first and cut the pages from its timing (`explain.md` sections 2 and 3); without one,
`vn-design explain pages --script <file> --each-sec <n>`.

Show every scene once it is in (a preview frame) and change it until the user likes it. Check each SVG with
`vn-design svg audit` before it goes in.

## 4. Plan before anything starts

There is no recipe to run `vn-design plan` on, so the plan is yours: write it in the chat. List the stages (setup, rough
cut, style, export), the number of VN calls in each, where you will stop for the user, what costs credits (the voice,
with its price once VN has quoted it), what uploads their media or text, and what you cannot do. Start only after they
agree. The go-ahead covers the uploads the plan lists; credits are still quoted per call (`vn-constraints.md`, "Cost,
privacy and Pro").

## 5. Build

In this order, one call per step, reading the result of each before the next:

1. `create_project` with the shape.
2. The voice, if VN's: `generate_tts` (quote first), then read its captions; the pages are cut from them.
3. `add_clips` (a colour clip of the paper for each scene, as long as the scene). When the lengths are known before
   the voice, these clips can go into step 1 instead, as `create_project`'s `clips` (the same entries as `add_clips`).
4. The scenes, element by element: `add_text`, `add_sticker`, `add_overlay` with `color` for panels and bars, then
   `set_animation` and `set_keyframes`; an SVG element (`add_overlay` with its file, or `add_svg`) only where the list
   gives a reason.
5. Captions: `import_srt` (or the voiced captions, given the look with `update_text`). A second language goes in as
   one bilingual SRT (or VN's cloud translation keeping the original), not a second caption track.
6. Transitions, effects, music, if the brief has any.

Stop after the rough cut, after the style and before export, and pick up after each pause, as "The user works in the
same project" in `vn-constraints.md` says. Export only when the user says so; then `inspect_media` frames of the file and `verify-export` if you have a spec.

## 6. Save the style (only if the user wants it)

Do not offer this before the video is done, and do not do it unasked. When it is done, one sentence: the look can be kept
as a style pack to use again or share. If they say yes, follow `make-pack.md` for the data (tokens, rules, example
scenes); the video you made is the first example.

## Say plainly

What VN could not do and what you did instead, the loops that do not follow the voice unless you scheduled them, and the
credits spent. Do not fake an effect.
