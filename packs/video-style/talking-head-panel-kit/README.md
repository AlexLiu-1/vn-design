# Talking Head Panel Kit

A talking-head video with a design panel on top. The speaker is cut out and fills the lower half; the top panel shows one card clip for each phrase in a white card with a soft shadow; bold captions run under the face.

## Folder guide

| Path | Content |
|---|---|
| `manifest.json` | inputs, VN version and cost declaration, the build recipe |
| `style-card.md` | the rules of the style |
| `prompts.md` | prompts for the agent |
| `tokens/tokens.json` | colours, fonts, sizes |
| `reusable/` | `panel_grid.svg`, `card_base.svg`, `vn-presets.json` (VN sound effect, animation and fonts) |
| `checklist.json`, `feasibility.json`, `rules.json`, `unrecovered.json` | acceptance, what VN can do, rules, open questions |
| `example/inputs.json` | the input names to replace with your own files |

## Use

1. Install: copy this folder into the style packs folder (`~/Movies/StylePacks` on a Mac, `~/Videos/StylePacks` on Windows) or point `STYLE_PACKS_ROOT` at its parent.
2. Prepare the inputs listed in `manifest.json` and write them into an inputs file (see `example/inputs.json`; use your own file paths).
3. Ask the agent to make a video with this pack; it plans, builds and previews in VN.

Needs VN for Windows 0.7.0.298 or later, or VN for macOS 1.8.0 or later (SVG items), and the VN MCP server turned on. No Pro, credits or uploads. All paths in the pack are relative.

## Status

Version 1.0. The recipe passes `vn-design pack check --public` and one partial run on VN for macOS 1.9.0 (see `verification.json`). Windows is not tested yet.
