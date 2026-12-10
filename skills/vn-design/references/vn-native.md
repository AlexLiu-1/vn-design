# VN first, SVG second

Every mode that puts something on screen or adds items (`create.md`, `explain.md`, `produce.md`, `refine.md`, `recreate.md`, `make-pack.md`) follows
this file. The project is the result, and the user edits it in VN: a word must be a VN text they can retype, a colour a
clip they can recolour, a motion keyframes they can retime. An SVG is one picture to VN; what is inside it can only be
changed by rewriting the SVG.

## The rule

1. Make each element with VN's own items and library first (the table below), and search the library
   (`search_resources`, `get_resource`) before you decide VN has nothing.
2. Use an SVG only for an element that has one of these reasons, and write the reason on the SVG's root element as
   `data-vn-reason="<code>"`:

   | Code | When |
   |---|---|
   | `undrawable` | VN cannot draw it: a gradient or a glow on a shape, a blur inside a drawing, particles, a path that changes shape, a line chart, a figure with joints |
   | `steps` | VN could, but it takes more than about 15 tool calls (a frame of many lines, a row of many small marks) |
   | `per-frame` | it changes every frame or two: a counter, scrambled or traced letters, a drawing that writes itself |
   | `group` | several parts that only make sense moving together (a figure, a machine, a diagram that builds) |

3. Keep an SVG to one element or one group. Never a whole scene, never a background colour that fills the picture, never
   a word or a line of text unless its reason is `per-frame` (a counter, typed letters that a VN text animation cannot do).
4. Before you build, write an element list: one row for each element, with the VN way or `svg <code>` and why. In a remake
   it is `ELEMENTS.md` in the work folder; in a new video, part of the plan you show the user.
5. Check the SVG files with `vn-design svg audit <file or folder>` before you add them; fix every problem it reports.

## What VN makes itself

| Element | VN way | Limits to know |
|---|---|---|
| A flat background, a scene colour | `add_clips` with `color` (`#RRGGBB`), as long as the scene | A colour clip always fills the canvas |
| A gradient or blurred background | `set_background` (`gradient`, `blur`, `image`) behind a clip that does not fill the canvas | Only behind main-track clips |
| A colour block, a bar, a band, a panel | `add_overlay` with `color` and a `frame`; rounded corners with `set_mask` `rectangle` and `cornerRadius` | A clip with x, y or scale keyframes refuses a mask |
| A word, a title, a label, a number that does not count | `add_text` with a VN font (`search_resources` kind font), size, colour, place, stroke, shadow, background. Ready looks: VN's 14 default text styles (title with subtitle, video title, underline, cutout (the text cut out of a plate: the video shows only inside the letters), frame, film, bubbles, time, date, location) through `add_text` `textStyleId`, ids from `search_resources` kind `text_style`, or a recipe's `title_text.text_style_id`. Text templates: `search_resources` kind `text_template` | No text wrapping: break lines with `\n`; a text cannot be scaled by keyframes (its size is fixed) |
| Speech, narration | captions with `import_srt` or `generate_captions_in_project`, never `add_text` | One caption track per language |
| A text that types, pops, slides or goes word by word | `set_animation` `textAnimation` (25 kinds: `typewriter-cursor`, `letter-by-letter`, `word-by-word`, `popping-words`, `zoom`, `shake`, `shuffle-letters`, ...) | Text only |
| An item that enters, leaves or loops | `set_animation` in / out / combo (`fade`, `scale-up`, `slide-from-*`, `reveal-from-*`, `gradient-mask-from-*`, `spin`, `blink`, `breathe`, `float`, ...) | Overlays and texts, not main-track clips |
| A move, a growth, a turn, a fade on any item | `set_keyframes` (x, y, scale, rotation, opacity, with easing); an SVG overlay with `data-vn-resize` parts keyframes `width` and `height` (`vn-svg.md`) | Text: no scale; a keyframed clip refuses `set_crop` and `set_mask` |
| A solid shape: circle, square, triangle, star, heart, pill, arrow, half disc, burst | `add_sticker` with an id from `search_resources` kind `shape` (36), recoloured with `svgColors` | Solid only: no outline ring |
| An arrow, a line, a frame, a badge, an icon | `add_sticker` with kind `sticker` (about 9,600, with "Lines & Frames") or `frame` (about 900) | Search before you draw |
| A cut-out shape of a picture | `set_mask` (circle, rectangle, star, heart, ...; `custom` outline needs VN Pro) | One mask per item |
| A change between scenes | `set_transition` (dissolve, wipes, slides, circles, glitch, zoom, blur, ...) | 0.2 s at the shortest |
| A slow push in or pan | `set_clip_zoom` | Main-track clips |
| A film look, grain, glow, glitch | `set_clip_fx`, a filter or the adjust sliders (`set_clip_appearance`) | One effect at a time reads best |
| Speed ramps, reverse, freeze | `set_clip_speed`, `reverse_clip`, `freeze_frame` | Video clips |
| Cut-out people or objects | `set_cutout_video`, `set_cutout_image` | AI cut-out of a photo spends credits |
| Music, sound effects, voice | `add_audio` (own file, library `musicId`, `soundEffectId`), `generate_tts` | VN's voice spends credits |

## Typical SVG elements

These are fine as SVG, each its own overlay with its own reason: a particle cloud (`undrawable`), a sphere with a
gradient (`undrawable`), a line or bar chart that grows (`undrawable` or `group`), a stick figure that moves (`group`), a
frame of many corner marks and ticks (`steps`), a counter that runs (`per-frame`), a drawing that writes itself
(`per-frame`). A title over them is still a VN text.

## Say plainly

When an element is an SVG, say which and why in one line, so the user knows what they can and cannot change in VN.
