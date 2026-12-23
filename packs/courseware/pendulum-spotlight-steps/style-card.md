# Style card: pendulum hook, spotlight reveal, step timeline

Vertical 9:16 explainer, about 27 s. One orange ball is the "actor" for the whole
video: it swings to write the hook lines, drags a black wipe over the background,
parks at the top as a spotlight source, then drops down a vertical timeline from step
to step and lands above the closing card. Everything is a native VN item (text,
rounded rectangles, masks, keyframes), so the user can edit the draft afterwards.
Only the logo images are files.

## Why it works

- One moving character carries the viewer from line to line; the eye never has to
  search for the next thing.
- Big bold uppercase hook lines are readable in one glance. The accent word changes
  colour (orange or blue) so one word per line is remembered.
- The spotlight reveal is a pause with tension: the screen goes dark, a cone opens and
  the claim is uncovered by light, not by a cut.
- Steps are slow enough to read: about 3.2 s per step, the finished step dims to grey
  so the current one is the only strong thing on screen.
- Soft rounded shapes keep the product feel friendly. Sharp rectangles look cheap
  next to the big type.

## Look

| Part | Choice |
|---|---|
| Background | warm cream with a slight vignette (a picture used as the main clip) |
| Accent | one orange for the ball, accent words, buttons, progress and arrows |
| Second accent | one blue, used on a single hook word only |
| Text | near-black on cream; white on the dark wipe |
| Fonts | extra-bold sans (uppercase) + italic serif for the accent word + monospace for commands and small labels |
| Corners | every card, toggle, button, bar and line is a rounded rectangle (see `tokens/tokens.json`) |
| Watermark | brand logo, top left, whole video |

### Values

Cream #E9E4D0, orange #F2501E, blue #2B3CF0, ink #121218, grey text #9A9585, pendulum
line #7A766A, card white #FFFFFF, wipe black #000000. Fonts: Inter-Black (display),
Inter-Bold (bold), PlayfairDisplay-Italic (accent), Menlo (mono). The numbers for
corners, pendulum and spotlight are in `tokens/tokens.json` and `reusable/motion-spec.json`.

## Motion language

1. **Hook swing.** A thin line hangs from above the canvas; the ball is at its end.
   Each pass of the ball uncovers one line of type behind it (a reveal mask whose
   edge follows the ball). The ball leaves a short comet tail made of 4 feathered
   ghost circles that follow the same path a few frames late.
2. **Black wipe.** After the last hook line, one more swing. A black overlay with an
   inverted polygon mask follows the ball from the left edge and turns the cream
   background black.
3. **Park and spotlight.** The ball moves to the top centre. The black overlay's hole
   collapses to a dot at the ball and opens as a cone: tilt left, tilt right, centre,
   widen. The claim text sits on the layer below the overlay, so it appears only
   where the light falls. The cone edge is feathered (about 25), not hard.
4. **Timeline.** Title with an italic serif accent. A vertical rounded line draws
   downward step by step. For each step: label, bold verb + italic object, and one
   small widget (toggle, copy card with a button, terminal chip, progress bar). The
   ball sits on the current node. Finished steps dim.
5. **Outro.** Big wordmark with an italic accent, the ball above it, a black pill with
   the call to action, a small arrow pointing down.

## Step page rules

- **4 steps or fewer:** show them all on one "How it Works" page.
- **More than 4 steps:** paginate. After step 4 finishes, clear the page (fade out
  the title, line, nodes, cards, ball), start a clean "How it Works" page with the
  same title, and load step 5 onward from the top node. A second page holds up to 4
  steps; keep a continuation hint such as "2/2" near the title.
- **Long step text:** if the first steps carry so much copy that one page cannot hold
  them, it is fine to break the page after step 3 or 4 instead. Never shrink text
  below readable size to squeeze steps in.
- **Fewer than 4 steps:** the last step's widget is one dark panel. If a step has both
  a typed command and a result list (ticks, progress bar), they live in ONE panel,
  never two stacked cards. The timeline line and ball stop at the last node.

## Rhythm

- Hook line: about 1.1 s per line, five lines. Transition swing 1.1 s. Ball to the
  top 0.6 s. Spotlight about 3 s.
- Steps: about 3.2 s each. Outro about 3 s.
- Total about 27 s. Keep it under 30 s.

## Sound

Light ambient music bed at low volume (about 0.4) with a fade out, a swish on each
swing, a whoosh on the wipe, a pop when the spotlight opens, a key-typing sound on the
terminal step and a ding when the last step completes. All from the VN library, see
`reusable/vn-presets.json`. Not listened to in the reference build: judge the mix by
ear on your own machine.

## Where it breaks

- Text longer than about 18 characters per hook line does not fit one swing; split it.
- Hook lines wider than the swing arc get cut by the reveal mask. Keep each line under
  about 80 % of the canvas width at the chosen size.
- More than 4 steps needs a longer timeline; shorten step time before adding steps
  and keep at least 2.5 s per step.
- VN has no mono font in its library, so a system monospace is the fallback.

## Not in this style

No photos, no captions from speech, no transitions between clips. The whole video is
one composed card that moves.
