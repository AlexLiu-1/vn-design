# Prompts: stickman-director-styles

## 0. Choose the style

Read what the user has: a story, a script, a mood, maybe pictures. Choose one style for the whole video: `minimal`, `colorful`, `retro-tv`, `classic-light`, `classic-dark`, `whiteboard`, `pixel` or `modern-studio` (see the style card, "Choosing a style"). Say which you chose and why, in a sentence, and let the user change it. Give `--variant <id>` to `plan`, `build` and `verify` from then on.

## 1. The scenes

Ask what the scenes say. If the user has none, write three to six: a title and a line for each, as a script (`# Scene title`, then the line). Show them and let the user change them.

For each scene decide, with the user, what moves: a hand that types, a light that breathes, a head that tilts while thinking, a hand that waves. One figure and one object are enough; the motion should mean something in the story.

## 2. Writing the animated scenes

Write one SVG for each scene in the chosen style, following the style card ("Writing an animated scene") and the four example scenes of that style in `example/<style>/`: `viewBox 0 0 1280 720`, transparent, parts with ids, SMIL that loops. A scene SVG holds the figures and props only (`data-vn-reason="group"` on its root): no words (the captions and any title are VN texts) and no background colour (that is the page's picture or colour card); check the files with `vn-design svg audit <work folder>` before they go in. Save them in the work folder (`scene-1.svg`, ...) and list them in `inputs.json` as `scene_svgs`. Show every scene before it goes in: render it in a browser or give the user the file, and change it until they like it. Without a picture tool you can still draw the scenes: they are code.

## 3. How long

Every scene lasts the same number of seconds (6 suits one caption line): `vn-design explain pages --script cards.md --each-sec <seconds> --out pages.json`, and record the `pages` list in the facts.

## 4. Captions and music

The captions are an SRT file, one short line at a time: split a long sentence into phrases of about 14 Chinese characters or 40 Latin letters. Without a file the video has no captions. Music is the user's own file, free, nothing is uploaded; without it the video is silent.

## 4a. With a voice

The pack has no voice input, but a video can still be spoken: VN's voice (it spends credits and sends the text to VN's server: quote first, see the working rules) reads the narration and its sentences become the captions. The order matters:

1. Write the narration as a script (`# Scene title`, then the sentences) and have the user confirm it before any voice is made: a project has one voice-over, and a second one is charged again.
2. Create the project and call `generate_tts` (a speed above 1 keeps the pitch). Read the voiced captions with `get_project` (view captions) into a list of `{ text, startSec, endSec }`.
3. `vn-design analyze timing --chunks`, then `explain pages --script script.md --timing timing.json`: every scene lasts as long as its sentences, so its SVG is as long as that.
4. In `inputs.json` give `"captions": null` (the voiced captions are the captions) and the scenes; `plan` warns that a null input is meant for script-driven packs: that is expected here. Run `rough` and `style` as usual (the project and its voice already exist, so skip `setup`).
5. Give the voiced captions the style's look with `update_text` on one of them (VN gives it to all). The text of a voiced caption cannot be changed.
6. A second language is a second caption track: write its SRT with the same times and `import_srt` it with its own font and a lower `y`. Do not change the look of the captions afterwards: VN gives one look to all of them.

## 5. The finish of `retro-tv`

The analog finish is VN's effect Retro 04 (`20250609_retro_05`: faint film grain and slightly darkened corners, no flicker), set in the preset `analog_fx` of `reusable/vn-presets.json`; it lasts as long as a scene (`finish_sec` in the recipe: set it to the scene length). The reference names scanline flicker, bloom and CRT noise as optional accents; VN has no plain scan-line effect, and its glitchy TV effect `noise_01` (scan lines, colour fringes, a vertical roll) was tried and is far too strong. For a bolder look search VN's effects (`search_resources` kind fx), show the user the two nearest, and put the chosen id in the preset.

## 6. Checkpoints

At each checkpoint, show the preview frames and ask the user to play a scene in VN's editor: the motion of the SVGs shows only when it plays, not in a still preview. Say what is next. Do not continue until the user says so, unless they asked to run through without stops (see the working rules).

## 7. When VN cannot do something

Say so plainly: the motion loops and does not follow the voice, the figures do not walk or turn, the pack makes no voice of its own (4a adds VN's voice), the label of `colorful` is a plain bar. Do not fake an effect.
