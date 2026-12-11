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

## Inputs

- `title`: the name of the project.

Nothing else is needed: the pack has a timeline of its own, 15 s with ten effects on a 120 BPM grid, and the character, the eleven faces and the eleven pieces of headwear are in `reusable/`. To make other effects or other timing, give the build a timeline in its facts (see below).

## How to use

1. `vn-design plan <pack> --inputs inputs.json` (the example is `example/inputs.json`), then `vn-design build` for each stage.
2. A colour theme changes the background: `--theme snow` or `--theme forest`.
3. A timeline of your own: write `{ "timeline": { ... } }` into the facts file of the stages `rough` and `style` (the shape is in the production files format, under `timeline`); `example/timeline-120bpm.json` and `example/timeline-as-built.json` are two to start from. The effects, their number, their expressions, their headwear and their times all come from it, and the background clip is as long as `total_sec`.

## Rules of use

1. Every SVG in `reusable/` is original flat art made for this pack (`rights: reusable`, CC0-1.0): it may go into output and be shared.
2. The character is drawn as SVG on purpose: a face with eleven expressions and headwear that follows a tilting head cannot be built from VN's shapes, and each SVG says why (`data-vn-reason`). A face is one picture for each expression, shown for as long as it lasts.
3. Live footage (with the prompts in `prompts.md`) and music are made outside this pack; they may cost money, and the user decides.
4. The character's three-view reference picture for live footage is the user's own: it is not in this pack.

## Status

0.5: the live-footage prompts of `prompts.md` are now B1 (video and music made together, the default; it worked in practice) and B2 (no music, the alternative); the separate music prompt is the alternative when the music of B1 is not good. `flow.md` and `pitfalls.md` are new: the build step by step and the lessons of nine exported versions. The default timeline is `example/timeline-120bpm.json`; use it unless the user names a rhythm.

0.4: the recipe builds the character with expressions (`let`, `for_each`, `assert`, functions in `build.defs`), with no block of its own; the timeline of the video is data (`facts.timeline`). The recipe makes the same overlays and keyframes as the block it replaces, which was built and exported in VN. See `verification.json` for what the runs checked and what they did not.
