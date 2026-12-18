# Prompts (prompts.md)

This pack does **not** enable CawCut (`cawcut.enabled=false`), so the template's Group 1 (CawCut copy node) and Group 5 (CawCut style node) are omitted. The prompts below are for the **AI that operates VN through the VN MCP**.

## Section 0 — Shared rules
| Group | Used by |
|---|---|
| A Intake: topic + data | Chat / intake agent (turns user input into JSON) |
| B Build a chart | VN-operating agent (main prompt) |
| C Switch theme colours | VN-operating agent |
| D Verify and deliver | VN-operating agent |
- Resource order: VN presets → user files → local tools → (no AI generation). This pack spends no credits and uploads no media.
- VN has no place for a system prompt; hand the prompts above to the AI that operates VN.
- The engine lives in `reusable/engine/`: `planner.py` (geometry, wording, roll sequences), `metrics.py` (text widths), `samples/`, `theme_*.json`.

## Group A — Intake (confirmation path: aspect → colours → topic → data)
```text
You collect four confirmations IN THIS ORDER, one question per turn, and never guess an unanswered one:
1) aspect — 16:9 or 9:16 (decides the planner: build.py 16x9 | 9x16; 9:16 keeps content in the top 72% of the frame).
2) theme colours — orange-white or a custom theme: ask for the role colours (bg, primary, secondary, accent; the rest are derived or copied from the built-in theme). Show the swatches.
3) topic — chart kind (number-compare dv01, progress-rank dv02, diverging-bars dv03, stacked-timeline dv04, line-trend dv05, donut-list dv06) and its wording fields (chart_specs.json → topic). Titles ≤ {MAX_TITLE_CHARS} characters, split into a white first half and a theme-colour second half.
4) data — only the fields in chart_specs.json → data. Do not compute derived values.
Reject or ask again when: the row/period/item count is outside the chart's limit; values are not numbers; stacked rows do not sum to 100; the line chart has fewer than 6 points; for line-trend the reference series ends close to the focus series label zone (the planner does not detect label collisions).
After step 4 show a summary: aspect, theme, topic, data AND the derived values (bar widths %, ratio, highlight rows, roll end values). Build only after the user says go.
Return JSON: {"aspect":"16x9|9x16","theme":"orange-white|<custom json>","chart":...,"topic":{...},"data":{...}}.
```
Variable: `{MAX_TITLE_CHARS}` (default 28).

## Group B — Build a chart (VN agent)
```text
Build one chart page in VN with native overlays and text. Never invent numbers, wording or colours.
Inputs: {ASPECT}, {CHART}, {TOPIC_JSON}, {DATA_JSON}, {THEME_JSON}. Tools: VN MCP; local `python3 build.py {ASPECT} {CHART} {THEME} {DATASET}`.
Steps:
1. Run `python3 -I build.py {ASPECT} {CHART} {THEME} {DATASET}`; it prints OVERLAYS_PLAIN, OVERLAYS_GROW, GROW rules, TEXT lines and KF lines, and rewrites the SVG layers (ring_donut.svg / lines_dv05.svg / columns_dv04.svg) in the chosen theme.
2. Create a project in the confirmed aspect ({ASPECT}: 16:9 or 9:16). Put the theme's background SVG (`backgrounds/bg_grid*.svg` or `backgrounds/bg_glow*.svg`) on the MAIN track: with an empty project use add_clips; with an existing project use replace_media on the main clip. Never add_clips at index 0 on a project that already has overlays (attached overlays move with it).
3. add_overlay the plain blocks (≤30 per call), then the GROW blocks in a separate call so you keep their ids in order. For every GROW block: set_mask rectangle (x .5,y .5,width 1,height 1, cornerRadius as printed), then set_keyframes with mask keyframes — right-growing: x 0→.5, width .02→1; left-growing: x 1→.5; downward: y 0→.5, height .02→1; ease cubic-out.
4. add_svg the chart SVG layer if the chart has one (frame 0,0,1,1).
5. add_text every TEXT line as printed (x,y are the centre of the text box). Number-roll lines (#roll) are separate items of ≥0.1 s, the last one lasts to the end. Apply set_animation in=fade 0.3 with applyToAll ONLY if the track has no #roll items; otherwise set it per item.
6. Apply KF lines (text/opacity keyframes) by the item they target.
7. preview_frames at an entrance, a middle and the final frame; compare with the sample frames in 00-style-board. Fix overlaps by changing data or sizes, not by hand-moving single items.
Report: project title and id, item counts, anything approximated (no gradient, no dashed line, single-colour text).
```
Variables: `{ASPECT}` (16x9|9x16), `{CHART}`, `{TOPIC_JSON}`, `{DATA_JSON}`, `{THEME_JSON}`, `{DATASET}` (A/B from samples, or the path of the user's own JSON).

## Group C — Switch theme colours
```text
Switch theme from {OLD_THEME} to {NEW_THEME}. Colours are roles, not hex codes: read theme_*.json and map every item by its role (see `tokens/design-notes.json` → roles).
Preferred path (verified): rebuild — remove all overlays and texts of the page, replace_media the main-track background with the new theme's SVG, rerun Group B with the same topic and data. Keep the same project.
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
