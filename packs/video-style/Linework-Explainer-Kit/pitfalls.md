# Pitfalls (VN 1.9.0)

Things that went wrong while building the samples, and what to do instead. Read before building.

## Text, colour blocks, stickers
* `add_text` fontSize is not pixels: 96 filled the frame; a 1080p heading is about 36. A 36 pt ShortStack heading is about 0.06 of the frame width per character: keep headings to 13 characters or fewer and set the centre x to 0.045 + 0.03 x length.
* A colour block cannot have a border (`set_clip_appearance` border is refused): put a darker block behind it. A note is three items: an outline block, a fill block with rounded masks, and a text.
* Library stickers keep their own aspect ratio inside `frame`; a stretched frame does not stretch them.
* The text reveals (`expanding-lines`, `popping-lines`) leave a heading half-typed for about 0.5 s after a cut. Fine for a build-up, but start the heading at the cut if you want a picture at once.
* At 480 px wide the eyes and brows are not readable; expression survives through mouth shape and pose only. Check phone size on the encoded file, not on a sheet.
* Marks drawn thinner than about 9 units look like hairlines next to the figure once shrunk into a 1080p frame: marks default to 9-13 and an arrow is shown at about 0.13 of the frame width. Check any new mark in a `preview_frames` still, not only on the sheet.

## Voice, captions and timing
* VN's voiced-caption blocks are not the audio timing. Measure: export audio only, then `transcribe_media` (local, free) and `analyze_audio` silence detection (-30 dB, 0.05 s).
* Word-level times come from cloud recognition only, and it can be quoted only once the audio exists. A quote may be blocked until the user allows it. The free fallback is `engine/linework_plan.py estimate --spans` (phrase boundaries measured from silences, words estimated inside a phrase, about +-0.1-0.2 s); the compile report then warns (G7) and the user must be told.
* Trimming a main-track clip moves or truncates the voiced captions attached to it (the audio gets cut). Fix: set each voiced caption's `atSec` and `durationSec` again, last one first, then check with `get_project view=captions` and an audio export.
* Hide VN's voiced captions with two opacity-0 keyframes. Captions imported later from an SRT and styled with `update_text` can inherit opacity 0: pass `opacity: 1` explicitly and confirm with `preview_frames`.
* Captions: at ShortStack 16 a line longer than about 32 characters wraps; split phrases (the `p` marks in `words.json`) and use 12-13 pt to keep up to 40 characters on one line.
* Hidden captions and a voice-over built by `generate_tts` live on a blank main-track clip. `add_clips` replaces that placeholder and, with track linkage on, removes the attached voiced captions (the voice-over you already paid for). Do not add clips: keep the blank clip as the main track, set the project background to the paper colour (`set_background color #FDFDFC`) and build on overlays; `undo` restores the voice without spending credits again. The project then ends with the voice (compile with `--total <voice clip length>`).
* A new main-track shot needs its own grid overlay and its own music and sound effects; extend the main clip with `trim_clip durationSec`, then the grid overlay the same way; the music item follows the main track.

## Overlays, keyframes, SVG
* `preview_frames` shows an SVG overlay in its final still state: animation, including draw-on, shows only in the exported file. Check motion on the export (ffmpeg frames), not on previews.
* SMIL inside an SVG overlay plays in VN and in the export; no keyframes are needed. A figure that never moves between its pop-in and the cut looks frozen: always build figures with `anim=True`.
* Draw-on with `pathLength="1"` and `stroke-dasharray="1 2"` does nothing in VN. Use the real path length as dash length and as the start `stroke-dashoffset`; a gap longer than the path keeps a round-cap dot from showing at the end. An SVG that draws itself must lose VN's own in-animation (`set_animation in none`): a reveal and a draw-on together fight each other.
* `replace_media` swaps an overlay's file and keeps its id, animation and frame. It works on a library-sticker overlay too (it becomes a plain SVG overlay). Set `frame` again when the viewBox changed, and reset `crop` to the whole media when the size changed by several percent; a change below about 1% is sub-pixel at 1080p.
* `update_overlay` refuses `frame` and `crop` on an overlay that has keyframes. When a replacement changes the media's size, remove the overlay and add it again with the new frame, then set the keyframes. `update_overlay layer` still works.
* Keyframe `x` and `y` are centre fractions between 0 and 1, so a figure cannot start fully off-screen: start it at the edge.
* Parallel edits that move items can collide ("another item on the same layer"); order them.
* Marks added later sit on a higher layer. A cross or circle that must show over a note has to be added after the note blocks, or lifted with `update_overlay layer`; otherwise the note hides it (the mark is then missing from the export).
* Idle sway for VN-native notes and stickers is plain keyframes added after the pop-in (`set_keyframes` adds at new times and leaves the pop alone); the text on a note needs the same rotation delta as the block or it drifts off the note.
* `export_project` refuses an `outputDir` outside VN's readable folders (`output_not_writable`): omit it and the file lands in VN's outbox (`get_workspace` shows where). A 1080p export can be 1922 px wide; no effect on playback was seen.

