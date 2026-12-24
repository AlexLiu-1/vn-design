# Talk Lime

Overlay animation pack for talking-head videos: 11 variants, 16:9, built from VN's own items so they stay editable. Default theme: orange-black. Shipped themes: `lime`, `ice`. (The pack id comes from the first, lime-green version of the look.)

## Requirements
| | macOS | Windows |
|---|---|---|
| VN version | 1.9.0 or later | 0.6.4.282 or later |
| Fonts | Inter (built into VN) | Inter (built into VN) |
| Cutout (`archive` only) | Apple silicon Mac | not verified; use `archive-flat` |
| Verified | yes, VN 1.9.0 | no |

- Inputs: one 16:9 talking-head video with sound, at least 7.3 s long. `gallery` also takes four card files (`card1` to `card4`).
- Give absolute paths of your own files in `inputs.json`. On macOS VN reads only the Movies and Pictures folders and its workspace: copy other files into the workspace inbox first. On Windows use a local drive; network (UNC) paths and `:` in file names are refused.
- Needs network the first time: VN downloads the fonts and the sticker frame used by `gallery`.
- No credits, no uploads, no VN Pro.

## Use
1. Pick one variant (or several, see below). `inputs.json` of `example/<variant>/` shows the input names.
2. `vn-design plan <pack> --variant <id> --inputs inputs.json` then build and run the stages in order: setup, rough, style, export. **Run all four stages.** The `rough` stage is only the static layout; every movement (the speaker window riding the line in `peak`, bars rising, numbers counting, masks wiping) is added by `style`. A video made from `setup` + `rough` + `export` has no motion and is wrong. While running `rough`, save every item id the sequence names with `saveAs` (`el1`, `el2`, ... `base`) into `facts.json`: `style` needs them, and without them it cannot be built.
3. Texts: change `params` in `builds/<variant>.json`; `text-slots.json` says what each key is and how long it may be.
4. Colours: add `--theme lime` (or any theme in `tokens/themes/`) to `plan` and `build`.
5. Chart variants (`peak`, `signals`, `growth`, `ranking`): numbers, lengths and keyframes are set separately; change them together.

## Variants
| Id | Length | What it is |
|---|---|---|
| `gallery` | 6.841 s | Four cards open out to the four corners; each card can hold a muted video or a picture. Needs 4 card files. |
| `peak` | 7.257 s | A line draws itself and marks its peak. The round speaker window rides the tip of the line (x/y keyframes from 1.39 s to 3.1 s, one every 0.107 s, following the line points), then stops on the peak under a MAX tag. Numbers, length and keyframes must be changed together. |
| `highlight` | 7.05 s | Four list rows appear one by one, the fourth is highlighted, speaker window on the right. |
| `archive` | 6.631 s | Gradient background, the speaker cut out in front, two side cards behind the speaker (2.5D). Needs video cutout: macOS on Apple silicon. |
| `archive-flat` | 6.631 s | Same title block and side cards as archive without cutout: dark left panel, speaker video on the right. Works wherever VN runs. |
| `signals` | 6.465 s | Four percentage readouts count up with progress bars, speaker window on the left. |
| `chapter` | 6.465 s | Speaker inside an arch window with a two-colour title: a chapter opener. |
| `growth` | 6.465 s | Five bars rise one after another, the last one highlighted with a growth tag. |
| `ranking` | 6.84 s | Five ranking rows slide in, the first row highlighted, speaker window on the left. |
| `checklist` | 6.84 s | A four-row checklist ticks off over the speaker video. |
| `keywords` | 6.84 s | Two columns of keyword plates with big column titles over the speaker video. |

## Several variants in one video
`vn-design showreel <pack> --variants a,b,c` joins variants one after another. Every part starts from the beginning of the footage, so use footage that is long enough or change the in-points. Some vn-design versions do not shift sticker start times in a showreel (it affects `gallery`, `archive`, `chapter` and `highlight`): check the speaker windows after joining.

## Known limits
- Windows is not verified.
- Cutout in `archive` needs Apple silicon (see above).
- Texts on fixed-size plates must stay within the limits in `text-slots.json`.
- A text that has keyframes cannot be changed with `update_text` in VN; change `params` and rebuild instead.
- Chart numbers in the examples are samples, not data.
- Pictures or SVG files as `gallery` cards were not checked.
