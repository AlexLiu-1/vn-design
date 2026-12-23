# Scene recipes (how the style was rebuilt natively in VN)

Frame 1080×1920, 30 fps, 15 s. Positions are fractions of the frame unless written in
px. `kf` = `set_keyframes` (x, y are the **centre** of the item). All numbers are the
ones the final rebuild used; words are placeholders you replace with the user's.
Tags: [exact] used as written, [design] described at design level (the author's
keyframe lists are not exported, rebuild by eye with `preview_frames`).

## Common to every scene

- Main track: one colour clip per scene (ink `#11110F`, orange `#F44F21`, paper `#E5E1D8`).
  Starts: 0, 1.6, 3.95, 5.0, 6.6, 8.1, 9.5, 11.0, 13.1; end 15.0 (project length 14.999).
- Every overlay and text of a scene is attached to that scene's main clip and must end at
  or before the clip's end (overlays may not pass 14.999).
- Draw order = order added. Text on the default text track always draws above all overlays.
  Text added with `track: "overlay"` and a `layer` sits in the overlay stack, so it can be
  above or below a given overlay (scene 2's exit uses this). Add a scene's wipe or cover
  overlay **last**.
- HUD per scene (12 colour overlays + 2 texts + progress):
  - four corner L-shapes: horizontal 0.046×0.002, vertical 0.003×0.026, at x 0.046 /
    0.907 / 0.952 and y 0.026 / 0.973 / 0.948 (see `layout-numbers.json`).
  - top text `VN DESIGN '26` + spaces + `00:00:SS:FF` in one Menlo-Regular line, size 8.2, y 0.073.
  - bottom text `NN / 07 NAME` + spaces + `120 BPM`, Menlo size 7.5, y 0.964.
  - progress track overlay (ink at 0.4, x 0.093 w 0.815, y 0.932) + fill overlay with a
    rectangle-mask width keyframe from the previous scene's end fraction to this scene's
    end fraction, + a dot overlay (circle mask) at x = 0.093 + 0.815 p, y 0.9585.
  - Fractions at scene ends: 0.1067, 0.2633, 0.3333, 0.44, 0.54, 0.6333, 0.7333, 0.8733, 1.
  - HUD colour: paper-light on ink, ink on orange and paper.

## 1. INIT (0–1.6 s, ink) [exact]

- Faint cross grid: one multi-line Menlo text (size 14, lineSpacing 116, 10 content
  lines separated by a blank line, row `+       +       +       +       +       +`), low opacity.
- Ghost wordmark in Inter-Black, 20 % opacity, sliding in from the right.
- Two full-screen hairlines (horizontal and vertical crosshair) at 0.2 opacity.
- Circle: centre (540, 900) px, radius 330 px, drawn clockwise from the right-hand
  endpoint over 0.84 s. Dot overlay (circle mask) follows 17 position keyframes; 48 tiny
  tangent segments (0.0444 × 0.00167, rotation = angle + 90) appear with `atSec` = 0.02 +
  (i + 0.6) · 0.84 / 48, white at 85 %, until 1.58.
- Ball: full-frame orange overlay with a circle mask. Mask keyframes: 0.02 and 0.86 size
  0.001 at (0.5, 0.4695); 0.92 back-out size 0.09; 1.0 ease-in to y 0.575 (size 0.095);
  1.2 ease-out y 0.37 (0.075); 1.38 ease-in y 0.52 (0.095); 1.45 y 0.4695 (0.09); 1.59
  cubic-in size 1.1 (fills the frame and hands over to scene 2 orange).
  Circle mask size = radius / (frame diagonal / 2), 0.7071 for a square overlay.
- Terminal line `> INITIALIZING …` Menlo 14, animation `typewriter-cursor`; subline in grey below.

## 2. VERB (1.6–3.95 s, orange) [design for 1.6–3.34, exact for the exit]

- Large italic payoff word (Playfair italic, about size 150) grows out of a black
  outline ring (two stacked circle overlays, ink and orange) on a baseline.
- Specimen furniture: two hairline rules (`CAP HEIGHT`, `BASELINE` labels in mono at the
  right), `VERB 03 / 04` mono label, a one-line caption in Inter-Black caps under the word.
- Four verbs swap in on beats (every 0.5 s) in the same slot with `cubic-out` slides.
- Exit (3.34–3.95 s): the last verb (`BUILD`, Inter-Black 96, ink) is torn in two together
  with the scene's colour and flies off. Exact recipe (numbers in `layout-numbers.json`
  `scene2_tear`, generator `reusable/tools/gen_tear_masks.py`):
  1. Two full-frame colour overlays at 3.55–3.95 (layers 16 and 17), each with a custom
     (zigzag) mask: the top one keeps the part above the edge, the bottom one the part below.
     The edge runs from (1, 0.286) down-left to (0, 0.626) in 21 points (teeth 0.05 wide).
     Keyframes 3.56 → 3.94 (cubic-in): top block centre to (0.02, 0), bottom to (0.98, 1),
     both rotation −8. A thin paper-light sliver overlay at 3.4–3.65 (layer 18, opacity
     0 → 1 → 0) flashes along the edge at the moment it opens.
  2. **Two copies of the word** are added with `add_text` `track: "overlay"`, layers 19 and 20
     (above all blocks, so they are not hidden by them, and above the flash sliver). The
     same word, size and position (0.5, 0.53) in both. Duration 3.34–3.95.
  3. Each copy gets `set_mask` `custom` with the same zigzag, but written in **text-box**
     coordinates (the box is 0.77 × 0.176 of the frame, centre (0.5, 0.53) for size 96):
     the first copy keeps the part above the edge, the second the part below. The script
     computes the points. A mask follows its text, so the two halves stay on the edge.
  4. Keyframes 3.56 → 3.94 (cubic-in, same as the blocks) on each copy: rotation 0 → −8 and the
     centre goes to where the block carries it: top copy (0.0274, 0.0297), bottom copy
     (1, 1). The bottom end is capped at 1 because VN text keyframes only take 0–1 (the ideal
     is about (0.987, 1.03)); the 57 px difference is not visible.
  5. Entrance: text animation `zoom`, **0.2 s** (not 0.4), so the word has stopped scaling before
     the tear starts and its mask edge matches the blocks' edge.
  Do not leave the original single-word text on the text track: it draws above everything and
  shows as a doubled word.

