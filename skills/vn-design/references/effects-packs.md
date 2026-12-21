# Making an effects pack

An effects pack (`kind: effects`) holds one category of effects, each one a variant: a spark that draws itself, a logo that snaps together, a word that falls into place. Read `make-pack.md` for the pack's files first. This page is what making several of them taught: decide the rules before you build, build one variant at a time, and let the samples find what the pack is missing.

## 1. Decide before you build

Write these down in the pack's brief (the private work folder, not the pack) before the first variant. Every variant of a category follows them, so the variants look like one family.

- **What stays and what changes.** An effect that follows a reference keeps the reference's structure and order of motion (which elements exist, how they enter, the rhythm, the length), and makes its own shapes, colours and words. Copying a reference's shapes and colours is not what a pack is for; drawing a different subject with none of the reference's feel is not either. Write the two lists for the category.
- **Colour.** One palette for the category (a page, a few main colours, one highlight; text always readable). A light effect keeps the reference's family of light (white stays warm white, a dark ground stays dark). Every colour a variant uses is a token named `<variant>-<role>`.
- **Words.** The words on screen are the brand names, the user's own slogan and name, real vocabulary of the product (the stages of a build, the kinds of item VN has), or neutral labels with no claim (W, H, SHEET 01). Never a marketing claim, never an invented screen label. An example prompt typed in a demo is allowed when it is plainly an example.
- **What the user brings.** A logo effect animates the user's own picture (an input): it is never redrawn or recoloured, and the pack has a default for when none is given. Colours that the user may change are inputs, recoloured with `svg_colors` in the style stage.

## 2. One variant at a time

1. Read the reference's source and write the element ledger: each element, its place as a fraction of the picture, colour, timing, motion, and whether VN draws it natively, as an SVG, approximately, or not at all.
2. Build it from VN items; an SVG only for what moves in a way no VN item can (`vn-native.md`, `vn-svg.md`). Words are VN texts, never SVG text.
3. Write the recipe (`builds/<variant>.json`) and the example facts (`example/<variant>/facts.*.json`, and an `inputs.json`). Items made in a stage cannot be used in the same stage: recolours, masks and frames of items go in the style stage.
4. Check it (below), then hand the variant's parts to the pack with `vn-design pack add-variant <pack> <bundle.json>`: the variant, its assets and inputs, its colours, its checklist lines, its feasibility entry, a verification run, its README row and its style card line. Run again, it replaces what it put in. Regenerate one variant's example sequences with `vn-design dev sequences <pack> --variant <id> --write`.

## 3. The check ladder

| Step | Catches |
|---|---|
| `vn-design svg audit <file>` | an SVG VN cannot draw, a missing reason, a size over the limit |
| `vn-design pack check <pack> --public` | a recipe that breaks a sequence rule, a `svg_colors` original that no svg of the recipe has, default words that run past the picture, a file named by path, a stale or missing example |
| Replay the calls in VN, one at a time | a call VN refuses (an overlay added in parallel with other edits is refused with editor_busy) |
| `preview_frames` sheets of at most 8 frames | what the effect looks like: look at the moments the ledger names |
| `vn-design showreel <pack> --variants a,b,c` | how the variants look side by side in one project; replay it, then export once and look at the exported frames (the export is the truth) |
| Record what you did and did not check | `verification.json`: be honest about the recolour inputs, a real logo that is not square, macOS, the export |

## 4. What VN does, measured

- A text with a mask refuses x, y and scale keyframes. A text always draws above the overlays (a text on the overlay track draws in its layer). A mask on an overlay moves and resizes freely.
- VN's font size is a whole number; one em is about 0.00265 of the picture's width for each unit (Inter). Letter spacing takes whole steps. A text is centred on its ink, so a lower-case letter sits off a shared baseline unless lifted.
- A picture overlay scales uniformly: width and height keyframes do not squash a png. Multiply blends darken a dark logo.
- VN draws a logo overlay larger than its `frame` by a fixed ratio that depends on the picture: look at the first replay and set the frame so that the logo is the size you meant.
- A thin colour bar (a frame height of about 0.004 of the picture, 4 px at 1080p) is drawn a few percent short at its ends; below 0.002 and from 0.01 it is right. Use a height of at least 0.01, or draw a hairline in an SVG.
- Keyframes of one item must be more than 0.05 s apart (1/15 s is the finest grid), one call takes at most 50, and a second call refuses mask values. `update_text` is refused on a text that has keyframes: set the look first.
- Never move or scale a heavy per-frame SVG overlay with keyframes: VN rasters it again at the scaled size on every frame and the preview judders (measured with `logo-construct`; sampling the keyframes at 1/15 s did not cure it). Put the motion inside the svg instead: a camera group moved by `animateTransform` (translate, then scale with `additive="sum"`) with one value for every video frame (SMIL has no 0.05 s limit), and keep the overlay at scale 1. Pictures and texts still need keyframes.
- When a heavy animated svg has to slide or shrink with the logo (a dotted frame, a liquid tint), leave it where it is and let a second, still svg (no animation, a few KB) take over on one frame at the hand-over and be the one that moves. For a multiplied colour, hide the first inside its own svg with a `set` and show the second with a `set` at the same time, so no frame is covered twice. The hand-over time lives in the svgs and in the recipe: keep the two equal.
- `preview_frames` can fail with more than about 8 frames in one call, and takes no task id.
- An SVG overlay's SMIL starts when the overlay starts; a filter cannot be animated; text inside an SVG is not drawn with a font VN lacks.

## 5. Patterns that work

- The user's logo or the pack's own, by choice: `"path": { "$default": [{ "$input": "logo" }, { "$asset": "reusable/images/mark.png" }] }` in an overlay item.
- A word spelled letter by letter: `for_each` over `{ "$chars": [{ "$input": "wordmark" }] }`, one `title_text` for each letter. The width of each letter is the recipe's to work out (`src/text/faces.ts` has the widths of Inter).
- A glow or an arched text: `glow` and `curve` of `title_text`.
- Many variants in one project to compare: `showreel`, and one `begin_task` for the whole replay.
