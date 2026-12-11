# Tools (local, no network)

Small Python 3 scripts. They read no files, write only where `--out` says, and print JSON
for VN calls to stdout. Run with `python3 -I <script>` so nothing is imported from the
current folder. Read each script before running it; `vn-design` never runs them for you.

| Script | Makes |
|---|---|
| `gen_line_chart.py` | scene 6: rotated-rectangle segments for a smooth line, area-fill polygon, end dot position |
| `gen_card_keyframes.py` | scene 5: keyframes for five cards, their shadows and the texts on them (spring spread, off-edge) |
| `gen_ticker_keyframes.py` | scene 8: beat-stepped marquee keyframes, left or right |
| `gen_particle_sphere.py` | scene 4: particle-sphere SVG (reconstruction, not the author's original) |
| `gen_tear_masks.py` | scene 2 exit: two custom-mask polygons and keyframes that split the word along the zigzag edge so it tears with the two colour blocks |
| `selftest.py` | runs each once and checks the output (`python3 -I selftest.py`) |

Notes: keyframe times are at least 0.05 s apart, x and y are inside 0–1, and `add_overlay`
takes at most 30 overlays per call, so split long segment lists.