## 3. FORM (3.95–5.0 s, paper) [design]

- Swiss-poster composition on a hairline grid (three edge lines): triangle outline
  (triangle mask on an ink overlay with a paper inner), an orange vertical bar, an ink
  disc with a dotted ring (dashed ring is an SVG), an orange half disc, an ink square, a
  cube suggestion.
- Elements snap in one per 0.1–0.2 s with `back-out`, then the italic word `style.` rises
  from the bottom (y 0.86).

## 4. SYSTEM (5.0–6.6 s, ink) [exact]

- Particle SVG from `reusable/tools/gen_particle_sphere.py` (radius 430, centre (540, 780);
  about 1.45× bigger than the first version because the user said it was too small),
  placed full frame at 5.0, duration 1.6.
- Small mono readout top-left (`PACKS 1,200 / OUT.Y SPHERE / STATE REUSE`).
- Italic word `reuse.` (paper, size ≈ 140) rises from the bottom to y ≈ 0.78 with `cubic-out`.

## 5. DEPTH (6.6–8.1 s, orange) [exact]

- Cards: `reusable/tools/gen_card_keyframes.py`. Overlay frames: x = centre − 0.16,
  y 0.374, width 0.32, height 0.2521 (346 × 484 px); rectangle mask cornerRadius 12;
  shadow overlay (same frame, ink, mask feather 25) added just before each card.
  Add order is left to right so each card draws above its left neighbour.
- Faces (text, Inter-Black): number size 11 top-left; glyph (● ▲ ◆ ✚ ■) size 60 at scale
  0.7 in the left strip; shape name size 7 bottom-left. Text colour is the inverse of the card.
- Timeline: emerge 6.62–7.0 (scale 0.1 → 1, back-out, all at the centre with their tilt),
  hold to 7.1, spread 7.1–7.75 (damp-4 to x 0.1 / 0.3 / 0.5 / 0.7 / 0.9), others fade
  7.85–7.95, the last (paper) card slides to the centre and scales to 6 with cubic-in by 8.07
  so scene 6's paper field appears out of it.
