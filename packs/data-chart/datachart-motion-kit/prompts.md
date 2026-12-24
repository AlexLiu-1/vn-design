# Prompts (prompts.md)

This pack does **not** enable CawCut (`cawcut.enabled=false`), so the template's Group 1 (CawCut copy node) and Group 5 (CawCut style node) are omitted. The prompts below are for the **AI that operates VN through the VN MCP**.

## Section 0 — Shared rules
| Group | Used by |
|---|---|
| A Intake: topic + data | Chat / intake agent (turns user input into JSON) |
| B Build a chart | VN-operating agent (main prompt) |
| C Switch theme colours | VN-operating agent |
| D Verify and deliver | VN-operating agent |
| E Several charts in one project | VN-operating agent |
- Resource order: VN presets → user files → local tools → (no AI generation). This pack spends no credits and uploads no media.
- VN has no place for a system prompt; hand the prompts above to the AI that operates VN.
- The engine lives in `reusable/engine/`: `planner.py` (geometry, wording, roll sequences), `metrics.py` (text widths), `samples/`, `theme_*.json`.

## Group A — Intake (confirmation path: aspect → colours → topic → data)
```text
You collect four confirmations IN THIS ORDER, one question per turn, and never guess an unanswered one:
1) aspect — 16:9 or 9:16 (decides the planner: build.py 16x9 | 9x16; 9:16 keeps content in the top 72% of the frame).
2) theme colours — the orange-white theme, one of the skill's preset palettes (`vn-design palette list`; pass `--palette <id>` to `vn-design plan` to get the engine argument) or a custom background + accent pair (theme name `custom:<bg>:<accent>`). Only those two colours are needed; everything else is derived. Show the swatches.
3) topic — chart kind (number-compare dv01, progress-rank dv02, diverging-bars dv03, stacked-timeline dv04, line-trend dv05, donut-list dv06) and its wording fields (chart_specs.json → topic). Titles ≤ {MAX_TITLE_CHARS} characters, split into a white first half and a theme-colour second half.
4) data — only the fields in chart_specs.json → data. Do not compute derived values.
Reject or ask again when: the row/period/item count is outside the chart's limit; values are not numbers; stacked rows do not sum to 100; the line chart has fewer than 6 points; for line-trend the reference series ends close to the focus series label zone (the planner does not detect label collisions).
After step 4 show a summary: aspect, theme, topic, data AND the derived values (bar widths %, ratio, highlight rows, roll end values). Build only after the user says go.
Return JSON: {"aspect":"16x9|9x16","theme":"orange|ocean|custom:<bg>:<accent>","chart":...,"topic":{...},"data":{...}}.
```
Variable: `{MAX_TITLE_CHARS}` (default 28).

