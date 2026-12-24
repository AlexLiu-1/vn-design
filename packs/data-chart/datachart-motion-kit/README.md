# datachart-motion-kit · Data-chart and comparison motion style pack (native VN overlays, 16:9 + 9:16)

**In one line**: the user supplies only "aspect + colours + topic + data" (confirmed in that order). The pack produces dark-background, neon-accent data-chart motion graphics as an **editable VN project** (overlays, text, keyframes), not only an mp4 or SVG.

## Where to look first
1. `00-style-board/` — `style-board_replicas.jpg` (16:9) and `style-board9_replicas.jpg` (9:16): overview of the native VN builds.
2. `style-card.md` — core style, topic / data / derived split, how to build in VN, limits, checklist.
3. `prompts.md` — four prompt groups for the AI that drives VN (intake / build / switch theme colours / verify).
4. `reusable/engine/` — planners (`planner.py`, `planner9.py`, `planner_ext.py`, `planner_new.py`, `planner_more.py`, `planner9x_dvNN.py`), text-width table, theme, sample topics and data.
5. `backgrounds/` — the background pictures for the main track (grid and glow, 16:9 and 9:16, orange and ocean). They are not parts to reuse in a video, so they are outside `reusable/`; `planner9.py` writes the 9:16 ones here.
6. `reusable/demo/` — exported demos: `*_16x9_orange-B` and `*_9x16_orange-B` (orange-white theme, sample set B).

## The twenty components (all have 16:9 and 9:16 versions)
| ID | Component | Native / SVG |
|---|---|---|
| dv01 | Number roll · ratio compare | All native (background glow is an SVG) |
| dv02 | Progress bars · ranking | All native |
| dv03 | Diverging comparison bars | All native |
| dv04 | Timeline · stacked columns | Columns are an SVG, the rest native |
| dv05 | Timeline · line chart | Lines are an SVG, the rest native |
| dv06 | Donut · centre number roll | Ring is an SVG, the rest native |
| dv07 | Rose donut · centre picture · headline bar | Sectors are an SVG; the centre picture is a VN Frame (placeholder image, swap with replace_media); the rest native |
| dv08 | Highlight card · tilted number sticker | All native (text background colour = highlight; two small icons are SVG) |
| dv09 | Flow fan-out · source to outputs | Curved connectors, icons and checks are SVG (connectors drawn by mask keyframes); the rest native |
| dv10 | KPI row + share bar | All native |
| dv11 | 2x2 stat grid | All native |
| dv12 | Leaderboard cards | All native |
| dv13 | Grouped columns | All native (columns grow by mask keyframes) |
| dv14 | Paired comparison bars | All native |
| dv15 | Radar with weak-spot callout | Radar rings and polygon are an SVG, the rest native |
| dv16 | Top-k probability list | All native except the ring around the top value (SVG) |
| dv17 | Stacked area chart | Areas are one SVG revealed left to right with a mask keyframe; legend, counter, note native |
| dv18 | Two-line gap chart | Lines and gap fill are SVG (mask sweep + fade); grid, labels, bracket, badge native |
| dv19 | Paired columns with drop arrows | Columns native (mask grow, then the paid columns drop by mask keyframes); arrows are one SVG wiped in |
| dv20 | Highlight columns | All native (columns on dim tracks, a value correction, others dim and the winner label gets a pill) |

## How to use
```bash
cd reusable/engine
python3 -I build.py 9x16 dv02 orange B   # aspect (16x9|9x16)  chart (dv01-dv20)  theme (orange | ocean | custom:<bg>:<accent>)  dataset (A|B)  [out_dir]
```
Hand the output to VN following `prompts.md` Group B. Switching theme colours = rebuild the page (Group C, verified). Colours: a preset palette of the skill (`vn-design palette list`) or `custom:<bg>:<accent>` (see v1.3 below). Custom data: follow `samples/<chart>.json` (topic + data).

## Status
- Version 0.3 (2026-12-16, verified on VN 1.9.0). All six components were rebuilt in VN in both aspects with the orange-white theme and sample set B, and passed preview checks (self-rated about 8/10).
- Sample set A is original data; it passes the planners for both aspects but has not been rendered in VN yet.
- Not verified: in-place recolouring, sound effects.
- Public edition: contains only original builds. It has no third-party reference videos, frames or comparison images.
- Example VN projects are local drafts and are not shipped; the demo mp4 files are in `reusable/demo/`.

## 9:16 notes
- All six components have a vertical version (`planner9.py`; layouts are written in 480×854 px and scaled to a 540×960 canvas).
- **Confirmation path**: aspect → colours → topic → data (see `prompts.md` Group A).
- The planner auto-shrinks long titles: `min(base, base*440/width)`.
- In dv01 the divider blocks must be added after the growing bar (layer order).
- Three more chart types (slider meters, video HUD, radar) are not built; feasibility is in `style-card.md` section C3.

