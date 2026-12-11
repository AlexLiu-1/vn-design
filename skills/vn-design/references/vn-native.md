# VN first, SVG second

Every mode that puts something on screen or adds items (`create.md`, `explain.md`, `produce.md`, `refine.md`, `recreate.md`, `make-pack.md`) follows
this file. The project is the result, and the user edits it in VN: a word must be a VN text they can retype, a colour a
clip they can recolour, a motion keyframes they can retime. An SVG is one picture to VN; what is inside it can only be
changed by rewriting the SVG.

## The rule

1. Make each element with VN's own items and library first (the table below), and search the library
   (`search_resources`, `get_resource`) before you decide VN has nothing. Read a resource's `when_not_to_use` and skip
   one it fits; a text template's `textLimits` (such as `maxLines`) limit the words it takes.
2. Use an SVG only for an element that has one of these reasons, and write the reason on the SVG's root element as
   `data-vn-reason="<code>"`:

   | Code | When |
   |---|---|
   | `undrawable` | VN cannot draw it: a gradient or a glow on a shape, a blur inside a drawing, particles, a path that changes shape, a line chart, a figure with joints |
   | `steps` | VN could, but it takes more than about 15 tool calls (a frame of many lines, a row of many small marks), or it would add many overlay layers (see rule 6) |
   | `per-frame` | it changes every frame or two: a drawing that writes itself, traced shapes; letters only when no VN text animation can do it |
   | `group` | several parts that only make sense moving together (a figure, a machine, a diagram that builds) |

3. Keep an SVG to one element or one group. Never a whole scene, never a background colour that fills the picture, never
   a word or a line of text: words are VN texts. A counter is one short VN text per value (or a text animation such as
   `shuffle-letters`), and typed letters are the `typewriter-cursor` text animation. A text inside an SVG is the last
   resort, with the reason `per-frame`, only when no VN text animation can do it.
4. Before you build, write an element list: one row for each element, with the VN way or `svg <code>` and why. In a remake
   it is `ELEMENTS.md` in the work folder; in a new video, part of the plan you show the user.
5. Check the SVG files with `vn-design svg audit <file or folder>` before you add them; fix every problem it reports.
6. Watch the number of overlay layers. When the element list adds many picture-in-picture layers at the same time (many
   static pieces such as corner marks, grid lines, ticks, fixed frames or panel outlines that never move and that the
   user is unlikely to edit one by one), consider drawing those pieces as one SVG with `steps`: fewer layers keep VN's
   preview, export and timeline easier to work with. It is a choice, not a rule: keep them as VN items when the user
   will want to move or recolour them one by one, and say in the element list which way you chose and why.

## What VN makes itself

| Element | VN way | Limits to know |
|---|---|---|
| A flat background, a scene colour | `add_clips` with `color` (`#RRGGBB`), as long as the scene | A colour clip always fills the canvas |
| A gradient or blurred background | `set_background` (`gradient`, `blur`, `image`) behind a clip that does not fill the canvas | Only behind main-track clips |
| A colour block, a bar, a band, a panel | `add_overlay` with `color` and a `frame`; rounded corners with `set_mask` `rectangle` and `cornerRadius` | The mask moves with the item's keyframes |
| A word, a title, a label, a number (a counter is one short text per value) | `add_text` with a VN font (`search_resources` kind font), size, colour, place, stroke, shadow, background. Ready looks: VN's 14 default text styles (title with subtitle, video title, underline, cutout (the text cut out of a plate: the video shows only inside the letters), frame, film, bubbles, time, date, location) through `add_text` `textStyleId`, ids from `search_resources` kind `text_style`, or a recipe's `title_text.text_style_id`. Text templates: `search_resources` kind `text_template` | No text wrapping: break lines with `\n`. `add_text` `type` is `title`, `subtitle` or `caption` (`caption` only picks the font) |
| Speech, narration | captions with `import_srt` or `generate_captions_in_project`, never `add_text` | A second language goes in as one bilingual SRT (or VN's cloud translation keeping the original), not a second caption track |
| A text that types, pops, slides or goes word by word | `set_animation` `textAnimation` (25 kinds: `typewriter-cursor`, `letter-by-letter`, `word-by-word`, `popping-words`, `zoom`, `shake`, `shuffle-letters`, ...) | Text only |
| An item that enters, leaves or loops | `set_animation` in / out / combo (`fade`, `scale-up`, `slide-from-*`, `reveal-from-*`, `gradient-mask-from-*`, `spin`, `blink`, `breathe`, `float`, ...) | Overlays and texts, not main-track clips |
| A move, a growth, a turn, a fade on any item | `set_keyframes` (x, y, scale, rotation, opacity, with easing); an SVG overlay keyframes `scale` (zooms the whole picture) or, with `data-vn-resize` parts, `width` and `height` (`vn-svg.md`). A text's `scale` is its size (1 = its font size): a word pops in from a larger scale to 1 | A clip with x, y or scale keyframes refuses `set_crop` |
| A solid shape: circle, square, triangle, star, heart, pill, arrow, half disc, burst | `add_sticker` with an id from `search_resources` kind `shape` (36), recoloured with `svgColors` | Solid only: no outline ring |
| An arrow, a line, a frame, a badge, an icon | `add_sticker` with kind `sticker` (about 9,600, with "Lines & Frames") or `frame` (about 900) | Search before you draw |
| A cut-out shape of a picture | `set_mask` (circle, rectangle, star, heart, ...; `custom` outline needs VN Pro) | One mask per item; it moves with the item |
| A change between scenes | `set_transition` (dissolve, wipes, slides, circles, glitch, zoom, blur, ...) | 0.2 s at the shortest; dissolve, slide, wipe and push need both clips at least twice the transition's length, the others at least its length; a blank clip takes none |
| A slow push in or pan | `set_clip_zoom` | Main-track clips |
| A film look, grain, glow, glitch | `set_clip_fx`, a filter or the adjust sliders (`set_clip_appearance`) | One effect at a time reads best |
| Speed ramps, reverse, freeze | `set_clip_speed`, `reverse_clip`, `freeze_frame` | Video clips |
| Cut-out people or objects | `set_cutout_video`, `set_cutout_image` | AI cut-out of a photo spends credits |
| Music, sound effects, voice | `add_audio` (own file, library `musicId`, `soundEffectId`), `generate_tts` | VN's voice spends credits |

## Typical SVG elements

These are fine as SVG, each its own overlay with its own reason: a particle cloud (`undrawable`), a sphere with a
gradient (`undrawable`), a line or bar chart that grows (`undrawable` or `group`), a stick figure that moves (`group`), a
frame of many corner marks and ticks (`steps`), a drawing that writes itself (`per-frame`). A title over them is still a
VN text, and so is a counter (one short text per value) or a typed line (`typewriter-cursor`).

## Say plainly

When an element is an SVG, say which and why in one line, so the user knows what they can and cannot change in VN.