## Layout rules
* Every shot's first beat must be on its first spoken word; a heading-only opening leaves the picture empty while the title animates (a 1.4 s hole in one sample).
* Use each acting preset at most once per video; replace repeated gestures (pointing, thumbs-up) with `present-both`, `confident-hips`, `walk-happy` and so on.
* Keep note centres at y 0.66 or above so they never sit on the caption row (y 0.92).
* A prop that sits at head height (paper at the chest) covers the face: look at the sheet before using a new prop preset.
* The chart `c2` (multi-segment curve) has its axes lower than `c1`: put its "time" label at y 0.80 (0.76 for `c1`) or the axis arrow strikes it through.
* A walking shot: the `walk-happy` leg motion loops by itself; translate the figure with `set_keyframes` x (for example 0.16 to 0.28), not by editing the frame. Move a walker at about the stance-foot speed (about 170 px/s walking, 310 px/s running at figure scale 0.886 on 1080p) or the shoes skate.

## Figure drawing
* Props are placed relative to the hand points; padding for swinging parts changes the bounding box, so fix the figure size on the still figure first (`example/sample/gen_sample_figures.py` does this) or the figure shrinks to fit the padded box. A held prop is drawn inside the arm's group so it swings with the hand; a two-hand prop needs one shared group.
* A figure whose arms are raised close to the head (`lift`, `up`, `cheer`) touches the head when the head rocks toward an arm: keep `HEAD_ANIM` amplitudes small for those faces.
* A leg whose foot lifts far (lift 60-100) bends the knee into a sharp "4": keep lift near 40 for walking and 80 for running with 152-unit bones.
* Animated close-ups of a hand need a short arm (60 units); with a long arm the bounding box is mostly arm and the hand stays small. Finger strokes are 13-17 units long: they read as fingers at 1080p full frame and as hairs below 720p; give gestures their own close-up (`hands-anim/`) when they matter.
* Brows whose inner ends are closer than 0.25 head radius read as one joined brow, also on angry and determined faces where the inner end is lowered.
* A single long finger sticking out of the middle of a fist can be read as an offensive gesture: the pointing index must leave from the top (thumb-side) edge, rise a little, and the other fingers must show as curled knuckles. Check pointing hands at close-up and at full size.
* A run built by speeding up a walk reads as a fast walk. Running needs a forward lean, a flight phase (stance 36% of the cycle), knee drive, heel kick, bent arms and a body bounce: use forward kinematics with a foot path, not the two-bone walk IK.
* A Catmull-Rom spline through shoulder-elbow-hand or hip-knee-foot loops when a joint is folded. Use a polyline with quadratic-filleted joints (`_rounded`): smooth, one path structure for every pose, no overshoot.
* Side faces: put the features near the front edge of the head (about 0.55 head radius at turn 0.5); with a smaller shift a three-quarter face still looks frontal.
* A `HAND_STYLE` list with one entry applies to the second hand too (the index is clamped): list one style per arm, or both hands point or give a thumb.
* A one-line "finger" next to an oval reads as a stick; a closed narrow capsule (paper-filled, drawn under the palm) reads as a finger. Three short emphasis ticks tell the gesture without drawing every finger.
* SVG strokes have one width, so brows and tapered limbs are filled outlines built from the centre line. Keep the point count constant per limb or the animated `d` morph jumps; a sharp fold inside the fillet radius can overlap itself, which is harmless with the nonzero fill rule. Taper 0.6 to 1.18 of the pen reads as a brush; below 0.5 the ends vanish when the figure is shrunk. The bounding box of a filled limb comes from its control points: keep the padding (10 still, 44 animated).
* The macOS QuickLook thumbnail (`qlmanage`) of a figure SVG can crop it when width and height differ; render sheets on a square canvas (`_sheet`) when you compare side by side.
