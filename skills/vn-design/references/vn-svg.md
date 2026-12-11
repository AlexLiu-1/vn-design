# Animated SVG elements

Read `vn-constraints.md` and `vn-native.md` first. An SVG is for the one element VN cannot make itself (a figure that
moves, a particle cloud, a gradient sphere, a growing chart, a pen that draws), and only with one of the reasons
of `vn-native.md` written on its root as `data-vn-reason`. It is added as an **overlay**: the user can move it, retime it,
recolour it, keyframe it or delete it in VN, but not retype a word in it or change one part without rewriting the file.

Never a whole scene, never a flat background, never a word or a line of text: words are VN captions or text items (a
counter is one short VN text per value, typed letters the `typewriter-cursor` text animation). A text inside an SVG is
the last resort, only when no VN text animation can do it. Colours are colour clips or colour blocks, solid shapes are VN shapes, changes between scenes are
VN transitions, a film finish is a VN effect. Search VN's stickers, shapes and frames (`search_resources`) before you draw
something VN already has, and run `vn-design svg audit` on every file before you add it.

## What VN draws

Measured in a run, not only read from the tool description:

- Shapes, paths, groups, gradients, clip paths, masks, `tspan` text lines, `feGaussianBlur` and `feDropShadow`.
- SMIL: `animate` on any attribute (opacity, width, `r`, colour, `stroke-dashoffset`), `animateTransform` (rotate,
  translate, scale), `animateMotion` along a path, `set`, and `begin` chained on another animation (`a1.end+0.3s`).
- CSS `@keyframes` in a `<style>` element.
- Many elements: 800 separate circles, each with its own animation (160 KB) played smoothly in the preview.

## What VN does not draw

- Scripts, links, animation that waits for a click or another event, CSS filter animation, `<foreignObject>` (HTML
  inside an SVG): `add_svg` lists these in `ignored`.
- An `<image>` that is not a `data:` URL. Video inside an SVG. Shaders, 3D and WebGL: say so to the user; do not fake
  them with something else.
- Fonts VN does not have (`missingFonts` names them). Text wrapping: write each line as its own `<tspan x=... dy=...>`.
- `pathLength`: VN's renderer ignores it. Draw a stroke on with its real length: `stroke-dasharray="L L"` and an
  `animate` of `stroke-dashoffset` from `L` to 0 (a line: its length; a circle: 2 x pi x r; a polyline: the sum of its segments).

## How to add one

- `add_svg` with the whole document, `atSec` and, to place it, a `frame`; it answers with `ids`,
  `loops` / `loopSec` or `animationEndSec`, `ignored` and `missingFonts`. Without `durationSec` an animated SVG plays
  once (its intro and one loop of what repeats); give `durationSec` only to hold it for a scene. The `frame` is taken and the element sits
  there (checked in VN 0.5.2.230). If a VN refuses it, add the SVG without and set the place with `update_overlay`.
- An `.svg` file with `add_overlay` (a `frame` of the whole picture with `fit` is accepted) is the way for a file the
  agent wrote with a script; it is a plain SVG overlay that `update_svg` and `update_overlay` can change too.