## v0.5 additions (16:9 and 9:16)
- dv07, dv08, dv09 now have both aspects. Plan and SVGs: `python3 -I planner_ext.py dv07|dv08|dv09 16x9|9x16 <out_dir>`; ready-made SVGs and the placeholder centre picture are in `reusable/engine/svg_ext/`. Sample topic + data (new original set): `samples/dv07..dv09.json`.
- Demos: `reusable/demo/dv0{7,8,9}_*_{16x9,9x16}_orange.mp4`. All six were rebuilt in VN with the orange-white theme and checked frame by frame (self-rated 8/10).
- dv07 headline number rolls (0.1 s steps); dv09 rows have distinct icons (play / bolt / mic / chat); dv07 centre picture: VN Frame preset `Blob32.svg` (id c4c60f5d012c4384ae0a0672c69a2d69) filled with `svg_ext/centre_photo.jpg` (placeholder, replace with `replace_media`).
- Not verified: sound effects, and in-place switching on the 9:16 versions.

## In-place theme + data switching (verified on dv07, dv08, dv09 in 16:9, 2026-12-17)
Test: each orange-white project was duplicated, then switched to the `ocean` theme (`theme_ocean.json`, bg SVGs `bg_*_ocean.svg`) and sample set B (`samples/dv0X.json` -> `B`, different wording, values and row labels, same row count) by editing the existing items, without rebuilding. Generate the new plan with `DV_THEME=ocean DV_SET=B python3 -I planner_ext.py dv07 16x9 <out>`; items match the old ones by order.
| Part | How it is switched | Result |
|---|---|---|
| Main-track background | `replace_media` with the themed bg SVG | OK |
| Colour blocks (cards, bars, tiles, dividers, sticker) | `set_clip_appearance` colour | OK, also on items with keyframes |
| Text content, position, colour, highlight box | `update_text` (content, x, y, color, backgroundColor) | OK |
| SVG overlays (rose sectors, ring, connectors, icons, badges) | `replace_media` with the regenerated SVG; mask and timing are kept | OK |
| Items with keyframes (sticker number text, progress bar) | content / frame edits are refused: clear keyframes (`set_keyframes` replace with []), edit, set the keyframes again | OK with this extra step |
| Centre picture of dv07 | a user image; not themed | by design |
Limits: the row count must stay the same (adding or removing rows means rebuilding from the plan); sizes of text boxes follow the new wording only through the planner's x positions.

