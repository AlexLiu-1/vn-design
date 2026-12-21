# graphic-looks

Full-frame looks that borrow a print, drawing or screen technique, built from VN items and animated SVG. They are inspired by the graphic-looks category of an open-source library: the same kinds of look and the same order of motion, with our own shapes, colours and words (on the theme of making a video with VN MCP). `feasibility.json` says where VN could not do an element exactly.

| Variant | What it shows |
|---|---|
| `line-boil` | a four-point spark drawn by a tapering pen, boiling on threes like a cel animation, filled with tangerine that pops in with an overshoot; no words |
| `riso-print` | A geometric poster in two riso inks, blue and pink, on grainy cream paper: the pink arch slides in off-register on a spring, multiplies to deep blue-violet over the blue triangle and settles a hair out of alignment with a small jitter, with registration marks in the corners |
| `blueprint` | a tangerine video camera wipes into a navy blueprint drawing with dimension lines and a tangerine callout |
| `comic-panels` | a cream page with ink speed lines cracks along slanted gutters into three comic panels (violet halftone on lemon, a sky panel with a starburst), then the starburst fills the frame with a sound-effect word (default ACTION!) |
| `long-shadow` | a lemon play badge pops in on a violet page and casts a long darker-violet shadow to the frame edge; the light then swings and the shadow sweeps round on a spring |
| `synthwave` | a neon horizon: striped lemon-to-pink sun, sliding violet mountain ranges and a scrolling glowing grid, no words |
| `brick-mosaic` | toy bricks drop in row by row and hop onto a dark baseplate to build a play button |
| `x-ray-scan` | a sky scanner bar sweeps across a violet video camera and reveals its paper line internals, with the image processor in tangerine and the part label "VN MCP" |

## Inputs

- `label` (optional): one short line of text; most looks show no text unless you give one (at most 8 characters for the burst word of `comic-panels`).
- `tagline` (optional): the hero text of `comic-panels`.
- `accent` (optional): the main accent colour of the look.
- `ink` (optional): the colour of the lines or the second ink of the look.
- `page_color` (optional): the colour behind the look.
- `shadow_color` (optional): the shadow colour of `long-shadow`.
- `line`, `shell` (optional): the linework and shell colours of `x-ray-scan`.

## Rules

1. Output uses only VN items and the pack's own SVG; nothing is uploaded.
2. Words are VN texts, never drawn in an SVG (the rotated dimension of `blueprint` is the one exception and is listed in `feasibility.json`).
3. `blueprint` and `x-ray-scan` use JetBrains Mono (an open font in `reusable/fonts/`). Importing it changes the user's VN font library for good, so ask first.
