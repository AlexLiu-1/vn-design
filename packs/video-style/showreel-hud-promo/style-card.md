# Style card: showreel HUD promo (showreel-hud-promo)

15 s, 9:16 (1080×1920, 30 fps) product promo built as a **"showreel"**: nine flat
colour fields (dark → orange → cream → dark → orange → cream → dark → orange → dark)
cut on a 120 BPM beat, each one a small motion-graphics scene made of geometry and big
type. A thin "interface" frame (corner brackets, timecode, a 7-step progress bar) stays
on top of every scene, so the whole video reads as one piece of software running.

Confidence tags: [seen] looked at frames, [measured] a tool read it, [inferred] reasoned,
[chosen] our decision while rebuilding. Numbers live in `tokens/tokens.json` and
`build-spec/scenes.md`; this card keeps the reasons.

## Why it works (the core)

1. **Three colours only** [seen]: ink `#11110F`, signal orange `#F44F21`, paper cream
   `#E5E1D8` (+ lighter paper `#F7F4EC` for cards). Alternation of dark / orange / cream
   gives the cut rhythm by itself; no transitions are needed. [chosen: plain hard cuts
   plus one shape-driven wipe]
2. **Two voices of type** [seen]: a heavy grotesque (Inter-Black) for numbers, labels
   and tickers; a high-contrast italic serif (Playfair Display Medium Italic) for the
   one-word payoff of a scene ("pack", "style", "reuse.", "editable."). A tiny monospace
   (Menlo) carries all HUD text. The contrast between loud sans, elegant italic and
   quiet mono is the identity of the style.
3. **One idea per scene, moved by one gesture** [seen]: a dot draws a circle; a letter
   grows out of a ring; shapes snap into a composition; a particle sphere implodes; five
   cards spring open; a dashboard fills; a ripple expands; a ticker scrolls; a wordmark
   lands. Each gesture lasts about 1.5 s and ends on a beat.
4. **The frame never moves** [seen]: corner brackets, `VN DESIGN '26` top-left, a running
   timecode top-right, `NN / 07 NAME` bottom-left, `120 BPM` bottom-right, a progress
   line with a dot that carries on from the previous scene. It is the glue between very
   different scenes. Colour follows the field (light on dark, ink on orange/cream).
5. **Everything is editable** [chosen]: the video is built from VN's own parts (colour
   overlays, masks, keyframes, text) so a user can change words, colours and timing in VN.
   Only three things are SVG (see `feasibility.json`).

## Palette and fonts in one place

- Colours: ink `#11110F`, orange `#F44F21`, paper `#E5E1D8`, paper-light `#F7F4EC`; small
  helpers: toggle track `#BDB8AE`, toast status dot `#FF3B30`, warm glow `#8C3A1F` (scene 9
  vignette and the particle halo, always at low opacity).
- Fonts: Inter-Black (display sans), PlayfairDisplay-MediumItalic (italic serif payoff),
  Menlo-Regular (HUD mono; Consolas or another mono on Windows).

## Music and cutting [measured / chosen]

- 120 BPM, one pulse every 0.5 s, a quiet break about 12.0–12.9 s and a hit near 13.1 s.
  The pack states **a tempo and a rhythm, not a recording**: use VN library music or the
  user's own track with a steady 120 BPM pulse, set manual beats every 0.5 s.
- Scene cuts: 0 / 1.6 / 3.95 / 5.0 / 6.6 / 8.1 / 9.5 / 11.0 / 13.1 / 15.0 s. They sit within
  0.1 s of the 0.5 s grid. [measured, from scene detection on the reference] If a cut
  must be exact, move the main clip and its attached items together.
- Inside scenes, put the key hit (a pop, a bounce, a card landing, a ticker step) on the
  beats: 0.5 s apart at minimum so every hit reads.

## Scene language (one line each; full recipes in `build-spec/scenes.md`)

| # | Time | Field | Gesture |
|---|---|---|---|
| 1 | 0–1.6 | ink | dot orbits and draws a thin white circle; ball bounces inside; ghost wordmark; terminal line types |
| 2 | 1.6–3.95 | orange | a big italic word grows out of a ring; rules and labels like a type specimen; four verbs swap on beats; the last verb is torn in two along a zigzag edge with the colour and flies off |
| 3 | 3.95–5 | cream | geometric primitives (triangle outline, bar, disc, half disc, square) snap into a Swiss-poster layout |
| 4 | 5–6.6 | ink | particle sphere with two orbit rings implodes to a point; italic word rises |
| 5 | 6.6–8.1 | orange | five playing-card shapes spring out of a stack and run off both edges; outline marquees top and bottom |
| 6 | 8.1–9.5 | cream | dashboard of four equal outlined panels: counter, bars, toggle, line chart; toast drops in |
| 7 | 9.5–11 | ink | concentric rings, orbiting dots, a glossy orange sphere pulses; italic word |
| 8 | 11–13.1 | orange | seven full-width ticker bands, alternating black and orange, bold caps vs italic lowercase |
| 9 | 13.1–15 | ink | warm dark gradient, wordmark lands, period bounces, italic sub-line, typewriter caption, pill button |

## Layout rules [seen / chosen]

- Margins: 60 px (5.6 %) left and right for panels and bands; HUD sits at 4.6 % from the edge.
- Big words are bottom-weighted (y ≈ 0.78–0.86) in scenes 2–4 and 7; the top two thirds
  hold the geometry.
- Panels (scene 6): four panels of **equal height (460 px)**, 30 px gaps, black 4 px
  outline with a cream inner face and 6 px rounded corners. Heights must match; the
  user asked for this explicitly.
- Cards (scene 5): poker proportion 5:7 (346×484 px), rounded corners, number small at
  top-left, large glyph, shape name in caps at bottom-left, bottom shadow. Cards run off
  both edges on purpose ("tension"). Keep each card's content in the strip not covered by
  the next card, because text always draws above overlays in VN.
- Marquees start moving the moment they appear (never fade in standing still).
- A decorative element must never touch text (the bouncing period in scene 9 sits
  clear of the wordmark's last letter at every frame).

## Motion rules [chosen]

- Easing vocabulary: `back-out` for pops, `cubic-out` for slides and ticker steps,
  `cubic-in` for exits and expansions, `damp-4` for the spring spread of the cards.
- Appear by `atSec`, fade only where it reads (pop-in is the default).
- Keyframes closer than 0.05 s are rejected by VN: use 0.052 steps.
- Scene exits are shape-driven (a circle or rectangle mask growing to fill the next
  field), not dissolves.

## What not to do

- No photos or footage; the style is vector and type.
- No gradients except scene 9's warm vignette and the soft particle halo in scene 4.
- Do not put more than one italic-serif word on screen at the same time except in the
  ticker; do not mix a fourth colour.
- Do not stack many transitions; hard cuts on the beat are the transition.

## Where this card differs from `craft.md` defaults

- Safe area: panels, bands and wordmarks run to 5.6 % margins and the HUD uses the top
  and bottom 5 %; this is a design-poster style, not a feed-caption style.
- Captions: the video has no spoken captions; all words are design elements.
- Pace: a new scene every 1.1–2.4 s, items inside a scene every 0.3–0.5 s; the speed is
  the point.
