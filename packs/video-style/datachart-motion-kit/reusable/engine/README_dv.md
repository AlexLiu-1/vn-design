# DataViz build pipeline
- Theme: `theme_orange.json` (orange-white). Add themes by copying it and changing the role colours.
- Topic + data: `samples/<chart>.json`, each with A (original sample) and B (second original sample, used for the demos).
- Planner: `python3 -I planner.py <dv01..dv06> <orange|custom> <A|B>` (16:9); `planner9.py` for 9:16, or use `build.py`.
  Output: OVERLAYS_PLAIN/GROW (add_overlay), GROW rules (mask keyframes), TEXT (add_text), KF (text / opacity keyframes);
  it also writes `ring_donut.svg` / `lines_dv05.svg` / `columns_dv04.svg`.
- Text widths: `metrics.py` (measured in VN for Inter 600/700/800 and Mohave 500 italic, error < 1 %).
- Switching topic / data = clear overlays and texts, then rebuild from the planner output (replace the main-track background with `backgrounds/bg_grid*.svg` / `backgrounds/bg_glow*.svg` via replace_media).
Known limits: the planner has no label-collision detection (in DV-05 a reference series ending too close to the note label overlaps it); no one-click in-place recolouring.
- Extra charts dv07-dv09: `python3 -I planner_ext.py dv07|dv08|dv09` (16:9 or 9:16). dv07 needs an image for the centre Frame; the shipped one is a generated placeholder.
- Themes: `theme_orange.json`, `theme_ocean.json` (second theme used to verify switching); select with env `DV_THEME`. Sample set: env `DV_SET` (A or B). Themed backgrounds (in `backgrounds/`): `bg_grid_ocean.svg`, `bg_glow_ocean.svg`.
- Switching topic / data = clear overlays and texts, then rebuild from the planner output (replace the main-track background with `bg_grid*.svg` / `bg_glow*.svg` via replace_media).
- Themes: `theme_orange.json`, `theme_ocean.json` (second theme used to verify switching); select with env `DV_THEME`. Sample set: env `DV_SET` (A or B). Themed backgrounds: `bg_grid_ocean.svg`, `bg_glow_ocean.svg`.
- dv10-dv15: `DV_THEME=orange python3 -I planner_new.py dv10..dv15 <out_dir>` (16:9).
- dv16-dv20: `DV_THEME=orange python3 -I planner_more.py dv16..dv20 <out_dir>` (16:9). Output json also has `mkfs` (mask keyframes per overlay), `okf` / `tkf` (opacity and colour keyframes), `sweeps` (mask wipe on an SVG overlay, left to right) and `fades` (opacity 0 to 1).
- 9:16 for dv10-dv20: `DV_THEME=orange python3 -I planner9x_dvNN.py <out_dir>` (one file per chart; same samples/dvNN.json).
