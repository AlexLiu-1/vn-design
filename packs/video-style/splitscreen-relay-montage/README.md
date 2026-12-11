# splitscreen-relay-montage · Style Pack v2.0

> **Naming**: `splitscreen` = black-background slots · `relay` = each segment hands over to a new picture that expands from the centre · `montage` = beat-synced photo and video reel.

**In one sentence**: a dynamic split-screen montage on black, built from beat-grid segments: slanted strips → bands → columns → six cells → photo flash → film-strip marquee → zoom-in blur ending. About 13 s, 16:9, tempo taken from your own music.

## Start here
1. `example/contact-sheet.jpg` and `example/preview.mp4`: what the result looks like (silent demo built with the v2.0 rules from the pack author's own media)
2. `style-card.md`: the authoritative rules: music grid, timeline, motion parameters, preflight, audio, checklist
3. `prompts.md`: the VN agent prompt, questions to ask, operation order

## Folder guide
- `reusable/recipe.json`: timing formulas and segment table (machine-readable)
- `reusable/vn-presets.json`: tool settings and keyframe presets for VN
- `tokens/tokens.json`: colours and geometry
- `checklist.json`, `feasibility.json`, `unrecovered.json`: acceptance items, how each effect is made in VN, and what is not confirmed
- `example/inputs.json`: the pack ships no sample media, so it is empty; bring your own images, videos and music
- `manifest.json`, `source/source.json`: index and provenance (the reference is not included)

## What you need
- About 20 images and 0–6 short videos (landscape and portrait mix is fine)
- One music track with a clear pulse (about 80–140 BPM)
- VN 1.7.0 or later with the VN MCP tools. VN Pro is needed for slanted strips (custom mask)
- Nothing else: no ffmpeg, no shell, no Python

## Works on Mac and Windows
Everything runs through VN MCP tools. File and folder names are lowercase ASCII with no spaces. The pack contains no absolute paths and no scripts; take media paths from VN's `get_workspace`. Text files are UTF-8 with LF line endings.

## Privacy
`detect_beats` uploads the music file to VN's server. The agent asks first; a local fallback exists (see `style-card.md` §12).

## Version
v2.0: renamed from `splitscreen-expand-marquee`. Timing is now derived from VN's own beat tools instead of fixed seconds; asset preflight and audio finishing use VN's analysis tools; the marquee is built from VN overlays (no external stitching).

Format update (still v2.0): brought to style pack spec 2.1 with `checklist.json`, `feasibility.json`, `unrecovered.json` and `example/inputs.json`; tokens in the spec's format (geometry moved to `reusable/recipe.json`); `pro_required` with its free fallback; `origin` and `license` on every asset; `examples/` renamed `example/`.