- Marquees: two hollow Inter-Black texts (colour `#F44F2100`, stroke ink 3), top size 120
  at y 0.2 and bottom size 100 at y 0.82, moving from 6.6 s (top 0.95 → 0.05, bottom
  0.05 → 0.95), fade 7.85–7.95. A mono caption line sits between them.

## 6. INTERFACE (8.1–9.5 s, paper) [exact]

- Panels (layout-numbers `scene6_dashboard`): each is an ink overlay plus a paper-light overlay
  inset 4 px, both with a rectangle mask (cornerRadius 6 and 5). Fade in 0.15 s each at
  8.1 / 8.2 / 8.3 / 8.4.
- P1: label, orange pill with `30 FPS`, counter texts 128 (8.15) → 316 (8.5) → 450 (9.0)
  in Inter-Black size 78, subtitle in mono.
- P2: label, number size 60, seven bars (36 px wide, 56 px pitch, baseline y 1200 px,
  heights ×1.5, the sixth orange) popping in 0.06 s apart.
- P3: label, number size 60, toggle at the bottom-left (outer ink pill 170×71 at
  (597, 1129) px, track `#BDB8AE` inset 4 px), orange fill appears at the click (9.0), knob
  (circle mask, 51 px) slides right 9.0–9.15, cursor triangle (triangle mask, rotation −20)
  flies in 8.56–8.93, dips to 0.9 scale at 9.0, text `AUTOMATED ON` size 8 right of the pill at 9.05.
- P4: label, four faint grid lines, line chart from `gen_line_chart.py` drawing 8.5–9.0,
  area fill (custom mask) fading to 0.18 by 9.05, black end dot at 9.0.
- Toast: ink pill, red dot, mono text, drops from y 0 to 0.115 at 8.95–9.12.
- Wipe: ink full-frame overlay with a circle mask anchored at the top-left corner, size
  0.05 → 2 (cubic-in) 9.2–9.48; added last.

## 7. FLUID (9.5–11 s, ink) [design]

- Six concentric rings (12 circle overlays: ink inner disc over a coloured outer disc),
  thin orange or grey, scale keyframes pulsing on beats.
- Two small orbiting dots on position keyframes.
- Glossy orange sphere (SVG blob with highlight) at the centre, pulsing; readout top-left
  (`VISCOSITY 0.82 / BLOBS 03`).
- Italic word `editable.` rises from the bottom.

## 8. TICKER (11–13.1 s, orange) [exact]

- Seven bands, each 0.108 high at y 0.115 / 0.223 / 0.331 / 0.439 / 0.547 / 0.655 / 0.763.
  Bands 1, 4 and 7 are ink overlays; the others are the orange main clip showing through.
- Row text `BRAND • BRAND • BRAND • BRAND • BRAND` ×5 (bold caps, Inter-Black 66) or the
  lowercase version (PlayfairDisplay-MediumItalic 78); colours per `layout-numbers.json` scene8_ticker.
- Keyframes: `gen_ticker_keyframes.py` (left rows `--dir left`, right rows `--dir right`).
- Exit (12.8–13.09): seven full-width overlays (rect mask height 0.02 → 1, then scale 3.7)
  expand to fill with ink; added after the texts of the scene's overlays but text still
  draws on top, so the texts fade out first (12.8–12.92).

## 9. OPEN (13.1–15 s, ink) [exact for layout, design for glow]

- Warm glow: a large circle overlay with a feathered mask in `#8C3A1F` at low opacity behind the wordmark.
- Wordmark: Inter-Black 66, paper-light, x 0.44, y 0.47, animation `popping-lines`.
- Period: Inter-Black 66 orange text `.` at x 0.9 for all six keyframes; y keyframes (drop and
  bounce): 13.3 y 0 → 13.62 cubic-in 0.487 → 13.74 ease-out 0.44 → 13.86 ease-in 0.487 →
  13.93 ease-out 0.472 → 14.0 ease-in 0.487. It must never touch the wordmark.
- Italic sub-line (`vn design` style: two words, one orange, Playfair italic).
- Typewriter caption in mono (animation `typewriter-cursor`).
- Pill button (ink outer, paper outline, orange dot, mono text) and a faint `+` grid.