- Size: `add_svg` and `update_svg` take at most 256 KB of SVG text (VN's limit). A bigger file goes in as a file with
  `add_overlay`: a 295 KB animated SVG was drawn and animated in the frame given (VN 0.5.2.230). Then `update_svg` cannot
  change its parts by `id` (it answers that the SVG is over the size it handles), only replace it whole with a document of
  at most 256 KB. `get_project` with `view=items` lists SVG source, so with a big SVG it answers with some 200,000
  characters: read the summary, then `get_items` for the ids you need. A drawn element is usually a few KB; what makes one
  big is an embedded bitmap or a traced picture with thousands of paths, so keep those out or simplify them first.
- `update_svg` changes parts by `id` (attributes, text) or replaces the whole SVG. Give every part you may want to change
  an `id`.
- The overlay must start inside the main track: add the main-track clips first (a colour clip of the scene's paper is
  the usual card), then the SVG on it.
- An SVG can also be a clip of the main track (a measured fact, not a way to build scenes: a whole scene in one SVG is
  not editable), and both ways work in VN 0.5.2.230 and keep the animation:
  `add_clips` with an `.svg` path (`durationSec` sets its length), or `move_to_track` with target `main` on an overlay.
  The move puts it at the main-track boundary next to its start and pushes the later clips back; its `frame` is gone (it
  is a picture of the main track now) and `update_svg` refuses it (not a plain SVG overlay). So finish its text and colours
  before the move.

## Timing

- The animation starts when the overlay starts, so a scene's motion starts with the scene. To hold it for the whole
  scene, give the overlay the scene's length (`durationSec`); the result's `animationEndSec` or `loops` / `loopSec` say
  how long the animation itself runs.
- A finite animation holds its last picture. One that repeats forever plays once (its intro and one period) if you give
  no length, and loops for the whole length if you do: for a long scene, make the period long enough that nothing resets in the middle of
  it, or fix the length of the scene to a few periods.
- `begin` can be an absolute time. When the voice is made first and its sentences are timed (`explain pages`,
  `analyze timing`), write each `begin` from those times: an object can pop when its word is said. The SVG cannot
  react to sound; it plays what you scheduled.

## Writing them

1. Keep a script, not a drawing program: a few functions (a figure, an arrow, a ripple) that return strings, and one
   function for each element. The result is a plain `.svg` file for each element, with `data-vn-reason` on its root;
   regenerate when the user asks for a change.
2. A `viewBox` as small as the element (placed with a `frame`), or the canvas of the project when it moves across the
   picture; transparent, a few kilobytes to about 100 KB.
3. Keep the picture away from where captions sit: for 16:9 with two caption lines, nothing important below about 76 % of
   the height.
4. One kind of motion at a time and every motion means something: a hand that types, a light that breathes, a pen that
   draws. Loop with periods of 0.5 to 3 s, or draw once and hold.
5. A part that has its own timing and that the user may want to move alone gets its own overlay; parts that move
   together stay in one SVG.
6. Motion of the graphic as a whole (a card that slides in, pops, fades, grows taller) is `set_keyframes` on the overlay (`x`, `y`,
   `rotation`, `opacity`, `scale`; an `add_svg` overlay also takes `width` / `height`, which lay the SVG out again for each
   size so corners and lines keep their look, while `scale` zooms the whole picture): the user can retime keyframes in VN,
   while SVG animation can only be changed by rewriting the SVG. Use SMIL only for what moves inside the graphic (a tick drawing
   itself, particles, a gear). The two combine. (VN's own guide, 2026-12-03.)
7. VN scales the drawing by the smaller of frame / viewBox on the two axes and stretches only the parts marked `data-vn-resize`
   along the other axis: draw the viewBox at the smallest size and let it grow along one axis; a frame larger on both axes also
   enlarges corners and strokes. Replacing a whole SVG with one of another viewBox shape refits the frame and its `width` /
   `height` keyframes: set the keyframes again.

## Look before you say it is done

- `preview_frames` at several times of the same scene (the loop shows only when frames differ), at 480 px.
- Where the preview and the export differ, trust the export (`vn-constraints.md`, "Seeing the result").
- After an export, `inspect_media` frames of every scene.

## Measured in a run (VN 0.5.2)

- `set` ignores `end`: give it `dur`. Without `dur` it stays until the overlay ends.
- Every `begin` is measured from the start of the overlay, not from when the group it sits in is shown.
- A child that is set `visible` shows even inside a group that is `hidden`: never nest one hidden group in another; give each element its own window.
- An animation that has not begun does nothing: an element animated only by `animateTransform` or `animate` of its position (an entrance
  that starts at 0.4 s) is drawn at its plain position until then. Hide it first (`opacity="0"` with an `animate` to 1, or `visibility="hidden"`
  with a `set`) when it must not show before its entrance.
- Pictures drawn frame by frame (traced shapes, a drawing; letters only as the last resort), each in its own `set` window: the windows must meet exactly.
  Times rounded to 0.01 s leave a gap of a few milliseconds between neighbours, and an exported frame that lands in a gap shows nothing,
  which looks like a flash. Round to a millisecond, take each window's end from the next one's begin, and check that no two windows leave a gap.
- `keyTimes` must have as many numbers as `values`, start at 0 and end at 1.
- `font-family="Inter" font-weight="900"` draws the heavy Inter; names such as `Inter-Black`, `Arial Black` or `Playfair Display` are reported in
  `missingFonts` and drawn in a default font. Georgia and Consolas are drawn. Check `missingFonts` after every add.
- A threshold matrix on a blurred group (`feGaussianBlur` then `feColorMatrix`) draws merging blobs; `clipPath` with an animated rectangle width,
  and an animated `d` between paths with the same commands, both play.
- `add_svg` answers `texts` with the drawn width of each `<text>` that has an `id`. Only when no VN text animation gives the per-letter entrance
  you need: put a few prefixes of a word in a throwaway SVG to learn where each letter starts, then place the letters yourself.
- A file given to `add_overlay` that is not well-formed XML fails with `unsupported_format` ("cannot import ... as a video or a picture"): check it first.