## v0.7 / v0.8 additions: second reference batch (16:9 only)
Thirteen more chart-animation references were analysed; twelve usable ones were rebuilt (the tilted table card was dropped) (dv10 to dv15 in v0.7, dv16 to dv20 in v0.8 and v0.9, via `planner_more.py`) with native VN items where VN has an equivalent and SVG elsewhere in the orange-white theme with original data (`planner_new.py`, `samples/dv10..dv15.json`, demos `dv10..dv20_*_16x9_orange.mp4`).
| Reference style | Result |
|---|---|
| 4 KPI cards + 100 % share bar | dv10 |
| Share bar with 5 segments (labels under it) | covered by the dv10 share bar |
| 2x2 highlights with big numbers | dv11 |
| Two cards, leader on top, +9 % badge | dv12 (the leader starts in the lower slot, its value rolls past the runner-up, then the two cards swap places) |
| Grouped columns, two series, badge | dv13 |
| Paired horizontal bars with delta pills | dv14 |
| Radar with the lowest score called out | dv15 (axis labels load first, then the rings fade in and the polygon is drawn) |
| Top-k probability list with a ringed top value | dv16 (rows build in, top value rolls, bars grow, then the ring and footnote appear) |
| Stacked area chart with a note and a side legend | dv17 (three areas wipe in left to right, total counter rolls, legend and note follow) |
| Two lines with a shaded gap and a "+N pts" badge | dv18 (lines wipe in, gap fill fades in, bracket grows, badge pops) |
| Paired columns, list vs paid, red drop arrows with % pills | dv19 (both columns grow full height, the paid ones drop, arrows wipe down, pills pop) |
| Three columns on tracks, one value corrects, others dim | dv20 (17 % corrects to 19 %, then the other columns dim and the winner's label becomes a pill) |

Note for dv15: the radar SVG starts at 1.7 s on the timeline and fades in with an opacity keyframe. The same rule holds for dv17 to dv19 (the tilted table card tried in v0.8 was dropped: VN has no 3D, so it was not editable enough): charts that must be revealed are wiped in with a mask keyframe on the SVG overlay (dv17, dv18), and whole SVG layers fade in with an opacity keyframe. Hiding parts of an SVG at its first frame (opacity 0 groups) makes VN re-fit the drawing and shifts it, so delay the whole overlay instead.

## v1.0: 9:16 versions of dv10 to dv20
Every component now has a portrait build. They are re-laid out (not just scaled): stats and cards are stacked in one column, titles split over two lines, type is larger, content covers about 85-90 % of the 540x960 frame (roughly y 70 to 880); keep that in mind if the platform overlays UI at the bottom. Planners: `reusable/engine/planner9x_dv10.py` to `planner9x_dv20.py` (`DV_THEME=orange python3 -I planner9x_dvNN.py <out_dir>`); demos `reusable/demo/dvNN_*_9x16_orange.mp4`; frames `00-style-board/replica_dvNN_9x16_orange.jpg`; SVG parts `svg_ext/dvNN_9x16_*.svg`. Data is the same as the 16:9 sample A.
v1.1 changes: all 9:16 layouts were stretched to cover the frame; dv11 numbers roll up together with their bars (16:9 and 9:16); dv14 loads strictly in order (title, legend, then one metric block at a time: label, bar, number, next bar, number, and the delta pill last); dv15's value polygon now starts scaled down so it no longer flashes at full size before it grows (16:9 and 9:16).
Known limits: the builds were checked on preview frames and exported frames in VN, not played in the editor; dv12 swaps cards in place, so the two cards briefly overlap mid-swap; dv19 pills are small (em 13-14).

## Cross-platform use (macOS and Windows) and package notes
- Everything in the pack is addressed by relative paths with forward slashes; nothing is tied to a user name, drive letter or folder. Unzip it anywhere.
- Scripts need only Python 3 (standard library). Run them as `python3 -I script.py ...` on macOS/Linux and `py -3 -I script.py ...` (or `python -I ...`) on Windows. All files are read and written as UTF-8; text files use plain ASCII punctuation except a few chart symbols (minus sign, arrows) that live in the sample data.
- SVG files that VN imports must sit inside VN's own workspace folder (the import folder VN exposes through its MCP server on your OS); copy them there first, then pass that path to `add_svg`. The planners write their output wherever `<out_dir>` points.
- Fonts: Mohave (display) and Inter (text) are used by name; both ship with VN. SVG text uses font-family Inter.
- Demo videos are H.264, yuv420p, 24 fps, no audio, at most 480p (854x480 or 480x854), with the moov atom at the front, so they play on both systems and stream well. The zip stores every file with relative paths, no hidden OS files, no absolute paths.

## v1.3: any background + accent pair, and the skill's preset palettes
Give a **background + accent** pair and every other role colour (text, tracks, segments, pills, alert, backgrounds, SVG layers) is derived automatically, light or dark.

```bash
cd reusable/engine
python3 -I build.py 9x16 dv10 custom:101211:D1FA65 A out          # your own pair: custom:<bg>:<accent>
python3 -I make_theme.py --bg 101211 --accent D1FA65 --name my-brand --out themes_out   # save theme_*.json + 4 themed backgrounds
```
- The 24 preset palettes are not stored in this pack: they live in the vn-design skill (`vn-design palette list`). `vn-design plan <pack> --palette <id>` prints the `custom:<bg>:<accent>` argument to give the engine (`tokens/theme-map.json`, mode `engine`).
- `themes.py` derives the roles and picks an alert colour that does not clash with the accent. Light backgrounds switch to dark text and dark lines automatically.
- Several charts in one project: `build.py ... --offset SEC` shifts every start time by SEC, so the output is in timeline seconds for a later page (prompts.md Group E).
- Every planner (dv01 to dv20, both aspects) accepts these theme names through `build.py`, `DV_THEME=<name>` or the planner's theme argument.
- Themed backgrounds (grid and glow, 16:9 and 9:16) are written by `make_theme.py` (it recolours the orange templates in `backgrounds/`); use them with `replace_media` on the main track (prompts.md Group C).
- Checked: all 24 presets x 20 charts x 2 aspects (960 builds) ran without errors in the standalone v1.3.2 pack, plus a custom pair. Not yet viewed chart by chart in VN with every preset; low-contrast pairs (e.g. a mid-tone background) are legible but worth a look before delivery.

## In the vn-design repository
- Brought to style pack spec 2.1: `tokens/tokens.json` has the spec's shape (the old file with the themes, roles and layout is `tokens/design-notes.json`), and `checklist.json`, `feasibility.json`, `unrecovered.json` and `example/inputs.json` are new.
- `vn.min_version` names a version for each platform (Windows 0.7.0.298, macOS 1.9.0); the pack places SVG items.
- The background pictures moved from `reusable/engine/` to `backgrounds/` (a full-canvas background is not a part to reuse, and `pack check` only accepts single elements in `reusable/`); `planner9.py` writes the 9:16 ones there.
- The SVGs of `reusable/engine/svg_ext/` carry `data-vn-reason`, and `planner_ext.py` writes it.
- The input type `choice` is `text`.
- The 9:16 builds `planner9x_dv10.py` to `planner9x_dv20.py`, `planner_new.py` and `planner_more.py` write their SVGs with `data-vn-reason="undrawable"` on the root. The `showcase/` folder of the standalone pack is not part of this copy (the README GIFs live in `docs/assets/`).
- v1.3.2 brought in from the standalone pack: `themes.py` and `make_theme.py` (custom background + accent themes), the theme-aware planners (alert background, line and text colours come from the theme), the 9:16 content-area note. The vn-design copies of the planners keep their `data-vn-reason` SVG marks and the `backgrounds/` folder. The preset palette list (`palettes.json`), the palette table animation and the preset backgrounds of the standalone pack are not part of this copy: the presets are kept only in the skill (`palettes/palettes.json`).
