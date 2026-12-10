# Style pack: stickman-director-styles

Stickman explainer videos in one of eight styles, after the `directing-stickman-videos` skill (kaomei/stickman-video-director). The style is chosen for the whole video and every style has its own recipe (a variant of this pack); the inputs and the VN presets are shared.

| Style (`--variant`) | What it is |
|---|---|
| `minimal` | B1 Minimal Hand-Drawn: a stickman explainer on near-white paper: slim black-ink figures, a few warm marker colours, one plain caption line at the foot |
| `colorful` | B2 Colorful Hand-Drawn: a stickman explainer on warm paper with colour: round-headed figures, muted coloured props, a dark caption on a small ivory label |
| `classic-light` | A1 Classic Minimalist (light): a stickman explainer on pure white: black line figures with a hollow round head and no face, accent colours for meaning (red, blue, golden yellow), one plain caption line |
| `classic-dark` | A1 Classic Minimalist (dark): a stickman explainer on pure black: white line figures with a hollow round head and no face, accent colours for meaning (violet, red, gold), one plain caption line |
| `whiteboard` | B9 Whiteboard Animation: a stickman explainer drawn stroke by stroke on a white board: fine black pen lines that grow one after another, a little red, one grey caption line, clean cuts between scenes |
| `pixel` | B7 Pixel Theater: a stickman story in crisp pixel art on a 320 x 180 grid: a white pixel figure with a one-pixel shadow, cream captions with a dark shadow, no CRT effects |
| `modern-studio` | A2 Modern Beanie, 2A Modern Studio Tech: a tech or methods explainer in a bright white studio: a red-beanie, yellow-shirt stickman on a pale perspective floor grid, glowing cyan glass panels and ripples, one plain dark caption line |
| `retro-tv` | B3 Retro TV: a stickman explainer on a dark field: white and grey silhouettes, white capital captions, a restrained analog-broadcast finish |

**The figures and objects move.** Each scene SVG is the stick-figure animation layer, an animated SVG (SMIL) that VN plays over a VN card of the style: arms swing, a hand types, a light breathes, a head tilts, a hand waves. This per-frame character motion is more than VN's own items can draw, so the scene SVG is an exception kept for it (`data-vn-reason="group"`); the card, the captions and the finish behind and around it are VN's. The pack lays the scenes and your caption lines out on the style's colours and adds the finish; the scene SVGs are written by the agent (or by you) in the style, and four finished scenes per style are in `example/`. What this does not do: it does not follow the voice or other events, the figures do not walk or turn, and the pack makes no voice of its own (the reference drives layered artwork from its own renderer; a VN voice can be added by hand, see `prompts.md`, section 4a). For layered figures driven by a storyboard see the pack `stickman-svg-layers`.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | each style: what to keep, what you may change, how to write the animated scene SVG (the stick-figure layer) |
| [prompts.md](prompts.md) | prompts for the agent: choose a style, write the scenes, check |
| [manifest.json](manifest.json) | inputs, cost and privacy declaration, the list of styles |
| [builds/](builds) | the recipe of each style |
| [rules.json](rules.json), [checklist.json](checklist.json) | the rules and the acceptance checklist, items marked with their style |

## Use

Choose one style and say which; then give `--variant <id>` to `plan`, `build` and `verify`: for example `vn-design plan <pack> --variant minimal --inputs inputs.json`. `vn-design pack brief <pack>` lists the styles.

## Inputs

- `title`: the name of the project.
- `scene_svgs`: the stick-figure animation layer of each scene, an animated SVG with `data-vn-reason="group"`, in order (see the style card, "Writing an animated scene").
- `page_media` (optional): a picture behind the SVG of each scene, in order (a photo or a drawing); without it the card is the colour of the style.
- `captions` (optional): the caption lines as an SRT file, one line at a time.
- `music` (optional): background music, your own file; free, nothing is uploaded.

The scenes are a script: `# Scene title` and a line under it. `vn-design explain pages --script cards.md --each-sec 6 --out pages.json` gives every scene the same length; the `pages` go into the facts. `example/<style>/` has the four example scenes and the inputs of each style.

## Cost and privacy

No credits, no uploads, no Pro resources.

## Credits

The names and looks of the styles come from the references of [stickman-video-director](https://github.com/kaomei/stickman-video-director) (MIT); no code, text or artwork was copied. The example scenes were written for this pack (CC0).

## Status

Version 0.2: animated SVG stick-figure layers over VN cards. The first version (a picture for each scene instead of an SVG) and the SVG scenes were run in VN (see `verification.json`). The colours of the styles `colorful` and `retro-tv` and the caption colours are the pack's own choices (the references give no values); the analog finish of `retro-tv` is VN's effect Retro 04 (preset `analog_fx`).