## Group B — Build a chart (VN agent)
```text
Build one chart page in VN with native overlays and text. Never invent numbers, wording or colours.
Inputs: {ASPECT}, {CHART}, {TOPIC_JSON}, {DATA_JSON}, {THEME_JSON}, {PAGE_START} (0 for a one-chart project). Tools: VN MCP; local `python3 build.py`.
Steps:
1. Run `python3 -I build.py {ASPECT} {CHART} {THEME} {DATASET} [--offset {PAGE_START}]`; it prints OVERLAYS_PLAIN, OVERLAYS_GROW, GROW rules, TEXT lines and KF lines, and rewrites the SVG layers (ring_donut.svg / lines_dv05.svg / columns_dv04.svg) in the chosen theme. With --offset every start time it prints (atSec, both numbers of a GROW rule, t0/t1 of the JSON charts) is already a TIMELINE second: use the numbers as they are in add_overlay, add_text, add_svg and set_keyframes, never add the page start yourself. Durations are unchanged. Run it in a copy of `reusable/engine/` in a folder VN can read, so the SVG layers it rewrites are readable by VN and the pack stays clean.
2. Create a project in the confirmed aspect ({ASPECT}: 16:9 or 9:16). Background: for `orange` or `ocean` use `backgrounds/bg_grid*.svg` or `bg_glow*.svg` (9:16: `bg9_*`); for a `custom:<bg>:<accent>` theme (a preset palette gives one) first run `python3 -I make_theme.py --bg <bg hex> --accent <accent hex> --name <id> --out <folder VN can read>`, which writes the four backgrounds of that theme. Put the background SVG on the MAIN track: with an empty project use add_clips; with an existing project use replace_media on the main clip. Never add_clips at index 0 on a project that already has overlays (attached overlays move with it).
3. Layer order, bottom to top: background, the chart SVG layer (add_svg, frame 0,0,1,1, at {PAGE_START}, lasting to the end of the page), plain overlays, GROW overlays, texts. Add them in that order so the dots, ticks and bars sit above the SVG.
4. dv01–dv06 (text plan): add_overlay the plain blocks (≤30 per call), then the GROW blocks in a separate call so you keep their ids in order. dv07–dv20 (JSON file): add every entry of `ov` in the order of the file (≤30 per call); the ids come back in the same order, which is also the layer order the chart was designed with. An entry with a `grow` field (dir, t0, t1, corner) is a growing bar: no index to convert, no separate list. For every GROW block (a GROW row of the text plan, or an `ov` entry with `grow`): set_mask rectangle (x .5,y .5,width 1,height 1, cornerRadius as printed, or `grow.corner`), then set_keyframes with mask keyframes at the printed GROW times — right-growing: x 0→.5, width .02→1; left-growing: x 1→.5; downward: y 0→.5, height .02→1; ease cubic-out.
5. add_text every TEXT line as printed (x,y are the centre of the text box; fontSize is already in VN units, do not convert it; do not pass `italic` for Mohave-MediumItalic, the face is italic by its name). Number-roll lines (#roll) are separate items of 0.1 to 0.12 s and the last one lasts to the end of the page. Fade-in: set_animation in=fade 0.3 on every text that lasts 0.6 s or more (the last roll item too); a roll item that lasts less than 0.6 s gets none, because a 0.3 s fade would show nothing of it. The animation call takes one item at a time.
6. Apply KF lines (text/opacity keyframes) by the item they target.
7. preview_frames at an entrance, a middle and the final frame of the page; compare with the sample frames in 00-style-board. Fix overlaps by changing data or sizes, not by hand-moving single items.
Report: project title and id, item counts, anything approximated (no gradient, no dashed line, single-colour text).
```
Variables: `{ASPECT}` (16x9|9x16), `{CHART}`, `{TOPIC_JSON}`, `{DATA_JSON}`, `{THEME_JSON}`, `{DATASET}` (A/B from samples, or the path of the user's own JSON), `{PAGE_START}` (seconds).

## Group E — Several charts in one project (VN agent)
```text
Make one VN project with {N} chart pages one after another, each {PAGE_SEC} s (default 7 s) long, in one colour theme.
1. Get the colour theme once (a preset palette from `vn-design plan --palette` gives `custom:<bg>:<accent>`) and make the backgrounds once (Group B step 2).
2. Create the project and put {N} background clips on the main track, each {PAGE_SEC} s, the same background picture again for each page.
3. For page k (0-based) run Group B with --offset k*{PAGE_SEC} and {PAGE_START} = k*{PAGE_SEC}; build the pages one after another, never in parallel (VN refuses an edit on an old revision).
4. Nothing of a page may start before its start or end after its end: preview at the last second of each page and the first second of the next.
5. Stop for the user only after the last page (a preview at an entrance, a middle and the end of every page); do not export unless asked.
```
Variables: `{N}`, `{PAGE_SEC}`. About 55 VN calls for a page (a 6-row ranking), about 60 for a line chart; most of them are one `set_animation` for each text. Items of different pages never share a call.

## Group C — Switch theme colours
```text
Switch theme from {OLD_THEME} to {NEW_THEME}. Colours are roles, not hex codes: read theme_*.json and map every item by its role (see `tokens/design-notes.json` → roles).
Preferred path (verified): rebuild — remove all overlays and texts of the page, replace_media the main-track background with the new theme's SVG (`python3 -I make_theme.py --bg <hex> --accent <hex> --out <dir>` writes the four backgrounds), rerun Group B with the same topic and data. Keep the same project.
Do not recolour by guessing hex values; SVG layers must be regenerated (they carry colours inside).
Fast path (NOT verified): update_text color / set_clip_appearance color per item by role — only if you have the role→itemId table from the build.
After switching, check: no old-theme colour left (grid, dots, ring, area, columns), contrast of text on primary blocks (onPrimary), and highlight/dim states.
```
Variables: `{OLD_THEME}`, `{NEW_THEME}`.

## Group D — Verify and deliver
```text
Before delivering: get_project → counts match the planner output; preview_frames at 3 times; check values on screen equal the data (rolling end value; donut centre = sum; headline % = last point of the focus series); check no text crosses a bar or another label; export 1080p/24fps with export_project and name the file {CHART}_{THEME}_{DATASET}.mp4. Tell the user what is approximate. Keep the project open for editing; do not burn captions; stop for the user's check before export.
```

## Groups 2 / 3 / 4
This pack has no opening, ending, captions or audio; those groups are omitted.

## Known limits (from testing)
- The VN free plan allows 30 projects (trash included).
- Text items are single-colour; there is no native counter, gradient, dashed line or glow.
- Editing the timing of text items on the same layer in parallel with `update_text` returns `invalid_edit`; delete and re-add instead (minimum 0.1 s).
- SVG: `pathLength` is ignored; text inside an SVG uses VN fonts and its width comes from the `texts` report of `add_svg`; do not put editable text inside an SVG.
- 9:16: VN font size scales with canvas width (see style-card C1); the planner handles it, and for manual edits use `px × 1.125 ÷ 1.423`.
- Use add_clips to put an SVG background on an empty project; use replace_media to change the background of a project that already has overlays.
- Divider blocks of a segmented bar must be added **after** the bar overlay (later items sit on top).
