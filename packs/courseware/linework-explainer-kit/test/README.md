# Self-test

`run_selftest.py` compiles the worked example (`example/knowledge-forgetting-curve/`: script, word times, storyboard, draw script) with
`engine/linework_plan.py` and fails if any acceptance gate (G1-G8) fails or an expected output file is missing. It then rebuilds the figure library (a lean build, as the pack ships it) in a temporary folder and fails if a count is wrong (37 faces, 51 arms, 24 legs, 9 bodies, 88 presets, 21 marks, 11 hands, 35 actions) or any SVG file is not well-formed XML:

    python -I test/run_selftest.py

On macOS use `python3`; on Windows use `python` or `py -3`. Nothing is written into the pack: the build goes to a temporary folder.
