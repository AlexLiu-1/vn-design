# datachart-motion-kit · Data-chart and comparison motion style pack (native VN overlays, 16:9 + 9:16)

**In one line**: the user supplies only "aspect + colours + topic + data" (confirmed in that order). The pack produces dark-background, neon-accent data-chart motion graphics as an **editable VN project** (overlays, text, keyframes), not only an mp4 or SVG.

## Where to look first
1. `00-style-board/` — `style-board_replicas.jpg` (16:9) and `style-board9_replicas.jpg` (9:16): overview of the native VN builds.
2. `style-card.md` — core style, topic / data / derived split, how to build in VN, limits, checklist.
3. `prompts.md` — four prompt groups for the AI that drives VN (intake / build / switch theme colours / verify).
4. `reusable/engine/` — planners (`planner.py`, `planner9.py`), text-width table, theme, sample topics and data.
5. `backgrounds/` — the background pictures for the main track (grid and glow, 16:9 and 9:16, orange and ocean). They are not parts to reuse in a video, so they are outside `reusable/`; `planner9.py` writes the 9:16 ones here.
6. `reusable/demo/` — exported demos: `*_16x9_orange-B` and `*_9x16_orange-B` (orange-white theme, sample set B).

## The nine components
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

## How to use
```bash
cd reusable/engine
python3 -I build.py 9x16 dv02 orange B   # aspect (16x9|9x16)  chart  theme (orange|custom)  dataset (A|B from samples/)
```
Hand the output to VN following `prompts.md` Group B. Switching theme colours = rebuild the page (Group C, verified). Custom theme: copy `theme_orange.json` and change the colour values. Custom data: follow `samples/<chart>.json` (topic + data).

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

## In the vn-design repository
- Brought to style pack spec 2.1: `tokens/tokens.json` has the spec's shape (the old file with the themes, roles and layout is `tokens/design-notes.json`), and `checklist.json`, `feasibility.json`, `unrecovered.json` and `example/inputs.json` are new.
- `vn.min_version` names a version for each platform (Windows 0.7.0.298, macOS 1.9.0); the pack places SVG items.
- The background pictures moved from `reusable/engine/` to `backgrounds/` (a full-canvas background is not a part to reuse, and `pack check` only accepts single elements in `reusable/`); `planner9.py` writes the 9:16 ones there.
- The SVGs of `reusable/engine/svg_ext/` carry `data-vn-reason`, and `planner_ext.py` writes it.
- The input type `choice` is `text`.
