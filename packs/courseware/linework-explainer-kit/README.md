# Linework Explainer Kit

A VN design style pack for short knowledge-explainer videos: warm paper with a faint grid, expressive hand-drawn stick figures with 35 expressions, 51 arm poses and 35 actions and gaits, hand-lettered headings, sticky notes, thin annotation marks and a single-line caption. Everything is built from editable VN project items plus code-drawn SVG figures, so a finished video stays a normal VN project. Kind: `video-style`. Language: English. First aspect ratio: 16:9.

## At a glance

| | |
|---|---|
| Look | paper `#FDFDFC`, faint grid, black pen figures, yellow sticky notes, red marker marks, grey one-line captions |
| Built with | VN items (colour blocks, text, stickers, captions, animations, keyframes, masks) and SVG overlays for the grid, figures, marks and charts |
| Cost | 0 credits. The only optional cost is a VN text-to-speech voice (about 0.008 credits per character; always quoted first) |
| Needs | VN 1.9.0 or newer with the VN MCP server on, the `vn-design` command line, Python 3.9 or newer (standard library only) |
| Systems | macOS and Windows |
| Length | 15-60 s explainers; the worked example is 30 s |

## Install

Unzip the archive so that the folder `linework-explainer-kit` sits inside your style-pack folder. Run `vn-design doctor`: it prints the exact folder as `packs_root`
(usually `~/Movies/StylePacks` on macOS and `%USERPROFILE%\Videos\StylePacks` on Windows). Then check the pack:

    vn-design pack check linework-explainer-kit --format text
    vn-design pack brief linework-explainer-kit --format text

Python commands below use `python3` on macOS; on Windows use `python` or `py -3`. Run them from the pack folder, or give full paths: no path is stored in any file.

## Use

1. Read `style-card.md` (the look and its limits) and `pitfalls.md` (VN behaviours worth knowing before you build).
2. Follow `workflow/production-workflow.md`: topic, narration script, credit quote and your decision, voice and word times, storyboard, draw script, compile, build in VN, QA.
3. Compile a plan: `python3 -I engine/linework_plan.py compile --storyboard storyboard.json --drawscript drawscript.json --words words.json --out build/`.
   It writes SVG assets, `captions.srt`, `timeline.json`, `vn_steps.json` and `report.md` with eight acceptance gates (G1-G8).
4. Build the project in VN from `build/vn_steps.json`, then check it with `preview_frames` and an export.
5. Try the self-test: `python3 -I test/run_selftest.py` compiles the worked example, rebuilds the figure library (lean build, in a temporary folder) and fails if a gate or a count is wrong.
6. Pick a figure for each shot from the contact sheets in `sheets/` (expressions, poses, presets and actions). An action is one animated SVG overlay; add it with `add_svg`.

## What is in the pack

| Path | Content |
|---|---|
| `00-style-board/` | one image that shows the style: a heading with a figure, a note with a chart, a caption |
| `style-card.md` | core style, design tokens, shot grammar, voice, captions, sound, what VN can and cannot do |
| `prompts.md` | prompts for the VN agent (build a video, knowledge explainer in 30 s) |
| `pitfalls.md` | VN behaviours and drawing rules learned while building the samples |
| `workflow/` | production workflow, JSON schemas (script, words, storyboard, draw script) and templates |
| `engine/` | `linework_fig.py` (figures, faces, hands, marks), `linework_actions.py` (multi-keyframe actions and extra gaits), `linework_charts.py` (hand-drawn charts), `linework_plan.py` (compiler and gates) |
| `reusable/figure-library/` | the animated figure files (37 faces, head turns, 88 acting presets, 30 actions and 5 extra gaits, 21 marks, 11 hands) and `library.json` (parameters and pose data for 51 arm poses, 24 leg poses and 9 body types); see its `README.md` |
| `sheets/` | 21 PNG contact sheets: every face, pose, preset and action on one picture with its name |
| `reusable/svg/` | faint grid, mountain and stairs outlines (still and self-drawing) |
| `example/` | the 30 s knowledge explainer (script, word times, storyboard, draw script), a 15 s sample with motion-preview scripts, and `sample/gen_action_preview.py` (a 38 s reel of every expression and action) |
| `tokens/` | design tokens (`tokens.json`) and design values (`design-values.json`) |
| `feasibility.json`, `checklist.json` | how each effect is made in VN, and the acceptance checklist |
| `manifest.json` | asset index, cost and privacy declaration (`vn`), replaceable inputs (`inputs`) |
| `tools/make_manifest.py`, `tools/make_zip.py` | refresh the asset list in `manifest.json`; package the pack as a clean zip (both work on macOS and Windows) |
| `verification.json` | the runs in VN that verified the pack, and what they did not check |
| `LICENSE.md`, `CHANGELOG.md` | terms of use and release notes |

## Rules

1. Credits are spent only after a quote and your explicit yes. The optional voice sends the narration text to VN's server; cloud word-level times upload the voice audio. Both are listed in `manifest.json` under `vn`.
2. Captions stay project parameters (an SRT with styles); nothing is burned into the picture.
3. The pack contains no third-party footage, voice, artwork, text or fonts. The sample music and sound effects come from VN's own library: check the licence VN shows before commercial use.
4. Keep the project open in VN while you work; read what you changed by hand before the agent edits again.

## Status

Version 1.1.1. Built and checked with VN 1.9.0: a 15 s sample and a 30 s knowledge explainer were built in VN, exported (1080p, 30 fps) and checked frame by frame at the beats; loudness and silences were measured with VN's audio analysis. Version 1.1 added expressions, poses and actions; a 38 s reel of all of them was built in VN, checked frame by frame and exported (no voice, no credits). Not checked: the sound mix by ear, a native 9:16 version, cold starts by someone other than the authors, and a run on a Windows machine (the scripts use only portable Python: UTF-8 file access, `pathlib`, no shell calls). Word times are estimated unless you buy cloud word-level recognition (see the workflow).
