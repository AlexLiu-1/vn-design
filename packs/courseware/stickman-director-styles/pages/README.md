# Pages

A stickman explainer is a list of scenes, and a scene is one card (a clip of the style's colour) on VN's main track with the scene's animated SVG over it. VN has no page (sub-project) tool, so there is one kind of scene.

| Scene | What it is | When to use it |
|---|---|---|
| Animated scene | a card, an SVG of a figure and objects that move, a caption line over it | every scene |

Rules for a scene (see also `../rules.json`):

- One SVG for each scene, 1280 x 720, transparent, with ids on the moving parts and looping SMIL.
- Every scene lasts the same number of seconds: `explain pages --each-sec`.
- One caption line at a time, from the subtitle file.
