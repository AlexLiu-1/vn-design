# Style pack: bust-face-expressions

A flat, front-facing bust of a character on a plain dark-blue background. The camera never moves. For each of ten head-wear effects the headwear pops in, the face shows a reaction, switches to a held expression and the head tilts to show it, then settles. The face is the star: composition and head position stay fixed, so effects can be laid over it and live footage can be matched to it later. Everything is a separate item in VN: the character, each face and each piece of headwear are SVG overlays with keyframes, the background is a colour clip.

## Read first

| File | Content |
|---|---|
| [style-card.md](style-card.md) | the style: what to keep, what you can change, the motion rules, how VN makes it |
| [prompts.md](prompts.md) | prompts for the agent, for live footage with music (B1, the default) or without (B2), and for a separate music track |
| [flow.md](flow.md) | the build step by step: stages, the rows, changing an expression or a time, live footage |
| [pitfalls.md](pitfalls.md) | what went wrong in the real builds and how to avoid it |
| [manifest.json](manifest.json) | the one input, the cost and privacy declaration, the build recipe |
| [rules.json](rules.json) | the rules for the video |
| [checklist.json](checklist.json) | acceptance checklist |
| [00-style-board/style-board.jpg](00-style-board/style-board.jpg) | one picture with the 20 key moments (expressions, tilts, headwear) |
| [00-style-board/bust-board.jpg](00-style-board/bust-board.jpg) | one picture of the reference video mode: 14 expressions, a blend, head turns, nods, tilts, hand gestures |
| [engine/](engine/) | the Python of the reference video mode (face, head, hands, timeline, script) |
| [example/bust-demo/](example/bust-demo/) | a 12 s demo timeline with its script, flipbook and reference video |

## Inputs

- `title`: the name of the project.

Nothing else is needed: the pack has a timeline of its own, 15 s with ten effects on a 120 BPM grid, and the character, the eleven faces and the eleven pieces of headwear are in `reusable/`. To make other effects or other timing, give the build a timeline in its facts (see below).

## How to use

1. `vn-design plan <pack> --inputs inputs.json` (the example is `example/inputs.json`), then `vn-design build` for each stage.
2. A colour theme changes the background: `--theme snow` or `--theme forest`.
3. A timeline of your own: write `{ "timeline": { ... } }` into the facts file of the stages `rough` and `style` (the shape is in the production files format, under `timeline`); `example/timeline-120bpm.json` and `example/timeline-as-built.json` are two to start from. The effects, their number, their expressions, their headwear and their times all come from it, and the background clip is as long as `total_sec`.

## Face, head and hands: a reference video for AI video generation (0.6)

The second mode makes a reference video and an action script for an AI video model. The face is the main thing, then the head, then the hands. An expression is no longer one of eleven fixed pictures but a set of numbers (eyes, brows, mouth, cheeks), so two expressions can **blend smoothly** and the video model sees the change from calm to surprised.

| What | Content |
|---|---|
| 14 expressions | neutral, smile, surprise, pain, angry, think, sad, fear, disgust, laugh, wink, smirk, sleepy, shy; each has a written description; `intensity` makes a milder version |
| Head actions | `nod` and `shake` (a number of cycles and an amplitude); `turn`, `look` (up or down) and `tilt` (to an angle, then hold). Turning and nodding are approximations and only fit within about +/-45 deg and +/-30 deg |
| Speech | `speak`: the mouth opens and closes to a rhythm for a time, on top of the current expression |
| Hands | A bust shot does not show a whole arm, so only the **forearm and the hand** are drawn (the forearm comes up from the bottom edge; the hand is about half a head tall): `chin`, `mouth`, `cheek`, `wave`, `point`. `arm` is `l`, `r` or `both` (`r` = right of the picture = the character's left hand) |

Run it in the pack folder (Python 3.9 or later, standard library only; `--video` also needs macOS `qlmanage` and `ffmpeg`, and VN does not need them):

```bash
python3 -m engine.reference example/bust-demo/timeline.json OUT --ratio 16:9     # picture shape: 16:9, 3:4 or 9:16
python3 -m engine.reference example/bust-demo/timeline.json OUT --video          # also render reference.mp4 locally
python3 -m engine.bust --out DIR                                                   # the board: every expression, head action and gesture
```

It writes `script.md` (one line for each stretch in which something changes, ready to paste into a video prompt), `flipbook.svg` (one group per frame, switched by SMIL, for `add_svg` in VN, then export the video from VN) and `reference.mp4` (with `--video`). The timeline format is described at the top of `engine/motion.py` and shown in `example/bust-demo/timeline.json`; a wrong name stops the run and lists the choices. The board is in [00-style-board/bust-board.jpg](00-style-board/bust-board.jpg) and the example in `example/bust-demo/` (12 s: wave, smile and nod while talking, surprise with both hands on the cheeks, think with a hand on the chin, sad shake, smirk, laugh with a hand over the mouth, wink).

Not done yet: a real side view (a turn slides the face under the hair to approximate it); separate blinks and gaze moves; the hands have five poses and no separate fingers; there is only this one long-haired character; the flipbook has not been checked in VN; no comparison with a photo of a real person. The reference mode is local Python and does not change the VN recipe above.

## Rules of use

1. Every SVG in `reusable/` is original flat art made for this pack (`rights: reusable`, CC0-1.0): it may go into output and be shared.
2. The character is drawn as SVG on purpose: a face with eleven expressions and headwear that follows a tilting head cannot be built from VN's shapes, and each SVG says why (`data-vn-reason`). A face is one picture for each expression, shown for as long as it lasts.
3. Live footage (with the prompts in `prompts.md`) and music are made outside this pack; they may cost money, and the user decides.
4. The character's three-view reference picture for live footage is the user's own: it is not in this pack.

## Status

0.6: the reference video mode for face, head and hands (`engine/`, `example/bust-demo/`, `00-style-board/bust-board.jpg`; 35 tests). The VN recipe, the timeline and the live-footage prompts are unchanged.

0.5: the live-footage prompts of `prompts.md` are now B1 (video and music made together, the default; it worked in practice) and B2 (no music, the alternative); the separate music prompt is the alternative when the music of B1 is not good. `flow.md` and `pitfalls.md` are new: the build step by step and the lessons of nine exported versions. The default timeline is `example/timeline-120bpm.json`; use it unless the user names a rhythm.

0.4: the recipe builds the character with expressions (`let`, `for_each`, `assert`, functions in `build.defs`), with no block of its own; the timeline of the video is data (`facts.timeline`). The recipe makes the same overlays and keyframes as the block it replaces, which was built and exported in VN. See `verification.json` for what the runs checked and what they did not.

## Windows and macOS

- Commands are written `python3 -m engine...`: on Windows write `python` (or `py -3`) instead, from the pack folder. Everything else in the commands is the same on both systems.
- PNG previews (the sheets, the cast line-up, the bust contact sheet) and the local `--video` render use macOS qlmanage and sips. Without them (Windows) the PNG is skipped with a warning and the SVG is still written; `--video` stops with a message. On Windows use the VN route: put `plan.json` into VN with VN MCP, export there, and cut with `trim_media` / `extract_frame` (see `post_export.md`).
- `--video` also needs ffmpeg on the PATH (macOS: `brew install ffmpeg`).
- A folder written as `~/Movies/...` is the macOS location; on Windows use the folder VN MCP reports (`get_workspace`). Plan files must hold absolute paths (`C:\...` on Windows).
